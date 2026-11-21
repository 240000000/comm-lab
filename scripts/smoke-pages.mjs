#!/usr/bin/env node
// 真页冒烟：19 个题型逐个打开 → 点「让它失效」→ 断言读数变红、结论换掉 → 再点「回到默认」还原。
// 自足用法：npm run build 之后直接 node scripts/smoke-pages.mjs。
// 缺 dist 会明说；base 上没有服务时自己起一个 vite preview，跑完杀掉。
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);
const { QUESTION_TYPES } = await import(new URL("src/course/questionTypes.ts", ROOT));
const { KNOWLEDGE_POINTS, pointParams } = await import(new URL("src/course/knowledge.ts", ROOT));

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const base = opt("base", "http://localhost:4175/comm-lab/");
const port = Number(opt("port", "9225"));
const edge = opt("edge", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const cases = QUESTION_TYPES.map((type) => {
  const point = KNOWLEDGE_POINTS.find((p) => p.model === type.model && p.status === "ready");
  if (!point) throw new Error(`题型 ${type.id} 找不到 ready 知识点`);
  return { type: type.id, kp: point.id, no: point.no, params: pointParams(point.no, point) };
});

if (!existsSync(edge)) throw new Error(`找不到 Edge：${edge}`);

const dist = fileURLToPath(new URL("dist/index.html", ROOT));
if (!existsSync(dist)) throw new Error(`缺少 ${dist}：先跑 npm run build`);

const probe = async (url) => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(1200) });
    return r.ok;
  } catch {
    return false;
  }
};

const baseUrl = new URL(base);
const pageUrl = new URL("index.html", baseUrl).href;
let preview;
if (!(await probe(pageUrl))) {
  const previewPort = baseUrl.port || (baseUrl.protocol === "https:" ? "443" : "80");
  preview = spawn(process.execPath, [
    fileURLToPath(new URL("node_modules/vite/bin/vite.js", ROOT)),
    "preview",
    `--base=${baseUrl.pathname}`,
    "--port", previewPort,
    "--strictPort",
  ], { cwd: fileURLToPath(ROOT), stdio: "ignore" });
  process.on("exit", () => preview?.kill());
  let up = false;
  for (let i = 0; i < 60 && !up; i += 1) {
    up = await probe(pageUrl);
    if (!up) await wait(300);
  }
  if (!up) throw new Error(`起不来 preview（${base}）：先 npm run build，再 npx vite preview --base=${baseUrl.pathname} --port ${previewPort}`);
}

const child = spawn(edge, [
  "--headless=new",
  "--disable-gpu",
  "--no-proxy-server",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${process.env.TEMP ?? "/tmp"}/comm-lab-smoke`,
  "about:blank",
], { stdio: "ignore" });

let ws;
for (let i = 0; i < 40; i += 1) {
  try {
    const list = await (await fetch(`http://localhost:${port}/json/list`)).json();
    const page = list.find((t) => t.type === "page");
    if (page) {
      ws = new WebSocket(page.webSocketDebuggerUrl);
      break;
    }
  } catch {
    /* Edge 还没起来 */
  }
  await wait(250);
}
if (!ws) throw new Error("连不上 Edge 的调试端口");

let id = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const j = JSON.parse(m.data);
  if (j.id && pending.has(j.id)) {
    pending.get(j.id)(j);
    pending.delete(j.id);
  }
};
await new Promise((r) => { ws.onopen = r; });
const send = (method, params = {}) => new Promise((res) => {
  const i = ++id;
  pending.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
});
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.text ?? "evaluate 失败");
  return r.result?.result?.value;
};
const snapshot = () => evaluate(`JSON.stringify({ warn: document.querySelectorAll(".readout.warn").length, text: document.body.innerText })`);
const clickByText = (text) => evaluate(`(() => {
  const b = [...document.querySelectorAll("button")].find((el) => el.innerText.includes(${JSON.stringify(text)}));
  if (!b) return false;
  b.click();
  return true;
})()`);

const rows = [];
const failures = [];
for (const c of cases) {
  await send("Page.navigate", { url: `${base}#/course?no=${c.no}&kp=${c.kp}` });
  await wait(4200);
  const before = JSON.parse(await snapshot());
  if (before.warn !== 0) failures.push(`${c.type}：默认档就有 ${before.warn} 条读数标红`);
  if (!(await clickByText("让它失效"))) failures.push(`${c.type}：页面上找不到「让它失效」按钮`);
  await wait(1400);
  const after = JSON.parse(await snapshot());
  if (after.warn <= before.warn) failures.push(`${c.type}：点失效后没有新增标红读数（${before.warn} → ${after.warn}）`);
  if (after.text === before.text) failures.push(`${c.type}：点失效后页面文字没变`);
  const restored = await clickByText("回到默认");
  await wait(1400);
  const back = JSON.parse(await snapshot());
  if (!restored) failures.push(`${c.type}：页面上找不到「回到默认」按钮`);
  else if (back.warn !== 0) failures.push(`${c.type}：点回默认后还有 ${back.warn} 条标红`);
  rows.push({ type: c.type, kp: c.kp, before: before.warn, after: after.warn, back: back.warn, ok: failures.every((f) => !f.startsWith(`${c.type}：`)) });
}

ws.close();
child.kill();
preview?.kill();

const width = (s) => [...s].reduce((a, ch) => a + (/[\u4e00-\u9fff]/.test(ch) ? 2 : 1), 0);
const pad = (s, n) => s + " ".repeat(Math.max(0, n - width(s)));
console.log(`| ${pad("题型", 18)} | ${pad("知识点", 12)} | 红读数 | 还原 | 结果 |`);
console.log(`| ${"-".repeat(18)} | ${"-".repeat(12)} | ------ | ---- | ---- |`);
for (const r of rows) {
  console.log(`| ${pad(r.type, 18)} | ${pad(r.kp, 12)} | ${String(r.before)} → ${r.after} | ${r.back} | ${r.ok ? "通过" : "失败"} |`);
}
const pass = rows.filter((r) => r.ok).length;
console.log(`\n${pass}/${rows.length} 个题型在真页上「默认不红 → 点失效变红 → 点回默认还原」`);
if (failures.length > 0) {
  console.error("\n失败明细：");
  for (const f of failures) console.error(`- ${f}`);
  process.exit(1);
}

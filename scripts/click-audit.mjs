import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// 真页「点一下有没有反应」的体检：每个用例只做一件事——打开页面、点一个按钮、
// 比较点之前与点之后的整页文字。跟 smoke-pages.mjs 不同，这里不看标红读数，
// 只看「点完有没有什么东西变了」：变了不一定对，但一点没变一定是坏的。
const ROOT = new URL("../", import.meta.url);
const OUT = new URL("../docs/criteria/R250-真页点击.md", import.meta.url);

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const base = opt("base", "http://localhost:4173/comm-lab/");
const port = Number(opt("port", "9226"));
const edge = opt("edge", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 用例：页面、按钮文字、这条用例想证明什么。按钮文字与页面上的字必须一模一样。
const CASES = [
  { page: "#/conv", click: "关掉（纯净信道）", what: "卷积码页：噪声开关关掉，误码率读数该跟着变" },
  { page: "#/conv", click: "翻 1 位", what: "卷积码页：手动翻 1 位，纠错结果该跟着变" },
  { page: "#/conv", click: "翻一片 4 位", what: "卷积码页：翻一片 4 位，突发错该撑不住" },
  { page: "#/ofdm", click: "换一颗", what: "OFDM 页：换一颗种子，星座与读数该重画" },
  { page: "#/course?no=7&kp=7-threshold", click: "让它失效", what: "课程视图：让这一条失效，标红读数该出现" },
];

const dist = fileURLToPath(new URL("dist/index.html", ROOT));
if (!existsSync(dist)) throw new Error(`缺少 ${dist}：先跑 npm run build`);
if (!existsSync(edge)) throw new Error(`找不到 Edge：${edge}`);

const probe = async (url) => {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1200) });
    return res.ok;
  } catch {
    return false;
  }
};

const baseUrl = new URL(base);
const pageUrl = new URL("index.html", baseUrl).href;
let preview = null;
if (!(await probe(pageUrl))) {
  console.log(`  ${pageUrl} 打不开，自己起一个 preview…`);
  preview = spawn(
    process.execPath,
    [fileURLToPath(new URL("node_modules/vite/bin/vite.js", ROOT)), "preview", `--base=${baseUrl.pathname}`, "--port", baseUrl.port || "4173", "--strictPort"],
    { cwd: fileURLToPath(ROOT), stdio: "ignore" },
  );
  process.on("exit", () => preview?.kill());
  let up = false;
  for (let i = 0; i < 60; i++) {
    if (await probe(pageUrl)) {
      up = true;
      break;
    }
    await wait(300);
  }
  if (!up) throw new Error("自己起的 preview 没起来");
}

const child = spawn(edge, [
  "--headless=new",
  "--disable-gpu",
  "--no-proxy-server",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${process.env.TEMP ?? "."}/comm-lab-click`,
  "about:blank",
]);

let target = null;
for (let i = 0; i < 40; i++) {
  try {
    const list = await (await fetch(`http://localhost:${port}/json/list`)).json();
    target = list.find((t) => t.type === "page");
    if (target) break;
  } catch {
    // Edge 还没开调试口
  }
  await wait(250);
}
if (!target) {
  child.kill();
  throw new Error("Edge 没开调试口");
}

const ws = new WebSocket(target.webSocketDebuggerUrl);
const pending = new Map();
let nextId = 1;
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  const slot = pending.get(msg.id);
  if (!slot) return;
  pending.delete(msg.id);
  if (msg.error) slot.reject(new Error(msg.error.message));
  else slot.resolve(msg.result);
};
await new Promise((r) => {
  ws.onopen = r;
});
const send = (method, params = {}) =>
  new Promise((res, rej) => {
    const id = nextId++;
    pending.set(id, { resolve: res, reject: rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text ?? "页面里报错");
  return result.result.value;
};
const clickByText = (text) =>
  evaluate(`(() => {
    const hit = [...document.querySelectorAll("button")].find((el) => (el.innerText ?? "").includes(${JSON.stringify(text)}));
    if (!hit) return false;
    hit.click();
    return true;
  })()`);

const rows = [];
const failures = [];
for (const item of CASES) {
  await send("Page.navigate", { url: new URL(item.page, baseUrl).href });
  await wait(3600);
  const before = await evaluate("document.body.innerText");
  const found = await clickByText(item.click);
  if (!found) {
    failures.push(`${item.page} 找不到按钮「${item.click}」`);
    rows.push({ ...item, ok: false, delta: "—", note: "找不到按钮" });
    continue;
  }
  await wait(1400);
  const after = await evaluate("document.body.innerText");
  const delta = Math.abs(after.length - before.length);
  const ok = after !== before;
  if (!ok) failures.push(`${item.page} 点了「${item.click}」整页文字一点没变`);
  rows.push({ ...item, ok, delta: String(delta), note: ok ? "文字变了" : "一点没变" });
}

ws.close();
child.kill();
preview?.kill();

const width = (s) => [...s].reduce((a, ch) => a + (/[\u4e00-\u9fff]/.test(ch) ? 2 : 1), 0);
const pad = (s, n) => s + " ".repeat(Math.max(0, n - width(s)));
const header = ["页面", "点的按钮", "点完", "文字变化"];
const body = rows.map((r) => [r.page, r.click, r.ok ? "有反应" : "没反应", r.delta]);
const table = [header, ...body].map((cells) => {
  const cells2 = cells.map((c, i) => pad(String(c), [30, 22, 10, 10][i]));
  return `| ${cells2.join(" | ")} |`;
});

const pass = rows.filter((r) => r.ok).length;
const summary = `${pass}/${rows.length} 个按钮点完页面有变化`;
const doc = [
  "# R250 · 真页点击体检",
  "",
  "这张表回答一个问题：**页面上那些按钮，点下去到底有没有反应。** 判据很粗——只看点之前与点之后的整页文字是不是同一个，变了不一定对（对不对由单测管），但一点没变一定是坏的。",
  "",
  `怎么跑：\`npm run smoke:clicks\`（先 \`npm run build\`；\`localhost:4173\` 上没有服务时脚本自己起一个 \`vite preview\`，收尾杀掉）。默认用 headless Edge + CDP 点，\`--check\` 只比对不开浏览器。`,
  "",
  "## 一、用例与结果",
  "",
  table[0],
  table[1],
  ...table.slice(2),
  "",
  `共 ${rows.length} 条，${summary}。`,
  "",
  "## 二、为什么只查「变了没有」",
  "",
  "按钮背后的数值对不对，单测已经逐条钉住了（`tests/knowledge.test.ts` 等）。这一层要挡的是另一种坏：按钮的 `onClick` 没接上、接错了、或者设了状态但页面没用到——单测跑不到，只有真点一下才看得见。",
  "",
  "## 三、怎么复查",
  "",
  "```bash",
  "npm run build",
  "npm run smoke:clicks",
  "```",
  "",
  "输出里每条用例的「文字变化」是字数差；0 就是一点没变。新增按钮时把用例加进 `scripts/click-audit.mjs` 的 `CASES`，文字必须和页面上的字一模一样。",
  "",
].join("\r\n");

writeFileSync(OUT, doc, "utf8");
for (const line of table) console.log(`  ${line}`);
console.log(`\n${summary}`);
if (failures.length) {
  for (const f of failures) console.error(`- ${f}`);
  process.exit(1);
}

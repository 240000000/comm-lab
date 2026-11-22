#!/usr/bin/env node
// 真页冒烟：助教这一条链——每页都在 → 问一句 → 点回答里的「打开这一屏 →」→ 落到对的知识点。
// 自足用法：npm run dev 之后 `node scripts/smoke-dock.mjs`；不给 --base 就用 dev 服务器。
// 这一条链里最容易被写坏的是「点链接」：抓手 setPointerCapture 会把 click 抢走，单元测试看不出来。
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const base = opt("base", "http://localhost:5173/");
const port = Number(opt("port", "9381"));
const edge = opt("edge", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

if (!existsSync(edge)) throw new Error(`找不到 Edge：${edge}`);

const routes = [
  { hash: "", name: "首页" },
  { hash: "#/qam", name: "星座" },
  { hash: "#/conv", name: "卷积" },
  { hash: "#/ofdm", name: "OFDM" },
  { hash: "#/mission", name: "任务" },
  { hash: "#/course", name: "课程" },
  { hash: "#/solve", name: "答题" },
  { hash: "#/limits", name: "限制" },
];

const profile = mkdtempSync(join(tmpdir(), "edge-dock-smoke-"));
const browser = spawn(
  edge,
  [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--window-size=1440,900",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);

async function pageSocket() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await wait(250);
  }
  throw new Error("Edge 没起来");
}

const socket = new WebSocket(await pageSocket());
await new Promise((r) => socket.addEventListener("open", r, { once: true }));

let seq = 0;
const waiting = new Map();
socket.addEventListener("message", (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && waiting.has(msg.id)) {
    waiting.get(msg.id)(msg);
    waiting.delete(msg.id);
  }
});

function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    waiting.set(id, (m) =>
      m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result),
    );
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const { result, exceptionDetails } = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (exceptionDetails) throw new Error(exceptionDetails.text);
  return result.value;
}

/** 按元素中心点一下：React 的 onClick 认真实的鼠标事件。 */
async function click(selector) {
  const box = await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  })()`);
  if (!box) throw new Error(`找不到 ${selector}`);
  for (const type of ["mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", {
      type,
      x: box.x,
      y: box.y,
      button: "left",
      clickCount: 1,
    });
  }
  return box;
}

const problems = [];

await send("Page.enable");
await send("Runtime.enable");

// 一、每页都在
await send("Page.navigate", { url: base });
await wait(2200);
for (const route of routes) {
  await evaluate(`location.hash = ${JSON.stringify(route.hash)}; true`);
  await wait(700);
  const found = await evaluate(`(() => {
    const toggle = document.querySelector('.assistant-dock-toggle');
    const canvas = toggle ? toggle.querySelector('canvas') : null;
    return JSON.stringify({ has: Boolean(toggle), canvas: canvas ? canvas.width : 0 });
  })()`);
  const parsed = JSON.parse(found);
  if (!parsed.has || !parsed.canvas) {
    problems.push(`${route.name}（${route.hash || "/"}）没有助教小窗`);
  }
}

// 二、问一句，回答里要有「打开这一屏 →」
await send("Page.navigate", { url: base });
await wait(2000);
await click(".assistant-dock-toggle");
await wait(500);
await evaluate(`(() => {
  const input = document.querySelector('.assistant-dock-form input');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(input, '眼图为什么会闭上');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('.assistant-dock-form').requestSubmit();
  return true;
})()`);
await wait(2000);

const jump = await evaluate(`(() => {
  const a = document.querySelector('.assistant-jump');
  return a ? a.getAttribute('href') : null;
})()`);
if (!jump || !/^#\/course\?no=\d+&kp=[0-9]+-[a-z]+$/.test(jump)) {
  problems.push(`回答里没有可用的跳转链接：${jump}`);
} else {
  // 三、点它，落到那一屏
  await click(".assistant-jump");
  await wait(1500);
  const landed = JSON.parse(
    await evaluate(`(() => {
      const active = document.querySelector('.course-preset.is-active');
      return JSON.stringify({
        hash: location.hash,
        active: active ? active.textContent.trim() : null,
        readouts: document.querySelectorAll('.readout').length,
      });
    })()`),
  );
  if (landed.hash !== jump) problems.push(`点了链接没落到 ${jump}，实际 ${landed.hash || "（空）"}`);
  if (!landed.active) problems.push("落到课程页了，但没有哪个知识点被选中");
  if (landed.readouts === 0) problems.push("课程页没有读数，说明这一屏没画出来");
  console.log(`点击结果：${jump} → hash ${landed.hash}，选中「${landed.active}」，读数 ${landed.readouts} 个`);
}

socket.close();
browser.kill();
// Windows 上刚退出的 Edge 还攥着 profile 里的文件，删不掉就算了，别让清理把结论吞掉
await wait(600);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {
  /* 临时目录由系统回收 */
}

if (problems.length) {
  console.error(`✖ 助教链路 ${problems.length} 处不对：`);
  for (const line of problems) console.error(`  - ${line}`);
  process.exit(1);
}
console.log(`✔ 助教链路通：${routes.length} 页都有小窗，问一句能跳到那一屏`);

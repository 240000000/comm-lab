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

/**
 * 页面是懒加载的：切路由之后，那一页的分块要过一会儿才到，Suspense 先渲染占位。
 * 固定 sleep 会赌运气——这里改成「等到条件成立再往下走」，超时才判失败。
 */
async function waitFor(expression, timeout = 8000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    if (await evaluate(expression)) return true;
    if (Date.now() > deadline) return false;
    await wait(120);
  }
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
  await waitFor(`!!document.querySelector('.assistant-dock-toggle')`);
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
  const input = document.querySelector('.assistant-dock-form input[type="text"]');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(input, '眼图为什么会闭上');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('.assistant-dock-form').requestSubmit();
  return true;
})()`);
await wait(2000);

// 二·五、多轮：追问要接住上一屏，收起再展开不能把上下文丢了
const say = async (text) => {
  await evaluate(`(() => {
    const input = document.querySelector('.assistant-dock-form input[type="text"]');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(text)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('.assistant-dock-form').requestSubmit();
    return true;
  })()`);
  await wait(1800);
  return evaluate(`(() => {
    const lines = [...document.querySelectorAll('.assistant-line')];
    return lines.length ? lines[lines.length - 1].textContent.trim() : null;
  })()`);
};
const lineCount = () => evaluate(`document.querySelectorAll('.assistant-line').length`);
// 慢网下回答可能还在路上：等行数连续 800 ms 不变再比较，避免把「晚到的一行」误判成丢上下文
// 回答还在路上时收起/展开会把「晚到的一行」算成丢上下文：先等形象回到 idle
const waitIdle = async (budget = 8000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < budget) {
    const idle = await evaluate(`!!document.querySelector('.assistant-avatar.is-idle')`);
    if (idle) return true;
    await wait(200);
  }
  return false;
};
const settledCount = async () => {
  let last = await lineCount();
  for (let i = 0; i < 8; i += 1) {
    await wait(400);
    const now = await lineCount();
    if (now === last) return now;
    last = now;
  }
  return last;
};

const detail = await say('再说细一点');
if (!detail || !detail.includes('第 6 章') || !detail.includes('要你回答的是')) {
  problems.push(`追问「再说细一点」没接住上一屏：${detail}`);
}
await waitIdle();
const before = await settledCount();
await click('.assistant-dock-close');
await wait(500);
await click('.assistant-dock-toggle');
await wait(600);
const after = await settledCount();
if (after !== before) {
  const tail = await evaluate(`(() => { const l = [...document.querySelectorAll('.assistant-line')]; return l.length ? l[l.length - 1].textContent.trim().slice(0, 40) : ''; })()`);
  problems.push(`收起再展开后对话记录变了：${before} 行 → ${after} 行（最后一行：${tail}）`);
}
const step = await say('下一个');
if (!step || !step.includes('换一屏')) problems.push(`收起再展开后「下一个」不认上一屏：${step}`);
console.log(`多轮：追问接住第 6 章、收起再展开 ${before} 行没丢、「下一个」→ ${step ? step.slice(0, 18) : '（空）'}…`);

const jump = await evaluate(`(() => {
  const a = document.querySelector('.assistant-jump');
  return a ? a.getAttribute('href') : null;
})()`);
if (!jump || !/^#\/course\?no=\d+&kp=[0-9]+-[a-z]+$/.test(jump)) {
  problems.push(`回答里没有可用的跳转链接：${jump}`);
} else {
  // 三、点它，落到那一屏
  await click(".assistant-jump");
  // 课程页现在也是按路由拆出去的，给它时间把分块装上再读
  await waitFor(`!!document.querySelector('.course-preset')`);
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

// 三·五、从这一屏点「让它失效」，再点「回到默认」：三条读数必须原样回来
async function clickButton(label) {
  const box = await evaluate(`(() => {
    const el = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(label)});
    if (!el) return null;
    // 这两个按钮在大屏上排在 1500px 开外，不先滚进视口，鼠标事件会打在视口外
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  })()`);
  if (!box) throw new Error(`找不到按钮「${label}」`);
  for (const type of ["mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
  }
  await wait(500);
}

const readoutsNow = async () =>
  JSON.parse(
    await evaluate(`JSON.stringify({
      values: [...document.querySelectorAll('.readout')].map((n) => n.innerText.replace(/\\s+/g, ' ').trim()),
      warn: document.querySelectorAll('.readout.warn').length,
      conclusion: (document.querySelector('.course-conclusion') || document.querySelector('.conclusion') || {}).innerText || '',
    })`),
  );

const startState = await readoutsNow();
await clickButton('让它失效');
const failState = await readoutsNow();
await clickButton('回到默认');
const resetState = await readoutsNow();

if (JSON.stringify(failState.values) === JSON.stringify(startState.values)) {
  problems.push('点了「让它失效」读数一条都没变，这一屏可能没接住反例档');
}
if (failState.warn === 0) problems.push('点了「让它失效」没有一条读数被标红');
if (JSON.stringify(resetState.values) !== JSON.stringify(startState.values)) {
  problems.push('点了「回到默认」读数没有原样回来');
}
if (resetState.warn !== 0) problems.push(`点了「回到默认」还有 ${resetState.warn} 条读数标红`);
if (resetState.conclusion !== startState.conclusion) problems.push('点了「回到默认」结论没回到原样');
console.log(`反向再回正：失效后 ${failState.warn} 条标红 → 回到默认 ${resetState.warn} 条标红、${resetState.values.length} 条读数逐条一致`);

// 四、声音开关：点一下要真关（文案、aria-pressed、形象回 idle）
await click(".assistant-voice");
await wait(900);
const voice = await evaluate(`(() => {
  const button = document.querySelector('.assistant-voice');
  const avatar = document.querySelector('.assistant-avatar');
  return JSON.stringify({
    text: button ? button.textContent.trim() : null,
    pressed: button ? button.getAttribute('aria-pressed') : null,
    state: avatar ? avatar.getAttribute('aria-label') : null,
  });
})()`);
const voiceState = JSON.parse(voice);
if (!voiceState.text || !voiceState.text.includes("关")) problems.push(`点了「声音 开」文案没变成「声音 关」：${voiceState.text}`);
if (voiceState.pressed !== "false") problems.push(`点了「声音 开」aria-pressed 还是 ${voiceState.pressed}`);
if (!voiceState.state || !voiceState.state.endsWith("idle")) {
  problems.push(`关掉声音后形象没回 idle：${voiceState.state}`);
}
console.log(`声音开关：${voiceState.text} / aria-pressed=${voiceState.pressed} / 形象=${voiceState.state}`);

// 四·五、键盘：方向键挪得动，Esc 收得掉
const leftBefore = JSON.parse(
  await evaluate(`(() => {
    const panel = document.querySelector('.assistant-dock');
    return JSON.stringify(panel ? Math.round(panel.getBoundingClientRect().left) : null);
  })()`),
);
await evaluate(`(() => {
  const grip = document.querySelector('.assistant-dock-grip');
  if (grip) grip.focus();
  return 'ok';
})()`);
for (const type of ["keyDown", "keyUp"]) {
  await send("Input.dispatchKeyEvent", { type, key: "ArrowLeft", code: "ArrowLeft", windowsVirtualKeyCode: 37, nativeVirtualKeyCode: 37 });
}
await wait(300);
const leftAfter = JSON.parse(
  await evaluate(`(() => {
    const panel = document.querySelector('.assistant-dock');
    return JSON.stringify(panel ? Math.round(panel.getBoundingClientRect().left) : null);
  })()`),
);
if (leftBefore === null || leftAfter === null) problems.push('键盘挪窗：找不到小窗');
else if (leftAfter >= leftBefore) problems.push(`按两次左方向键没往左挪：${leftBefore} → ${leftAfter}`);
else console.log(`键盘挪窗：左方向键 ${leftBefore} → ${leftAfter}`);

await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
await wait(400);
const afterEsc = JSON.parse(
  await evaluate(`(() => {
    return JSON.stringify({
      panel: !!document.querySelector('.assistant-dock'),
      toggle: !!document.querySelector('.assistant-dock-toggle'),
    });
  })()`),
);
if (afterEsc.panel) problems.push('按 Esc 之后小窗还开着');
if (!afterEsc.toggle) problems.push('按 Esc 之后收起态按钮没回来');
console.log(`Esc 收起：小窗=${afterEsc.panel} 收起按钮=${afterEsc.toggle}`);

// 五、窄屏：375 宽打开面板，不能被右边或下边切掉
await send("Emulation.setDeviceMetricsOverride", {
  width: 375,
  height: 667,
  deviceScaleFactor: 1,
  mobile: true,
});
await send("Page.navigate", { url: base });
await wait(2200);
await click(".assistant-dock-toggle");
await wait(700);
const narrow = JSON.parse(
  await evaluate(`(() => {
    const panel = document.querySelector('.assistant-dock');
    if (!panel) return JSON.stringify({ missing: true });
    const r = panel.getBoundingClientRect();
    return JSON.stringify({
      left: Math.round(r.left),
      top: Math.round(r.top),
      right: Math.round(r.right),
      bottom: Math.round(r.bottom),
      vw: innerWidth,
      vh: innerHeight,
    });
  })()`),
);
if (narrow.missing) {
  problems.push("窄屏点开后没有面板");
} else {
  if (narrow.left < 0 || narrow.right > narrow.vw) {
    problems.push(`窄屏面板左右出界：${narrow.left}–${narrow.right} / 视口 ${narrow.vw}`);
  }
  if (narrow.top < 0 || narrow.bottom > narrow.vh) {
    problems.push(`窄屏面板上下出界：${narrow.top}–${narrow.bottom} / 视口 ${narrow.vh}`);
  }
  console.log(`窄屏面板：${narrow.left},${narrow.top} → ${narrow.right},${narrow.bottom}（视口 ${narrow.vw}×${narrow.vh}）`);
}
await send("Emulation.clearDeviceMetricsOverride");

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
console.log(`✔ 助教链路通：${routes.length} 页都有小窗，问一句能跳到那一屏；追问接得住、收起不丢、失效能回正、声音能关、窄屏不出界`);

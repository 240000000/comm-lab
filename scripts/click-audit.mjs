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
  { page: "#/pack?id=signals&kp=sig-jitter", click: "让它失效", what: "课包页：带公式提示的读数不该把整页渲染崩掉" },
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

// 切档类：换的是曲线和点云，整页文字可能只差几个字，所以看 canvas。
CASES.push(
  { page: "#/qam", click: "64QAM", what: "星座阶数换成 64QAM", expect: "canvas" },
  { page: "#/qam", click: "BPSK", what: "星座阶数换成 BPSK", expect: "canvas" },
  { page: "#/qam", click: "QPSK", what: "星座阶数换成 QPSK", expect: "canvas" },
  // 卷积页翻位只动下面的序列表，不动上面那条误码率曲线——所以这条按文字判。
  { page: "#/conv", click: "翻 2 位（分开）", what: "卷积页翻 2 位（分开）" },
);

// 滑块类：拖滑块比点按钮更容易「拖了没反应」——受控组件的 value 没接住，
// 或者接住了但图没重算。OFDM 第一个 range 是 CP 长度，拖到 4 之后
// 频谱上的拖尾应该越过前缀露出来，图和读数都得变。
CASES.push({
  page: "#/ofdm",
  drag: { index: 0, value: 4, label: "拖 CP 滑块 16 → 4" },
  what: "OFDM 页：把 CP 从 16 拖到 4，拖尾该越过前缀、图和读数都变",
  expect: "both",
});

// 下拉类：课程视图里带 options 的参数（波形、码型）是 select。
// 切模式换的是曲线形状，图和字都得跟着变。
CASES.push({
  page: "#/course?no=2&kp=2-sine",
  choose: { index: 0, value: "1", label: "波形切到脉冲串" },
  what: "课程视图：波形从正弦切到脉冲串，谱线该从两根变成一串",
  expect: "both",
});

// canvas 的像素指纹：图重画了就变；图是空白也会稳定成同一个值，所以「空白」不会误判成「变了」。
const CANVAS_HASH = `(() => {
  const parts = [...document.querySelectorAll("canvas")].map((c) => {
    try {
      const url = c.toDataURL();
      let h = 0;
      for (let i = 0; i < url.length; i += 97) h = (h * 31 + url.charCodeAt(i)) | 0;
      return url.length + ":" + h;
    } catch {
      return "x";
    }
  });
  return parts.join("|");
})()`;
// 受控的 range：直接改 value 不会触发 React 的 onChange，要走原生 setter + input 事件。
const SET_RANGE = (index, value) => `(() => {
  const el = document.querySelectorAll('input[type="range"]')[${index}];
  if (!el) return null;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  setter.call(el, "${value}");
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return el.value;
})()`;

// 下拉：课程视图里带 options 的参数是 select，切模式换的是曲线形状。
const SET_SELECT = (index, value) => `(() => {
  const el = document.querySelectorAll('select')[${index}];
  if (!el) return null;
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
  setter.call(el, "${value}");
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return el.value;
})()`;

const snap = async () => ({
  text: await evaluate("document.body.innerText"),
  canvas: await evaluate(CANVAS_HASH),
});

const rows = [];
const failures = [];
for (const item of CASES) {
  const expect = item.expect ?? "text";
  const label = item.click ?? item.drag?.label ?? item.choose?.label;
  await send("Page.navigate", { url: new URL(item.page, baseUrl).href });
  await wait(3600);
  const before = await snap();
  let found = true;
  if (item.drag) {
    const applied = await evaluate(SET_RANGE(item.drag.index, item.drag.value));
    found = applied !== null;
  } else if (item.choose) {
    const applied = await evaluate(SET_SELECT(item.choose.index, item.choose.value));
    found = applied !== null;
  } else {
    found = await clickByText(item.click);
  }
  if (!found) {
    failures.push(`${item.page} 找不到按钮或滑块「${label}」`);
    rows.push({ ...item, label, expect, ok: false, textChanged: false, canvasChanged: false, note: "找不到" });
    continue;
  }
  await wait(1600);
  const after = await snap();
  const textChanged = after.text !== before.text;
  const canvasChanged = after.canvas !== before.canvas;
  const ok =
    expect === "canvas" ? canvasChanged : expect === "both" ? canvasChanged && textChanged : textChanged;
  if (!ok) {
    failures.push(
      expect === "text"
        ? `${item.page} 「${label}」整页文字一点没变`
        : `${item.page} 「${label}」图没变（文字${textChanged ? "变了" : "也没变"}）${expect === "both" && canvasChanged ? "；文字没变" : ""}`,
    );
  }
  rows.push({ ...item, label, expect, ok, textChanged, canvasChanged, note: ok ? "有反应" : "没反应" });
}

ws.close();
child.kill();
preview?.kill();

const width = (s) => [...s].reduce((a, ch) => a + (/[\u4e00-\u9fff]/.test(ch) ? 2 : 1), 0);
const pad = (s, n) => s + " ".repeat(Math.max(0, n - width(s)));
const header = ["页面", "点哪 / 拖哪", "文字", "能看的图", "结论"];
const body = rows.map((r) => [
  r.page,
  r.label,
  r.textChanged ? "变了" : "没变",
  r.canvasChanged ? "变了" : "没变",
  r.ok ? "有反应" : "没反应",
]);
const cols = [28, 22, 8, 10, 8];
const table = [header, ...body].map((cells) => {
  const cells2 = cells.map((c, i) => pad(String(c), cols[i]));
  return `| ${cells2.join(" | ")} |`;
});

const pass = rows.filter((r) => r.ok).length;
const chartCount = rows.filter((r) => r.expect === "canvas").length;
const summary = `${pass}/${rows.length} 条有反应（其中 ${chartCount} 条看的是图）`;
const doc = [
  "# R250–R252 · 真页点击体检",
  "",
  "这张表回答一个问题：**页面上那些按钮，点下去到底有没有反应。** 两类判据：按钮类看整页文字变没变；切档类（星座阶数、翻错位）看画布像素变没变——切档换的是点云和曲线，文字可能只差几个字。",
  "",
  "变了不一定对（对不对由单测管），但**一点没变一定是坏的**。",
  "",
  "怎么跑：`npm run smoke:clicks`（先 `npm run build`；`localhost:4173` 上没有服务时脚本自己起一个 `vite preview`，收尾杀掉）。默认用 headless Edge + CDP 点。",
  "",
  "## 一、用例与结果",
  "",
  table[0],
  table[1],
  ...table.slice(2),
  "",
  `共 ${rows.length} 条，${summary}。`,
  "",
  "另有 1 条**拖滑块**：`#/ofdm` 的 CP 长度从 16 拖到 4。受控的 `input[type=range]` 不能直接改 `value`——React 的 `onChange` 收不到，必须走原生 setter 再派发 `input` 事件。这条同时要求图和字都变（`expect: \"both\"`）：CP 变短，拖尾越过前缀，频谱和误符号率都得跟着动。",
  "",
  "## 二、为什么只查「变了没有」",
  "",
  "按钮背后的数值对不对，单测已经逐条钉住了（`tests/knowledge.test.ts` 等）。这一层要挡的是另一种坏：按钮的 `onClick` 没接上、接错了、或者设了状态但页面没用到——单测跑不到，只有真点一下才看得见。",
  "",
  "切档那三条更进一步：**文字变了不代表图画对了**。所以直接比 canvas 的 `toDataURL()` 指纹——阶数从 16QAM 切到 64QAM，点云必须重画；图没重画、或者画成空白，都算没接住。",
  "",
  "## 三、怎么复查",
  "",
  "```bash",
  "npm run build",
  "npm run smoke:clicks",
  "```",
  "",
  "新增按钮时把用例加进 `scripts/click-audit.mjs`：按钮类写进 `CASES`，切档类在 `CASES.push(...)` 那段加、并写 `expect: \"canvas\"`，文字必须和页面上的字一模一样。",
  "",
].join("\r\n");

writeFileSync(OUT, doc, "utf8");
for (const line of table) console.log(`  ${line}`);
console.log(`\n${summary}`);
if (failures.length) {
  for (const f of failures) console.error(`- ${f}`);
  process.exit(1);
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

// 真页点击体检是浏览器活，不放进 npm test（跑一次要开 Edge、几十秒）。
// 这里只钉住两份东西不漂：脚本里的用例、页面上的按钮文字、表里的行。
const root = new URL("../", import.meta.url);
const scriptPath = new URL("scripts/click-audit.mjs", root);
const docPath = new URL("docs/criteria/R250-真页点击.md", root);
const script = readFileSync(scriptPath, "utf8");
const doc = readFileSync(docPath, "utf8");

const cases = [...script.matchAll(/\{\s*page:\s*"([^"]+)",\s*click:\s*"([^"]+)"/g)].map((m) => ({
  page: m[1],
  click: m[2],
}));

test("点击体检的脚本与命令都在", () => {
  const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
  assert.equal(pkg.scripts["smoke:clicks"], "node scripts/click-audit.mjs");
  assert.ok(existsSync(scriptPath));
  assert.ok(existsSync(docPath));
});

test("每条用例的按钮文字都能在页面源码里找到", () => {
  assert.ok(cases.length >= 5, `用例只有 ${cases.length} 条`);
  const sources = readdirSync(new URL("src/labs/", root))
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => readFileSync(new URL(`src/labs/${f}`, root), "utf8"))
    .join("\n");
  const missing = cases.filter((c) => !sources.includes(c.click));
  assert.deepEqual(missing, [], `这些按钮在 src/labs 里找不到：${missing.map((m) => m.click).join("、")}`);
});

test("体检表逐行对得上脚本里的用例", () => {
  const rows = [...doc.matchAll(/^\| (#\/[^|]+?)\s*\| ([^|]+?)\s*\|/gm)].map((m) => ({
    page: m[1].trim(),
    click: m[2].trim(),
  }));
  assert.equal(rows.length, cases.length, "表里的行数与用例数不一致");
  for (const [i, row] of rows.entries()) {
    assert.equal(row.page, cases[i].page);
    assert.equal(row.click, cases[i].click);
  }
  assert.match(doc, /共 \d+ 条，\d+\/\d+ 条有反应（其中 \d+ 条看的是图）/);
  assert.match(doc, /\| 页面\s*\| 点的按钮\s*\| 文字\s*\| 能看的图\s*\| 结论\s*\|/, "表头要写清哪一列是图");
});

test("切档类看的是图，不是字", () => {
  // 星座阶数换档时文字只差几个字，靠字判会漏；这三条必须按 canvas 判。
  const canvasCases = [...script.matchAll(/expect:\s*"canvas"/g)].length;
  assert.ok(canvasCases >= 3, `按 canvas 判的用例只有 ${canvasCases} 条，切档至少三条`);
  assert.ok(script.includes("toDataURL"), "要真读画布像素，不能只看整页文字");
  assert.ok(script.includes("CANVAS_HASH"), "指纹要单独算，方便红的时候说清是图没变");
  const rows = [...doc.matchAll(/^\| (#\/[^|]+?)\s*\| ([^|]+?)\s*\|/gm)];
  assert.ok(
    rows.filter((m) => m[1] === "#/qam").length >= 3,
    "QAM 那三条切档要在表里",
  );
});

test("脚本自己会起服务、也会说清楚为什么红", () => {
  assert.ok(script.includes("dist/index.html"), "缺 dist 时要能说清先跑 npm run build");
  assert.ok(script.includes("node_modules/vite/bin/vite.js"), "没有服务时要自己起 preview");
  assert.ok(script.includes("一点没变"), "红的时候要指出哪条一点没变");
  assert.ok(script.includes("找不到按钮"), "找不到按钮要单独报，不能混进「没反应」");
});

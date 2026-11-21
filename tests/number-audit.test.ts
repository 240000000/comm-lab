import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const cwd = root.pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (rel: string) => readFileSync(new URL(rel, root), "utf8");

test("数字覆盖表跟文档对得上：生成脚本 --check 退出 0", () => {
  const out = execFileSync(process.execPath, ["scripts/gen-number-audit.ts", "--check"], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
  assert.match(out, /数字覆盖表已是最新/, `实际输出：${out}`);
});

test("表里两块都在：已上断言的、明写不核的", () => {
  const doc = read("docs/criteria/R244-数字覆盖.md");
  assert.match(doc, /## 一、这一轮补上断言的三行/, "缺「已上断言」那节");
  assert.match(doc, /## 二、明写不核的/, "缺「不核」那节");

  const judged = doc.split("## 二、明写不核的")[1].split("## 三、")[0];
  const rows = judged.split(/\r?\n/).filter((line) => /^\| `docs\/|^\| `README\.md:/.test(line));
  assert.ok(rows.length >= 10, `不核的行只有 ${rows.length} 条，太少，像是生成断了`);

  const asserted = doc.split("## 一、")[1].split("## 二、")[0];
  const aRows = asserted.split(/\r?\n/).filter((line) => /^\| `/.test(line));
  assert.equal(aRows.length, 3, `该轮补断言的三行，表里只有 ${aRows.length} 条`);

  for (const row of rows) {
    assert.match(row, /\| [^|]+ \| [^|]+ \|\s*$/, `这行少了「为什么」那一列：${row}`);
  }
});

test("没人判定的行会让生成脚本炸，而不是默默放过", () => {
  const src = read("scripts/gen-number-audit.ts");
  assert.match(src, /既没有断言也没有判定/, "缺「这行没人管」的报错文案");
  assert.match(src, /const JUDGED: Verdict\[\] = \[/, "缺 JUDGED 判定表");
  assert.match(src, /--check/, "缺 --check 模式");
  assert.match(src, /process\.exit\(1\)/, "对不上时没退出非零");
});

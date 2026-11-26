import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, ROOT), "utf8");

const README = read("README.md");

const EVIDENCE = [
  "docs/criteria/R218-答案对齐表.md",
  "docs/criteria/R219-反例真页表.md",
  "docs/criteria/R220-真页冒烟.md",
  "docs/criteria/R221-答案标注表.md",
  "docs/criteria/R227-覆盖总账.md",
  "docs/criteria/R298-反例体检.md",
];

test("README 的验收一节把六份证据表都指出来，且文件真的存在", () => {
  const from = README.indexOf("## 九、验收证据");
  assert.ok(from >= 0, "README 里找不到「## 九、验收证据」一节");
  const section = README.slice(from);

  for (const path of EVIDENCE) {
    assert.ok(section.includes(path), `验收一节没提 ${path}`);
    assert.ok(existsSync(new URL(path, ROOT)), `文档不存在：${path}`);
    assert.ok(statSync(new URL(path, ROOT)).size > 500, `${path} 太小，可能没内容`);
  }

  for (const upstream of ["docs/criteria/R185-习题覆盖.md", "docs/criteria/R226-缺口分型.md"]) {
    assert.ok(section.includes(upstream), `验收一节没提来源 ${upstream}`);
  }
});

test("README 验收一节里每一行表格都指向一份存在且带表格的文档", () => {
  const from = README.indexOf("## 九、验收证据");
  const section = README.slice(from);
  const rows = section.split(/\r?\n/).filter((l) => /^\|\s*`docs\//.test(l));
  assert.ok(rows.length >= EVIDENCE.length, `验收表行数 ${rows.length} 少于 ${EVIDENCE.length}`);

  for (const row of rows) {
    const m = /^\|\s*`([^`]+)`\s*\|/.exec(row);
    assert.ok(m, `这行不是以文档路径开头：${row}`);
    const doc = read(m[1]);
    assert.ok(/\|\s*-{3,}/.test(doc) || /^\|.+\|/m.test(doc), `${m[1]} 里没有表格`);
  }
});

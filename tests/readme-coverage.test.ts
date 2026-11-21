import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (rel) => readFileSync(new URL(rel, root), "utf8");

const ledger = read("docs/criteria/R227-覆盖总账.md");

function num(label) {
  const m = ledger.match(new RegExp("\\|\\s*" + label + "\\s*\\|\\s*(\\d+)\\s*\\|"));
  return m ? Number(m[1]) : Number.NaN;
}

test("覆盖总账自洽：命中加缺口等于题目总数", () => {
  const total = num("题目总数");
  const hits = num("命中（屏幕上有对应读数）");
  const gaps = num("缺口（不进模块）");
  assert.ok(Number.isFinite(total) && Number.isFinite(hits) && Number.isFinite(gaps), "总账第一张表里应当有题目总数 / 命中 / 缺口三行");
  assert.equal(hits + gaps, total, `命中 ${hits} + 缺口 ${gaps} 应当等于题目总数 ${total}`);
});

test("README 第九节那句「N 道题」与覆盖总账一致", () => {
  const readme = read("README.md");
  const section = readme.slice(readme.indexOf("## 九、验收证据"));
  const m = section.match(/(\d+) 道题各自落在哪个模块/);
  assert.ok(m, "README 第九节应当有一句「N 道题各自落在哪个模块」");
  assert.equal(Number(m[1]), num("题目总数"), `README 写 ${m[1]}，覆盖总账写 ${num("题目总数")}`);
});

test("check-docs 里确实有这条断言，且它读的是覆盖总账", () => {
  const script = read("scripts/check-docs.mjs");
  assert.match(script, /覆盖总账的题数/, "check-docs 应当有一条叫「覆盖总账的题数」的断言");
  assert.match(script, /R227-覆盖总账\.md/, "这条断言的真源应当是 R227 覆盖总账");
  assert.match(script, /题目总数/, "它应当从总账里读「题目总数」，而不是写死一个数");
});

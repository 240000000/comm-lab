import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LOCAL_PACK_PATH, bookLocalPackIds, packToEntry } from "../src/content/localPacks.ts";
import { parseExchange, toExchange } from "../src/content/exchange.ts";
import { draftPackId } from "../src/content/draftFromBook.ts";
import { localPackIdOf } from "../src/content/llm-browser.ts";
import type { CoursePack } from "../src/content/schema.ts";

// 拿仓库里真实的一个包当夹具：字段形状由 schema 保证，不用手搓一个可能比代码还宽松的假对象。
const raw = readFileSync(
  fileURLToPath(new URL("../public/content/circuit/course.json", import.meta.url)),
  "utf8",
);
const pack = JSON.parse(raw) as CoursePack;

test("折成清单行：id 与标题照搬，点数现算，path 标成本机", () => {
  const entry = packToEntry(pack);
  assert.equal(entry.id, pack.id);
  assert.equal(entry.title, pack.title);
  assert.equal(entry.points, pack.points.length);
  assert.equal(entry.path, LOCAL_PACK_PATH);
});

test("课程与教材名原样带过来；缺的字段不编造", () => {
  const entry = packToEntry({ ...pack, course: undefined, textbook: undefined, major: undefined });
  assert.equal(entry.course, undefined);
  assert.equal(entry.textbook, undefined);
  assert.equal(entry.major, undefined);
  assert.equal(entry.points, pack.points.length);
});

test("同一个包折两次结果一致：清单排序与去重都靠它，不能每次抖一下", () => {
  assert.deepEqual(packToEntry(pack), packToEntry(pack));
});

test("导出再导入走同一个包：清单行与点数不变", () => {
  const back = parseExchange(JSON.stringify(toExchange(pack, "2026-12-07")));
  assert.equal(back.pack.id, pack.id);
  assert.equal(packToEntry(back.pack).points, pack.points.length);
});

test("删书连带删派生包：draft- 与 llm- 的 id 与两边规则一致，不碰独立导入的课包", () => {
  for (const bookId of ["imported-1", "imported-12", "Imported 3", "书-1"]) {
    assert.deepEqual(bookLocalPackIds(bookId), [draftPackId(bookId), localPackIdOf(bookId)]);
  }
  assert.deepEqual(bookLocalPackIds("imported-1"), ["draft-imported-1", "llm-imported-1"]);
  assert.ok(!bookLocalPackIds("imported-1").includes("circuit"));
});

test("接线：单本删除与清空导入的书，都接着清掉派生本机包", () => {
  const store = readFileSync(fileURLToPath(new URL("../src/course/shelfStore.ts", import.meta.url)), "utf8");
  const calls = store.match(/void removeBookLocalPacks\(/g) ?? [];
  assert.equal(calls.length, 2, "removeBookById 与 removeImportedBooks 都要调用 removeBookLocalPacks");
  const lp = readFileSync(fileURLToPath(new URL("../src/content/localPacks.ts", import.meta.url)), "utf8");
  assert.match(lp, /export async function removeBookLocalPacks/);
  assert.match(lp, /store\.delete\(id\)/);
});

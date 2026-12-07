import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { packRows } from "../src/content/packs.ts";
import type { PackManifest } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../public/content/", import.meta.url));
const manifest = JSON.parse(readFileSync(`${root}index.json`, "utf8")) as PackManifest;

test("首页那排卡片把清单里的每一本都排出来", () => {
  const rows = packRows(manifest.packs);
  assert.equal(rows.length, manifest.packs.length, "有教材没排出来");
  assert.ok(rows.length >= 2, "只有一本就谈不上换一门课");
});

test("做得最全的那本排在最前，其余按点数递减", () => {
  const rows = packRows(manifest.packs);
  for (let i = 1; i < rows.length; i += 1) {
    assert.ok(rows[i - 1].points >= rows[i].points, `第 ${i} 行比前一行点数还多`);
  }
  const top = rows[0];
  assert.equal(top.id, "comm", "第一行不是通信原理那本");
  assert.ok(top.points > rows[1].points, "第一行没有明显多于第二行，排序看不出主次");
});

test("点数相同的时候顺序固定，刷新不会跳", () => {
  const once = packRows(manifest.packs).map((row) => row.id);
  const twice = packRows([...manifest.packs].reverse()).map((row) => row.id);
  assert.deepEqual(once, twice, "同一份清单换个输入顺序，卡片顺序就变了");
});

test("每行都能点进自己的内容包页", () => {
  const rows = packRows(manifest.packs);
  for (const row of rows) {
    assert.equal(row.href, `#/pack?id=${encodeURIComponent(row.id)}`);
    assert.ok(row.course.length > 0, `${row.id} 没有课程名`);
    assert.ok(row.textbook.length > 0, `${row.id} 没有教材名`);
    assert.ok(row.points > 0, `${row.id} 的点数是 ${row.points}`);
  }
});

test("课程名或教材名缺了就退回标题，卡片不留空", () => {
  const rows = packRows([
    { ...manifest.packs[0], id: "x", title: "某门课", course: "  ", textbook: "" },
  ]);
  assert.equal(rows[0].course, "某门课");
  assert.equal(rows[0].textbook, "某门课");
});

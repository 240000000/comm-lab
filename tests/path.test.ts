import assert from "node:assert/strict";
import test from "node:test";
import { overallOf, pathOf, seenByPack } from "../src/content/path.ts";
import type { ReviewRecord } from "../src/course/review.ts";
import type { CoursePack, PackPoint } from "../src/content/schema.ts";

const point = (id: string, no: number): PackPoint => ({
  id,
  no,
  title: `第 ${no} 屏`,
  question: "这一屏问什么？",
  params: [{ key: "k", label: "参数", min: 0, max: 10, step: 1, default: 1 }],
  figure: { xLabel: "x", yLabel: "y", from: "0", to: "1", curves: [{ label: "a", expr: "x" }] },
  readouts: [{ label: "读数", expr: "x" }],
  conclusion: "结论。",
  fail: { params: { k: 10 }, when: "k >= 10", note: "拖到上限时这一屏失红。" },
});

const pack = (id: string, title: string, points: PackPoint[]): CoursePack => ({
  schema: 1,
  id,
  title,
  course: "通信原理",
  points,
});

const record = (id: string, pack: string | undefined, at = 1): ReviewRecord => ({
  id,
  ...(pack ? { pack } : {}),
  due: at,
  streak: 1,
  lastHit: true,
});

const two = pack("two", "两屏的包", [point("two-a", 1), point("two-b", 2)]);
const one = pack("one", "一屏的包", [point("one-a", 1)]);

test("没有记录时每包都是零进度，下一屏是第一屏", () => {
  const paths = pathOf([two, one], []);
  assert.deepEqual(
    paths.map((row) => [row.pack, row.seen, row.total, row.next?.id ?? null]),
    [
      ["two", 0, 2, "two-a"],
      ["one", 0, 1, "one-a"],
    ],
  );
});

test("看过一屏就顺延到下一屏；整包看完 next 为 null", () => {
  const half = pathOf([two], [record("two-a", "two")]);
  assert.equal(half[0].seen, 1);
  assert.equal(half[0].next?.id, "two-b");

  const done = pathOf([two], [record("two-a", "two"), record("two-b", "two")]);
  assert.equal(done[0].seen, 2);
  assert.equal(done[0].next, null);
});

test("老记录没有 pack 字段时按点 id 反查归属", () => {
  const seen = seenByPack([two, one], [record("two-a", undefined), record("one-a", undefined)]);
  assert.deepEqual([...seen.get("two")!], ["two-a"]);
  assert.deepEqual([...seen.get("one")!], ["one-a"]);
});

test("不在任何包里的记录被忽略，不会把总数撑大", () => {
  const paths = pathOf([two], [record("ghost", undefined), record("two-b", "ghost-pack")]);
  assert.equal(paths[0].seen, 0);
  assert.equal(overallOf(paths).total, 2);
});

test("总进度按屏数累加，不按包数平均", () => {
  assert.deepEqual(overallOf(pathOf([two, one], [record("two-a", "two")])), { seen: 1, total: 3 });
});

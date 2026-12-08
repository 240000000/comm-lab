import assert from "node:assert/strict";
import test from "node:test";
import { counterexamples, redLines } from "../src/content/counterexamples.ts";
import { SEMESTER_WEEKS, weekLabel } from "../src/content/semester.ts";
import type { CoursePack, PackPoint } from "../src/content/schema.ts";

const point = (over: Partial<PackPoint> = {}): PackPoint => ({
  id: "sig-a",
  no: 1,
  title: "一屏",
  question: "这一屏问什么？",
  params: [{ key: "k", label: "参数", min: 0, max: 10, step: 1, default: 1 }],
  figure: { xLabel: "x", yLabel: "y", from: "0", to: "1", curves: [{ label: "a", expr: "x" }] },
  readouts: [{ label: "读数一", expr: "k * x" }],
  conclusion: "结论。",
  fail: { params: { k: 10 }, when: "k >= 10", note: "拖到上限时这一屏失效。" },
  ...over,
});

const pack = (points: PackPoint[], id = "comm"): CoursePack => ({
  schema: 1,
  id,
  title: "包",
  course: "通信原理",
  points,
});

test("读数引用了反例参数，才算会红的行", () => {
  assert.deepEqual(redLines(point()), ["读数一"]);
  assert.deepEqual(
    redLines(
      point({
        readouts: [
          { label: "无关", expr: "x" },
          { label: "沾参数", expr: "x + k" },
        ],
      }),
    ),
    ["沾参数"],
  );
});

test("参数只推曲线时，如实写曲线变化，不假装有红行", () => {
  assert.deepEqual(
    redLines(point({ readouts: [{ label: "读数一", expr: "x" }] })),
    ["曲线（读数不变）"],
  );
  assert.deepEqual(redLines(point({ readouts: [] })), []);
});

test("只收带反例的屏，按屏序号排，字段原样带出", () => {
  const rows = counterexamples([
    pack([
      point({ id: "sig-b", no: 3, title: "后一屏" }),
      point({ id: "sig-a", no: 1, title: "前一屏" }),
      point({ id: "sig-c", no: 2, fail: undefined }),
    ]),
  ]);
  assert.deepEqual(
    rows.map((row) => [row.point, row.no]),
    [
      ["sig-a", 1],
      ["sig-b", 3],
    ],
  );
  assert.equal(rows[0].premise, "k >= 10");
  assert.equal(rows[0].note, "拖到上限时这一屏失效。");
  assert.deepEqual(rows[0].red, ["读数一"]);
});

test("进过 16 周表的屏带周次与课后交什么", () => {
  const week = SEMESTER_WEEKS[0];
  const screen = week.screens[0];
  const rows = counterexamples([
    pack([point({ id: screen.id, no: 1 })], screen.pack),
  ]);
  assert.equal(rows[0].week, weekLabel(week));
  assert.equal(rows[0].homework, week.homework);
});

test("没给包就返回空表", () => {
  assert.deepEqual(counterexamples([]), []);
});

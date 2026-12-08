import assert from "node:assert/strict";
import test from "node:test";
import {
  SEMESTER_MILESTONES,
  SEMESTER_WEEKS,
  screensOf,
  weekLabel,
  weeksCover,
} from "../src/content/semester.ts";

test("16 周首尾相接，没有跳周也没有重叠", () => {
  assert.equal(SEMESTER_WEEKS[0]?.from, 1);
  let cursor = 1;
  for (const week of SEMESTER_WEEKS) {
    assert.equal(week.from, cursor, `第 ${cursor} 周应该接在这里`);
    assert.ok(week.to >= week.from);
    cursor = week.to + 1;
  }
  assert.equal(cursor, 17);
  assert.equal(weeksCover(1, 16), true);
  assert.equal(weeksCover(2, 16), false);
});

test("周标签只写一周时不加破折号", () => {
  assert.equal(weekLabel({ from: 6, to: 6, topic: "", screens: [], homework: "", ask: "" }), "第 6 周");
  assert.equal(weekLabel({ from: 8, to: 9, topic: "", screens: [], homework: "", ask: "" }), "第 8—9 周");
});

test("屏幕按出现顺序去重，主线至少 15 屏", () => {
  const screens = screensOf(SEMESTER_WEEKS);
  const keys = screens.map((screen) => `${screen.pack}/${screen.id}`);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(screens.length >= 15);
  assert.ok(keys.includes("comm/comm-shannon"));
  assert.ok(keys.includes("comm/8-cp"));
  for (const screen of screens) {
    assert.ok(screen.pack.length > 0 && screen.id.length > 0);
  }
});

test("三条里程碑落在学期内且周次递增", () => {
  assert.equal(SEMESTER_MILESTONES.length, 3);
  let last = 0;
  for (const milestone of SEMESTER_MILESTONES) {
    assert.ok(milestone.week > last && milestone.week <= 16);
    assert.ok(milestone.text.length > 8);
    last = milestone.week;
  }
});

test("每周一句课上先问：都以问号收尾、互不重复、够具体", () => {
  const asks = SEMESTER_WEEKS.map((week) => week.ask);
  assert.equal(new Set(asks).size, asks.length);
  for (const ask of asks) {
    assert.ok(ask.length >= 12, `问题太短：${ask}`);
    assert.ok(ask.endsWith("？"), `问题没收尾：${ask}`);
  }
});

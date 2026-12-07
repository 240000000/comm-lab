import assert from "node:assert/strict";
import { test } from "node:test";

import { originFrom, originLabel } from "../src/content/origin.ts";

test("出处：书和章都有才拼出书名号与章名", () => {
  assert.deepEqual(originFrom("信号与系统", "第 1 章 信号"), { book: "信号与系统", chapter: "第 1 章 信号" });
});

test("出处：空字段丢掉，全空就没有出处", () => {
  assert.equal(originFrom(), undefined);
  assert.equal(originFrom("", "  "), undefined);
  assert.deepEqual(originFrom("  ", "第 2 章", "", " 12 "), { chapter: "第 2 章", page: "12" });
});

test("出处显示：没出处不出那行", () => {
  assert.equal(originLabel(undefined), "");
  assert.equal(originLabel(null), "");
  assert.equal(originLabel({}), "");
});

test("出处显示：书在书名号里，节与页跟着排", () => {
  assert.equal(
    originLabel({ book: "信号与系统", chapter: "第 1 章", section: "1.2", page: "12" }),
    "《信号与系统》 · 第 1 章 · 1.2 · 第 12 页",
  );
});

test("出处显示：书自带书名号时不重复加", () => {
  assert.equal(originLabel({ book: "《信号与系统》" }), "《信号与系统》");
  assert.equal(originLabel({ book: " 《信号与系统》 " }), "《信号与系统》");
});

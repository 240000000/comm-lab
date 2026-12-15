// 挑战题：读数拆值、判分与抽题——题目完全来自内容包的 answer 读数。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { CoursePack } from "../src/content/schema.ts";
import {
  challengeQuestions,
  judgeChallenge,
  splitReadoutValue,
  type ChallengeQuestion,
} from "../src/course/challenge.ts";

const readJson = (rel: string): unknown =>
  JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8"));

test("splitReadoutValue 拆出数字与单位", () => {
  assert.deepEqual(splitReadoutValue("1.125 W"), { value: 1.125, unit: "W" });
  assert.deepEqual(splitReadoutValue("50.0 μs"), { value: 50, unit: "μs" });
  assert.deepEqual(splitReadoutValue("2.5e-4 s"), { value: 2.5e-4, unit: "s" });
  assert.deepEqual(splitReadoutValue("-3"), { value: -3, unit: "" });
  assert.equal(splitReadoutValue("差不多"), null);
  assert.equal(splitReadoutValue("≈ 1 W"), null);
});

test("judgeChallenge：空、逗号、容差与对错", () => {
  const question: ChallengeQuestion = {
    pointId: "x",
    title: "t",
    question: "q",
    label: "读数",
    valueText: "100 W",
    unit: "W",
    value: 100,
    tolerance: 2,
    conclusion: "c",
  };
  assert.equal(judgeChallenge(question, "   "), "empty");
  assert.equal(judgeChallenge(question, "100"), "right");
  assert.equal(judgeChallenge(question, "102"), "right");
  assert.equal(judgeChallenge(question, "102.01"), "wrong");
  assert.equal(judgeChallenge(question, "abc"), "wrong");
  assert.equal(judgeChallenge({ ...question, value: 1000 }, "1,000"), "right");
});

test("七个内容包都能抽到 5 道不重复的挑战题，且值来自 answer 读数", () => {
  const index = readJson("../public/content/index.json") as {
    packs: Array<{ id: string; path: string }>;
  };
  for (const meta of index.packs) {
    const pack = readJson(`../public/content/${meta.path}`) as CoursePack;
    const questions = challengeQuestions(pack, 5, null);
    assert.equal(questions.length, 5, `${meta.id} 抽不到 5 题`);
    assert.equal(new Set(questions.map((q) => q.pointId)).size, 5, `${meta.id} 题号重复`);
    for (const one of questions) {
      assert.ok(pack.points.some((point) => point.id === one.pointId));
      assert.ok(one.valueText.length > 0);
      assert.equal(splitReadoutValue(one.valueText)?.value, one.value);
      assert.equal(one.tolerance, Math.max(Math.abs(one.value) * 0.02, 1e-9));
      assert.equal(judgeChallenge(one, String(one.value)), "right", `${one.pointId} 照抄读数应该判对`);
    }
  }
});

test("同一随机序列给同一组题，count 为 0 返回空", () => {
  const pack = readJson("../public/content/signals/course.json") as CoursePack;
  const seed = () => 0.37;
  const a = challengeQuestions(pack, 5, seed).map((q) => q.pointId);
  const b = challengeQuestions(pack, 5, seed).map((q) => q.pointId);
  assert.deepEqual(a, b);
  assert.deepEqual(challengeQuestions(pack, 0, seed), []);
  assert.ok(a.every((id) => typeof id === "string" && id.length > 0));
});

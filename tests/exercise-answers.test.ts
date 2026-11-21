import assert from "node:assert/strict";
import { test } from "node:test";
import { computeKnowledgePoint } from "../src/core/course.ts";
import { EXERCISE_CARDS } from "../src/course/exerciseCards.ts";

test("16 个题型各挑一道真题：题干数字拨进滑块，读数就是答案", () => {
  assert.equal(EXERCISE_CARDS.length, 16);
  const problems: string[] = [];
  for (const card of EXERCISE_CARDS) {
    const view = computeKnowledgePoint(card.model, card.params);
    const values = view.readouts.map((item) => item.value);
    if (view.failed) problems.push(`${card.exercise}（${card.model}）默认档就红了`);
    for (const answer of card.answers) {
      if (!values.includes(answer)) {
        problems.push(`${card.exercise} 期望 ${answer}，实际读数 [${values.join(" | ")}]`);
      }
    }
  }
  assert.deepEqual(problems, [], problems.join("\n"));
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EXERCISE_CARDS } from "../src/course/exerciseCards.ts";

const doc = readFileSync("docs/criteria/R208-验收答案卡.md", "utf8");

test("验收答案卡文档与代码里的卡片一一对上", () => {
  const rows = doc.split("\n").filter((line) => line.startsWith("| ") && /^\|\s*\d+-\d+\s*\|/.test(line));
  const exercises = rows.map((line) => line.split("|")[1].trim());
  const missing = EXERCISE_CARDS.map((card) => card.exercise).filter((id) => !exercises.includes(id));
  const extra = exercises.filter((id) => !EXERCISE_CARDS.some((card) => card.exercise === id));
  assert.deepEqual(missing, [], `文档少了这些题：${missing.join("、")}`);
  assert.deepEqual(extra, [], `文档多了这些题：${extra.join("、")}`);
  assert.equal(rows.length, EXERCISE_CARDS.length);
  assert.match(doc, new RegExp(`合计 ${EXERCISE_CARDS.length} 道`));
});

test("答案卡里的每个模块都真的算得出答案（默认档不红）", () => {
  const models = new Set(EXERCISE_CARDS.map((card) => card.model));
  assert.equal(models.size, 16, "16 个题型必须各有一道真题");
  for (const card of EXERCISE_CARDS) {
    assert.ok(card.answers.length >= 1, `${card.exercise} 没有抄得到的答案`);
    assert.ok(card.note.length > 0, `${card.exercise} 没写手算算式`);
  }
});

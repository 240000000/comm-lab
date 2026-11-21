import { writeFileSync } from "node:fs";
import { EXERCISE_CARDS } from "../src/course/exerciseCards.ts";

const rows = EXERCISE_CARDS.map(
  (card) => `| ${card.exercise} | \`${card.model}\` | ${card.note} | ${card.answers.join(" / ")} |`,
);
const doc = [
  "# R208 验收答案卡：一道真题对一张屏",
  "",
  "每个题型挑一道真习题，把题干给的数量原样拨进滑块，屏幕上读出来的数就是这道题的答案。",
  "此表由 `src/course/exerciseCards.ts` 生成（`npx tsx scripts/gen-answer-card.ts` 或 `node --experimental-strip-types scripts/gen-answer-card.ts`），",
  "`tests/exercise-answers.test.ts` 逐条复算同一个 `computeKnowledgePoint`，表与断言漂了会红。",
  "",
  "| 真题 | 题型模块 | 题干算式（手算） | 屏幕上的答案 |",
  "| --- | --- | --- | --- |",
  ...rows,
  "",
  `合计 ${EXERCISE_CARDS.length} 道，覆盖 ${new Set(EXERCISE_CARDS.map((card) => card.model)).size} 个题型模块。`,
  "",
].join("\n");
writeFileSync("docs/criteria/R208-验收答案卡.md", doc);
console.log("wrote docs/criteria/R208-验收答案卡.md", EXERCISE_CARDS.length, "rows");

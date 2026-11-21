import { writeFileSync } from "node:fs";
import { KNOWLEDGE_POINTS, pointParams } from "../src/course/knowledge.ts";
import { computeKnowledgePoint } from "../src/core/course.ts";
import { QUESTION_TYPES } from "../src/course/questionTypes.ts";

type Row = {
  type: string;
  chapter: number;
  anchors: number;
  points: string[];
  answers: number;
  sample: string;
};

const rows: Row[] = QUESTION_TYPES.map((qt) => {
  const points = KNOWLEDGE_POINTS.filter((p) => p.model === qt.model && p.status === "ready");
  const views = points.map((p) => computeKnowledgePoint(qt.model, pointParams(p.no, p)));
  const answers = Math.min(...views.map((v) => v.readouts.filter((r) => r.answer).length));
  const first = views[0];
  const sample = first
    ? first.readouts
        .filter((r) => r.answer)
        .map((r) => `${r.label} = ${r.value}`)
        .join("；")
    : "—";
  return {
    type: qt.id,
    chapter: qt.chapter,
    anchors: qt.anchors.length,
    points: points.map((p) => p.id),
    answers,
    sample,
  };
});

const totalAnswers = rows.reduce((sum, row) => sum + row.answers, 0);
const body = [
  "# R218 · 答案对齐表",
  "",
  "每个题型模块一行：题型号、章、真题锚点数、落地知识点、`answer: true` 的读数条数（取该题型下最少的那条知识点），以及默认档下能直接抄进作业的答案。",
  "",
  "答案读数少的模块，说明题目问了、屏幕上却没有一行被标成答案——学生只能自己从别的读数里推。",
  "",
  "| 题型号 | 章 | 真题锚点 | 知识点 | 答案读数 | 默认档答案 |",
  "| --- | --- | --- | --- | --- | --- |",
  ...rows.map(
    (row) =>
      `| \`${row.type}\` | ${row.chapter} | ${row.anchors} | ${row.points.map((id) => `\`${id}\``).join("、")} | ${row.answers} | ${row.sample} |`,
  ),
  "",
  `合计 ${rows.length} 个题型、${totalAnswers} 条答案读数；每个题型至少 1 条，最少的是 ${Math.min(...rows.map((r) => r.answers))} 条。`,
  "",
];

writeFileSync("docs/criteria/R218-答案对齐表.md", body.join("\r\n"));
console.log(`rows ${rows.length} totalAnswers ${totalAnswers} min ${Math.min(...rows.map((r) => r.answers))}`);

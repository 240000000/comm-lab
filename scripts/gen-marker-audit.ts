/**
 * 生成 docs/criteria/R221-答案标注表.md：哪些题型在图上用竖线标出了「答案在哪」。
 * 只认 CourseView.markerX（CourseChart.tsx:326 画竖向虚线 + 图内标签）。
 */
import { writeFileSync } from "node:fs";
import { KNOWLEDGE_POINTS, pointParams } from "../src/course/knowledge.ts";
import { QUESTION_TYPES } from "../src/course/questionTypes.ts";
import { computeKnowledgePoint } from "../src/core/course.ts";

const rows = QUESTION_TYPES.map((t) => {
  const point = KNOWLEDGE_POINTS.find((p) => p.model === t.model && p.status === "ready");
  if (!point) throw new Error(`题型 ${t.id} 没有 ready 知识点`);
  const view = computeKnowledgePoint(t.model, pointParams(point.no, point));
  const has = view.markerX !== undefined && Number.isFinite(view.markerX);
  return {
    type: t.id,
    point: point.id,
    mark: has ? `${Number(view.markerX).toFixed(2)}` : "—",
    label: has ? (view.markerLabel ?? "") : "—",
  };
});

const WHY: Record<string, string> = {
  "random-process": "横轴是频率，答案（噪声功率）是整条谱线的面积，没有单一横坐标可指",
  "analog-mod": "条形图横轴按频率排谱线，答案是各谱线功率之和，不在某一根柱上",
  "linecode-waveform": "横轴是码元序号，答案（最长连零）是一段区间，不是一个点",
  "power-link": "条形图只有链路四项，余量不在横轴上（在读数里）",
  "code-distance": "图没有数值横轴（xLabel 为空），纠错位数无落点",
  "pn-sequence": "横轴是位移 k，答案（周期/是否本原）是整条自相关的性质，不在某个 k 上",
  "phase-map": "条形图四根柱就是四个符号的相位，答案是一整串，没有单一横坐标可指",
};

const total = rows.length;
const unmarked = rows.filter((r) => r.mark === "—");
for (const r of unmarked) {
  if (!WHY[r.type]) throw new Error(`题型 ${r.type} 没有标注，也没写为什么标不了`);
}
const marked = total - unmarked.length;
const lines = [
  "# R221 · 答案标注表（图上有没有「答案在这」）",
  "",
  "口径：`CourseView.markerX` 由 `src/labs/CourseChart.tsx:326` 画成竖向虚线并在图内写 `markerLabel`；",
  "没有横轴落点的题型（条形图按方案、波形按码元）不强行标，`—` 表示本轮未标。",
  "",
  "| 题型 | 知识点 | markerX | 图上标签 |",
  "| --- | --- | --- | --- |",
  ...rows.map((r) => `| \`${r.type}\` | \`${r.point}\` | ${r.mark} | ${r.label} |`),
  "",
  `合计 ${total} 个题型，${marked} 个在图上标了答案位置，${total - marked} 个未标。`,
  "",
  "## 未标的为什么标不了",
  "",
  "这些题型的图不是「某个横坐标上就是答案」，硬加一条竖线会骗人：",
  "",
  "| 题型 | 为什么标不了 |",
  "| --- | --- |",
  ...unmarked.map((r) => `| \`${r.type}\` | ${WHY[r.type]} |`),
  "",
];
writeFileSync(new URL("../docs/criteria/R221-答案标注表.md", import.meta.url), lines.join("\n"), "utf8");
console.log(JSON.stringify({ rows: total, marked }));

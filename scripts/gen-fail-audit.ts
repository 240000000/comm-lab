/**
 * 生成 docs/criteria/R219-反例真页表.md。
 *
 * 一道题「能不能点红」靠两件事：默认档不判红、点了「让它失效」判红。
 * 这里按 CoursePage 的 onFail 同一个口径（章默认值打底 + failParams）复算，再把
 * 页面上会出现的结论首句写进表里，供人工对照。
 */
import { writeFileSync } from "node:fs";
import { chapterByNo, computeKnowledgePoint } from "../src/core/course.ts";
import {
  KNOWLEDGE_POINTS,
  pointParams,
  type KnowledgePoint,
} from "../src/course/knowledge.ts";
import { QUESTION_TYPES } from "../src/course/questionTypes.ts";

type Row = {
  type: string;
  chapter: number;
  point: KnowledgePoint;
  defaultRed: boolean;
  failRed: boolean;
  warnCount: number;
  failConclusion: string;
};

/** 页面点「让它失效」时用的参数：章默认值打底，再盖 failParams。 */
function failPreset(point: KnowledgePoint): Record<string, number> {
  const chapter = chapterByNo(point.no);
  return chapter ? { ...chapter.defaults, ...point.failParams } : { ...point.failParams };
}

const rows: Row[] = [];
for (const type of QUESTION_TYPES) {
  const points = KNOWLEDGE_POINTS.filter(
    (item) => item.model === type.model && item.status === "ready",
  );
  if (points.length === 0) throw new Error(`${type.id} 没有 ready 知识点`);
  let picked: Row | null = null;
  for (const point of points) {
    const base = computeKnowledgePoint(type.model as never, pointParams(point.no, point));
    const preset = computeKnowledgePoint(type.model as never, failPreset(point));
    const row: Row = {
      type: type.id,
      chapter: point.no,
      point,
      defaultRed: base.failed,
      failRed: preset.failed,
      warnCount: preset.readouts.filter((readout) => readout.warn).length,
      failConclusion: preset.conclusion,
    };
    // 优先挑「默认不红、点失效就红」的那条；都满足就取第一条。
    if (!row.defaultRed && row.failRed) {
      picked = row;
      break;
    }
    picked ??= row;
  }
  if (!picked) throw new Error(`${type.id} 没有可用的知识点`);
  rows.push(picked);
}

const broken = rows.filter((row) => row.defaultRed || !row.failRed);
if (broken.length > 0) {
  throw new Error(
    `这些题型点不红：${broken.map((row) => `${row.type}(${row.point.id})`).join("、")}`,
  );
}

const lines: string[] = [];
lines.push("# R219 反例真页表");
lines.push("");
lines.push(
  "每个题型挑一条 ready 知识点，按 `CoursePage` 的 onFail 口径（章默认值打底 + `failParams`）复算：默认档不判红、点「让它失效」判红。",
);
lines.push("");
lines.push("| 题型号 | 知识点 | 默认档 | 点「让它失效」后 | 判红读数 | 页面结论（首句） |");
lines.push("| --- | --- | --- | --- | --- | --- |");
for (const row of rows) {
  const conclusion = row.failConclusion.replace(/\|/g, "\\|").replace(/\s+/g, " ").slice(0, 46);
  lines.push(
    `| \`${row.type}\` | \`${row.point.id}\` | ${row.defaultRed ? "判红" : "不判红"} | ${row.failRed ? "判红" : "不判红"} | ${row.warnCount} 条 | ${conclusion} |`,
  );
}
lines.push("");
lines.push(
  `合计 ${rows.length} 个题型，${rows.filter((row) => !row.defaultRed && row.failRed).length}/${rows.length} 在默认档不判红、点「让它失效」后判红。`,
);
lines.push("");
writeFileSync("docs/criteria/R219-反例真页表.md", lines.join("\r\n"));
console.log(
  JSON.stringify(
    {
      rows: rows.length,
      pass: rows.filter((row) => !row.defaultRed && row.failRed).length,
      totalWarn: rows.reduce((sum, row) => sum + row.warnCount, 0),
    },
    null,
    0,
  ),
);

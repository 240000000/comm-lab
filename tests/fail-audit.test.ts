import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chapterByNo, computeKnowledgePoint } from "../src/core/course.ts";
import {
  KNOWLEDGE_POINTS,
  pointParams,
  type KnowledgePoint,
} from "../src/course/knowledge.ts";
import { QUESTION_TYPES } from "../src/course/questionTypes.ts";

/** 页面点「让它失效」时用的参数：章默认值打底，再盖 failParams。 */
function failPreset(point: KnowledgePoint): Record<string, number> {
  const chapter = chapterByNo(point.no);
  return chapter ? { ...chapter.defaults, ...point.failParams } : { ...point.failParams };
}

const DOC = "docs/criteria/R219-反例真页表.md";

test("18 个题型：默认档不判红、点「让它失效」判红", () => {
  const broken: string[] = [];
  for (const type of QUESTION_TYPES) {
    const points = KNOWLEDGE_POINTS.filter(
      (item) => item.model === type.model && item.status === "ready",
    );
    const ok = points.some((point) => {
      const base = computeKnowledgePoint(type.model as never, pointParams(point.no, point));
      const preset = computeKnowledgePoint(type.model as never, failPreset(point));
      return !base.failed && preset.failed;
    });
    if (!ok) broken.push(type.id);
  }
  assert.deepEqual(broken, [], `这些题型点不红：${broken.join("、")}`);
});

test("R219 表与代码逐行对得上", () => {
  const text = readFileSync(DOC, "utf8");
  const rows = [...text.matchAll(/^\| `([a-z-]+)` \| `([a-z0-9-]+)` \| (不?判红) \| (不?判红) \| (\d+) 条 \| (.+?) \|\r?$/gm)].map(
    (hit) => ({
      type: hit[1],
      point: hit[2],
      defaultRed: hit[3] === "判红",
      failRed: hit[4] === "判红",
      warnCount: Number(hit[5]),
      conclusion: hit[6],
    }),
  );
  assert.equal(rows.length, QUESTION_TYPES.length, "表里的行数与题型数不一致");
  assert.deepEqual(
    rows.map((row) => row.type),
    QUESTION_TYPES.map((type) => type.id),
    "表的题型顺序与登记表不一致",
  );
  for (const row of rows) {
    const point = KNOWLEDGE_POINTS.find((item) => item.id === row.point);
    assert.ok(point, `${row.type} 指向的知识点 ${row.point} 不存在`);
    const type = QUESTION_TYPES.find((item) => item.id === row.type);
    assert.equal(point.model, type?.model, `${row.point} 的 model 与 ${row.type} 不一致`);
    const base = computeKnowledgePoint(point.model as never, pointParams(point.no, point));
    const preset = computeKnowledgePoint(point.model as never, failPreset(point));
    assert.equal(row.defaultRed, base.failed, `${row.type} 默认档判红状态对不上`);
    assert.equal(row.failRed, preset.failed, `${row.type} 失效档判红状态对不上`);
    assert.equal(
      row.warnCount,
      preset.readouts.filter((readout) => readout.warn).length,
      `${row.type} 判红读数条数对不上`,
    );
    assert.ok(row.conclusion.length >= 10, `${row.type} 的结论太短`);
  }
  assert.ok(
    text.includes(`合计 ${rows.length} 个题型，${rows.length}/${rows.length} 在默认档不判红、点「让它失效」后判红`),
    "表的合计句与行数不一致",
  );
  assert.equal(rows.filter((row) => !row.defaultRed && row.failRed).length, rows.length);
});

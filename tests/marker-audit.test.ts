import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { KNOWLEDGE_POINTS, pointParams } from "../src/course/knowledge.ts";
import { QUESTION_TYPES } from "../src/course/questionTypes.ts";
import { computeKnowledgePoint } from "../src/core/course.ts";

const doc = readFileSync(new URL("../docs/criteria/R221-答案标注表.md", import.meta.url), "utf8");

type Row = { type: string; point: string; mark: string; label: string };

function docRows(): Row[] {
  const rows: Row[] = [];
  const re = /^\| `([a-z-]+)` \| `([a-z0-9-]+)` \| ([^|]+?) \| ([^|]+?) \|\r?$/gm;
  for (const m of doc.matchAll(re)) {
    rows.push({ type: m[1], point: m[2], mark: m[3].trim(), label: m[4].trim() });
  }
  return rows;
}

function codeRows(): Row[] {
  return QUESTION_TYPES.map((t) => {
    const point = KNOWLEDGE_POINTS.find((p) => p.model === t.model && p.status === "ready");
    assert.ok(point, `题型 ${t.id} 没有 ready 知识点`);
    const view = computeKnowledgePoint(t.model, pointParams(point.no, point));
    const has = view.markerX !== undefined && Number.isFinite(view.markerX);
    return {
      type: t.id,
      point: point.id,
      mark: has ? Number(view.markerX).toFixed(2) : "—",
      label: has ? (view.markerLabel ?? "") : "—",
    };
  });
}

test("答案标注表与代码一致：每个题型一行，markerX / 标签逐项对得上", () => {
  const want = codeRows();
  const got = docRows();
  assert.deepEqual(
    got.map((r) => r.type),
    want.map((r) => r.type),
    "文档行序必须与 QUESTION_TYPES 一致",
  );
  for (const [i, w] of want.entries()) {
    assert.equal(got[i].point, w.point, `${w.type} 的知识点对不上`);
    assert.equal(got[i].mark, w.mark, `${w.type} 的 markerX 对不上（文档 ${got[i].mark}，代码 ${w.mark}）`);
    assert.equal(got[i].label, w.label, `${w.type} 的图上标签对不上`);
  }
  const marked = want.filter((r) => r.mark !== "—").length;
  assert.ok(marked >= 9, `标了答案位置的题型太少：${marked}`);
  assert.match(doc, new RegExp(`合计 ${want.length} 个题型，${marked} 个在图上标了答案位置`));
});

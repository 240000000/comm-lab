import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { KNOWLEDGE_POINTS, pointParams } from "../src/course/knowledge.ts";
import { computeKnowledgePoint } from "../src/core/course.ts";
import { QUESTION_TYPES } from "../src/course/questionTypes.ts";

function text(): string {
  return readFileSync("docs/criteria/R218-答案对齐表.md", "utf8");
}

test("每个题型至少有一个 ready 知识点，且每个知识点的视图至少有一行 answer: true", () => {
  const bad: string[] = [];
  for (const qt of QUESTION_TYPES) {
    const points = KNOWLEDGE_POINTS.filter((p) => p.model === qt.model && p.status === "ready");
    if (points.length === 0) {
      bad.push(`${qt.id}：没有 ready 知识点`);
      continue;
    }
    for (const point of points) {
      const view = computeKnowledgePoint(qt.model, pointParams(point.no, point));
      const answers = view.readouts.filter((readout) => readout.answer);
      if (answers.length === 0) bad.push(`${point.id}（${qt.id}）：readouts 里没有一条被标成答案`);
    }
  }
  assert.deepEqual(bad, [], `答案读数缺失：\n${bad.join("\n")}`);
});

test("答案对齐表的每一行都能和代码对上", () => {
  const doc = text();
  const listed = [...doc.matchAll(/^\| `([a-z-]+)` \| (\d+) \| (\d+) \| (.+?) \| (\d+) \| (.+?) \|\r?$/gm)].map(
    (m) => ({
      type: m[1],
      chapter: Number(m[2]),
      anchors: Number(m[3]),
      points: [...m[4].matchAll(/`([0-9]+-[a-z]+)`/g)].map((x) => x[1]),
      answers: Number(m[5]),
      sample: m[6].trim(),
    }),
  );

  const expected = QUESTION_TYPES.map((qt) => {
    const points = KNOWLEDGE_POINTS.filter((p) => p.model === qt.model && p.status === "ready");
    const views = points.map((p) => computeKnowledgePoint(qt.model, pointParams(p.no, p)));
    return {
      type: qt.id,
      chapter: qt.chapter,
      anchors: qt.anchors.length,
      points: points.map((p) => p.id),
      answers: Math.min(...views.map((v) => v.readouts.filter((r) => r.answer).length)),
      sample: views[0].readouts
        .filter((r) => r.answer)
        .map((r) => `${r.label} = ${r.value}`)
        .join("；"),
    };
  });

  assert.deepEqual(
    listed.map((row) => row.type),
    expected.map((row) => row.type),
    "表里的题型号与登记表不一致",
  );
  assert.equal(listed.length, QUESTION_TYPES.length, "表行数与题型数不一致");

  for (let i = 0; i < listed.length; i += 1) {
    const got = listed[i];
    const want = expected[i];
    assert.equal(got.chapter, want.chapter, `${got.type} 的章号不一致`);
    assert.equal(got.anchors, want.anchors, `${got.type} 的锚点数不一致`);
    assert.deepEqual(got.points, want.points, `${got.type} 的知识点列表不一致`);
    assert.equal(got.answers, want.answers, `${got.type} 的答案读数条数不一致`);
    assert.equal(got.sample, want.sample, `${got.type} 的默认档答案不一致`);
  }

  const total = expected.reduce((sum, row) => sum + row.answers, 0);
  assert.ok(doc.includes(`合计 ${expected.length} 个题型、${total} 条答案读数`), "合计句与代码算出来的不一致");
});

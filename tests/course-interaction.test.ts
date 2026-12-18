import test from "node:test";
import assert from "node:assert/strict";
import { COURSE_CHAPTERS, computeKnowledgePoint } from "../src/core/course.ts";
import { KNOWLEDGE_POINTS } from "../src/course/knowledge.ts";
import { courseInteractionOf, snapCourseParam } from "../src/course/courseInteractions.ts";

test("主课程：13 章与 136 个知识点都有交互规格", () => {
  let total = 0;
  const kinds = new Set<string>();
  const hints = new Set<string>();
  for (const chapter of COURSE_CHAPTERS) {
    const chapterView = chapter.compute ? chapter.compute({ ...chapter.defaults }) : null;
    const chapterSpec = courseInteractionOf(chapter, null, chapterView);
    total += 1;
    kinds.add(chapterSpec.kind);
    hints.add(chapterSpec.hint);
    assert.ok(chapterSpec.label.trim().length > 0, `第 ${chapter.no} 章没有交互标签`);
    assert.ok(chapterSpec.hint.trim().length > 0, `第 ${chapter.no} 章没有交互提示`);

    for (const point of KNOWLEDGE_POINTS.filter((one) => one.no === chapter.no)) {
      const pointParams = { ...chapter.defaults, ...point.params };
      const view = point.model
        ? computeKnowledgePoint(point.model, pointParams)
        : chapter.compute
          ? chapter.compute(pointParams)
          : chapterView;
      const spec = courseInteractionOf(chapter, point, view);
      total += 1;
      kinds.add(spec.kind);
      hints.add(spec.hint);
      assert.ok(spec.label.trim().length > 0, `${point.id} 没有交互标签`);
      assert.ok(spec.hint.trim().length > 0, `${point.id} 没有交互提示`);
      if (spec.kind === "compare") {
        assert.equal(spec.compareDefault, true, `${point.id} 的对照档没有默认打开`);
      }
      if (spec.kind === "drag-marker") {
        assert.ok(
          (point.controls ?? chapter.params).some((param) => param.key === spec.param),
          `${point.id} 的拖拽参数不在控件里`,
        );
      }
    }
  }
  assert.equal(total, COURSE_CHAPTERS.length + KNOWLEDGE_POINTS.length);
  assert.equal(KNOWLEDGE_POINTS.length, 136);
  assert.ok(kinds.size >= 3, `主课程交互类型只有 ${[...kinds].join("、")}`);
  assert.ok(hints.size >= total - 5, `交互提示重复太多：${total} 个点只有 ${hints.size} 条`);
});

test("主课程扫参吸附到档位，且不越过上下限", () => {
  const param = { min: 0, max: 2, step: 0.25 };
  assert.equal(snapCourseParam(param, 0.37), 0.25);
  assert.equal(snapCourseParam(param, -3), 0);
  assert.equal(snapCourseParam(param, 9), 2);
});

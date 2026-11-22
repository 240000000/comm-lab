import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { KNOWLEDGE_POINTS } from "../src/course/knowledge.ts";
import { KNOWLEDGE_CONTROLS } from "../src/core/course.ts";
import { QUESTION_TYPES, QUESTION_TYPE_COUNT, questionTypeOf } from "../src/course/questionTypes.ts";

test("题型模块登记表：19 个题型，id 与 model 都不重复", () => {
  assert.equal(QUESTION_TYPE_COUNT, 19);
  const ids = QUESTION_TYPES.map((item) => item.id);
  const models = QUESTION_TYPES.map((item) => item.model);
  assert.equal(new Set(ids).size, QUESTION_TYPES.length, "题型 id 重复");
  assert.equal(new Set(models).size, QUESTION_TYPES.length, "model 重复");
});

test("每个题型都能在知识点层落地：有滑块、有 ready 知识点", () => {
  for (const type of QUESTION_TYPES) {
    const controls = KNOWLEDGE_CONTROLS[type.model];
    assert.ok(controls, `题型号 ${type.id} 在 KNOWLEDGE_CONTROLS 里没有滑块`);
    assert.ok(controls.length >= 2, `题型号 ${type.id} 只有 ${controls.length} 个滑块，不够算一道题`);
    const points = KNOWLEDGE_POINTS.filter((p) => p.status === "ready" && p.model === type.model);
    assert.ok(points.length >= 1, `题型号 ${type.id} 在知识点里没有 ready 条目`);
    assert.ok(questionTypeOf(type.model) === type);
  }
});

test("每个从习题里长出来的模块都能指回真题，孤儿模块要被标出来", () => {
  for (const type of QUESTION_TYPES) {
    if (type.orphan) {
      assert.equal(type.anchors.length, 0, `孤儿题型 ${type.id} 不该有锚点`);
      // 零锚点必须给出理由：不然「故意留着」和「登记时写漏了」长得一模一样。
      assert.ok(type.reason, `孤儿题型 ${type.id} 没写 reason：说不清为什么没有锚点`);
      assert.ok((type.reason ?? "").length >= 30, `孤儿题型 ${type.id} 的 reason 太短，等于没解释`);
      assert.match(type.reason ?? "", /\d+-\d+/, `孤儿题型 ${type.id} 的 reason 里没点出要补哪一类题（形如 10-x）`);
      continue;
    }
    assert.equal(type.reason, undefined, `非孤儿题型 ${type.id} 不该写 reason`);
    assert.ok(type.anchors.length >= 1, `题型 ${type.id} 没有题目锚点`);
    for (const anchor of type.anchors) {
      assert.match(anchor, /^\d+-\d+$/, `题号格式不对：${anchor}`);
    }
  }
});

test("锚点必须是 R185 表里真有的题目", () => {
  const text = readFileSync(new URL("../docs/criteria/R185-习题覆盖.md", import.meta.url), "utf8");
  const exercises = new Set<string>();
  for (const line of text.split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").map((cell) => cell.trim());
    if (!/^\d+-\d+$/.test(cells[2] ?? "")) continue;
    exercises.add(cells[2]);
  }
  assert.ok(exercises.size >= 200, `R185 只解析出 ${exercises.size} 道题`);
  const missing: string[] = [];
  for (const type of QUESTION_TYPES) {
    for (const anchor of type.anchors) {
      if (!exercises.has(anchor)) missing.push(`${type.id} → ${anchor}`);
    }
  }
  assert.deepEqual(missing, [], `这些锚点在 R185 里找不到：${missing.join("、")}`);
});

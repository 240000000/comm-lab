import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { QUESTION_TYPES } from "../src/course/questionTypes.ts";
import { KNOWLEDGE_POINTS } from "../src/course/knowledge.ts";

const DOC = "docs/criteria/R220-真页冒烟.md";

function rows(): { type: string; kp: string; before: number; after: number; back: number; verdict: string }[] {
  const text = readFileSync(DOC, "utf8");
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const parsed = [];
  for (const line of lines) {
    const m = /^\| ([a-z-]+) +\| ([a-z0-9-]+) +\| (\d+) → (\d+) \| (\d+) \| (通过|失败) \|$/.exec(line);
    if (m) parsed.push({ type: m[1]!, kp: m[2]!, before: Number(m[3]), after: Number(m[4]), back: Number(m[5]), verdict: m[6]! });
  }
  return parsed;
}

test("真页冒烟表：18 个题型一行不少，顺序与登记表一致", () => {
  const parsed = rows();
  assert.deepEqual(parsed.map((r) => r.type), QUESTION_TYPES.map((t) => t.id));
});

test("真页冒烟表：每行的知识点对得上模型，读数确实从 0 变红再归零", () => {
  const byId = new Map(KNOWLEDGE_POINTS.map((p) => [p.id, p]));
  for (const row of rows()) {
    const point = byId.get(row.kp);
    assert.ok(point, `${row.type} 的知识点 ${row.kp} 不在 KNOWLEDGE_POINTS 里`);
    const type = QUESTION_TYPES.find((t) => t.id === row.type)!;
    assert.equal(point.model, type.model, `${row.type} 的 ${row.kp} 模型不匹配`);
    assert.equal(row.before, 0, `${row.type}：默认档应无标红读数`);
    assert.ok(row.after > row.before, `${row.type}：点失效后标红读数应增加`);
    assert.equal(row.back, 0, `${row.type}：点回默认后标红读数应归零`);
    assert.equal(row.verdict, "通过", `${row.type}：冒烟表记的是失败`);
  }
});

test("真页冒烟表：合计句与行数一致", () => {
  const text = readFileSync(DOC, "utf8");
  const total = rows().length;
  const m = /(\d+)\/(\d+) 个题型在真页上/.exec(text);
  assert.ok(m, "缺合计句");
  assert.equal(Number(m[1]), total);
  assert.equal(Number(m[2]), total);
  assert.ok(!text.includes("| 失败 |"), "文档里还有失败行");
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { COURSE_CHAPTERS, KNOWLEDGE_CONTROLS } from "../src/core/course.ts";
import { KNOWLEDGE_POINTS } from "../src/course/knowledge.ts";

const root = new URL("../", import.meta.url);
const source = readFileSync(new URL("src/core/course.ts", root), "utf8");
const lines = source.split(/\r?\n/);

/** 每个 computeXxx 函数体里读到的 params 键。 */
function readKeys(): Map<string, Set<string>> {
  const keys = new Map<string, Set<string>>();
  let current: string | null = null;
  let depth = 0;
  for (const line of lines) {
    const head = /^function (compute[A-Za-z]+)\s*\(/.exec(line);
    if (head) {
      current = head[1];
      depth = 0;
      keys.set(current, new Set());
    }
    if (!current) continue;
    for (const hit of line.matchAll(/params\.([A-Za-z_]\w*)/g)) keys.get(current)!.add(hit[1]);
    depth += (line.match(/\{/g) ?? []).length - (line.match(/\}/g) ?? []).length;
    if (depth <= 0 && line.startsWith("}")) current = null;
  }
  return keys;
}

/** computeKnowledgePoint 里 kind → compute 函数的映射。 */
function kindToFunction(): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of lines) {
    const hit = /^\s+if \(kind === "([a-z-]+)"\) return (compute[A-Za-z]+)\(/.exec(line);
    if (hit) map.set(hit[1], hit[2]);
  }
  return map;
}

const keysOf = readKeys();
const fnOf = kindToFunction();

test("模型层：每个 compute 读到的参数，控件里都得有", () => {
  const gaps: string[] = [];
  for (const [kind, fn] of fnOf) {
    const declared = new Set((KNOWLEDGE_CONTROLS[kind] ?? []).map((param) => param.key));
    for (const key of keysOf.get(fn) ?? []) {
      if (!declared.has(key)) gaps.push(`${kind}（${fn}）读了 ${key}，控件里没有`);
    }
  }
  assert.deepEqual(gaps, [], `参数读了却没给控件：\n${gaps.join("\n")}`);
});

test("知识点层：基准里给了值的参数，页面上都得能拨到", () => {
  const gaps: string[] = [];
  for (const point of KNOWLEDGE_POINTS) {
    if (!point.model || point.status !== "ready") continue;
    const chapter = COURSE_CHAPTERS.find((one) => one.no === point.no);
    assert.ok(chapter, `知识点 ${point.id} 的章 ${point.no} 不在注册表里`);
    const controls = point.controls ?? KNOWLEDGE_CONTROLS[point.model] ?? chapter.params;
    const declared = new Set(controls.map((param) => param.key));
    const base: Record<string, number> = {
      ...(chapter.defaults as Record<string, number>),
      ...((point.params ?? {}) as Record<string, number>),
    };
    const fn = fnOf.get(point.model);
    assert.ok(fn, `知识点 ${point.id} 的 model ${point.model} 没有对应的 compute`);
    for (const key of keysOf.get(fn) ?? []) {
      if (declared.has(key)) continue;
      if (base[key] === undefined) continue;
      gaps.push(`${point.no} ${point.id}（${point.model}）：${key}=${base[key]} 在算，但页面没有滑块`);
    }
  }
  assert.deepEqual(gaps, [], `这些参数算得出来却拨不到：\n${gaps.join("\n")}`);
});

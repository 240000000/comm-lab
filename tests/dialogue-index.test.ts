import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const index = readFileSync(new URL("docs/dialogues/INDEX.md", root), "utf8").split(/\r?\n/);

const SEC = /^### (R\d+[a-z]?)(?:\s*·.*)?\s*$/;
const sections = [];
let cur = null;
for (const line of index) {
  const m = line.match(SEC);
  if (m) {
    cur = { tag: m[1], body: [] };
    sections.push(cur);
    continue;
  }
  if (/^### /.test(line)) {
    cur = null;
    continue;
  }
  if (cur) cur.body.push(line);
}

const archiveLine = (section) => section.body.find((line) => /^- 存档：/.test(line)) ?? null;
const pathOf = (line) => {
  const m = line.match(/`(docs\/dialogues\/[^`]+\.md)`/) ?? line.match(/(docs\/dialogues\/\S+?\.md)/);
  return m ? m[1] : null;
};

test("存档索引：分节标题不重复", () => {
  const tags = sections.map((section) => section.tag);
  assert.equal(new Set(tags).size, tags.length, "同一个轮次出现了两节");
});

test("存档索引：写了「- 存档：」的路径必须真存在", () => {
  const broken = [];
  for (const section of sections) {
    const line = archiveLine(section);
    if (!line || line.includes("无单独存档")) continue;
    const path = pathOf(line);
    if (!path) {
      broken.push(`${section.tag} 的行里没有 docs/dialogues/*.md 路径`);
      continue;
    }
    if (!existsSync(new URL(path, root))) broken.push(`${section.tag} → ${path} 不存在`);
  }
  assert.deepEqual(broken, []);
});

test("存档索引：存档文件首行要写同一个轮次", () => {
  const wrong = [];
  for (const section of sections) {
    const line = archiveLine(section);
    if (!line || line.includes("无单独存档")) continue;
    const path = pathOf(line);
    if (!path || !existsSync(new URL(path, root))) continue;
    const head = readFileSync(new URL(path, root), "utf8").split(/\r?\n/, 1)[0];
    if (!new RegExp(`\\b${section.tag}\\b`).test(head)) {
      wrong.push(`${section.tag} → ${path} 首行是「${head.slice(0, 40)}」`);
    }
  }
  assert.deepEqual(wrong, []);
});

test("存档索引：缺存档的轮次必须写明「无单独存档」而不是留空", () => {
  const silent = sections.filter((section) => !archiveLine(section)).map((section) => section.tag);
  // 早期分节（只有总表行、没有四行式）不要求；从这里开始才要求有存档行。
  const late = silent.filter((tag) => Number(tag.slice(1).replace(/[a-z]/g, "")) >= 175);
  assert.deepEqual(late, []);
});

// ── 两处摘要的分工：rounds 一句话账，INDEX 细节账 ─────────────────────────
// 两份文件都写「这一轮做了什么」，各写各的必然漂移。这里只核一样东西：
// 都写到的同一个指标，从→到的数必须一模一样；只在一处写的不算冲突。
const rounds = readFileSync(new URL("docs/rounds.md", root), "utf8").split(/\r?\n/);
const roundsRows = new Map();
for (const line of rounds) {
  const m = line.match(/^\|\s*(R\d+[a-z]?)\s*\|(.*)\|\s*$/);
  if (m) roundsRows.set(m[1], m[2]);
}

const METRICS =
  /(知识点|单测|测试|用例|题型|滑块|知识点数|页数|断言)\s*(?:总数?)?[^\d]{0,10}?(\d+)\s*(?:→|->|—>|–>)\s*(\d+)/g;
const pairsOf = (text) => {
  const out = new Map();
  for (const m of text.matchAll(METRICS)) {
    const key = `${m[1]} ${m[2]}→${m[3]}`;
    out.set(m[1], key);
  }
  return out;
};

test("两处摘要：INDEX 每个分节在 rounds.md 里都有一行", () => {
  const missing = sections
    .filter((section) => !roundsRows.has(section.tag))
    .map((section) => section.tag);
  assert.deepEqual(missing, []);
});

test("两处摘要：都写到的同一个指标，从→到的数必须一致", () => {
  const conflicts = [];
  for (const section of sections) {
    const row = roundsRows.get(section.tag) ?? "";
    const mine = pairsOf(section.body.join("\n"));
    const theirs = pairsOf(row);
    for (const [metric, pair] of mine) {
      const other = theirs.get(metric);
      if (other && other !== pair) conflicts.push(`${section.tag} ${metric}：INDEX 写 ${pair}，rounds 写 ${other}`);
    }
  }
  assert.deepEqual(conflicts, []);
});

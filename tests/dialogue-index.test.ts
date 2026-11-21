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

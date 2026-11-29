import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const rounds = readFileSync(new URL("docs/rounds.md", root), "utf8").split(/\r?\n/);
const index = readFileSync(new URL("docs/dialogues/INDEX.md", root), "utf8").split(/\r?\n/);

/** 轮次表从这一轮起才按 349 显示宽度写；更早的行宽度不一（实测 323 行里只有 215 行是 349，最长 341 到 349 都有）。 */
const WIDTH_FROM = 269;

/** 显示宽度：CJK 记 2，其余记 1。表格右边缘对不对齐全靠这个数。 */
function width(line: string): number {
  return [...line].reduce((sum, ch) => sum + (ch.codePointAt(0)! > 0x2e80 ? 2 : 1), 0);
}

const ROW = /^\|\s*(R\d+[a-z]?)\s*\|/;
const rows = rounds
  .map((line) => {
    const tag = line.match(ROW)?.[1];
    return tag ? { tag, no: Number.parseInt(tag.slice(1), 10), line } : null;
  })
  .filter((row): row is { tag: string; no: number; line: string } => row !== null);

const heads = index
  .map((line) => line.match(/^### (R\d+[a-z]?)/)?.[1])
  .filter((tag): tag is string => tag !== undefined);

test("轮次表：新写的行显示宽度正好 349，表格右边缘不许歪", () => {
  // 起点钉死、范围必须一直盖到表尾：这样每轮加行不用改断言，也不能靠抬高起点躲开难看的行。
  assert.equal(WIDTH_FROM, 269, "闸门起点不许往后挪");
  const scope = rows.filter((row) => row.no >= WIDTH_FROM);
  assert.equal(scope[0].tag, "R269", `闸门的第一行应是 R269，实际 ${scope[0].tag}`);
  assert.equal(scope[scope.length - 1].tag, rows[rows.length - 1].tag, "闸门没盖到最后一行");
  const off = scope
    .filter((row) => width(row.line) !== 349)
    .map((row) => `${row.tag}=${width(row.line)}`);
  assert.deepEqual(off, [], `这些行的显示宽度不是 349：${off.join(" ")}`);
});

test("轮次表：轮次号不重复，新写的行按升序追加", () => {
  const tags = rows.map((row) => row.tag);
  assert.equal(new Set(tags).size, tags.length, "轮次表里有重复的轮次行");
  // 早期（R69 之前那段）是手工补录，顺序是乱的；闸门只管新写的这一段，别拿它去改历史行。
  const scope = rows.filter((row) => row.no >= WIDTH_FROM);
  const disorder: string[] = [];
  for (let i = 1; i < scope.length; i += 1) {
    if (scope[i].no < scope[i - 1].no) disorder.push(`${scope[i - 1].tag} 之后是 ${scope[i].tag}`);
  }
  assert.deepEqual(disorder, [], `轮次表没按升序追加：${disorder.join("、")}`);
});

test("索引：R269 起每一轮都有分节，不许只有轮次表没有细节账", () => {
  const seen = new Set(heads);
  const missing = rows
    .filter((row) => row.no >= WIDTH_FROM && !seen.has(row.tag))
    .map((row) => row.tag);
  assert.deepEqual(missing, [], `这些轮次在 INDEX 里没有分节：${missing.join("、")}`);
});

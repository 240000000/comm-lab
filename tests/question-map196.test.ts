import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const MAP = "docs/criteria/R196-201题全量分型.md";
const R185 = "docs/criteria/R185-习题覆盖.md";

type Row = string[];

function cellsOf(line: string): Row {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());
}

/** §3 覆盖对账表：题型 id → 题目数；以及非题型与合计两行。 */
function parseCoverage(text: string) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.startsWith("## 3."));
  assert.ok(start >= 0, "R196 里找不到第 3 节覆盖对账表");
  const rows: { id: string; count: number; chapters: string }[] = [];
  let nonType = -1;
  let total = -1;
  for (let i = start; i < lines.length; i += 1) {
    const line = lines[i];
    if (i > start && line.startsWith("## ")) break;
    if (!line.startsWith("|")) continue;
    const cells = cellsOf(line);
    if (cells.length < 3 || cells[0].startsWith("---") || cells[0] === "题型 id") continue;
    const label = cells[0].replace(/\*/g, "").trim();
    const count = Number.parseInt(cells[1].replace(/\*/g, ""), 10);
    if (!Number.isFinite(count)) continue;
    if (label === "非题型") nonType = count;
    else if (label === "合计") total = count;
    else rows.push({ id: label.replace(/`/g, "").trim(), count, chapters: cells[2] });
  }
  return { rows, nonType, total };
}

/** §5 落不进模块的题：逐章非题型数。 */
function parseNonTypeByChapter(text: string): Map<string, number> {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.startsWith("## 5."));
  assert.ok(start >= 0, "R196 里找不到第 5 节");
  const byChapter = new Map<string, number>();
  for (let i = start; i < lines.length; i += 1) {
    if (i > start && lines[i].startsWith("## ")) break;
    const line = lines[i];
    if (!line.startsWith("|")) continue;
    const cells = cellsOf(line);
    if (cells.length < 2 || cells[0].startsWith("---") || cells[0] === "章") continue;
    const chapter = cells[0].replace(/\*/g, "").trim();
    const count = Number.parseInt(cells[1].replace(/\*/g, ""), 10);
    if (!Number.isFinite(count) || !/^\d+$/.test(chapter)) continue;
    byChapter.set(chapter, count);
  }
  return byChapter;
}

/** R185 逐题表：题号 → 题型（思考题/习题）。 */
function parseR185(text: string) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.startsWith("| 章 ") || line.startsWith("| 章|"));
  assert.ok(start >= 0, "R185 里找不到逐题表头");
  const rows: { id: string; kind: string }[] = [];
  for (let i = start; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.startsWith("|")) continue;
    const cells = cellsOf(line);
    if (cells.length < 5 || cells[0].startsWith("---") || cells[0] === "章") continue;
    const id = cells[1];
    if (!/^\d+-\d+$/.test(id)) continue;
    rows.push({ id, kind: cells[2] });
  }
  return rows;
}

test("R196 分型表与 R185 逐题表对得上：15 型 65 道 + 非题型 136 道 = 201", () => {
  const mapText = readFileSync(MAP, "utf8");
  const r185 = parseR185(readFileSync(R185, "utf8"));
  const { rows, nonType, total } = parseCoverage(mapText);
  const byChapter = parseNonTypeByChapter(mapText);

  assert.equal(r185.length, 201, `R185 逐题表应当 201 行，实际 ${r185.length}`);
  assert.equal(rows.length, 15, `R196 应当 15 个题型，实际 ${rows.length}`);

  const uniqueIds = new Set(rows.map((row) => row.id));
  assert.equal(uniqueIds.size, rows.length, "R196 里有重复的题型 id");

  const typeSum = rows.reduce((sum, row) => sum + row.count, 0);
  assert.equal(typeSum, 65, `15 型合计应当 65 道，实际 ${typeSum}`);
  assert.equal(nonType, 136, `非题型应当 136 道，实际 ${nonType}`);
  assert.equal(total, 201, `合计应当 201，实际 ${total}`);
  assert.equal(typeSum + nonType, r185.length, "题型 + 非题型 必须等于 R185 逐题行数");

  const nonTypeSum = [...byChapter.values()].reduce((sum, value) => sum + value, 0);
  assert.equal(nonTypeSum, nonType, `第 5 节逐章非题型合计 ${nonTypeSum} 与对账表 ${nonType} 不符`);

  const r185ByChapter = new Map<string, number>();
  for (const row of r185) {
    const chapter = row.id.split("-")[0];
    r185ByChapter.set(chapter, (r185ByChapter.get(chapter) ?? 0) + 1);
  }
  for (const [chapter, count] of byChapter) {
    const actual = r185ByChapter.get(chapter) ?? 0;
    assert.ok(
      count <= actual,
      `第 ${chapter} 章非题型 ${count} 道超过了 R185 该章总数 ${actual} 道`,
    );
  }
  assert.equal(
    byChapter.size,
    r185ByChapter.size,
    "第 5 节必须逐章列全（13 章）",
  );
});

test("R196 的模块对账：现有 5 个模块，缺 11 个，合计 16", () => {
  const text = readFileSync(MAP, "utf8");
  const section = text.slice(text.indexOf("## 4."));
  assert.match(section, /目标 \*\*16 个\*\*/, "第 4 节应当写清目标是 16 个模块");
  assert.match(section, /新增 \*\*11 个\*\*/, "第 4 节应当写清新增加 11 个模块");
  for (const id of ["sample-spec", "code-distance", "ber-answer", "bw-rolloff", "rate-budget"]) {
    assert.ok(section.includes(`\`${id}\``), `第 4 节应当点名现有模块 ${id}`);
  }
  assert.match(section, /孤儿/, "第 4 节应当把 rate-budget 写成孤儿单列");
  assert.match(text, /0 锚点/, "R196 应当写清 rate-budget 在题库里 0 锚点");
});

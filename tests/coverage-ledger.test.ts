import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const doc = readFileSync(new URL("docs/criteria/R227-覆盖总账.md", ROOT), "utf8");
const r185 = readFileSync(new URL("docs/criteria/R185-习题覆盖.md", ROOT), "utf8");

const ALL = /^\|\s*(\d+)\s*\|\s*(\d+-\d+)\s*\|/;
const EXERCISES = r185
  .split(/\r?\n/)
  .map((l) => ALL.exec(l))
  .filter((m): m is RegExpExecArray => Boolean(m))
  .map((m) => m[2]);

const LEDGER = /^\|\s*([^|]+?)\s*\|\s*(\d+)\s*\|\s*([^|]*?)\s*\|\s*$/;

function section(start: string, end: string): string {
  const from = doc.indexOf(start);
  const to = end ? doc.indexOf(end, from) : doc.length;
  assert.ok(from >= 0, `文档里找不到 ${start}`);
  return doc.slice(from, to < 0 ? doc.length : to);
}

function ledger(): { label: string; count: number; ids: string[] }[] {
  const rows: { label: string; count: number; ids: string[] }[] = [];
  for (const line of section("## 去向", "").split(/\r?\n/)) {
    const m = LEDGER.exec(line);
    if (!m) continue;
    if (m[3] === "—") {
      rows.push({ label: m[1], count: Number(m[2]), ids: [] });
      continue;
    }
    assert.match(m[3], /^\d+-\d+/, `去向「${m[1]}」的题号列不像题号：${m[3]}`);
    rows.push({ label: m[1], count: Number(m[2]), ids: m[3].split("、").map((s) => s.trim()) });
  }
  return rows;
}

test("R227 覆盖总账：201 道题每道恰好落在一处去向", () => {
  const rows = ledger();
  const seen = new Map<string, string>();
  for (const row of rows) {
    if (row.label.startsWith("合计")) continue;
    assert.equal(row.ids.length, row.count, `去向「${row.label}」写的题数 ${row.count} 与列出的 ${row.ids.length} 个题号不一致`);
    for (const id of row.ids) {
      assert.ok(!seen.has(id), `题号 ${id} 同时出现在「${seen.get(id)}」与「${row.label}」`);
      seen.set(id, row.label);
    }
  }

  const missing = EXERCISES.filter((id) => !seen.has(id));
  const extra = [...seen.keys()].filter((id) => !EXERCISES.includes(id));
  assert.deepEqual(missing, [], `这些题没进总账：${missing.join("、")}`);
  assert.deepEqual(extra, [], `总账里这些题号在 R185 找不到：${extra.join("、")}`);
  assert.equal(seen.size, EXERCISES.length);
});

test("R227 覆盖总账：命中 + 缺口 = 201，且与总账表、分行合计对得上", () => {
  const rows = ledger();
  const found = new Map<string, number>();
  const data = rows.filter((r) => !r.label.startsWith("合计"));
  for (const row of data) found.set(row.label, row.count);

  const GAP_LABELS = ["概念题", "画图题", "比较题", "缺输入口", "OCR 残缺"];
  const typeRows = data.filter((r) => !GAP_LABELS.includes(r.label));
  const gapRows = data.filter((r) => GAP_LABELS.includes(r.label));
  const hits = typeRows.reduce((a, r) => a + r.count, 0);
  const gaps = gapRows.reduce((a, r) => a + r.count, 0);
  assert.equal(hits + gaps, EXERCISES.length, `去向表合计 ${hits} + ${gaps} != ${EXERCISES.length}`);
  assert.equal(rows.filter((r) => r.label.startsWith("合计")).length, 1, "去向表末尾应有一行合计");

  const totalLine = /^\|\s*题目总数\s*\|\s*(\d+)\s*\|/m.exec(doc);
  const hitLine = /^\|\s*命中（屏幕上有对应读数）\s*\|\s*(\d+)\s*\|/m.exec(doc);
  const gapLine = /^\|\s*缺口（不进模块）\s*\|\s*(\d+)\s*\|/m.exec(doc);
  const covLine = /^\|\s*覆盖率\s*\|\s*([\d.]+)%\s*\|/m.exec(doc);
  assert.ok(totalLine && hitLine && gapLine && covLine, "总账表缺行");
  assert.equal(Number(totalLine[1]), EXERCISES.length);
  assert.equal(Number(hitLine[1]), hits);
  assert.equal(Number(gapLine[1]), gaps);
  assert.equal(Number(covLine[1]), Number(((hits / EXERCISES.length) * 100).toFixed(1)));

  const summary = /合计 (\d+) 道：命中 (\d+) 道、缺口 (\d+) 道/m.exec(doc);
  assert.ok(summary, "文档结尾缺合计句");
  assert.equal(Number(summary[1]), EXERCISES.length);
  assert.equal(Number(summary[2]), hits);
  assert.equal(Number(summary[3]), gaps);
});

test("R227 覆盖总账：缺口五类与 R226 一致，题型行数与登记表一致", () => {
  const rows = ledger();
  const GAP_LABELS = ["概念题", "画图题", "比较题", "缺输入口", "OCR 残缺"];
  const gapLabels = rows.filter((r) => GAP_LABELS.includes(r.label)).map((r) => r.label);
  assert.deepEqual(gapLabels, ["概念题", "画图题", "比较题", "缺输入口", "OCR 残缺"]);

  const counts = new Map(rows.map((r) => [r.label, r.count] as const));
  assert.deepEqual(
    ["概念题", "画图题", "比较题", "缺输入口", "OCR 残缺"].map((k) => counts.get(k)),
    [54, 4, 3, 0, 4],
  );
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const DOC = readFileSync(new URL("../docs/criteria/R226-缺口分型.md", import.meta.url), "utf8");
const R185 = readFileSync(new URL("../docs/criteria/R185-习题覆盖.md", import.meta.url), "utf8");

const R185_ROW = /^\|\s*(\d+)\s*\|\s*(\d+-\d+)\s*\|\s*([^|]+?)\s*\|[^|]*\|\s*([^|]*?)\s*\|\s*$/;

function r185Rows() {
  const rows: { no: string; chapter: number; hit: string }[] = [];
  for (const line of R185.split(/\r?\n/)) {
    const m = R185_ROW.exec(line);
    if (!m) continue;
    rows.push({ no: m[2], chapter: Number(m[1]), hit: m[4].trim() });
  }
  return rows;
}

const DETAIL_ROW = /^\|\s*(\d+-\d+)\s*\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*$/;

function docRows() {
  const rows: { no: string; chapter: number; kind: string; why: string }[] = [];
  for (const line of DOC.split(/\r?\n/)) {
    const m = DETAIL_ROW.exec(line);
    if (!m) continue;
    if (!/^\d+-\d+$/.test(m[1])) continue;
    rows.push({ no: m[1], chapter: Number(m[2]), kind: m[4].trim(), why: m[5].trim() });
  }
  return rows;
}

const SUM_ROW = /^\|\s*([^|]+?)\s*\|\s*(\d+)\s*\|/;

function summary() {
  const out = new Map<string, number>();
  for (const line of DOC.split(/\r?\n/)) {
    const m = SUM_ROW.exec(line);
    if (!m) continue;
    if (m[1].trim() === "分类") continue;
    out.set(m[1].trim(), Number(m[2]));
  }
  return out;
}

test("缺口分型表：67 条缺口一条不漏、一条不多", () => {
  const gaps = r185Rows().filter((r) => r.hit === "缺口").map((r) => r.no);
  const rows = docRows();
  assert.equal(new Set(rows.map((r) => r.no)).size, rows.length, "分型表里有重复题号");
  const docSet = new Set(rows.map((r) => r.no));
  const missing = gaps.filter((no) => !docSet.has(no));
  const extra = rows.map((r) => r.no).filter((no) => !gaps.includes(no));
  assert.deepEqual(missing, [], `这些缺口没分型：${missing.join("、")}`);
  assert.deepEqual(extra, [], `这些题已经不是缺口，表里要删：${extra.join("、")}`);
  assert.equal(rows.length, gaps.length);
});

test("缺口分型表：合计与 R185 的缺口数一致，各类条数自洽", () => {
  const gaps = r185Rows().filter((r) => r.hit === "缺口").length;
  const rows = docRows();
  assert.equal(rows.length, gaps);
  const byKind = new Map<string, number>();
  for (const r of rows) byKind.set(r.kind, (byKind.get(r.kind) ?? 0) + 1);
  const sum = summary();
  for (const [kind, n] of byKind) {
    assert.equal(sum.get(kind), n, `「${kind}」合计写的是 ${sum.get(kind)}，逐题数是 ${n}`);
  }
  const total = sum.get("合计");
  assert.equal(total, rows.length, "合计行与逐题行数对不上");
  const added = [...byKind.values()].reduce((a, b) => a + b, 0);
  assert.equal(added, total, "各类之和与合计对不上");
  assert.ok(DOC.includes(`合计 ${total} 道：`), "结尾的合计句没写对");
});

test("缺口分型表：每行的章号与题号前缀一致，理由不为空", () => {
  const bad: string[] = [];
  for (const r of docRows()) {
    if (!r.no.startsWith(`${r.chapter}-`)) bad.push(`${r.no} 的章号写成了 ${r.chapter}`);
    if (r.why.length < 8) bad.push(`${r.no} 的理由太短`);
  }
  assert.deepEqual(bad, []);
});

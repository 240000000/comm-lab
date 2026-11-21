import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { KNOWLEDGE_POINTS } from "../src/course/knowledge.ts";

type Row = { line: number; chapter: string; exercise: string; kind: string; hit: string };

const text = () =>
  readFileSync(new URL("../docs/criteria/R185-习题覆盖.md", import.meta.url), "utf8");

function rows(): Row[] {
  const out: Row[] = [];
  const lines = text().split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!/^\|\s*\d+\s*\|\s*\d+-\d+\s*\|/.test(line)) continue;
    const cells = line.split("|").map((cell) => cell.trim());
    out.push({ line: i + 1, chapter: cells[1], exercise: cells[2], kind: cells[3], hit: cells[5] });
  }
  return out;
}

test("R185 的命中不许跨章：非「缺口」的命中，知识点章号必须等于题目章号", () => {
  const bad: string[] = [];
  for (const row of rows()) {
    if (row.hit === "缺口") continue;
    const hitChapter = row.hit.slice(0, row.hit.indexOf("-"));
    if (hitChapter !== row.chapter) {
      bad.push(`第 ${row.line} 行 ${row.exercise}：第 ${row.chapter} 章的题挂到 ${row.hit}（第 ${hitChapter} 章）`);
    }
  }
  assert.deepEqual(bad, [], `跨章挂错 ${bad.length} 条：\n${bad.join("\n")}`);
});

test("命中的知识点必须真在知识点表里", () => {
  const ids = new Set(KNOWLEDGE_POINTS.map((point) => point.id));
  const missing: string[] = [];
  for (const row of rows()) {
    if (row.hit === "缺口") continue;
    if (!ids.has(row.hit)) missing.push(`第 ${row.line} 行 ${row.exercise} → ${row.hit}`);
  }
  assert.deepEqual(missing, [], `表里没有这些知识点：${missing.join("、")}`);
});

test("总账与逐题行对得上：命中数、缺口数、覆盖率都由行算出来", () => {
  const all = rows();
  const hit = all.filter((row) => row.hit !== "缺口").length;
  const doc = text();
  const read = (label: string) => {
    const matched = doc.match(new RegExp(`\\| ${label}\\s*\\| ([0-9.]+)`));
    assert.ok(matched, `总账里没有「${label}」这一行`);
    return matched[1];
  };
  assert.equal(Number(read("抓到题目")), all.length);
  assert.equal(Number(read("命中知识点")), hit);
  assert.equal(Number(read("缺口")), all.length - hit);
  assert.equal(`${read("覆盖率")}%`, `${((hit / all.length) * 100).toFixed(1)}%`);
});

test("R210 口径更正里写的改挂条数与总数，和逐题行算出来的一致", () => {
  const doc = text();
  const begin = doc.indexOf("## 口径更正（R210）");
  assert.ok(begin >= 0, "文档里没有「口径更正（R210）」这一节");
  const section = doc.slice(begin, doc.indexOf("## 分章"));
  const all = rows();
  const hit = all.filter((row) => row.hit !== "缺口").length;
  const attach = section.match(/其中 (\d+) 条其实已经/);
  const totals = section.match(/改挂后命中 (\d+) 条、缺口 (\d+) 条，覆盖率 ([0-9.]+)%/);
  assert.ok(attach, "R210 一节没写改挂条数");
  assert.ok(totals, "R210 一节没写改挂后的命中/缺口/覆盖率");
  assert.equal(Number(attach[1]), (section.match(/→/g) ?? []).length);
  assert.equal(Number(totals[1]), hit);
  assert.equal(Number(totals[2]), all.length - hit);
  assert.equal(totals[3], ((hit / all.length) * 100).toFixed(1));
});

test("分章表的命中与缺口逐章对得上逐题行", () => {
  const per = new Map<string, { total: number; hit: number }>();
  for (const row of rows()) {
    const rec = per.get(row.chapter) ?? { total: 0, hit: 0 };
    rec.total += 1;
    if (row.hit !== "缺口") rec.hit += 1;
    per.set(row.chapter, rec);
  }
  const bad: string[] = [];
  for (const line of text().split("\n")) {
    if (!/^\|\s*\d+\s*\|/.test(line) || line.split("|").length !== 8) continue;
    const cells = line.split("|").map((cell) => cell.trim());
    if (!/^\d+$/.test(cells[1])) continue;
    const rec = per.get(cells[1]);
    if (!rec) continue;
    if (Number(cells[3]) !== rec.total || Number(cells[6]) !== rec.hit || Number(cells[7]) !== rec.total - rec.hit) {
      bad.push(`第 ${cells[1]} 章：表里 ${cells[3]}/${cells[6]}/${cells[7]}，行算 ${rec.total}/${rec.hit}/${rec.total - rec.hit}`);
    }
  }
  assert.deepEqual(bad, [], `分章统计与逐题行不符：\n${bad.join("\n")}`);
});

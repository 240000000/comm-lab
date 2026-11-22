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

test("口径更正每节写的条数与总数，能和下一节、逐题行对上账", () => {
  const doc = text();
  const begin = doc.indexOf("## 口径更正（R210）");
  const mid = doc.indexOf("## 口径更正（R211）");
  const mid212 = doc.indexOf("## 口径更正（R212）");
  const mid213 = doc.indexOf("## 口径更正（R213）");
  const mid214 = doc.indexOf("## 口径更正（R214）");
  const mid215 = doc.indexOf("## 口径更正（R215）");
  const mid216 = doc.indexOf("## 口径更正（R216）");
  const end = doc.indexOf("## 分章");
  assert.ok(
    begin >= 0 && mid > begin && mid212 > mid && mid213 > mid212 && mid214 > mid213 && mid215 > mid214 && mid216 > mid215 && end > mid216,
    "文档里缺少 R210 / R211 / R212 / R213 口径更正节",
  );
  const s210 = doc.slice(begin, mid);
  const s211 = doc.slice(mid, mid212);
  const s212 = doc.slice(mid212, mid213);
  const s213 = doc.slice(mid213, mid214);
  const s214 = doc.slice(mid214, mid215);
  const s215 = doc.slice(mid215, mid216);
  const s216 = doc.slice(mid216, end);

  const all = rows();
  const hit = all.filter((row) => row.hit !== "缺口").length;

  const attach210 = s210.match(/其中 (\d+) 条其实已经/);
  const totals210 = s210.match(/改挂后命中 (\d+) 条、缺口 (\d+) 条，覆盖率 ([0-9.]+)%/);
  const zero211 = s211.match(/无数字的概念题 (\d+) 条/);
  const attach211 = s211.match(/同章真有模块能算出所问的量 (\d+) 条 → 改挂/);
  const leave211 = s211.match(/同章没有对应输入口 (\d+) 条/);
  const totals211 = s211.match(/改挂后命中 (\d+) 条、缺口 (\d+) 条，覆盖率 ([0-9.]+)%/);
  const totals212 = s212.match(/命中 (\d+)→(\d+)、缺口 (\d+)→(\d+)、覆盖率 ([0-9.]+)%→([0-9.]+)%/);
  const leave212 = s212.match(/12 条「待补输入口」里剩 (\d+) 条/);
  const totals213 = s213.match(/命中 (\d+)→(\d+)、缺口 (\d+)→(\d+)、覆盖率 ([0-9.]+)%→([0-9.]+)%/);
  const leave213 = s213.match(/12 条「待补输入口」里剩 (\d+) 条/);
  const totals214 = s214.match(/命中 (\d+)→(\d+)、缺口 (\d+)→(\d+)、覆盖率 ([0-9.]+)%→([0-9.]+)%/);
  const leave214 = s214.match(/12 条「待补输入口」里剩 (\d+) 条/);
  const totals215 = s215.match(/命中 (\d+)→(\d+)、缺口 (\d+)→(\d+)、覆盖率 ([0-9.]+)%→([0-9.]+)%/);
  const leave215 = s215.match(/12 条「待补输入口」里剩 (\d+) 条/);
  const totals216 = s216.match(/命中 (\d+)→(\d+)、缺口 (\d+)→(\d+)、覆盖率 ([0-9.]+)%→([0-9.]+)%/);
  const leave216 = s216.match(/12 条「待补输入口」里剩 (\d+) 条/);
  assert.ok(attach210 && totals210, "R210 一节没写改挂条数或改挂后的总数");
  assert.ok(zero211 && attach211 && leave211 && totals211, "R211 一节没写三类条数或改挂后的总数");
  assert.ok(totals212 && leave212, "R212 一节没写改挂后的总数或待补条数");
  assert.ok(totals213 && leave213, "R213 一节没写改挂后的总数或待补条数");
  assert.ok(totals214 && leave214, "R214 一节没写改挂后的总数或待补条数");
  assert.ok(totals215 && leave215, "R215 一节没写改挂后的总数或待补条数");
  assert.ok(totals216 && leave216, "R216 一节没写改挂后的总数或待补条数");

  // R210 一节是一行一条「旧 → 新」，箭头数就是条数；
  // R211 一节是一条里并列多个题号指向同一个模块（`7-1` / `7-2` / `7-4` → `7-band`），要数题号。
  const arrows = (section: string) => (section.match(/→ `/g) ?? []).length;
  const line211 = s211.match(/^.*同章真有模块能算出所问的量.*$/m);
  assert.ok(line211, "R211 一节没有「同章真有模块能算出所问的量」那一行");
  const sources211 = (line211[0].match(/`\d+-\d+`/g) ?? []).length;
  assert.equal(Number(attach210[1]), arrows(s210), "R210 的改挂条数与本节列出的条数不符");
  assert.equal(Number(attach211[1]), sources211, "R211 的改挂条数与本节列出的题号数不符");

  // R212/R213/R214 各从「待补输入口」里补上一条，所以 R211 一节是这三轮之前的基线。
  const moved216 = Number(totals216[2]) - Number(totals216[1]);
  assert.equal(Number(totals216[2]), hit, "R216 写的命中数与逐题行不符");
  assert.equal(Number(totals216[4]), all.length - hit, "R216 写的缺口数与逐题行不符");
  assert.equal(totals216[6], ((hit / all.length) * 100).toFixed(1), "R216 写的覆盖率与逐题行不符");
  assert.equal(Number(leave216[1]), Number(leave215[1]) - moved216, "R216 的待补条数对不上");

  const moved215 = Number(totals215[2]) - Number(totals215[1]);
  assert.equal(Number(totals215[2]), hit - moved216, "R215 写的命中数与逐题行不符");
  assert.equal(Number(totals215[4]), all.length - hit + moved216, "R215 写的缺口数与逐题行不符");
  assert.equal(totals215[6], (((hit - moved216) / all.length) * 100).toFixed(1), "R215 写的覆盖率与逐题行不符");
  assert.equal(Number(leave215[1]), Number(leave214[1]) - moved215, "R215 的待补条数对不上");
  const moved214 = Number(totals214[2]) - Number(totals214[1]);
  assert.equal(Number(totals214[2]), hit - moved215 - moved216, "R214 写的命中数与「当前命中 − R215 新做」不符");
  assert.equal(Number(totals214[4]), all.length - hit + moved215 + moved216, "R214 写的缺口数对不上");
  assert.equal(totals214[6], (((hit - moved215 - moved216) / all.length) * 100).toFixed(1), "R214 写的覆盖率对不上");
  assert.equal(
    Number(leave214[1]),
    Number(leave213[1]) - moved214,
    "R214 的待补条数应比 R213 少改挂的那几条",
  );

  const moved213 = Number(totals213[2]) - Number(totals213[1]);
  assert.equal(Number(totals213[2]), hit - moved214 - moved215 - moved216, "R213 写的命中数与「当前命中 − 后两轮新做」不符");
  assert.equal(Number(totals213[4]), all.length - hit + moved214 + moved215 + moved216, "R213 写的缺口数对不上");
  assert.equal(
    totals213[6],
    (((hit - moved214 - moved215 - moved216) / all.length) * 100).toFixed(1),
    "R213 写的覆盖率对不上",
  );
  assert.equal(
    Number(leave213[1]),
    Number(leave212[1]) - moved213,
    "R213 的待补条数应比 R212 少改挂的那几条",
  );

  const moved212 = Number(totals212[2]) - Number(totals212[1]);
  assert.equal(
    Number(totals212[2]),
    hit - moved213 - moved214 - moved215 - moved216,
    "R212 写的命中数与「当前命中 − R213 − R214」不符",
  );
  assert.equal(Number(totals212[4]), all.length - hit + moved213 + moved214 + moved215 + moved216, "R212 写的缺口数对不上");
  assert.equal(
    totals212[6],
    (((hit - moved213 - moved214 - moved215 - moved216) / all.length) * 100).toFixed(1),
    "R212 写的覆盖率对不上",
  );
  assert.equal(
    Number(leave212[1]),
    Number(leave211[1]) - moved212,
    "R212 的待补条数应比 R211 少改挂的那几条",
  );
  assert.equal(
    Number(totals211[1]),
    hit - moved212 - moved213 - moved214 - moved215 - moved216,
    "R211 写的命中数与「当前命中 − R212 − R213 − R214」不符",
  );
  assert.equal(
    Number(totals211[2]),
    all.length - hit + moved212 + moved213 + moved214 + moved215 + moved216,
    "R211 写的缺口数对不上",
  );

  // R210 那一节是 R211 改挂之前的基线：把 R211 挪过来的条数从当前命中数里扣回去。
  const moved = Number(attach211[1]);
  const hit210 = hit - moved - moved212 - moved213 - moved214 - moved215 - moved216;
  assert.equal(Number(totals210[1]), hit210, "R210 写的命中数与「当前命中 − R211 改挂」不符");
  assert.equal(Number(totals210[2]), all.length - hit210, "R210 写的缺口数对不上");
  assert.equal(totals210[3], ((hit210 / all.length) * 100).toFixed(1), "R210 写的覆盖率对不上");
  assert.equal(
    Number(zero211[1]) + moved + Number(leave211[1]),
    all.length - hit210,
    "R211 三类条数之和应等于 R210 之后、R211 之前的缺口数",
  );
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

test("R217 把最后 6 条待补输入口逐条写成「留缺口」，且那 6 行确实还是缺口", () => {
  const doc = text();
  const begin = doc.indexOf("## 口径更正（R217）");
  const end = doc.indexOf("## 分章");
  assert.ok(begin > 0 && end > begin, "找不到 R217 一节");
  const section = doc.slice(begin, end);
  const listed = [...section.matchAll(/^\| `(\d+-\d+)` \| (.+?) \| (留缺口) \| (.+?) \|\r?$/gm)].map((m) => ({
    exercise: m[1],
    verdict: m[3],
    reason: m[4].trim(),
  }));
  assert.deepEqual(
    listed.map((item) => item.exercise),
    ["2-10", "5-9", "6-6", "8-2", "8-18", "11-25"],
    "R217 列的 6 条题号不对",
  );
  for (const item of listed) assert.ok(item.reason.length > 4, item.exercise + " 没写理由");
  const byExercise = new Map(rows().map((row) => [row.exercise, row]));
  for (const item of listed) {
    const row = byExercise.get(item.exercise);
    assert.ok(row, "逐题表里没有 " + item.exercise);
    assert.equal(row.hit, "缺口", item.exercise + " 已不是缺口，R217 的判定过时了");
  }
  for (const exercise of ["7-6", "13-7", "11-16", "11-1", "10-13", "10-14"]) {
    const row = byExercise.get(exercise);
    assert.ok(row, "逐题表里没有 " + exercise);
    assert.notEqual(row.hit, "缺口", exercise + " 说好补成读数了，还是缺口");
  }
  const list = rows();
  const hit = list.filter((row) => row.hit !== "缺口").length;
  assert.equal(list.length, 201, "逐题行数应为 201");
  assert.ok(
    section.includes("命中 " + hit + "/201") && section.includes("缺口 " + (list.length - hit)),
    "R217 的总数句与逐题行对不上",
  );
});

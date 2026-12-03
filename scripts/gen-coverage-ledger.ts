import { existsSync, readFileSync, writeFileSync } from "node:fs";

/**
 * R227：覆盖总账——201 道题每道都有一处去向。
 * 数全部从 R185 与 R226 两张表现算，不手写。
 */

const R185 = readFileSync(new URL("../docs/criteria/R185-习题覆盖.md", import.meta.url), "utf8");
const R226 = readFileSync(new URL("../docs/criteria/R226-缺口分型.md", import.meta.url), "utf8");
const OUT = new URL("../docs/criteria/R227-覆盖总账.md", import.meta.url);

const { KNOWLEDGE_POINTS } = (await import(
  new URL("../src/course/knowledge.ts", import.meta.url).href
)) as typeof import("../src/course/knowledge.ts");
const { QUESTION_TYPES } = (await import(
  new URL("../src/course/questionTypes.ts", import.meta.url).href
)) as typeof import("../src/course/questionTypes.ts");

const ROW = /^\|\s*(\d+)\s*\|\s*(\d+-\d+)\s*\|\s*([^|]+?)\s*\|[^|]*\|\s*([^|]*?)\s*\|\s*$/;
const GAP_ROW = /^\|\s*(\d+-\d+)\s*\|\s*\d+\s*\|\s*[^|]+?\s*\|\s*([^|]+?)\s*\|/;

const exercises: { no: string; chapter: number; kind: string; hit: string }[] = [];
for (const line of R185.split(/\r?\n/)) {
  const m = ROW.exec(line);
  if (!m) continue;
  exercises.push({ chapter: Number(m[1]), no: m[2], kind: m[3].trim(), hit: m[4].trim() });
}

const gapKind = new Map<string, string>();
for (const line of R226.split(/\r?\n/)) {
  const m = GAP_ROW.exec(line);
  if (!m) continue;
  if (!/^\d+-\d+$/.test(m[1])) continue;
  gapKind.set(m[1], m[2].trim());
}

const pointById = new Map(KNOWLEDGE_POINTS.map((p) => [p.id, p]));
const typeByModel = new Map(QUESTION_TYPES.map((t) => [t.model, t]));

const hits = exercises.filter((e) => e.hit !== "缺口");
const gaps = exercises.filter((e) => e.hit === "缺口");

const unknownHit: string[] = [];
const unknownGap: string[] = [];
const byType = new Map<string, string[]>();
for (const e of hits) {
  const point = pointById.get(e.hit);
  if (!point) {
    unknownHit.push(e.no);
    continue;
  }
  const model = (point as { model?: string }).model;
  const type = model ? typeByModel.get(model) : undefined;
  const key = type ? type.id : model ?? "?";
  byType.set(key, [...(byType.get(key) ?? []), e.no]);
}
for (const e of gaps) {
  const k = gapKind.get(e.no);
  if (!k) {
    unknownGap.push(e.no);
    continue;
  }
  byType.set(k, [...(byType.get(k) ?? []), e.no]);
}
if (unknownHit.length > 0) throw new Error(`这些命中找不到知识点或题型：${unknownHit.join("、")}`);
if (unknownGap.length > 0) throw new Error(`这些缺口在 R226 里没分型：${unknownGap.join("、")}`);

const total = exercises.length;
const hitTotal = hits.length;
const gapTotal = gaps.length;
if (hitTotal + gapTotal !== total) throw new Error("命中 + 缺口 != 总题数");
const assigned = [...byType.values()].reduce((a, b) => a + b.length, 0);
if (assigned !== total) throw new Error(`去向表合计 ${assigned} 与总题数 ${total} 对不上`);

const typeOrder = QUESTION_TYPES.map((t) => t.id).filter((id) => byType.has(id));
const strays = [...byType.keys()].filter((k) => !typeOrder.includes(k) && !["概念题", "画图题", "比较题", "缺输入口", "OCR 残缺"].includes(k)).sort();
const gapOrder = ["概念题", "画图题", "比较题", "缺输入口", "OCR 残缺"];
const rows: { key: string; label: string; list: string[] }[] = [];
for (const id of typeOrder) {
  const list = byType.get(id) ?? [];
  const t = QUESTION_TYPES.find((x) => x.id === id)!;
  rows.push({ key: id, label: `${t.id}（第 ${t.chapter} 章）`, list });
}
for (const k of strays) {
  rows.push({ key: k, label: `${k}（未登记题型，直挂知识点）`, list: byType.get(k) ?? [] });
}
for (const k of gapOrder) {
  const list = byType.get(k) ?? [];
  rows.push({ key: k, label: k, list });
}

const lines: string[] = [];
lines.push("# R227 · 覆盖总账（201 道题的去向）");
lines.push("");
lines.push(
  `一句话：${total} 道题里，${hitTotal} 道能落到 19 个题型模块的某条知识点的屏幕上，${gapTotal} 道按 R226 分成概念/画图/比较/缺输入口/OCR 五类留缺口——每道题只归一处，合计正好 ${total}。`,
);
lines.push("");
lines.push("## 总账");
lines.push("");
lines.push("| 项 | 条数 |");
lines.push("| --- | --- |");
lines.push(`| 题目总数 | ${total} |`);
lines.push(`| 命中（屏幕上有对应读数） | ${hitTotal} |`);
lines.push(`| 缺口（不进模块） | ${gapTotal} |`);
lines.push(`| 覆盖率 | ${(hitTotal / total * 100).toFixed(1)}% |`);
lines.push("");
lines.push("## 去向");
lines.push("");
lines.push("| 去向 | 题数 | 题号 |");
lines.push("| --- | --- | --- |");
for (const r of rows) {
  lines.push(`| ${r.label} | ${r.list.length} | ${r.list.length ? r.list.join("、") : "—"} |`);
}
lines.push(`| 合计 | ${assigned} | — |`);
lines.push("");
lines.push(`合计 ${assigned} 道：命中 ${hitTotal} 道、缺口 ${gapTotal} 道，与 R185 的 ${total} 行一致。`);
lines.push("");

const text = lines.join("\n");
if (process.argv.includes("--check")) {
  // 只核对不写盘：文档与代码算出来的不一致就退出 1，并指出第一个不同的行。
  const onDisk = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
  if (onDisk.split("\r\n").join("\n") === text) {
    console.log(`覆盖总账已是最新：${JSON.stringify({ total, hits: hitTotal, gaps: gapTotal, destinations: rows.length })}`);
    process.exit(0);
  }
  const a = onDisk.split(/\r?\n/);
  const b = text.split("\n");
  const i = a.findIndex((line, k) => line !== b[k]);
  console.error(`覆盖总账与代码算的对不上：第 ${i + 1} 行`);
  console.error(`  文档：${a[i] ?? "（缺这一行）"}`);
  console.error(`  实算：${b[i] ?? "（多这一行）"}`);
  console.error("改了源码或 R185/R226 的表，就重跑不带 --check 的那条命令重新生成。");
  process.exit(1);
}
writeFileSync(OUT, text, "utf8");
console.log(JSON.stringify({ total, hits: hitTotal, gaps: gapTotal, destinations: rows.length }));

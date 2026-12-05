/**
 * 覆盖报告：七个包各自用了哪些画法，哪些画法一个包都没用过。
 *
 *   node scripts/content-coverage.ts
 *
 * 只读，不改盘；数字每次现算，所以不进 docs（进了也要人工同步）。
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { coverageOfAll, coverageTable, FEATURE_LABELS, type CoverageFeature } from "../src/content/coverage.ts";
import type { CoursePack, PackManifest } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../public/content/", import.meta.url));
const readJson = <T>(rel: string): T => JSON.parse(readFileSync(root + rel, "utf8")) as T;

const manifest = readJson<PackManifest>("index.json");
const packs = manifest.packs.map((entry) => readJson<CoursePack>(entry.path));
const rows = coverageOfAll(packs);

console.log(`覆盖报告：${rows.length} 个包`);
console.log(coverageTable(rows));

const used = new Set<CoverageFeature>();
for (const row of rows) {
  for (const [feature, count] of Object.entries(row.features) as Array<[CoverageFeature, number]>) {
    if (count > 0) used.add(feature);
  }
}

const unused = (Object.keys(FEATURE_LABELS) as CoverageFeature[]).filter((feature) => !used.has(feature));
if (unused.length > 0) {
  console.log(`\n全站没用过：${unused.map((feature) => FEATURE_LABELS[feature]).join("、")}`);
} else {
  console.log("\n全站所有画法都用过至少一次。");
}

for (const row of rows) {
  if (row.gaps.length === 0) {
    console.log(`✓ ${row.id}：常见画法都覆盖了`);
    continue;
  }
  console.log(`· ${row.id} 缺：${row.gaps.map((feature) => FEATURE_LABELS[feature]).join("、")}`);
}

/**
 * 另讲选题清单：还没有第二种讲法的屏，按「能拆出多少二阶量」排个先后。
 *
 *   node scripts/content-alts.ts [条数]
 *
 * 只读，不改盘。
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { alternateCandidates, staticReadoutScreens } from "../src/content/alternate-candidates.ts";
import { findAlternateIssues } from "../src/content/checkpoint.ts";
import type { CoursePack, PackManifest } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../public/content/", import.meta.url));
const readJson = <T>(rel: string): T => JSON.parse(readFileSync(root + rel, "utf8")) as T;

const manifest = readJson<PackManifest>("index.json");
const packs = manifest.packs.map((entry) => readJson<CoursePack>(entry.path));

const total = packs.reduce((n, pack) => n + pack.points.length, 0);
const covered = packs.reduce(
  (n, pack) => n + pack.points.filter((point) => (point.alternates?.length ?? 0) > 0).length,
  0,
);

const raw = Number(process.argv[2] ?? 20);
const limit = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 20;
const rows = alternateCandidates(packs, limit);

console.log(`另讲选题：${covered} / ${total} 屏已有第二种讲法，还有 ${total - covered} 屏没有。`);
console.log(`下面按「滑块多 → 读数多」排前 ${rows.length} 屏（排序只是敲门砖，写不写还得看图）：\n`);
console.log("| 包 | 屏 | 标题 | 滑块 | 读数 |");
console.log("| --- | --- | --- | ---: | ---: |");
for (const row of rows) {
  console.log(`| ${row.pack} | \`${row.id}\` | ${row.title} | ${row.params} | ${row.readouts} |`);
}

const issues = packs.flatMap((pack) => findAlternateIssues(pack));
if (issues.length > 0) {
  console.log(`\n另有 ${issues.length} 处另讲读数标签重了，结论里的 {{标签}} 只能对上第一条：\n`);
  console.log("| 位置 | 标签 | 重复 |");
  console.log("| --- | --- | ---: |");
  for (const issue of issues) {
    console.log(`| ${issue.at} | ${issue.label} | ${issue.count} |`);
  }
}

const stuck = staticReadoutScreens(packs);
if (stuck.length > 0) {
  console.log(`\n另外 ${stuck.length} 屏的读数不跟滑块动，写另讲只会换个说法重念：先把读数接上参数。\n`);
  console.log("| 包 | 屏 | 标题 | 滑块 | 读数 |");
  console.log("| --- | --- | --- | ---: | ---: |");
  for (const row of stuck.slice(0, limit)) {
    console.log(`| ${row.pack} | \`${row.id}\` | ${row.title} | ${row.params} | ${row.readouts} |`);
  }
}

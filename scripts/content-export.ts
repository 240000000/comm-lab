/**
 * 导出一个包为交换格式（commlab-pack v1）。
 *
 *   node scripts/content-export.ts <包id> [输出路径]
 *
 * 默认写到 dist/exchange/<id>.commlab.json。只读内容，不联网；体检不过就不导出，
 * 免得把坏包发出去——交换格式的前提是两边都认同一份体检。
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { exchangeJson } from "../src/content/exchange.ts";
import { validatePack } from "../src/content/schema.ts";
import type { CoursePack, PackManifest } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../public/content/", import.meta.url));
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

const id = process.argv[2];
if (!id) {
  console.error("用法：node scripts/content-export.ts <包id> [输出路径]");
  process.exit(1);
}

const manifest = readJson<PackManifest>(`${root}index.json`);
const entry = manifest.packs.find((one) => one.id === id);
if (!entry) {
  console.error(`没有这个包：${id}。现有：${manifest.packs.map((one) => one.id).join("、")}`);
  process.exit(1);
}

const pack = readJson<CoursePack>(`${root}${entry.path}`);
const problems = validatePack(pack);
if (problems.length > 0) {
  console.error(`包 ${id} 体检没过，先别导出：`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

const target = process.argv[3] ?? `dist/exchange/${id}.commlab.json`;
const text = exchangeJson(pack);
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, text);
console.log(
  `已导出 ${id}「${pack.title}」：${pack.points.length} 个点，` +
    `${Buffer.byteLength(text, "utf8")} 字节 → ${target}`,
);

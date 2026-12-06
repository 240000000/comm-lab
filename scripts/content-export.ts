/**
 * 导出一个包（或其中一屏）为交换格式。
 *
 *   node scripts/content-export.ts <包id> [输出路径]
 *   node scripts/content-export.ts <包id> --point <点id> [输出路径]
 *
 * 整包默认写 dist/exchange/<id>.commlab.json，单点默认写
 * dist/exchange/<id>-<点>.commlab-point.json。只读内容，不联网；
 * 体检不过就不导出，免得把坏内容发出去——交换的前提是两边认同一份体检。
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { exchangeJson, pointExchangeJson } from "../src/content/exchange.ts";
import { validatePack } from "../src/content/schema.ts";
import type { CoursePack, PackManifest } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../public/content/", import.meta.url));
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

const args = process.argv.slice(2);
const id = args[0];
if (!id) {
  console.error("用法：node scripts/content-export.ts <包id> [--point <点id>] [输出路径]");
  process.exit(1);
}

const flag = args.indexOf("--point");
const pointId = flag >= 0 ? args[flag + 1] : undefined;
if (flag >= 0 && !pointId) {
  console.error("--point 后面要跟一个点 id。");
  process.exit(1);
}
const positional = args.filter((arg, index) => !arg.startsWith("--") && index !== flag + 1);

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

const target = positional[1] ?? `dist/exchange/${id}${pointId ? `-${pointId}` : ""}.${pointId ? "commlab-point" : "commlab"}.json`;
let text: string;
if (pointId) {
  if (!pack.points.some((point) => point.id === pointId)) {
    console.error(`包 ${id} 里没有这个点：${pointId}`);
    process.exit(1);
  }
  text = pointExchangeJson(pack, pointId);
} else {
  text = exchangeJson(pack);
}

mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, text);
console.log(
  `已导出 ${id}${pointId ? ` / ${pointId}` : ""}：` +
    `${pointId ? 1 : pack.points.length} 个点，${Buffer.byteLength(text, "utf8")} 字节 → ${target}`,
);

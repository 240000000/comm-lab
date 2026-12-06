/**
 * 从交换格式（commlab-pack v1）导入一个包。
 *
 *   node scripts/content-import.ts <文件> [--write] [--force]
 *
 * 默认只体检并打印摘要（演练）；`--write` 才落盘到 public/content/<id>/course.json，
 * 并在 index.json 里登记；目标已存在时拒绝，`--force` 才覆盖。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseExchange } from "../src/content/exchange.ts";
import { validatePack } from "../src/content/schema.ts";
import type { PackManifest } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../public/content/", import.meta.url));
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

const from = process.argv[2];
if (!from) {
  console.error("用法：node scripts/content-import.ts <文件> [--write] [--force]");
  process.exit(1);
}
const write = process.argv.includes("--write");
const force = process.argv.includes("--force");

let result;
try {
  result = parseExchange(readFileSync(from, "utf8"));
} catch (error) {
  console.error(`读不了 ${from}：${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

const pack = result.pack;
const problems = validatePack(pack);
for (const warning of result.warnings) console.warn(`注意：${warning}`);
console.log(
  `包 ${pack.id}「${pack.title}」：${pack.points.length} 个点，` +
    `${pack.points.filter((point) => point.readouts.length > 0).length} 屏带读数，` +
    `${pack.points.reduce((n, point) => n + (point.alternates?.length ?? 0), 0)} 条另讲。`,
);

if (problems.length > 0) {
  console.error("体检没过，先修内容再导入：");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

if (!write) {
  console.log("这是演练：加 --write 才落盘。");
} else {
  const target = `${root}${pack.id}/course.json`;
  if (existsSync(target) && !force) {
    console.error(`目标已存在：${target}。确认要覆盖再加 --force。`);
    process.exit(1);
  }
  mkdirSync(`${root}${pack.id}`, { recursive: true });
  writeFileSync(target, `${JSON.stringify(pack, null, 2)}\n`);

  const indexPath = `${root}index.json`;
  const manifest = readJson<PackManifest>(indexPath);
  const entry = manifest.packs.find((one) => one.id === pack.id);
  if (entry) {
    entry.title = pack.title;
    entry.subtitle = pack.subtitle;
    entry.major = pack.major;
    entry.course = pack.course;
    entry.textbook = pack.textbook;
    entry.path = `${pack.id}/course.json`;
    entry.points = pack.points.length;
  } else {
    manifest.packs.push({
      id: pack.id,
      title: pack.title,
      subtitle: pack.subtitle,
      major: pack.major,
      course: pack.course,
      textbook: pack.textbook,
      path: `${pack.id}/course.json`,
      points: pack.points.length,
    });
  }
  writeFileSync(indexPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`已写入 ${target}，并在 index.json 登记 ${manifest.packs.length} 个包。`);
}

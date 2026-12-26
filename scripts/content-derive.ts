/**
 * 从教材正文派生「带真实公式」的可交互草稿（半自动流水线）。
 *
 * 用法：
 *   npm run content:derive -- --source docs/books/xxx.txt --pack <包id> \
 *     [--outline <content:ingest 产出的 .outline.json>] [--book <书名>] \
 *     [--out <草稿目录>] [--exchange <commlab-points.json>]
 *
 * 串起来的零件：content:ingest 的章骨架（--outline）、formulas.extractEquations、
 * derive 映射层、checkpoint.checkPoint 五项体检、content:batch（--out 草稿目录）、
 * 浏览器首页导入（--exchange 的 commlab-points 文件）。
 *
 * 本命令不写真包：体检放行的点交给 content:batch --write 或首页导入落盘，
 * 免得把没人工确认的扫描区间悄悄并进仓库里的教材包。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkPassed, checkPoint } from "../src/content/checkpoint.ts";
import { deriveDraftPoints, DERIVE_MARK } from "../src/content/derive.ts";
import { POINTS_FORMAT, POINTS_VERSION } from "../src/content/exchange-points.ts";
import type { IngestOutline } from "../src/content/ingest.ts";
import type { CoursePack, PackManifest, PackPoint } from "../src/content/schema.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const contentRoot = join(repoRoot, "public/content");
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

function argsOf(argv: string[]): Map<string, string | true> {
  const map = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i += 1) {
    const one = argv[i];
    if (!one.startsWith("--")) continue;
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith("--")) {
      map.set(one.slice(2), next);
      i += 1;
    } else {
      map.set(one.slice(2), true);
    }
  }
  return map;
}

const args = argsOf(process.argv.slice(2));
const source = args.get("source");
const packId = args.get("pack");
if (typeof source !== "string" || typeof packId !== "string") {
  console.error("用法：npm run content:derive -- --source <教材.txt> --pack <包id> [--outline <*.outline.json>] [--out <目录>] [--exchange <*.json>]");
  process.exit(2);
}
const sourcePath = resolve(source);
if (!existsSync(sourcePath)) {
  console.error(`读不到来源文件：${sourcePath}`);
  process.exit(2);
}

const manifest = readJson<PackManifest>(join(contentRoot, "index.json"));
const packs: CoursePack[] = manifest.packs.map((entry) => readJson<CoursePack>(join(contentRoot, entry.path)));
const target = packs.find((pack) => pack.id === packId);
if (!target) {
  console.error(`清单里没有包 ${packId}；现有：${packs.map((pack) => pack.id).join("、")}`);
  process.exit(2);
}

// --outline 把 content:ingest 的章骨架接上：书名与章数从同一份目录来，不另起炉灶。
let outline: IngestOutline | null = null;
const outlineArg = args.get("outline");
if (typeof outlineArg === "string") {
  outline = readJson<IngestOutline>(resolve(outlineArg));
}
const book = typeof args.get("book") === "string" ? (args.get("book") as string) : outline?.book;

const text = readFileSync(sourcePath, "utf8");
const existingIds = new Set(packs.flatMap((pack) => pack.points.map((point) => point.id)));
const startNo = Math.max(0, ...target.points.map((point) => point.no)) + 1;
const derived = deriveDraftPoints(text, { packId, book, startNo, existingIds });

const accepted: PackPoint[] = [];
const problems: string[] = [];
for (const one of derived) {
  if (!one.point) {
    problems.push(`${one.equation.raw}：${one.reason}`);
    continue;
  }
  const check = checkPoint(one.point, packId, packs);
  if (!checkPassed(check)) {
    problems.push(`${one.point.id}：${check.issues.filter((issue) => issue.kind === "error").map((issue) => issue.text).join("；")}`);
    continue;
  }
  accepted.push(one.point);
}

console.log(`教材：${book ?? "(未写)"} → 包 ${packId}（现有 ${target.points.length} 点）`);
console.log(`等式 ${derived.length} 条，派生 ${derived.filter((one) => one.point).length} 份，五项体检放行 ${accepted.length} 份`);
if (outline) console.log(`接上 content:ingest 目录：${outline.chapters.length} 章、${outline.chapters.reduce((sum, chapter) => sum + chapter.points.length, 0)} 个候选点`);
if (problems.length > 0) {
  console.log(`\n没放行的 ${problems.length} 条（不伪造公式）：`);
  for (const one of problems) console.log(`  ✗ ${one}`);
}

const outArg = args.get("out");
if (typeof outArg === "string") {
  const outDir = resolve(outArg);
  if (outDir.startsWith(contentRoot)) {
    console.error(`✗ --out 不能落在发布目录里：${outDir}`);
    process.exit(2);
  }
  mkdirSync(outDir, { recursive: true });
  for (const point of accepted) {
    writeFileSync(join(outDir, `${point.id}.json`), `${JSON.stringify({ pack: packId, ...point }, null, 2)}\n`, "utf8");
  }
  console.log(`\n草稿目录：${outDir}（${accepted.length} 份，${DERIVE_MARK}）`);
  if (accepted.length > 0) console.log(`下一步：npm run content:batch -- --dir ${outArg} --write`);
}

const exchangeArg = args.get("exchange");
if (typeof exchangeArg === "string") {
  if (accepted.length === 0) {
    console.error("✗ 没有体检放行的点，不写空的交换文件");
    process.exit(1);
  }
  const exchange = {
    format: POINTS_FORMAT,
    version: POINTS_VERSION,
    exportedAt: new Date().toISOString(),
    source: {
      packId,
      packTitle: target.title,
      course: target.course,
      textbook: target.textbook,
    },
    points: accepted,
  };
  const exchangePath = resolve(exchangeArg);
  mkdirSync(dirname(exchangePath), { recursive: true });
  writeFileSync(exchangePath, `${JSON.stringify(exchange, null, 2)}\n`, "utf8");
  console.log(`交换文件：${exchangePath}（${accepted.length} 个点，${POINTS_FORMAT}）`);
  console.log("下一步：把这份 JSON 拖进首页「导入」，或 npm run content:import -- <文件> --write");
}

if (typeof outArg !== "string" && typeof exchangeArg !== "string" && accepted.length > 0) {
  console.log("\n（演练：没给 --out / --exchange，只报告不写盘）");
}

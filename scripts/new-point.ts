/**
 * 出题脚手架：把一份「知识点草稿」校验、接线检查、插进内容包。
 *
 * 用法：
 *   node scripts/new-point.ts <草稿.json>            # 只检查，不落盘（默认）
 *   node scripts/new-point.ts <草稿.json> --write    # 检查通过后写进包与清单，并重生体检
 *
 * 草稿格式：就是 PackPoint 的字段 + 顶层多一个 "pack"。
 *   {
 *     "pack": "signals",
 *     "id": "sig-demo",
 *     "title": "…",
 *     "question": "…？",
 *     "params": [{ "key": "k", "label": "…", "min": 1, "max": 10, "step": 1, "default": 5 }],
 *     "figure": { "xLabel": "…", "yLabel": "…", "from": "0", "to": "10", "count": 200,
 *                 "curves": [{ "label": "…", "expr": "k*x" }] },
 *     "readouts": [{ "label": "…", "expr": "k*2", "unit": "", "digits": 2, "answer": true }],
 *     "conclusion": "…",
 *     "fail": { "params": { "k": 1 }, "when": "k<=1", "note": "…" }
 *   }
 *
 * 检查项（任何一条不过都 exit 1，不落盘）：
 *   1. 草稿字段过 schema（会把草稿临时拼进真包再 validatePack）。
 *   2. id 全站唯一（扫描所有包，不只目标包）。
 *   3. 默认视图不能是「已失效」（failed 必须为 false）。
 *   4. 有 fail 时：反例视图必须 failed，且至少一条读数 warn（不然反例没有红字）。
 *   5. 每个参数拨到 min / max 时，画布（series + markerX）必须至少变一次——
 *      只进读数的参数会被 content-figure-moves 判死滑块，这里提前拦。
 *
 * 落盘后自动重生：R298 反例体检（gen-counter-audit）、R244 数字覆盖（gen-number-audit）。
 * R267 规范、rounds/INDEX/session 三件套、闸门与发布仍需人工按 docs/content-pipeline.md 走。
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defaultsOf, failPresetOf, viewOfPoint } from "../src/content/engine.ts";
import { validatePack } from "../src/content/schema.ts";
import type { CoursePack, PackManifest, PackPoint } from "../src/content/schema.ts";

const contentRoot = fileURLToPath(new URL("../public/content/", import.meta.url));
const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const rootPath = repoRoot;

type Draft = PackPoint & { pack: string };
type Problem = { kind: "error" | "warn"; text: string };

const args = process.argv.slice(2);
const file = args.find((arg) => !arg.startsWith("--"));
const shouldWrite = args.includes("--write");

if (!file) {
  console.error("用法：node scripts/new-point.ts <草稿.json> [--write]");
  process.exit(2);
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const draft = readJson<Draft>(file);
const { pack: packId, ...pointFields } = draft;
if (!packId) fail("草稿缺少顶层 \"pack\"（目标包 id）");
if (!pointFields.id) fail("草稿缺少 point.id");

const manifest = readJson<PackManifest>(contentRoot + "index.json");
const entry = manifest.packs.find((item) => item.id === packId);
if (!entry) fail(`清单里没有包「${packId}」；现有：${manifest.packs.map((p) => p.id).join("、")}`);

// 1) id 全站唯一
for (const item of manifest.packs) {
  const pack = readJson<CoursePack>(contentRoot + item.path);
  if (pack.points.some((point) => point.id === pointFields.id)) {
    fail(`id「${pointFields.id}」在包「${item.id}」里已经存在（${item.path}）`);
  }
}

const pack = readJson<CoursePack>(contentRoot + entry.path);
const nextNo = Math.max(...pack.points.map((point) => point.no), 0) + 1;
const candidate: PackPoint = { ...pointFields, no: pointFields.no ?? nextNo } as PackPoint;
const trial: CoursePack = { ...pack, points: [...pack.points, candidate] };

const problems: Problem[] = [];
const warns: Problem[] = [];

// 2) schema
for (const text of validatePack(trial)) problems.push({ kind: "error", text });

// 3) 默认视图与反例视图
const baseValues = defaultsOf(candidate);
const normal = viewOfPoint(candidate, baseValues);
if (normal.failed) problems.push({ kind: "error", text: "默认视图就是「已失效」——闸门会红，请调参数或 fail.when" });

const readoutText = (view: ReturnType<typeof viewOfPoint>): string =>
  view.readouts
    .map((readout) => `${readout.label}=${readout.value}${readout.unit ?? ""}${readout.warn ? "（红）" : ""}`)
    .join("  |  ");

if (!candidate.fail) {
  warns.push({ kind: "warn", text: "没有 fail：反例体检会记一条「无判据」，建议补" });
} else {
  const failView = viewOfPoint(candidate, failPresetOf(candidate));
  if (!failView.failed) {
    problems.push({ kind: "error", text: "反例视图没有失效：fail.when 与 fail.params 对不上" });
  }
  if (!failView.readouts.some((readout) => readout.warn === true)) {
    problems.push({
      kind: "error",
      text: "反例里没有任何读数标红：需要给某条读数写 warnWhen（answer:true 的红字不算判据）",
    });
  }
}

// 5) 参数接线检查：拨到 min / max，画布签名得变
const signature = (values: Record<string, number>): string => {
  const view = viewOfPoint(candidate, values);
  return JSON.stringify({ series: view.series, markerX: view.markerX ?? null });
};
const baseSignature = signature(baseValues);
for (const param of candidate.params) {
  const low = signature({ ...baseValues, [param.key]: param.min });
  const high = signature({ ...baseValues, [param.key]: param.max });
  if (low === baseSignature && high === baseSignature) {
    problems.push({
      kind: "error",
      text:
        `参数「${param.key}」拨到 ${param.min} / ${param.max} 画布都没变——` +
        "它只进了读数，content-figure-moves 会判死滑块（把参数接进曲线或 markerX）",
    });
  }
}

console.log(`\n草稿：${pointFields.id}（包 ${packId}，no ${candidate.no}）`);
console.log(`画布：${normal.series.length} 条曲线${normal.markerX === undefined ? "" : `，markerX=${normal.markerX}`}`);
console.log(`默认：${readoutText(normal)}`);
if (candidate.fail) {
  const failView = viewOfPoint(candidate, failPresetOf(candidate));
  console.log(`反例：${readoutText(failView)}`);
}

for (const item of problems) console.error(`✗ ${item.text}`);
for (const item of warns) console.warn(`! ${item.text}`);

if (problems.length > 0) {
  console.error(`\n${problems.length} 个必需项没过，未落盘。`);
  process.exit(1);
}

if (!shouldWrite) {
  console.log("\n检查通过（dry-run）。加 --write 写进包与清单，并重生 R298 / R244。");
  process.exit(0);
}

pack.points.push(candidate);
writeFileSync(contentRoot + entry.path, JSON.stringify(pack, null, 2) + "\n", "utf8");
entry.points = pack.points.length;
writeFileSync(contentRoot + "index.json", JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(`\n已写入 ${entry.path}：${pack.points.length} 个点；清单已同步。`);

for (const script of ["gen-counter-audit.ts", "gen-number-audit.ts", "gen-migration-ledger.ts"]) {
  try {
    execFileSync(process.execPath, [script], { cwd: rootPath, stdio: "inherit" });
  } catch {
    console.warn(`! ${script} 失败，手动跑一次`);
  }
}

console.log(`
下一步（人工，别漏）：
  1. R267：汇总表把「${packId}」点数改为 ${pack.points.length}，文末加一行判据；
  2. docs/rounds.md / INDEX.md / session-NNN.md 三件套；
  3. npx tsc -b && npm run lint && npm test && npm run build；
  4. commit → git tag -a RNNN → node scripts/check-docs.mjs → push --tags → push main。`);

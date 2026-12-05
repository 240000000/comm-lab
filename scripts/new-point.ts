/**
 * 把一份知识点草稿拼进真包之前，先过五道检查。
 *
 * 用法：
 *   node scripts/new-point.ts docs/drafts/xxx.json           # 只体检（dry-run）
 *   node scripts/new-point.ts docs/drafts/xxx.json --write   # 体检通过后写进真包
 *
 * 草稿 = content schema 里的知识点字段，外加顶层 `pack`（要进哪个包）。
 * 五项检查在 `src/content/checkpoint.ts` 里，批量通道 `scripts/content-batch.ts` 共用同一份。
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkPassed, checkPoint } from "../src/content/checkpoint.ts";
import type { CheckIssue } from "../src/content/checkpoint.ts";
import { defaultsOf } from "../src/content/engine.ts";
import type { CoursePack, PackManifest, PackPoint } from "../src/content/schema.ts";

const contentRoot = fileURLToPath(new URL("../public/content/", import.meta.url));
const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const rootPath = repoRoot;

type Draft = PackPoint & { pack: string };

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

function fmtIssues(issues: CheckIssue[]): void {
  for (const issue of issues) {
    console.log(`  ${issue.kind === "error" ? "✗" : "!"} [${issue.topic}] ${issue.text}`);
  }
}

function main(): void {
  const args = process.argv.slice(2);
  const file = args.find((arg) => !arg.startsWith("--"));
  const write = args.includes("--write");
  if (file === undefined) {
    fail("用法：node scripts/new-point.ts <草稿.json> [--write]");
  }

  const draftPath = file.startsWith("/") || /^[A-Za-z]:/.test(file) ? file : join(repoRoot, file);
  const draft = readJson<Draft>(draftPath);
  const { pack: packId, ...fields } = draft;
  if (typeof packId !== "string" || packId.length === 0) {
    fail("草稿里缺 `pack`：要写清进哪个内容包");
  }

  const manifest = readJson<PackManifest>(join(contentRoot, "index.json"));
  const entry = manifest.packs.find((pack) => pack.id === packId);
  if (entry === undefined) {
    fail(`清单里没有内容包「${packId}」`);
  }
  const packs = manifest.packs.map((item) => readJson<CoursePack>(join(repoRoot, "public/content", item.path)));
  const target = packs.find((pack) => pack.id === packId);
  if (target === undefined) {
    fail(`读不到包文件 ${entry.path}`);
  }

  const candidate: PackPoint = { ...fields, no: Math.max(0, ...target.points.map((point) => point.no)) + 1 };
  const check = checkPoint(candidate, packId, packs);

  console.log(`草稿：${candidate.id} → ${target.title}`);
  console.log(`编号：no ${candidate.no}`);
  const params = defaultsOf(candidate);
  console.log(`默认：${Object.entries(params).map(([key, value]) => `${key}=${value}`).join("，")}`);
  console.log(`画布：${check.params.map((motion) => motion.key).join("、") || "（没有参数）"}`);
  console.log(`反例：${check.failChecked ? `红了=${check.failFailed}，红字读数 ${check.failRedReadouts} 条` : "没写 fail"}`);
  fmtIssues(check.issues);

  if (!checkPassed(check)) {
    fail(`体检没过，先改草稿（${check.issues.filter((issue) => issue.kind === "error").length} 处要改）`);
  }
  const warns = check.issues.filter((issue) => issue.kind === "warn");
  if (warns.length > 0) {
    console.log(`! 有 ${warns.length} 条提醒，不拦，但值得看一眼`);
  }

  if (!write) {
    console.log("dry-run：五项检查都过了。确认后加 --write 写进真包");
    return;
  }

  target.points.push(candidate);
  writeFileSync(join(repoRoot, "public/content", entry.path), `${JSON.stringify(target, null, 2)}\n`);
  entry.points = target.points.length;
  writeFileSync(join(repoRoot, "public/content/index.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`已写入 ${entry.path}（${target.points.length} 个点），清单登记 ${entry.points}`);

  const reports = ["scripts/gen-counter-audit.ts", "scripts/gen-number-audit.ts", "scripts/gen-migration-ledger.ts"];
  for (const script of reports) {
    try {
      execFileSync(process.execPath, [join(rootPath, script)], { cwd: rootPath, stdio: "inherit" });
    } catch {
      console.warn(`! ${script} 没跑通，手工补一次`);
    }
  }

  console.log("");
  console.log("还差人工几步：");
  console.log(`1. docs/criteria/R267-内容包规范.md：汇总表里「${target.title}」那行点数 +1，文末补两行判据`);
  console.log("2. docs/rounds.md 追加一行（宽 349）、docs/dialogues/INDEX.md 追加四行、新建 session 存档六个 h2");
  console.log("3. npx tsc -b && npm run lint && npm test && npm run build");
  console.log("4. git commit → git tag -a Rnnn -m ... → node scripts/check-docs.mjs → 先 push tags 再 push main");
  console.log(`（提交前记得删临时草稿：${file}）`);
}

main();

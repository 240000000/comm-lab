/**
 * 批量通道：把一章的草稿一次性过体检，能过的整批写进真包。
 *
 * 用法：
 *   node scripts/content-batch.ts --dir docs/drafts            # 只体检
 *   node scripts/content-batch.ts --dir docs/drafts --write    # 过了的全写进去
 *   node scripts/content-batch.ts --dir docs/drafts --recursive --write   # 连子目录一起
 *
 * 每份草稿和 `new-point.ts` 吃的是同一种文件（知识点字段 + 顶层 `pack`），
 * 判据也同一份：`src/content/checkpoint.ts`。批量只是多两条：①同一批里 id 不许撞；
 * ②写盘时按包合并、每个包只写一次，最后统一重生体检报告。
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDraftFile, parsePick, selectDrafts } from "../src/content/batch.ts";
import { checkPassed, checkPoint } from "../src/content/checkpoint.ts";
import type { PointCheck } from "../src/content/checkpoint.ts";
import type { CoursePack, PackManifest, PackPoint } from "../src/content/schema.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const contentRoot = join(repoRoot, "public/content");

type Draft = PackPoint & { pack: string };
type Loaded = { file: string; draft: Draft; check: PointCheck };

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

/** --recursive：一层层往下找草稿，路径用 / 拼，后面直接 join 回绝对路径。 */
function walkDrafts(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string, prefix: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(join(dir, entry.name), rel);
      else if (entry.isFile() && isDraftFile(entry.name)) found.push(rel);
    }
  };
  walk(root, "");
  return found.sort();
}

function main(): void {
  const args = process.argv.slice(2);
  const dirArg = args.indexOf("--dir");
  const dir = dirArg >= 0 && args[dirArg + 1] !== undefined ? args[dirArg + 1] : "docs/drafts";
  const write = args.includes("--write");
  // 人工筛：只挑这几份草稿（id 或标题子串）。筛过的批再体检、再写盘，等于一条命令走完全程。
  const pickArg = args.indexOf("--pick");
  const picks = parsePick(
    pickArg >= 0 && args[pickArg + 1] !== undefined && !args[pickArg + 1].startsWith("--")
      ? args[pickArg + 1]
      : undefined,
  );
  const absDir = dir.startsWith("/") || /^[A-Za-z]:/.test(dir) ? dir : join(repoRoot, dir);

  const recursive = args.includes("--recursive") || args.includes("-r");
  let files: string[];
  try {
    files = recursive ? walkDrafts(absDir) : readdirSync(absDir).filter(isDraftFile).sort();
  } catch {
    console.error(`✗ 读不到草稿目录：${absDir}`);
    process.exit(1);
  }
  if (files.length === 0) {
    console.error(`! ${absDir} 里没有 .json 草稿`);
    process.exit(1);
  }

  const manifest = readJson<PackManifest>(join(contentRoot, "index.json"));
  const packs = manifest.packs.map((entry) => readJson<CoursePack>(join(contentRoot, entry.path)));
  const loaded: Loaded[] = [];
  const seen = new Map<string, string>();
  // 体检时先按包给草稿分一个临时的 no（写盘时会重新从包里的最大值往后排）
  const nextNo = new Map<string, number>();
  const noBase = (packId: string): number => {
    const remembered = nextNo.get(packId);
    if (remembered !== undefined) {
      return remembered;
    }
    const pack = packs.find((item) => item.id === packId);
    const base = Math.max(0, ...(pack?.points.map((point) => point.no) ?? [])) + 1;
    nextNo.set(packId, base);
    return base;
  };

  for (const file of files) {
    const draft = readJson<Draft>(join(absDir, file));
    const { pack: packId, ...fields } = draft;
    if (typeof packId !== "string" || packId.length === 0) {
      console.log(`✗ ${file}：缺顶层 \`pack\``);
      continue;
    }
    const candidate: PackPoint = { ...(fields as PackPoint), no: noBase(packId) };
    nextNo.set(packId, candidate.no + 1);
    const check = checkPoint(candidate, packId, packs);
    const key = `${packId}/${fields.id}`;
    if (seen.has(key)) {
      check.issues.push({
        kind: "error",
        topic: "id",
        text: `同一批里有两份草稿都叫「${key}」（另一份是 ${seen.get(key) ?? "?"}）`,
      });
    } else {
      seen.set(key, file);
    }
    loaded.push({ file, draft, check });
  }

  let selected = loaded;
  if (picks.length > 0) {
    const hit = selectDrafts(
      loaded.map((item) => item.draft),
      picks,
    );
    const ambiguous = hit.ambiguous;
    if (hit.missing.length > 0 || ambiguous.length > 0) {
      if (hit.missing.length > 0) {
        console.error(`✗ --pick 里这些 token 对不上任何草稿 id 或标题：${hit.missing.join("、")}`);
      }
      for (const item of ambiguous) {
        console.error(`✗ --pick「${item.token}」命中 ${item.candidates.length} 份，请改用 id：`);
        for (const candidate of item.candidates) {
          const number = candidate.no === undefined ? "" : ` · 编号 ${candidate.no}`;
          console.error(`    - ${candidate.id}${number} · ${candidate.title}`);
        }
      }
      process.exit(1);
    }
    selected = loaded.filter((item) => hit.selected.includes(item.draft));
    console.log(`按 --pick 只取 ${selected.length} 份草稿。`);
  }

  console.log(`批量体检：${absDir}`);
  for (const item of selected) {
    const failed = !checkPassed(item.check);
    const errors = item.check.issues.filter((issue) => issue.kind === "error").length;
    console.log(
      `${failed ? "✗" : "✓"} ${item.file} → ${item.check.packId}/${item.check.id}` +
        ` · ${item.draft.title} · 滑块 ${item.draft.params.length} / 读数 ${item.draft.readouts.length}` +
        (failed ? `（${errors} 处要改）` : "（五项检查都过）"),
    );
    for (const issue of item.check.issues) {
      console.log(`    ${issue.kind === "error" ? "✗" : "!"} [${issue.topic}] ${issue.text}`);
    }
  }

  const good = selected.filter((item) => checkPassed(item.check));
  const bad = selected.length - good.length;
  console.log("");
  console.log(`合计：${selected.length} 份草稿，${good.length} 份可写，${bad} 份要改`);

  if (!write) {
    if (good.length > 0) {
      console.log(`dry-run：确认后加 --write，把这 ${good.length} 份写进真包`);
    }
    process.exit(bad > 0 ? 1 : 0);
  }
  if (bad > 0) {
    console.error("✗ 有草稿没过体检，整批不写。先改完再跑一遍");
    process.exit(1);
  }

  const byPack = new Map<string, PackPoint[]>();
  for (const item of good) {
    const { pack: packId, ...fields } = item.draft;
    const list = byPack.get(packId) ?? [];
    list.push(fields as PackPoint);
    byPack.set(packId, list);
  }

  for (const [packId, points] of byPack) {
    const entry = manifest.packs.find((item) => item.id === packId);
    const target = packs.find((pack) => pack.id === packId);
    if (entry === undefined || target === undefined) {
      console.error(`✗ 找不到包「${packId}」，跳过`);
      continue;
    }
    let nextNo = Math.max(0, ...target.points.map((point) => point.no)) + 1;
    for (const point of points) {
      target.points.push({ ...point, no: nextNo });
      nextNo += 1;
    }
    writeFileSync(join(contentRoot, entry.path), `${JSON.stringify(target, null, 2)}\n`);
    entry.points = target.points.length;
    console.log(`已写入 ${entry.path}：+${points.length} 个点，共 ${entry.points} 个`);
  }
  writeFileSync(join(contentRoot, "index.json"), `${JSON.stringify(manifest, null, 2)}\n`);

  for (const script of ["scripts/gen-counter-audit.ts", "scripts/gen-number-audit.ts", "scripts/gen-migration-ledger.ts"]) {
    try {
      execFileSync(process.execPath, [join(repoRoot, script)], { cwd: repoRoot, stdio: "inherit" });
    } catch {
      console.warn(`! ${script} 没跑通，手工补一次`);
    }
  }

  console.log("");
  console.log("还差人工几步：");
  console.log("1. docs/criteria/R267-内容包规范.md：对应包的点数 +N，文末补判据表");
  console.log("2. docs/rounds.md 一行（宽 349）+ INDEX 四行 + 新 session 存档六个 h2");
  console.log("3. npx tsc -b && npm run lint && npm test && npm run build");
  console.log("4. commit → tag -a Rnnn → node scripts/check-docs.mjs → 先 push tags 再 push main");
}

main();

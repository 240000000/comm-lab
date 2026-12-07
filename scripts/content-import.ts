/**
 * 从交换格式导入。
 *
 *   node scripts/content-import.ts <文件> [--write] [--force] [--into <包id>]
 *     [--pack-file <course.json 路径>]
 *
 * 两种文件都认：
 * - 整包（commlab-pack）→ public/content/<包id>/course.json，并在 index.json 登记；
 * - 单点（commlab-point）→ 并进包里已有的 course.json（同 id 替换、否则追加）；
 * - 多点（commlab-points）→ 并进目标包；默认目标就是来源包，跨包用 --into 指定，
 *   id 前缀会改成目标包的，撞了内容不同的另立来源标签（--force 才覆盖）。
 *   `--pack-file` 指向任意一份 course.json：不要求在清单里，写完也不更新清单，
 *   适合第三方作者先在自己的包里演练。
 * 默认只体检并打印摘要（演练）；`--write` 才落盘。整包覆盖整份文件、单点覆盖同 id
 * 的那一屏，都要 `--force`。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { POINT_FORMAT, mergePoint, parseExchange, parsePointExchange } from "../src/content/exchange.ts";
import { POINTS_FORMAT, parsePointsExchange, planPointImport } from "../src/content/exchange-points.ts";
import { validatePack } from "../src/content/schema.ts";
import type { CoursePack, PackManifest } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../public/content/", import.meta.url));
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

/** 包 id 只允许小写字母、数字与中划线：`../content/dsp` 这类值不能当 id。 */
const PACK_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const guardPackId = (id: string): string => {
  if (!PACK_ID.test(id)) {
    console.error(`包 id 不合法：${id}（只允许小写字母、数字与中划线，且以字母开头）`);
    process.exit(1);
  }
  return id;
};
const packFileOf = (id: string): string => `${root}${guardPackId(id)}/course.json`;
/** `--pack-file` 只许写仓库内的文件，或系统临时目录里的演练副本；别的一律拒绝。 */
const guardPackFile = (file: string): string => {
  const abs = resolve(file);
  const inside = (base: string): boolean => abs === base || abs.startsWith(`${base}${sep}`);
  if (!inside(resolve(root)) && !inside(resolve(tmpdir()))) {
    console.error(`--pack-file 只能落在仓库目录或系统临时目录之内：${abs}`);
    process.exit(1);
  }
  return abs;
};

const from = process.argv[2];
if (!from) {
  console.error("用法：node scripts/content-import.ts <文件> [--write] [--force]");
  process.exit(1);
}
const write = process.argv.includes("--write");
const force = process.argv.includes("--force");
const intoFlag = process.argv.indexOf("--into");
const into = intoFlag >= 0 ? process.argv[intoFlag + 1] : undefined;
if (intoFlag >= 0 && !into) {
  console.error("--into 后面要跟一个包 id。");
  process.exit(1);
}
const fileFlag = process.argv.indexOf("--pack-file");
const packFile = fileFlag >= 0 ? process.argv[fileFlag + 1] : undefined;
if (fileFlag >= 0 && !packFile) {
  console.error("--pack-file 后面要跟一份 course.json 的路径。");
  process.exit(1);
}
const text = readFileSync(from, "utf8");

function register(pack: CoursePack): number {
  const indexPath = `${root}index.json`;
  const manifest = readJson<PackManifest>(indexPath);
  const entry = manifest.packs.find((one) => one.id === pack.id);
  const fields = {
    title: pack.title,
    subtitle: pack.subtitle,
    major: pack.major,
    course: pack.course,
    textbook: pack.textbook,
    path: `${pack.id}/course.json`,
    points: pack.points.length,
  };
  if (entry) Object.assign(entry, fields);
  else manifest.packs.push({ id: pack.id, ...fields });
  writeFileSync(indexPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest.packs.length;
}

let format: unknown;
try {
  format = (JSON.parse(text) as { format?: unknown }).format;
} catch (error) {
  console.error(`读不了 ${from}：${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

if (format === POINTS_FORMAT) {
  let bundle;
  let warnings: string[];
  try {
    const parsed = parsePointsExchange(text);
    bundle = parsed.bundle;
    warnings = parsed.warnings;
  } catch (error) {
    console.error(`读不了 ${from}：${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
  const external = packFile !== undefined;
  const targetId = external
    ? guardPackId(readJson<CoursePack>(packFile).id)
    : guardPackId(into ?? bundle.source.packId);
  const targetFile = external ? guardPackFile(packFile) : packFileOf(targetId);
  if (!external && !existsSync(targetFile)) {
    console.error(`目标包 ${targetId} 不在本机：先导入整包，再把点并进去。`);
    process.exit(1);
  }
  for (const warning of warnings ?? []) console.warn(`注意：${warning}`);
  let plan;
  try {
    plan = planPointImport(readJson<CoursePack>(targetFile), bundle, { overwrite: force, force });
  } catch (error) {
    console.error(`导入失败：${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
  console.log(
    `${bundle.points.length} 个点（来自 ${bundle.source.packId}）→ 包 ${targetId}：` +
      `新增 ${plan.added}、替换 ${plan.replaced}、未变 ${plan.unchanged}，` +
      `包里共 ${plan.pack.points.length} 点。`,
  );
  for (const entry of plan.entries) {
    if (entry.note) console.log(`  ${entry.from} → ${entry.to}（${entry.action}）：${entry.note}`);
  }
  const problems = validatePack(plan.pack);
  if (problems.length > 0) {
    console.error("并进去以后体检没过，先别写：");
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  if (!write) {
    console.log("这是演练：加 --write 才落盘。");
  } else {
    // 先留底：写 course 与改 index 是两件事，后一件失败时把 course 还原，避免只写一半。
    const before = readFileSync(targetFile, "utf8");
    try {
      writeFileSync(targetFile, `${JSON.stringify(plan.pack, null, 2)}\n`);
      if (external) console.log(`已写入 ${targetFile}（外部包文件，清单未动）。`);
      else console.log(`已写入 ${targetFile}，index.json 共 ${register(plan.pack)} 个包。`);
    } catch (error) {
      writeFileSync(targetFile, before);
      console.error(
        `写盘失败，已把 ${targetFile} 还原：${error instanceof Error ? error.message : String(error)}`,
      );
      process.exit(1);
    }
  }
} else if (format === POINT_FORMAT) {
  let result;
  try {
    result = parsePointExchange(text);
  } catch (error) {
    console.error(`读不了 ${from}：${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
  for (const warning of result.warnings) console.warn(`注意：${warning}`);
  const target = packFileOf(result.packId);
  if (!existsSync(target)) {
    console.error(`包里还没有 ${result.packId}：先导入整包，再把单点并进去。`);
    process.exit(1);
  }
  const merged = mergePoint(readJson<CoursePack>(target), result);
  const problems = validatePack(merged.pack);
  console.log(
    `单点 ${result.point.id}「${result.point.title}」→ 包 ${result.packId}：` +
      `${merged.action === "added" ? "新增" : "替换"}第 ${merged.index + 1} 屏，` +
      `包里共 ${merged.pack.points.length} 点。`,
  );
  if (problems.length > 0) {
    console.error("并进去以后体检没过，先别写：");
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  if (merged.action === "replaced" && !force) {
    console.error(`这一屏已经存在（${result.point.id}）。确认要覆盖再加 --force。`);
    process.exit(1);
  }
  if (!write) {
    console.log("这是演练：加 --write 才落盘。");
  } else {
    writeFileSync(target, `${JSON.stringify(merged.pack, null, 2)}\n`);
    console.log(`已写入 ${target}，index.json 共 ${register(merged.pack)} 个包。`);
  }
} else {
  let result;
  try {
    result = parseExchange(text);
  } catch (error) {
    console.error(`读不了 ${from}：${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
  const pack = result.pack;
  for (const warning of result.warnings) console.warn(`注意：${warning}`);
  console.log(
    `包 ${pack.id}「${pack.title}」：${pack.points.length} 个点，` +
      `${pack.points.filter((point) => point.readouts.length > 0).length} 屏带读数，` +
      `${pack.points.reduce((n, point) => n + (point.alternates?.length ?? 0), 0)} 条另讲。`,
  );
  const problems = validatePack(pack);
  if (problems.length > 0) {
    console.error("体检没过，先修内容再导入：");
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  if (!write) {
    console.log("这是演练：加 --write 才落盘。");
  } else {
    const target = packFileOf(pack.id);
    if (existsSync(target) && !force) {
      console.error(`目标已存在：${target}。确认要覆盖再加 --force。`);
      process.exit(1);
    }
    mkdirSync(`${root}${guardPackId(pack.id)}`, { recursive: true });
    writeFileSync(target, `${JSON.stringify(pack, null, 2)}\n`);
    console.log(`已写入 ${target}，index.json 共 ${register(pack)} 个包。`);
  }
}

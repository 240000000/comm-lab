/**
 * 教材导入：拿一份「章 → 知识点」的目录，生成能过五项体检的草稿骨架。
 *
 *   node scripts/book-import.ts --outline docs/books/example.json
 *   node scripts/book-import.ts --outline docs/books/example.json --out D:/tmp/drafts
 *
 * 只生成草稿，不写进内容包；草稿里凡是 TODO 的地方都要人工填。
 * 生成物用 content:batch --dir <out> 再体检一遍，全过才 --write。
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { checkPassed, checkPoint } from "../src/content/checkpoint.ts";
import { originFrom } from "../src/content/origin.ts";
import type { CoursePack, PackManifest, PackPoint } from "../src/content/schema.ts";

type OutlinePoint = { id?: string; title?: string; question?: string };
type OutlineChapter = { title?: string; points: OutlinePoint[] };
type Outline = { pack: string; book?: string; prefix?: string; chapters: OutlineChapter[] };

const repoRoot = process.cwd();
const contentRoot = join(repoRoot, "public", "content");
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

function skeleton(id: string, title: string, question: string | undefined): PackPoint {
  return {
    id,
    no: 0,
    title,
    question: question ?? "TODO：这一屏在问什么（写成一句带数字的问句）？",
    params: [
      { key: "k", label: "系数 k", min: 1, max: 10, step: 1, unit: "", default: 2 },
    ],
    figure: {
      xLabel: "输入 x",
      yLabel: "输出 y",
      from: "0",
      to: "10",
      count: 240,
      curves: [
        { label: "y = kx", expr: "k*x" },
        { label: "y = x", expr: "x", dashed: true },
      ],
    },
    readouts: [
      { label: "x=1 处的 y", expr: "k", digits: 2, warnWhen: "k<=1" },
      { label: "y 与 x 的比值", expr: "k", digits: 2 },
    ],
    conclusion: "TODO：一句话说清这一屏的关系。",
    fail: {
      params: { k: 1 },
      when: "k<=1",
      note: "TODO：反例说明了什么。",
    },
  };
}

const args = argsOf(process.argv.slice(2));
const outlinePath = args.get("outline");
if (typeof outlinePath !== "string") {
  console.error("用法：node scripts/book-import.ts --outline <目录.json> [--out <草稿目录>]");
  process.exit(2);
}

const outline = readJson<Outline>(outlinePath);
const manifest = readJson<PackManifest>(join(contentRoot, "index.json"));
const packs = manifest.packs.map((entry) =>
  readJson<CoursePack>(join(contentRoot, entry.path)),
);
const target = packs.find((pack) => pack.id === outline.pack);
if (!target) {
  console.error(`清单里没有包 ${outline.pack}；现有：${packs.map((pack) => pack.id).join("、")}`);
  process.exit(2);
}

const existing = new Set(target.points.map((point) => point.id));
const prefix = outline.prefix ?? outline.pack;
const outDir = args.get("out");
if (typeof outDir === "string") mkdirSync(outDir, { recursive: true });

const drafts: Array<{ file: string; point: PackPoint }> = [];
const skipped: string[] = [];
const failures: string[] = [];
let todo = 0;

outline.chapters.forEach((chapter, chapterIndex) => {
  chapter.points.forEach((candidate, pointIndex) => {
    const id = candidate.id ?? `${prefix}-c${chapterIndex + 1}p${pointIndex + 1}`;
    if (existing.has(id)) {
      skipped.push(id);
      return;
    }
    const title = candidate.title ?? `${chapter.title ?? `第 ${chapterIndex + 1} 章`} · 知识点 ${pointIndex + 1}`;
    const point = skeleton(id, title, candidate.question);
    const origin = originFrom(
      outline.book,
      chapter.title ?? `第 ${chapterIndex + 1} 章`,
      candidate.section,
      candidate.page === undefined ? undefined : String(candidate.page),
    );
    if (origin) point.origin = origin;
    point.no = Math.max(0, ...target.points.map((one) => one.no)) + drafts.length + 1;
    const check = checkPoint(point, outline.pack, packs);
    todo += ["question", "conclusion", "fail.note"].filter((key) => {
      const text = key === "fail.note" ? point.fail.note : key === "question" ? point.question : point.conclusion;
      return (text ?? "").includes("TODO");
    }).length;
    if (!checkPassed(check)) {
      failures.push(`${id}：${check.issues.map((issue) => issue.text).join("；")}`);
      return;
    }
    drafts.push({ file: `${id.replace(/[^a-z0-9-]/gi, "-")}.json`, point });
  });
});

for (const draft of drafts) {
  if (typeof outDir === "string") {
    writeFileSync(join(outDir, draft.file), JSON.stringify({ pack: outline.pack, ...draft.point }, null, 2) + "\n");
  }
}

console.log(`教材：${outline.book ?? "(未写)"} → 包 ${outline.pack}（现有 ${target.points.length} 点）`);
console.log(`共 ${outline.chapters.length} 章，${outline.chapters.reduce((sum, chapter) => sum + chapter.points.length, 0)} 个候选点`);
console.log(`新草稿 ${drafts.length} 份；已存在跳过 ${skipped.length} 个${skipped.length ? `（${skipped.join("、")}）` : ""}`);
if (failures.length > 0) {
  console.log(`\n骨架没过体检的 ${failures.length} 份（这不该发生，先修骨架模板）：`);
  for (const one of failures) console.log(`  ✗ ${one}`);
}
if (drafts.length > 0) {
  console.log(`\n每份草稿还有 ${todo > 0 ? "TODO 要填" : "字段要按书改"}：question / conclusion / 公式与反例 note`);
  if (typeof outDir === "string") {
    console.log(`已写 ${drafts.length} 份到 ${outDir}`);
    console.log(`下一步：node scripts/content-batch.ts --dir ${outDir}`);
  } else {
    console.log("（dry-run：加 --out <目录> 才写草稿）");
  }
}
process.exit(failures.length > 0 ? 1 : 0);

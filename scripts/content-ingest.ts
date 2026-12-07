/**
 * 多模态导入 CLI：书（PDF）、课件（PPTX）、视频（字幕）、讲义（Markdown）→ 章骨架 → 草稿。
 *
 * 用法：
 *   npm run content:ingest -- --source docs/books/example-lesson.md --pack dsp
 *   npm run content:ingest -- --source 某课件.pptx --pack circuit --preview
 *   npm run content:ingest -- --source 某讲座.mp4 --pack signals   # 读同名 .srt/.vtt
 *
 * 只产出「骨架草稿」；公式、图、读数、反例仍需人补（脚手架会逐条拦）。
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  bookNameFromDir,
  decodeXmlEntities,
  detectKind,
  isUnderDir,
  outlineFromMarkdown,
  outlineFromPdfPagesJson,
  outlineFromPdfPages,
  outlineFromPptxSlides,
  outlineFromSrt,
  outlineFromVtt,
  stemOf,
  textsFromSlideXml,
  type IngestOptions,
  type IngestOutline,
  isIngestSource,
  type SourceKind,
} from "../src/content/ingest.ts";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..");
const defaultOut = join(repoRoot, "docs", "drafts");

interface Args {
  source: string;
  pages?: string;
  dir?: string;
  pack: string;
  out: string;
  book?: string;
  prefix?: string;
  max?: number;
  preview: boolean;
}

function parseArgs(argv: string[]): Args {
  const parsed: Record<string, string> = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) throw new Error(`看不懂这个参数：${token}`);
    const key = token.slice(2);
    if (key === "preview") {
      parsed.preview = "1";
      continue;
    }
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) throw new Error(`参数 ${token} 后面没有值`);
    parsed[key] = value;
    index += 1;
  }
  if (!parsed.source && !parsed.dir && !parsed.pages) {
    throw new Error("缺少 --source <文件>、--dir <文件夹> 或 --pages <逐页文本 JSON>");
  }
  return {
    source: parsed.source ? resolve(parsed.source) : "",
    pages: parsed.pages ? resolve(parsed.pages) : undefined,
    dir: parsed.dir ? resolve(parsed.dir) : undefined,
    pack: parsed.pack ?? "",
    out: resolve(parsed.out ?? defaultOut),
    book: parsed.book,
    prefix: parsed.prefix,
    max: parsed.max ? Number.parseInt(parsed.max, 10) : undefined,
    preview: parsed.preview === "1",
  };
}

/** pptx 是 zip：用系统自带的 bsdtar 解到临时目录，再按 slide 序号读 XML。 */
function slidesFromPptx(file: string): { index: number; title: string; lines: string[] }[] {
  const temp = mkdtempSync(join(tmpdir(), "commlab-pptx-"));
  try {
    try {
      execFileSync("tar", ["-xf", file, "-C", temp], { stdio: "ignore" });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`解开 .pptx 失败（${file}）：${message}`);
    }
    const slidesDir = join(temp, "ppt", "slides");
    if (!existsSync(slidesDir)) throw new Error("这个 .pptx 里没有 ppt/slides（可能不是 PowerPoint 文件）");
    const files = readdirSync(slidesDir)
      .filter((name) => /^slide\d+\.xml$/.test(name))
      .sort(
        (left, right) =>
          Number.parseInt(left.replace(/\D/g, ""), 10) - Number.parseInt(right.replace(/\D/g, ""), 10),
      );
    return files.map((name) => {
      const xml = readFileSync(join(slidesDir, name), "utf8");
      const texts = textsFromSlideXml(xml).map((text) => decodeXmlEntities(text));
      return {
        index: Number.parseInt(name.replace(/\D/g, ""), 10),
        title: texts[0] ?? "",
        lines: texts.slice(1),
      };
    });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/** PDF 用本机的 pypdf（python）抽每页文字；CI 不跑这条路径，抽不出来就明确报错。 */
function pagesFromPdf(file: string): string[] {
  // Windows 上 python 的 stdout 是 GBK，直接 print 生僻字会崩；写成 UTF-8 文件再读。
  const temp = mkdtempSync(join(tmpdir(), "commlab-pdf-"));
  const jsonFile = join(temp, "pages.json");
  const script = [
    "import json, sys",
    "from pypdf import PdfReader",
    "reader = PdfReader(sys.argv[1])",
    "pages = [page.extract_text() or '' for page in reader.pages]",
    "with open(sys.argv[2], 'w', encoding='utf-8') as handle:",
    "    json.dump(pages, handle, ensure_ascii=False)",
  ].join("\n");
  try {
    execFileSync("python", ["-c", script, file, jsonFile], { stdio: "ignore", maxBuffer: 64 * 1024 * 1024 });
    const pages = JSON.parse(readFileSync(jsonFile, "utf8")) as string[];
    if (!Array.isArray(pages) || pages.length === 0) throw new Error("pypdf 抽出来 0 页");
    return pages;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `PDF 抽文字失败（本机需要 python + pypdf）：${message}\n` +
        "可以先用 Office/Edge 把 PDF 另存成文本或 Markdown，再用 --source 指向文本。",
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/** 视频本身不产文字：找同名 .srt / .vtt 字幕；没有就明确说该怎么办。 */
function outlineFromVideo(file: string, options: IngestOptions): IngestOutline {
  const stem = stemOf(file);
  const dir = dirname(file);
  const candidates = [
    join(dir, `${stem}.srt`),
    join(dir, `${stem}.vtt`),
    join(dir, `${stem}.zh.srt`),
    join(dir, `${stem}.zh-CN.srt`),
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error(
      `视频没有字幕：${file}\n` +
        "先把字幕放到同目录同名文件（.srt/.vtt），例如 ffmpeg 抽字幕，或用本机转写；\n" +
        "也可以用 --source 直接指向字幕文件。",
    );
  }
  const text = readFileSync(found, "utf8");
  return found.toLowerCase().endsWith(".vtt")
    ? outlineFromVtt(text, { ...options, book: options.book ?? stem })
    : outlineFromSrt(text, { ...options, book: options.book ?? stem });
}

function buildOutline(kind: SourceKind, file: string, options: IngestOptions): IngestOutline {
  switch (kind) {
    case "markdown":
    case "text":
      return outlineFromMarkdown(readFileSync(file, "utf8"), { ...options, book: options.book ?? stemOf(file) });
    case "srt":
      return outlineFromSrt(readFileSync(file, "utf8"), { ...options, book: options.book ?? stemOf(file) });
    case "vtt":
      return outlineFromVtt(readFileSync(file, "utf8"), { ...options, book: options.book ?? stemOf(file) });
    case "pptx": {
      const slides = slidesFromPptx(file);
      return outlineFromPptxSlides(slides, { ...options, book: options.book ?? stemOf(file) });
    }
    case "pdf":
      return outlineFromPdfPages(pagesFromPdf(file), { ...options, book: options.book ?? stemOf(file) });
    case "video":
      return outlineFromVideo(file, options);
    case "outline":
      return JSON.parse(readFileSync(file, "utf8")) as IngestOutline;
    default:
      throw new Error(
        `不支持这个来源：${file}\n` +
          "支持：PDF（书）、PPTX（课件）、MP4/MKV（+同名字幕）、Markdown/TXT（讲义）、SRT/VTT（字幕）、JSON（已有目录）。",
      );
  }
}

function printOutline(outline: IngestOutline): void {
  const points = outline.chapters.reduce((sum, chapter) => sum + chapter.points.length, 0);
  console.log(`章：${outline.chapters.length}，候选点：${points}`);
  for (const chapter of outline.chapters) {
    console.log(`\n## ${chapter.title}（${chapter.points.length} 个候选点）`);
    for (const point of chapter.points.slice(0, 8)) {
      console.log(`  - ${point.title}`);
    }
    if (chapter.points.length > 8) console.log(`  …还有 ${chapter.points.length - 8} 个`);
  }
}

function ingestOne(
  source: string,
  args: Args,
  out: string,
  derivedPrefix?: string,
  outlineOverride?: IngestOutline,
): number {
  const kind = detectKind(source);
  let outline: IngestOutline;
  try {
    outline =
      outlineOverride ??
      buildOutline(kind, source, {
        book: args.book,
        maxPerChapter: args.max,
        segmentLabel: "视频片段",
      });
  } catch (error) {
    console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }

  if (args.pack) outline.pack = args.pack;
  const prefix = derivedPrefix ?? args.prefix;
  if (prefix) outline.prefix = prefix;

  console.log(`来源类型：${outlineOverride ? "pdf（逐页文本 JSON）" : kind}`);
  printOutline(outline);

  if (args.preview) {
    console.log("\n（--preview：只打印，不写草稿）");
    return 0;
  }

  mkdirSync(out, { recursive: true });
  const outlineFile = join(out, `${stemOf(source)}.outline.json`);
  writeFileSync(outlineFile, `${JSON.stringify(outline, null, 2)}\n`, "utf8");
  console.log(`\n目录已写：${outlineFile}`);

  try {
    const output = execFileSync(
      process.execPath,
      [join(repoRoot, "scripts", "book-import.ts"), "--outline", outlineFile, "--out", out],
      { encoding: "utf8" },
    );
    console.log(output.trimEnd());
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`\n✗ 生成草稿失败：${message}`);
    console.error("先补 --pack，或检查目录 JSON 的 chapters 是否为空。");
    return 1;
  }
  return 0;
}

/** 文件夹模式：递归找出所有能导入的文件；跳过 out 自己，免得把草稿又导一遍。 */
function walkSources(root: string, skip: string): { file: string; rel: string }[] {
  const found: { file: string; rel: string }[] = [];
  const walk = (dir: string, prefix: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const full = join(dir, entry.name);
      if (isUnderDir(skip, full)) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(full, rel);
      else if (entry.isFile() && isIngestSource(full)) found.push({ file: full, rel });
    }
  };
  walk(root, "");
  return found.sort((left, right) => left.rel.localeCompare(right.rel));
}

/** 同一本书的多章各自生成 id（`<prefix>-c1p1`），前缀取相对路径，避免章章撞号。 */
function sourcePrefix(rel: string): string {
  const slug = rel
    .replace(/\.[^./]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "src";
}

/** 按相对路径分目录落草稿：`ch1/a.md` → `<out>/ch1/a/`。 */
function draftDirFor(out: string, rel: string, file: string): string {
  const slash = rel.lastIndexOf("/");
  return slash < 0 ? join(out, stemOf(file)) : join(out, rel.slice(0, slash), stemOf(file));
}

function main(): number {
  let args: Args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
    console.error(
      "用法：npm run content:ingest -- --source <文件> | --pages <逐页文本 JSON> | --dir <文件夹> [--pack <id>] [--out <目录>] [--preview]",
    );
    return 1;
  }

  const publicRoot = join(repoRoot, "public");
  if (isUnderDir(publicRoot, args.out)) {
    console.error(`✗ --out 不能落在发布目录里：${args.out}`);
    console.error("草稿会被一起发布出去；请换一个目录（例如 docs/drafts 或 D:/tmp/drafts）。");
    return 1;
  }

  if (args.pages) {
    let outline: IngestOutline;
    try {
      outline = outlineFromPdfPagesJson(readFileSync(args.pages, "utf8"), {
        book: args.book,
        maxPerChapter: args.max,
      });
    } catch (error) {
      console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
      return 1;
    }
    const code = ingestOne(args.pages, args, args.out, undefined, outline);
    if (code === 0 && !args.preview) {
      console.log(`\n下一步：npm run content:batch -- --dir ${args.out}`);
    }
    return code;
  }

  if (args.dir) {
    if (!existsSync(args.dir)) {
      console.error(`✗ 读不到文件夹：${args.dir}`);
      return 1;
    }
    const sources = walkSources(args.dir, args.out);
    if (sources.length === 0) {
      console.error(`! ${args.dir} 里没有能导入的文件（md/srt/vtt/pptx/pdf/视频）`);
      return 1;
    }
    console.log(`文件夹：${args.dir}`);
    console.log(`找到 ${sources.length} 份来源：`);
    const book = args.book ?? bookNameFromDir(args.dir);
    if (book && !args.book) console.log(`书名：${book}（取自文件夹名，可用 --book 覆盖）`);
    const perFileArgs = book ? { ...args, book } : args;
    let failed = 0;
    for (const source of sources) {
      console.log(`\n=== ${source.rel} ===`);
      const draftDir = draftDirFor(args.out, source.rel, source.file);
      const prefix = args.prefix ?? sourcePrefix(source.rel);
      if (ingestOne(source.file, perFileArgs, draftDir, prefix) !== 0) failed += 1;
    }
    if (failed > 0) {
      console.error(`\n✗ ${failed} / ${sources.length} 份没有生成草稿`);
      return 1;
    }
    console.log(`\n✓ ${sources.length} 份都生成了草稿`);
    if (!args.preview) console.log(`\n下一步：npm run content:batch -- --dir ${args.out} --recursive`);
    return 0;
  }

  const code = ingestOne(args.source, args, args.out);
  if (code === 0 && !args.preview) console.log(`\n下一步：npm run content:batch -- --dir ${args.out}`);
  return code;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}

export { buildOutline, parseArgs };

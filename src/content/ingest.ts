/**
 * 多模态导入：把 PDF / 课件 / 视频字幕 / 讲义 Markdown 变成「章的骨架」。
 *
 * 这一层只做「读出来的文字 → 章节 + 候选点」，不做知识点判定：
 * 候选点只是草稿，真正的公式、参数、图、读数、反例仍由人（或脚手架）补。
 * 目的很窄——让人从「盯着一本书想从哪开始」变成「在一张表上删改」。
 */

export type SourceKind =
  | "outline"
  | "markdown"
  | "text"
  | "srt"
  | "vtt"
  | "pptx"
  | "pdf"
  | "video"
  | "unknown";

export interface IngestPoint {
  id?: string;
  title: string;
  question?: string;
  /** 所属小节标题（Markdown 的 ## 级），导入草稿时写进出处。 */
  section?: string;
  /** 来源页码（PDF 按页抽字时可填），导入草稿时写进出处。 */
  page?: number;
}

export interface IngestChapter {
  title: string;
  points: IngestPoint[];
}

export interface IngestOutline {
  pack?: string;
  book?: string;
  prefix?: string;
  chapters: IngestChapter[];
}

export interface IngestOptions {
  /** 整本书的名字，缺省用来源文件名。 */
  book?: string;
  /** 一章最多收多少个候选点。 */
  maxPerChapter?: number;
  /** 视频字幕的章节名，缺省「视频片段」。 */
  segmentLabel?: string;
}

const DEFAULT_MAX = 8;

/** 能导入的来源：文本、字幕、课件、文档、视频都算；目录 JSON（outline）不算。 */
export function isIngestSource(filePath: string): boolean {
  const kind = detectKind(filePath);
  return kind !== "unknown" && kind !== "outline";
}

/**
 * 文件夹导入时默认拿它当书名：去掉末尾分隔符，取最后一段。
 * 一本书按章拆成多个文件放进一个文件夹时，书名应该只有一个。
 */
export function bookNameFromDir(dir: string): string | undefined {
  const trimmed = dir.replace(/[\\/]+$/, "");
  if (!trimmed || /^[A-Za-z]:$/.test(trimmed) || trimmed === "/") return undefined;
  const name = trimmed.split(/[\\/]/).pop()?.trim();
  return name ? name : undefined;
}

export function detectKind(filePath: string): SourceKind {
  const lower = filePath.toLowerCase();
  const dot = lower.lastIndexOf(".");
  const ext = dot >= 0 ? lower.slice(dot + 1) : "";
  switch (ext) {
    case "json":
      return "outline";
    case "md":
    case "markdown":
      return "markdown";
    case "txt":
      return "text";
    case "srt":
      return "srt";
    case "vtt":
      return "vtt";
    case "pptx":
      return "pptx";
    case "pdf":
      return "pdf";
    case "mp4":
    case "mkv":
    case "mov":
    case "webm":
    case "m4v":
      return "video";
    default:
      return "unknown";
  }
}

/** 从路径里取不带扩展名的文件名。 */
export function stemOf(filePath: string): string {
  const base = filePath.replace(/\\/g, "/").split("/").pop() ?? filePath;
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(0, dot) : base;
}

/**
 * 目标路径是否落在某个目录里（含目录本身）。
 * 只做字符串规整（斜杠、尾斜杠、Windows 大小写），不解析 `..`——调用方先把路径 resolve 好，
 * 这样草稿目录检查不依赖任何 node:path。
 */
export function isUnderDir(dir: string, target: string): boolean {
  const norm = (value: string) => value.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  const base = norm(dir);
  const path = norm(target);
  if (!base) return true;
  return path === base || path.startsWith(`${base}/`);
}

function tidy(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function clipPoint(title: string): string {
  return title.length > 60 ? `${title.slice(0, 57)}…` : title;
}

/** 占位问题：导入只负责骨架，真正的问句要人来写。 */
function placeholderQuestion(title: string): string {
  return `TODO：${clipPoint(title)}——这一屏在问什么（写成一句带数字的问句）？`;
}

function blankOutline(book: string | undefined, chapters: IngestChapter[]): IngestOutline {
  return { book, chapters };
}

/**
 * 讲义 / 纯文本：标题行（# / ## / ###）切章，项目符号切点。
 * 没有标题时整篇算一章，没有项目符号时按空行切段。
 */
export function outlineFromMarkdown(text: string, options: IngestOptions = {}): IngestOutline {
  const max = options.maxPerChapter ?? DEFAULT_MAX;
  const lines = text.replace(/\r\n?/g, "\n").split("\n");

  type Heading = { level: number; title: string; index: number };
  const headings: Heading[] = [];
  const headingAt = new Map<number, Heading>();
  lines.forEach((line, index) => {
    const match = /^(#{1,4})\s+(.+?)\s*$/.exec(line);
    if (!match) return;
    const heading = { level: match[1].length, title: tidy(match[2]), index };
    headings.push(heading);
    headingAt.set(index, heading);
  });

  const levels = headings.map((heading) => heading.level);
  const chapterLevel = levels.length === 0 ? 0 : Math.min(...levels);

  const chapters: IngestChapter[] = [];
  let chapter: IngestChapter | null = null;
  let section: string | undefined;
  let pending: Array<{ title: string; section?: string }> = [];

  const flushPoints = (): void => {
    if (!chapter) return;
    const seen = new Set(chapter.points.map((point) => point.title));
    for (const item of pending) {
      if (chapter.points.length >= max) break;
      if (seen.has(item.title)) continue;
      seen.add(item.title);
      chapter.points.push({
        title: clipPoint(item.title),
        question: placeholderQuestion(item.title),
        ...(item.section ? { section: item.section } : {}),
      });
    }
    pending = [];
  };

  const startChapter = (title: string): void => {
    flushPoints();
    section = undefined;
    chapter = { title: title || "整篇", points: [] };
    chapters.push(chapter);
  };

  if (headings.length === 0) startChapter(options.book ?? "整篇");

  for (let index = 0; index < lines.length; index += 1) {
    const heading = headingAt.get(index);
    if (heading) {
      if (heading.level === chapterLevel) {
        startChapter(heading.title);
      } else if (heading.level > chapterLevel) {
        section = heading.title;
      }
      continue;
    }
    if (!chapter) continue;
    const bullet = /^\s*(?:[-*+]|\d+[.)])\s+(.+)$/.exec(lines[index]);
    if (bullet) {
      const title = tidy(bullet[1]);
      if (title.length >= 2) pending.push({ title, section });
      continue;
    }
    const trimmed = tidy(lines[index]);
    const markupish = /^[|<>{}()=+*#]/.test(trimmed) || trimmed.startsWith("[");
    if (trimmed.length >= 8 && !markupish) pending.push({ title: trimmed, section });
    if (trimmed.length === 0) flushPoints();
  }
  flushPoints();

  if (chapters.length === 0) startChapter(options.book ?? "整篇");
  return blankOutline(options.book, chapters);
}

/** 视频字幕（.srt）：一条字幕一个候选点，标题带起始时间，方便回看原片。 */
export function outlineFromSrt(text: string, options: IngestOptions = {}): IngestOutline {
  const max = options.maxPerChapter ?? 40;
  const label = options.segmentLabel ?? "视频片段";
  const blocks = text.replace(/\r\n?/g, "\n").split(/\n{2,}/);
  const points: IngestPoint[] = [];
  const seen = new Set<string>();

  for (const block of blocks) {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    const timeIndex = lines.findIndex((line) => line.includes("-->"));
    if (timeIndex < 0) continue;
    const start = (lines[timeIndex].split("-->")[0] ?? "").trim();
    const body = lines.slice(timeIndex + 1).join(" ").trim();
    if (body.length < 4) continue;
    if (seen.has(body)) continue;
    seen.add(body);
    points.push({ title: clipPoint(`${start} ${body}`), question: placeholderQuestion(body) });
    if (points.length >= max) break;
  }

  return blankOutline(options.book, [{ title: label, points }]);
}

/** WebVTT（.vtt）：与 srt 同一套思路，只是时间行带毫秒点号、cue 可能带设置。 */
export function outlineFromVtt(text: string, options: IngestOptions = {}): IngestOutline {
  const max = options.maxPerChapter ?? 40;
  const label = options.segmentLabel ?? "视频片段";
  const blocks = text.replace(/\r\n?/g, "\n").split(/\n{2,}/);
  const points: IngestPoint[] = [];
  const seen = new Set<string>();

  for (const block of blocks) {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines[0] === "WEBVTT") continue;
    const timeIndex = lines.findIndex((line) => line.includes("-->"));
    if (timeIndex < 0) continue;
    const start = (lines[timeIndex].split("-->")[0] ?? "").trim();
    const body = lines.slice(timeIndex + 1).join(" ").trim();
    if (body.length < 4) continue;
    if (seen.has(body)) continue;
    seen.add(body);
    points.push({ title: clipPoint(`${start} ${body}`), question: placeholderQuestion(body) });
    if (points.length >= max) break;
  }

  return blankOutline(options.book, [{ title: label, points }]);
}

/** 课件（.pptx）：一张幻灯片一个候选点；每 12 张合成一章，标题取首张。 */
/**
 * 把「逐页文本 JSON」变成目录草稿的收口函数。
 *
 * 纯 Node 没有 PDF 解析器，书稿扫描件一般先在外部转好：
 * `python -c` + PyMuPDF、或 `pdftotext -layout` 再自行拼 JSON。
 * 这里只认文本，不碰二进制：
 *
 *   { "pages": [ { "text": "第一页…" }, { "lines": ["行一", "行二"] } ] }
 *
 * 空页会被跳过；页码用 pages 的下标 + 1，和 outlineFromPdfPages 的约定一致。
 */
export function outlineFromPdfPagesJson(
  pagesJson: string,
  options: IngestOptions = {},
): IngestOutline {
  let payload: unknown;
  try {
    payload = JSON.parse(pagesJson);
  } catch {
    throw new Error("pages JSON 解析失败：不是合法的 JSON 文本");
  }
  const pages = (payload as { pages?: unknown })?.pages;
  if (!Array.isArray(pages)) {
    throw new Error("pages JSON 应为 {pages:[{text|lines:[...]}]}");
  }
  const texts = pages.map((page) => {
    if (typeof page === "string") return page;
    const item = page as { text?: unknown; lines?: unknown };
    if (Array.isArray(item?.lines)) {
      return item.lines.filter((line): line is string => typeof line === "string").join("\n");
    }
    if (typeof item?.text === "string") return item.text;
    throw new Error("pages JSON 应为 {pages:[{text|lines:[...]}]}");
  });
  return outlineFromPdfPages(texts, options);
}

export function outlineFromPptxSlides(
  slides: { index: number; title: string; lines: string[] }[],
  options: IngestOptions = {},
): IngestOutline {
  const max = options.maxPerChapter ?? 12;
  const chapters: IngestChapter[] = [];
  let chapter: IngestChapter | null = null;

  for (const slide of slides) {
    const title = tidy(slide.title) || tidy(slide.lines[0] ?? "") || `幻灯片 ${slide.index}`;
    if (!chapter || chapter.points.length >= max) {
      chapter = { title: `课件 · 从「${clipPoint(title)}」开始`, points: [] };
      chapters.push(chapter);
    }
    chapter.points.push({ title: clipPoint(title), question: placeholderQuestion(title) });
  }

  return blankOutline(options.book, chapters.length > 0 ? chapters : [{ title: "课件", points: [] }]);
}

/**
 * PDF：先按「第X章 / 第X节」切章，再在每章里挑候选点（问句优先，其次带数字的陈述句）。
 * 抽出来的文字排版很脏（一句话常被硬折成几行），所以先拼回段落再按句末标点切。
 */
export function outlineFromPdfPages(pages: string[], options: IngestOptions = {}): IngestOutline {
  const max = options.maxPerChapter ?? 6;
  const chapterPattern = /^\s*第\s*[一二三四五六七八九十百零〇0-9]{1,4}\s*[章节部分篇]\s*[、.：: ]?/;

  interface Build {
    title: string;
    entries: Array<{ text: string; page: number }>;
  }
  const builds: Build[] = [];
  let current: Build | null = null;

  pages.forEach((page, pageIndex) => {
    const lines = page
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map(tidy)
      .filter(Boolean);
    for (const line of lines) {
      if (chapterPattern.test(line) && line.length <= 40) {
        current = { title: line, entries: [] };
        builds.push(current);
        continue;
      }
      if (!current) {
        current = { title: options.book ? `${options.book} · 正文` : "正文", entries: [] };
        builds.push(current);
      }
      current.entries.push({ text: line, page: pageIndex + 1 });
    }
  });
  if (builds.length === 0) builds.push({ title: options.book ?? "整篇", entries: [] });

  return blankOutline(
    options.book,
    builds.map((build) => {
      // PDF 抽出来的行经常是一句被硬折成好几行：先拼回去，再按句末标点切。
      const parts = build.entries.map((entry) => ({ text: entry.text.replace(/\s+/g, " "), page: entry.page }));
      const joined = parts.map((part) => part.text).join("");
      const pageAt = (offset: number): number => {
        let across = 0;
        for (const part of parts) {
          if (offset < across + part.text.length) return part.page;
          across += part.text.length;
        }
        return parts[parts.length - 1]?.page ?? 1;
      };
      const seen = new Set<string>();
      const questions: Array<{ text: string; page: number }> = [];
      const statements: Array<{ text: string; page: number }> = [];
      let cursor = 0;
      for (const raw of joined.split(/(?<=[。！？!?])/)) {
        const start = joined.indexOf(raw, cursor);
        cursor = start + raw.length;
        const sentence = raw.trim();
        if (sentence.length < 12 || sentence.length > 120) continue;
        if (seen.has(sentence)) continue;
        seen.add(sentence);
        const page = pageAt(start + raw.indexOf(sentence));
        if (/[？?]$/.test(sentence)) questions.push({ text: sentence, page });
        else if (/[0-9]/.test(sentence)) statements.push({ text: sentence, page });
      }
      const picked = [...questions, ...statements].slice(0, max);
      return {
        title: build.title,
        points: picked.map((item) => ({
          title: clipPoint(item.text),
          question: /[？?]$/.test(item.text) ? item.text : placeholderQuestion(item.text),
          page: item.page,
        })),
      };
    }),
  );
}

/** 解 pptx 里的 XML 实体，够用即可。 */
export function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

/** 把一段 slide XML 里的 `<a:t>` 文本按顺序抽出来。 */
export function textsFromSlideXml(xml: string): string[] {
  const texts: string[] = [];
  const pattern = /<a:t>([\s\S]*?)<\/a:t>/g;
  let match = pattern.exec(xml);
  while (match) {
    const text = tidy(decodeXmlEntities(match[1]));
    if (text) texts.push(text);
    match = pattern.exec(xml);
  }
  return texts;
}

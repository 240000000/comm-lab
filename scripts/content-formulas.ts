#!/usr/bin/env node
/**
 * 把讲义/教材文本里的行内公式列出来，人工确认后填进内容包。
 *
 * 用法：npm run content:formulas -- --source docs/books/xxx.txt [--equations]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import {
  extractEquations,
  extractFormulaSections,
  extractFormulas,
  sectionsToOutline,
} from "../src/content/formulas.ts";

function option(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const source = option("source");
if (!source) {
  console.error("用法：npm run content:formulas -- --source <讲义.txt>");
  process.exit(1);
}

let text: string;
try {
  text = readFileSync(source, "utf8");
} catch (error) {
  console.error(`读不到 ${source}：${(error as Error).message}`);
  process.exit(1);
}

const formulas = extractFormulas(text);
console.log(`从 ${source} 里抽出 ${formulas.length} 条行内公式（\\( ... \\)）：`);
for (const [index, formula] of formulas.entries()) {
  console.log(`${index + 1}. ${formula}`);
}
if (formulas.length === 0) {
  console.log("一条都没有：只认 \\( ... \\)，$...$ 或 \\[...\\] 请先转成行内写法。");
}
if (process.argv.includes("--equations")) {
  const drafts = extractEquations(text);
  console.log(`\n从纯文本里认出 ${drafts.length} 条整行等式草稿（人工确认后再走 content:new）：`);
  for (const [index, draft] of drafts.entries()) {
    console.log(`${index + 1}. ${draft.name} = ${draft.expr}`);
  }
  if (drafts.length === 0) console.log("  一条都没有：只认整行「符号 = ASCII 表达式」。");
}
const sections = extractFormulaSections(text);
if (sections.length > 1) {
  console.log("\n按章节归组（填内容时按节找）：");
  for (const section of sections) {
    console.log(`- ${section.chapter || "（未归章）"}：${section.formulas.length} 条`);
    for (const formula of section.formulas) console.log(`  · ${formula}`);
  }
}

if (process.argv.includes("--sections")) {
  const pack = option("pack");
  const outDir = option("out") ?? "docs/drafts";
  if (!pack) {
    console.error("--sections 需要 --pack <包 id>：骨架要知道落进哪一门课。");
    process.exit(1);
  }
  const name = basename(source).replace(/\.[^.]+$/, "");
  const outline = { pack, book: name, ...sectionsToOutline(sections) };
  const path = join(outDir, `${name}.outline.json`);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path, `${JSON.stringify(outline, null, 2)}\n`, "utf8");
  const points = outline.chapters.reduce((sum, chapter) => sum + chapter.points.length, 0);
  console.log(`\n已写 ${path}：${outline.chapters.length} 章、${points} 个候选点（骨架，待补问题与图）。`);
  console.log(`下一步：npm run content:book -- --outline ${path}`);
}

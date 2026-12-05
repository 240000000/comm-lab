#!/usr/bin/env node
/**
 * 把讲义/教材文本里的行内公式列出来，人工确认后填进内容包。
 *
 * 用法：npm run content:formulas -- --source docs/books/xxx.txt
 */
import { readFileSync } from "node:fs";
import { extractFormulaSections, extractFormulas } from "../src/content/formulas.ts";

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
const sections = extractFormulaSections(text);
if (sections.length > 1) {
  console.log("\n按章节归组（填内容时按节找）：");
  for (const section of sections) {
    console.log(`- ${section.chapter || "（未归章）"}：${section.formulas.length} 条`);
    for (const formula of section.formulas) console.log(`  · ${formula}`);
  }
}

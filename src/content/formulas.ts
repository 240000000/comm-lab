/**
 * 从讲义、教材文本里把行内公式捞出来。
 *
 * 只认 `\( ... \)` 这一种写法：课件导出、OCR 之后常见，纯文本也读得懂；
 * `$...$` 与 `\[...\]` 不做猜测——作者真要机器替他从 PDF 里抽公式，
 * 先拿这里抽出来的清单人工确认，再填进 question 或 conclusion。
 */

/** 公式正文最短长度（去掉首尾空白后），太短的多半是噪声。 */
const MIN_BODY = 3

/** 一次最多返回多少条，避免一页公式把输出刷满。 */
const MAX_FOUND = 50

/** 归章时最多扫多少条（含重复），防止长文里同一公式反复出现拖慢。 */
const MAX_SCANNED = 200

type Scanned = { body: string; start: number }

/**
 * 扫出所有 `\( ... \)` 及其在原文里的起点。
 *
 * - 括号嵌套按深度配对（`\( a + \( b \) \)` 只算最外层一条）；
 * - 没配对的 `\(` 直接停，不猜后半截；
 * - 空白只在首尾去掉，公式内部的空格原样保留。
 */
function scanFormulas(text: string): Scanned[] {
  const found: Scanned[] = []
  let cursor = 0
  while (found.length < MAX_SCANNED) {
    const open = text.indexOf('\\(', cursor)
    if (open < 0) break
    let index = open + 2
    let depth = 1
    while (index < text.length) {
      if (text.startsWith('\\(', index)) {
        depth += 1
        index += 2
        continue
      }
      if (text.startsWith('\\)', index)) {
        depth -= 1
        index += 2
        if (depth === 0) break
        continue
      }
      index += 1
    }
    if (depth !== 0) break
    const body = text.slice(open + 2, index - 2).trim()
    cursor = index
    if (body.length < MIN_BODY) continue
    found.push({ body, start: open })
  }
  return found
}

/**
 * 抽出 `\( ... \)` 里的表达式，按出现顺序去重。
 */
export function extractFormulas(text: string): string[] {
  const seen = new Set<string>()
  const found: string[] = []
  for (const item of scanFormulas(text)) {
    if (found.length >= MAX_FOUND) break
    if (seen.has(item.body)) continue
    seen.add(item.body)
    found.push(item.body)
  }
  return found
}

/** 一章的公式清单；`chapter` 为空串表示出现在第一个标题之前（未归章）。 */
export type FormulaSection = {
  chapter: string
  formulas: string[]
}

/** 认标题：Markdown 的 `#` 到 `######`，以及「第一章」「第 3 节」这类中文编号。 */
function headingsOf(text: string): { at: number; title: string }[] {
  const headings: { at: number; title: string }[] = []
  let at = 0
  for (const line of text.split('\n')) {
    const markdown = /^\s{0,3}#{1,6}\s+(.+?)\s*$/.exec(line)
    const numbered = /^\s*(第\s*[0-9一二三四五六七八九十百]+\s*[章节篇部][^\n]*?)\s*$/.exec(line)
    if (markdown) headings.push({ at, title: markdown[1] })
    else if (numbered) headings.push({ at, title: numbered[1] })
    at += line.length + 1
  }
  return headings
}

/**
 * 按最近的标题把公式分组：一本讲义里公式散在各节，填内容时要按节找，
 * 光给一张总清单还得自己翻。未归章的放进 `chapter: ""`。
 */
export function extractFormulaSections(text: string): FormulaSection[] {
  const headings = headingsOf(text)
  const sections: FormulaSection[] = []
  const seenIn = new Map<string, Set<string>>()
  let current: FormulaSection | null = null
  let currentTitle = ''
  let headingIndex = 0
  for (const item of scanFormulas(text)) {
    while (headingIndex < headings.length && headings[headingIndex].at <= item.start) {
      currentTitle = headings[headingIndex].title
      headingIndex += 1
    }
    if (!current || current.chapter !== currentTitle) {
      current = { chapter: currentTitle, formulas: [] }
      sections.push(current)
      seenIn.set(currentTitle, new Set())
    }
    const seen = seenIn.get(currentTitle)!
    if (seen.has(item.body)) continue
    seen.add(item.body)
    current.formulas.push(item.body)
  }
  return sections.filter((section) => section.formulas.length > 0)
}

export type FormulaPointDraft = { title: string }
export type FormulaChapterDraft = { title: string; points: FormulaPointDraft[] }
export type FormulaOutline = { chapters: FormulaChapterDraft[] }

/** 把按章归好的公式变成 book-import 能吃的骨架：一条公式一个候选点。 */
export function sectionsToOutline(sections: FormulaSection[], maxPerChapter = 8): FormulaOutline {
  const chapters: FormulaChapterDraft[] = []
  for (const section of sections) {
    const points = section.formulas
      .slice(0, Math.max(1, maxPerChapter))
      .map((formula) => ({ title: `公式：${formula}` }))
    if (points.length === 0) continue
    chapters.push({ title: section.chapter || "未归章公式", points })
  }
  return { chapters }
}


/** 一条从纯文本里认出来的等式草稿：左边符号名、右边表达式、原行。 */
export type EquationDraft = {
  /** 去掉列表符号与句尾标点后的原行。 */
  raw: string
  /** 等号左边的符号（如 y、H(s)、x[n]）。 */
  name: string
  /** 等号右边的表达式（只含 ASCII 数学字符）。 */
  expr: string
}

const EQUATION_MIN_EXPR = 1
const EQUATION_MAX_EXPR = 80
const EQUATION_MAX_FOUND = 50

/** 等式右值只收这些字符：字母数字、四则与幂、括号逗号点空白；带中文或别的符号一律当散文。 */
const EQUATION_EXPR = /^[A-Za-z0-9_+\-*/^().,\s[\]]+$/
/** 左值是一小段符号（可带括号/方括号/撇号），不含空格、不以下划线开头。 */
const EQUATION_LEFT = /^[A-Za-z][A-Za-z0-9_()[\]'′]{0,11}$/

/**
 * 从讲义纯文本里认「左边符号 = 右边表达式」的整行等式（framework-review P2 的草稿抽取）。
 *
 * 只认每行一个等式的写法，左边是符号名、右边只有 ASCII 数学字符；
 * 不收行内夹着文字的句子、`==` 比较与带中文的行。草稿要人工确认后再走 content:new。
 */
export function extractEquations(text: string): EquationDraft[] {
  const seen = new Set<string>()
  const found: EquationDraft[] = []
  for (const rawLine of text.split(/\r?\n/)) {
    if (found.length >= EQUATION_MAX_FOUND) break
    let line = rawLine.trim()
    // 去掉 md 列表符号与编号前缀（- / * / · / 1. / 1、）。
    line = line.replace(/^[-*·]\s+/, "").replace(/^\d+[.、)]\s*/, "")
    // 去掉句尾标点（句号、分号、逗号）。
    line = line.replace(/[;；,，.。]+$/, "").trim()
    if (line.length < 3 || line.length > 120) continue
    const eq = line.indexOf("=")
    if (eq <= 0 || line.indexOf("=", eq + 1) >= 0) continue
    const name = line.slice(0, eq).trim()
    const expr = line.slice(eq + 1).trim()
    if (!EQUATION_LEFT.test(name)) continue
    if (expr.length < EQUATION_MIN_EXPR || expr.length > EQUATION_MAX_EXPR) continue
    if (!EQUATION_EXPR.test(expr)) continue
    // 纯符号右值（只有一个字母）没有信息量，不要。
    if (expr.length === 1) continue
    if (seen.has(line)) continue
    seen.add(line)
    found.push({ raw: line, name, expr })
  }
  return found
}

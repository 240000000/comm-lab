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

/**
 * 抽出 `\( ... \)` 里的表达式，按出现顺序去重。
 *
 * - 括号嵌套按深度配对（`\( a + \( b \) \)` 只算最外层一条）；
 * - 没配对的 `\(` 直接停，不猜后半截；
 * - 空白只在首尾去掉，公式内部的空格原样保留。
 */
export function extractFormulas(text: string): string[] {
  const found: string[] = []
  const seen = new Set<string>()
  let cursor = 0
  while (found.length < MAX_FOUND) {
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
    if (body.length < MIN_BODY || seen.has(body)) continue
    seen.add(body)
    found.push(body)
  }
  return found
}

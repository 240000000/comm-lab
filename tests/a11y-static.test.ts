/**
 * 无障碍的静态走查：不开浏览器，只扫源码里的 JSX 标签。
 *
 * 三件最容易悄悄退化的硬约定：
 * 1) 每个 <canvas> 要么 aria-hidden（纯装饰），要么带 aria-label（图表/原页）；
 * 2) 每个 <img> 必须有 alt（可空串表示装饰图）；
 * 3) 每个 <button> 必须写 type（默认 submit 会在表单里误触发）。
 * 另外 <a> 必须有 href（没有 href 的锚点键盘聚焦不到）。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

function tsxFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...tsxFiles(path))
    else if (entry.name.endsWith('.tsx')) out.push(path)
  }
  return out
}

/** 去掉注释再扫，免得文档注释里的示例标签被当成真标签。 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

function findTags(source: string, pattern: RegExp): Array<{ tag: string; line: number }> {
  const clean = stripComments(source)
  const hits: Array<{ tag: string; line: number }> = []
  for (const match of clean.matchAll(pattern)) {
    hits.push({ tag: match[0], line: clean.slice(0, match.index ?? 0).split('\n').length })
  }
  return hits
}

function audit(): { issues: string[]; canvases: number; buttons: number } {
  const issues: string[] = []
  let canvases = 0
  let buttons = 0
  for (const file of tsxFiles(ROOT)) {
    const source = readFileSync(file, 'utf8')
    const rel = file.slice(ROOT.length).replace(/\\/g, '/')
    for (const { tag, line } of findTags(source, /<canvas\b[\s\S]*?\/?>/g)) {
      canvases += 1
      if (!/aria-hidden=/.test(tag) && !/aria-label=/.test(tag)) {
        issues.push(`${rel}:${line} <canvas> 既没 aria-hidden 也没 aria-label`)
      }
    }
    for (const { tag, line } of findTags(source, /<img\b[\s\S]*?\/?>/g)) {
      if (!/\balt=/.test(tag)) issues.push(`${rel}:${line} <img> 缺 alt`)
    }
    for (const { tag, line } of findTags(source, /<button\b[\s\S]*?>/g)) {
      buttons += 1
      if (!/\btype=/.test(tag)) issues.push(`${rel}:${line} <button> 缺 type`)
    }
    for (const { tag, line } of findTags(source, /<a\b[\s\S]*?>/g)) {
      if (!/\bhref=/.test(tag)) issues.push(`${rel}:${line} <a> 缺 href`)
    }
  }
  return { issues, canvases, buttons }
}

test('无障碍静态走查：canvas 有说明、img 有 alt、button 有 type、a 有 href', () => {
  const { issues, canvases, buttons } = audit()
  assert.equal(issues.length, 0, `发现 ${issues.length} 处：\n${issues.slice(0, 12).join('\n')}`)
  // 下界只是防止扫描器自己失效：标签数量突然归零说明正则或路径坏了。
  assert.ok(canvases >= 10, `只扫到 ${canvases} 个 canvas`)
  assert.ok(buttons >= 80, `只扫到 ${buttons} 个 button`)
  const pdf = findTags(readFileSync(join(ROOT, 'labs', 'PdfPane.tsx'), 'utf8'), /<canvas\b[\s\S]*?\/?>/g)
  assert.equal(pdf.length, 1)
  assert.match(pdf[0].tag, /aria-label=/)
  assert.match(pdf[0].tag, /页/)
})

test('入口 HTML：语言标 zh-CN、有可读标题与描述、主题色，noscript 兜底', () => {
  const html = readFileSync(join(ROOT, '..', 'index.html'), 'utf8')
  assert.match(html, /<html lang="zh-CN">/)
  assert.match(html, /<title>[^<]*通信原理[^<]*<\/title>/)
  const desc = html.match(/<meta name="description" content="([^"]+)"/)
  assert.ok(desc && desc[1].length >= 20, '缺少或过短的 meta description')
  assert.match(html, /<meta name="theme-color" content="#0f766e"/)
  assert.match(html, /<noscript>/)
})

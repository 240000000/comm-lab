/**
 * 键盘 Tab 真页闸门的覆盖清单：站内加了新页却没补进 scripts/spot-keyboard.mjs，会在这里红。
 *
 * 真页闸门只在人工跑的时候才说话，这份清单让「漏测」在 npm test 里就先红一次：
 * 内容包对着 public/content/index.json 现读，路由对着 router.ts 的 Route 联合类型核，
 * ready 选择器还要真的在 JSX 里出现过；另外把判据本身钉住，免得有人为了过闸门删判据。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseHash } from '../src/router.ts'

const ROOT = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const script = readFileSync(join(ROOT, 'scripts/spot-keyboard.mjs'), 'utf8')
const router = readFileSync(join(ROOT, 'src/router.ts'), 'utf8')
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const packIndex = JSON.parse(readFileSync(join(ROOT, 'public/content/index.json'), 'utf8'))
const css = readFileSync(join(ROOT, 'src/index.css'), 'utf8') + '\n' + readFileSync(join(ROOT, 'src/App.css'), 'utf8')

const union = router.match(/export type Route =([\s\S]*?)\n\n/)?.[1] ?? ''
const routes = [...union.matchAll(/'([a-z]+)'/g)].map((one) => one[1])
const pageBlock = script.match(/const PAGES = \[([\s\S]*?)\n\]/)?.[1] ?? ''
const pages = [...pageBlock.matchAll(/\{ name: '([^']+)', hash: '([^']+)', ready: '([^']+)' \}/g)].map(
  (one) => ({ name: one[1], hash: one[2], ready: one[3] }),
)

function tsxSources(): string {
  const out: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith('.tsx')) out.push(readFileSync(path, 'utf8'))
    }
  }
  walk(join(ROOT, 'src'))
  return out.join('\n')
}

test('键盘闸门：内容包从清单现读，七包一个不漏', () => {
  assert.match(
    script,
    /const PACKS = JSON\.parse\(readFileSync\(resolve\(ROOT, 'public\/content\/index\.json'\), 'utf8'\)\)\.packs\.map/,
  )
  assert.match(script, /\.\.\.PACKS\.map\(/)
  assert.equal(packIndex.packs.length, 8)
})

test('键盘闸门：Route 里除 pack 之外的每个路由都有页面场景', () => {
  const covered = new Set(pages.map((one) => parseHash(one.hash)))
  const missing = routes.filter((route) => route !== 'pack' && !covered.has(route))
  assert.deepEqual(missing, [])
  assert.equal(pages.length, routes.length - 1, '场景数与路由数对不上：加了新页要补 PAGES')
})

test('键盘闸门：场景地址解析得回预期路由，ready 选择器在 JSX 里真出现过', () => {
  const source = tsxSources()
  const bad: string[] = []
  for (const page of pages) {
    const path = page.hash.replace(/^#\//, '').replace(/\?.*$/, '').replace(/\/+$/, '')
    const expected = path === '' ? 'home' : path
    if (parseHash(page.hash) !== expected) bad.push(`${page.name}：${page.hash} 解析成 ${parseHash(page.hash)}`)
    if (!page.ready.startsWith('.')) bad.push(`${page.name}：ready 不是类选择器「${page.ready}」`)
    else {
      const cls = page.ready.slice(1)
      if (!new RegExp(`className="[^"]*\\b${cls}\\b[^"]*"`).test(source)) {
        bad.push(`${page.name}：源码里找不到 ${page.ready}`)
      }
    }
  }
  assert.deepEqual(bad, [])
})

test('键盘闸门：七类判据与弹窗链路都在，不许为过闸门删判据', () => {
  assert.match(script, /const TAB_STEPS = 8/)
  assert.match(script, /focusVisible: el\.matches\(':focus-visible'\)/)
  assert.match(script, /hintVisible: outlineVisible \|\| shadowVisible \|\| differs/)
  assert.match(script, /el\.cloneNode\(false\)/) // 常态样式基线
  assert.match(script, /\[role=dialog\]/)
  assert.match(script, /ctaMain/)
  assert.match(script, /short-film-\(trigger\|close\)/) // 关键出入口要有真焦点环
  assert.match(script, /await page\.tab\(true\)/) // Shift+Tab 回退
  assert.match(script, /await page\.enter\(\)/) // Enter 开弹窗
  assert.match(script, /await page\.escape\(\)/) // Escape 关弹窗
  assert.match(script, /keys\[idx\] === keys\[idx - 1\]/) // 卡住判据
  assert.match(script, /inDialog/) // 焦点进 dialog
})

test('键盘闸门：全局焦点环在、无正值 tabIndex、短片两处有可见焦点环', () => {
  assert.match(css, /:where\(button, a, input, select, textarea, summary, \[tabindex\]\):focus-visible/)
  assert.match(css, /outline: 2px solid var\(--accent\)/)
  const source = tsxSources()
  const positive = [...source.matchAll(/tabIndex=\{?\s*([1-9]\d*)\b|tabindex="([1-9]\d*)"/g)]
  assert.equal(positive.length, 0, '正值 tabIndex 会打乱键盘顺序')
  const ring = css.match(/\.short-film-trigger:focus-visible,\s*\.short-film-close:focus-visible\s*\{([^}]*)\}/)
  assert.ok(ring, '短片入口/关闭叉的焦点环规则被删了')
  assert.match(ring[1], /box-shadow: 0 0 0 2px var\(--accent\)/)
})

test('键盘闸门：塔防页的键盘实操链路判据不许删', () => {
  // 焦点链只证明能 Tab 到，实操链路证明 canvas 真能用键盘打：选卡 → 移准星 → Enter → 检定答题 → 落塔。
  for (const marker of [
    'async key(key, code, vk, text)', 'siegeCheck', 'siege-key-live',
    "await page.key('1', 'Digit1', 49, '1')", "await page.key('ArrowRight', 'ArrowRight', 39)",
    'siege-quiz-option', 'siegeCheck.quizOpened', 'siegeCheck.quizAnswered',
    'siegeCheck.painted', 'getImageData', 'canvas 画布是空的',
    'heroCheck', 'portraitLoaded', 'portraitReal', 'siege-choice-reply', 'heroCheck.teamAfter',
    'roguelikeCheck', 'siege-asc-btn', 'siege-route-node', 'siege-intent small',
    'insightCheck', 'siege-insight-node', 'siege-tokens', '知识天赋',
    'checked: rows.length + 5',
  ]) assert.match(script, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(script, /type: text \? 'rawKeyDown' : 'keyDown'/)
})

test('键盘闸门：spot:keyboard 已注册进 package.json', () => {
  assert.equal(pkg.scripts['spot:keyboard'], 'node scripts/spot-keyboard.mjs')
})

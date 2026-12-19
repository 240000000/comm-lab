/**
 * 窄屏真页闸门的覆盖清单：站内加了新页却没补进 scripts/spot-mobile.mjs，会在这里红。
 *
 * 真页闸门只在人工跑的时候才说话，这份清单让「漏测」在 npm test 里就先红一次：
 * 内容包对着 public/content/index.json 现读，路由对着 router.ts 的 Route 联合类型核，
 * ready 选择器还要真的在 JSX 里出现过，免得写错一个 class 让真页闸门一直空等到超时。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseHash } from '../src/router.ts'

const ROOT = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const script = readFileSync(join(ROOT, 'scripts/spot-mobile.mjs'), 'utf8')
const router = readFileSync(join(ROOT, 'src/router.ts'), 'utf8')
const packIndex = JSON.parse(readFileSync(join(ROOT, 'public/content/index.json'), 'utf8'))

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

test('窄屏闸门：内容包从清单现读，七包一个不漏', () => {
  assert.match(
    script,
    /const PACKS = JSON\.parse\(readFileSync\(resolve\(ROOT, 'public\/content\/index\.json'\), 'utf8'\)\)\.packs\.map/,
  )
  assert.match(script, /\.\.\.PACKS\.map\(/)
  assert.equal(packIndex.packs.length, 7)
})

test('窄屏闸门：Route 里除 pack 之外的每个路由都有页面场景', () => {
  const covered = new Set(pages.map((one) => parseHash(one.hash)))
  const missing = routes.filter((route) => route !== 'pack' && !covered.has(route))
  assert.deepEqual(missing, [])
  assert.equal(pages.length, routes.length - 1, '场景数与路由数对不上：加了新页要补 PAGES')
})

test('窄屏闸门：场景地址解析得回预期路由，ready 选择器在 JSX 里真出现过', () => {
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

test('窄屏闸门：手机与平板两个视口都在，白屏判据没被删', () => {
  assert.match(script, /width: 390/)
  assert.match(script, /width: 768/)
  assert.match(script, /bodyHeight < 200/)
  assert.match(script, /scene\.ready/)
})

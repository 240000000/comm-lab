/**
 * 十三章闯关的覆盖清单：站内加了新章/新书却没跟上引擎、或删了题型判据，会在这里红。
 *
 * 与 R684 窄屏闸门、R685 键盘闸门同一思路：真页/引擎只在跑的时候说话，这份清单让
 * 「13 章每章都有游戏、七本书都在、三类题齐、路由与入口在」在 npm test 里先红一次。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseHash } from '../src/router.ts'

const ROOT = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const engine = read('src/course/arcade.ts')
const page = read('src/labs/ArcadePage.tsx')
const router = read('src/router.ts')
const app = read('src/App.tsx')
const css = read('src/App.css')
const packIndex = JSON.parse(read('public/content/index.json'))
const mobile = read('scripts/spot-mobile.mjs')
const keyboard = read('scripts/spot-keyboard.mjs')

function pagesOf(script: string): Array<{ name: string; hash: string; ready: string }> {
  const block = script.match(/const PAGES = \[([\s\S]*?)\n\]/)?.[1] ?? ''
  return [...block.matchAll(/\{ name: '([^']+)', hash: '([^']+)', ready: '([^']+)' \}/g)].map(
    (one) => ({ name: one[1], hash: one[2], ready: one[3] }),
  )
}

test('闯关：13 章、七本书、三类题型与每章题数都写死在引擎里，不许删', () => {
  assert.match(engine, /export const GAME_ROUND_SIZE = 6/)
  assert.match(engine, /export type GameKind = 'hit' \| 'judge' \| 'match'/)
  assert.match(engine, /import \{ scoreSectionRare, TOPICS \} from '\.\/concepts\.ts'/)
  assert.match(engine, /import \{ viewOfPoint \} from '\.\.\/content\/engine\.ts'/)
  assert.match(engine, /const kinds: GameKind\[\] = \['hit', 'judge', 'match'\]/)
  assert.match(engine, /function hitQuestion\(/)
  assert.match(engine, /function judgeQuestion\(/)
  assert.match(engine, /function matchQuestion\(/)
  assert.equal(packIndex.packs.length, 8)
})

test('闯关：每章都从内容包现算一轮题（对着真包跑一遍）', async () => {
  const { gameChapters, gameRound } = await import('../src/course/arcade.ts')
  const packs = packIndex.packs.map(
    (entry: { path: string }) => JSON.parse(read(`public/content/${entry.path}`)),
  )
  const chapters = gameChapters(packs)
  assert.equal(chapters.length, 13)
  const books = new Set(chapters.flatMap((one: { bookIds: string[] }) => one.bookIds))
  assert.equal(books.size, 8)
  for (const one of chapters) {
    const round = gameRound(chapters, one.topicId)
    assert.equal(round.questions.length, 6, `${one.topicId} 凑不出 6 题`)
    assert.ok(round.questions.every((q: { kind: string }) => ['hit', 'judge', 'match'].includes(q.kind)))
  }
})

test('闯关：路由、页面分支、首页卡片与页脚入口都在', () => {
  assert.equal(parseHash('#/arcade'), 'arcade')
  assert.equal(parseHash('#/arcade?ch=ch08'), 'arcade')
  assert.match(router, /\| 'arcade'/)
  assert.match(app, /const ArcadePage = lazy\(/)
  assert.match(app, /if \(route === 'arcade'\)/)
  assert.match(app, /id: 'arcade'/)
  assert.match(app, /href: '#\/arcade'/)
  assert.match(page, /className="lab course arcade-page"/)
})

test('闯关：窄屏与键盘两个真页闸门都补了闯关场景', () => {
  const union = router.match(/export type Route =([\s\S]*?)\n\n/)?.[1] ?? ''
  const routes = [...union.matchAll(/'([a-z]+)'/g)].map((one) => one[1])
  for (const script of [mobile, keyboard]) {
    const pages = pagesOf(script)
    const covered = new Set(pages.map((one) => parseHash(one.hash)))
    const missing = routes.filter((route) => route !== 'pack' && !covered.has(route))
    assert.deepEqual(missing, [], `漏补场景：${missing.join(',')}`)
    assert.equal(pages.length, routes.length - 1)
    assert.ok(pages.some((one) => one.hash === '#/arcade' && one.ready === '.arcade-page'))
  }
})

test('闯关：选关地图、逐题作答、结算与本机进度都在，样式含窄屏', () => {
  assert.match(page, /GAME_KEY/)
  assert.match(page, /gameSummary|appendGameRun/)
  assert.match(page, /arcade-map/)
  assert.match(page, /arcade-options/)
  assert.match(page, /arcade-result/)
  assert.match(page, /scoreRound\(results\)/)
  assert.match(css, /\.arcade-map \{/)
  assert.match(css, /@media \(max-width: 600px\)[\s\S]*\.arcade-options/)
  assert.match(css, /\.arcade-option\.is-right/)
})


test('R716 带 ?ch= 进闯关直接开这一章；非法章号忽略', () => {
  assert.ok(page.includes('/^ch(0[1-9]|1[0-3])$/'), '闯关章号要收紧到 ch01–ch13')
  assert.ok(page.includes('gameRound(chapters, initialChapter)'), '带 ch 进来应直接开这一章的回合')
  assert.ok(page.includes("chapters.some((one) => one.topicId === initialChapter)"), '不存在的章号不能开局')
})

/**
 * 《熵潮 · 灯塔防线》的覆盖清单：站内加了新章/新书/新页却没跟上引擎，或删了玩法判据，会在这里红。
 *
 * 与 R684 窄屏、R685 键盘、R686 闯关的清单同一思路：真页/引擎只在跑的时候说话，
 * 这份清单让「767 屏全覆盖、13 章剧情、六类塔六频段四技能、任务成就、路由与入口、样式含窄屏」
 * 在 npm test 里先红一次。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseHash } from '../src/router.ts'

const ROOT = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const lore = read('src/course/lore.ts')
const codex = read('src/course/codex.ts')
const siege = read('src/course/siege.ts')
const draw = read('src/course/siegeDraw.ts')
const heroes = read('src/course/heroes.ts')
const page = read('src/labs/SiegePage.tsx')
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

test('世界观：13 章剧情、三幕、七学派、六类塔、六频段、四技能、任务成就都写死', () => {
  assert.match(lore, /export const CHAPTER_LORE/)
  assert.match(lore, /export const PROLOGUE/)
  assert.match(lore, /export const EPILOGUE/)
  assert.match(lore, /export const ACHIEVEMENTS/)
  assert.match(lore, /export const ACTS/)
  assert.match(lore, /export const FACTIONS/)
  assert.match(lore, /export const TOWER_CLASSES/)
  assert.match(lore, /export const ENEMY_BANDS/)
  assert.match(lore, /export function chapterMissions/)
  assert.match(lore, /export function counterMultiplier/)
  assert.match(lore, /export function waveCount/)
  assert.equal(packIndex.packs.length, 7)
  // 六类塔六种机制、六频段各有天敌、克制倍率三档
  assert.match(lore, /counters: 'noise'/)
  assert.match(lore, /return 1\.6/)
  assert.match(lore, /return 0\.62/)
  assert.match(siege, /export const SKILLS: Array</)
  for (const skill of ['purge', 'freeze', 'overload', 'repair']) assert.match(siege, new RegExp(`id: '${skill}'`))
})

test('图鉴层：767 屏现算、六类塔概念词、四类现算数值与三类检定题都在', () => {
  assert.match(codex, /export function codexOf/)
  assert.match(codex, /export function towerOfPoint/)
  assert.match(codex, /export const TOWER_TERMS/)
  assert.match(codex, /viewOfPoint/)
  assert.match(codex, /splitReadoutValue/)
  assert.match(codex, /export function codexStats/)
  assert.match(codex, /export type QuizKind = 'hit' \| 'match' \| 'judge'/)
  for (const fn of ['hitQuiz', 'matchQuiz', 'judgeQuiz']) assert.match(codex, new RegExp(`function ${fn}\\(`))
  assert.match(codex, /const stats = statsOf\(tower, rarity, reading\.value\)/)
  assert.match(codex, /function rarityOf/)
  assert.match(codex, /function affixesOf/)
})

test('引擎层：六类塔机制、克制/协同/检定/波次/任务/成就/存档的判据没被删', () => {
  const markers = [
    'export const GRID_W = 12', 'export const GRID_H = 8',
    'export function siegePath', 'export function drawHand', 'export function waveQueue',
    'export function startSiege', 'export function beginBattle', 'export function synergyOf',
    'export function damageOf', 'export function deployTower', 'export function upgradeTower',
    'export function sellTower', 'export function castSkill', 'export function answerQuiz',
    'export function nextWave', 'export function stepSiege', 'export function evaluateMissions',
    'export function siegeReport', 'export function parseSiegeSave', 'export function mergeSiegeRun',
    'export const SIEGE_STORAGE_KEY',
  ]
  for (const marker of markers) assert.match(siege, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  // 六类塔的分支处理：前五类显式判断，array 走 else 分支
  for (const tower of ['amp', 'filter', 'mod', 'code', 'sync']) assert.match(siege, new RegExp(`tower\\.tower === '${tower}'`))
  assert.match(siege, /hurt\(state, main, dmg \* 0\.9, path, color\)/)
  assert.match(siege, /counterMultiplier\(one, main\.band\)/)
  assert.match(siege, /const SIDE_CHECKS/)
  assert.match(siege, /const CHALLENGE_CHECKS/)
  assert.match(siege, /createRng\(next\.rngState\)\.next/)
  assert.match(draw, /export function boardOf/)
})

test('真包跑一遍：767 卡 767 题、7 学派 13 章 6 类塔，每章剧情与任务齐', async () => {
  const { codexOf, codexStats } = await import('../src/course/codex.ts')
  const { CHAPTER_LORE, ACHIEVEMENTS, chapterMissions, TOWER_CLASSES, ENEMY_BANDS } = await import('../src/course/lore.ts')
  const { TOPICS } = await import('../src/course/concepts.ts')
  const packs = packIndex.packs.map((entry: { path: string }) => JSON.parse(read(`public/content/${entry.path}`)))
  const st = codexStats(codexOf(packs))
  assert.equal(st.cards, 767)
  assert.equal(st.quizzes, 767)
  assert.equal(st.factions, 7)
  assert.equal(st.chapters, 13)
  assert.equal(Object.keys(st.towers).length, 6)
  assert.equal(CHAPTER_LORE.length, 13)
  assert.equal(TOPICS.length, 13)
  assert.equal(TOWER_CLASSES.length, 6)
  assert.equal(ENEMY_BANDS.length, 6)
  assert.equal(ACHIEVEMENTS.length, 10)
  for (const topic of TOPICS) {
    const l = CHAPTER_LORE.find((one: { topicId: string }) => one.topicId === topic.topicId)
    assert.ok(l && l.intro.length >= 2 && l.victory && l.defeat && l.objective, `${topic.topicId} 剧情不全`)
    assert.equal(chapterMissions(topic.topicId).length, 3)
  }
})

test('路由、页面分支、首页卡片与专属图形、页脚入口都在', () => {
  assert.equal(parseHash('#/siege'), 'siege')
  assert.equal(parseHash('#/siege?ch=ch08'), 'siege')
  assert.match(router, /\| 'siege'/)
  assert.match(app, /const SiegePage = lazy\(/)
  assert.match(app, /if \(route === 'siege'\)/)
  assert.match(app, /if \(kind === 'siege'\)/)
  assert.match(app, /id: 'siege'/)
  assert.match(app, /href: '#\/siege'/)
  assert.match(page, /className="lab course siege-page"/)
  assert.match(page, /SIEGE_STORAGE_KEY|commlab\.siege\.v1/)
})

test('窄屏与键盘两个真页闸门都补了灯塔防线场景', () => {
  const union = router.match(/export type Route =([\s\S]*?)\n\n/)?.[1] ?? ''
  const routes = [...union.matchAll(/'([a-z]+)'/g)].map((one) => one[1])
  for (const script of [mobile, keyboard]) {
    const pages = pagesOf(script)
    const covered = new Set(pages.map((one) => parseHash(one.hash)))
    const missing = routes.filter((route) => route !== 'pack' && !covered.has(route))
    assert.deepEqual(missing, [], `漏补场景：${missing.join(',')}`)
    assert.equal(pages.length, routes.length - 1)
    assert.ok(pages.some((one) => one.hash === '#/siege' && one.ready === '.siege-page'))
  }
})

test('页面：剧情、canvas 战场、手牌、四技能、检定弹窗、图鉴、任务成就、结算都在，样式含窄屏', () => {
  for (const marker of [
    'siege-story', 'siege-dialogue', 'siege-canvas', 'siege-hud', 'siege-hand', 'siege-card',
    'siege-skills', 'siege-skill', 'siege-quiz', 'siege-quiz-option', 'siege-codex-list',
    'siege-missions', 'siege-ach-list', 'siege-result', 'siege-nodes', 'siege-log',
  ]) assert.match(page, new RegExp(`className="[^"]*${marker}`))
  assert.match(page, /stepSiege\(cur\)/)
  assert.match(page, /boardOf\(next, codexRef\.current/)
  assert.match(page, /answerQuiz\(s, c, at\)/)
  assert.match(page, /castSkill\(s, c, sk\.id\)/)
  assert.match(page, /mergeSiegeRun\(prev, report/)
  assert.match(css, /\.siege-layout \{/)
  assert.match(css, /\.siege-canvas \{/)
  assert.match(css, /\.siege-quiz-mask \{/)
  assert.match(css, /@media \(max-width: 600px\)[\s\S]*\.siege-hand/)
})

test('键盘布阵：canvas 可 Tab、准星与焦点环在，真页闸门真的走完一次布阵', () => {
  // 页面侧：可聚焦、键盘事件、准星播报与键位提示。
  for (const marker of [
    'tabIndex={0}', 'onKeyDown={onCanvasKeyDown}', 'onFocus={() => setCursorCell',
    'activateCell(cell)', 'siege-key-live', 'siege-key-hint', 'cursorCell: cursorRef.current',
  ]) assert.match(page, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(draw, /cursor: \{ x: number; y: number \} \| null/)
  assert.match(draw, /cursorCell\?: number \| null/)
  assert.match(draw, /options\.hoverCell \?\? active/)
  assert.match(css, /\.siege-canvas:focus-visible \{[\s\S]*outline: 3px solid/)
  // 闸门侧：不只是 Tab 焦点链，还要用真实按键选卡、移准星、Enter 唤起检定、答题落塔。
  for (const marker of [
    'siegeCheck', "await page.key('1', 'Digit1', 49, '1')",
    "await page.key('ArrowRight', 'ArrowRight', 39)", 'siege-quiz-option',
    'siegeCheck.quizOpened', 'siegeCheck.quizAnswered', 'checked: rows.length + 5',
  ]) assert.match(keyboard, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
})

test('人物与分支叙事：英雄/故事/引擎/页面/样式五层都接上，删一层就红', () => {
  const heroes = read('src/course/heroes.ts')
  const story = read('src/course/story.ts')
  for (const marker of [
    'export const HEROES', 'export function heroPortraitSvg', 'export function teamBonus',
    'export function heroLine', 'export const DEFAULT_TEAM', 'data:image/svg+xml',
  ]) assert.match(heroes, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'export function chapterBeat', 'export function chapterChoices', 'export function resolveChoice',
    'export function endingOf', 'export function epilogueLines', 'export function interlude',
    'export const ENDINGS', "id: 'coherence'", "id: 'entropy'",
  ]) assert.match(story, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'export type StartOptions', 'export function canUseHeroSkill', 'export function castHeroSkill',
    'team: string[]', 'bonus: TeamBonus', 'choice: ChoiceEffect', 'heroCd: number',
    'state.choice.bannedTower', 'best(state.bonus.damage)', 'state.bonus.waveEnergy',
  ]) assert.match(siege, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'siege-hero-portrait', 'siege-hero-meta', 'siege-narration', 'siege-story-choices',
    'siege-choice', 'siege-team-member', 'siege-team-bar', 'siege-skill is-hero', 'siege-ending',
    'chapterBeat(topicId)', 'teamBonus(team)', 'castHeroSkill(s, c)', 'epilogueLines(ending',
    'endingOf(affinity)', 'interlude(topicId', 'portraitUri(',
  ]) assert.match(page, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const rule of ['.siege-stage-frame {', '.siege-choices-list {', '.siege-team-list {', '.siege-team-bar {', '.siege-ending {']) {
    assert.match(css, new RegExp(rule.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }
  assert.match(css, /@media \(max-width: 600px\)[\s\S]*\.siege-stage-frame \{ grid-template-columns: minmax\(0, 1fr\)/)
})

test('Roguelike 玩法层：遗物/战役/引擎/页面/样式/真页闸门六层都接上，删一层就红', () => {
  const relics = read('src/course/relics.ts')
  const campaign = read('src/course/campaign.ts')
  for (const marker of [
    'export const RELICS', 'export function relicBonus', 'export function relicOffer',
    'export const UNLOCK_TIERS', 'export function unlockedRelics', 'export function unlockTier',
    "rarity: 'boss'", 'drawback:',
  ]) assert.match(relics, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'export const BOSS_RULES', 'export function bossRuleOf', 'export function waveIntent',
    'export const ASCENSIONS', 'export function ascensionRule', 'export function campaignMap',
    'export function mapLayers', 'export function mapNodesOfLayer', 'export const NODE_KINDS',
    'export function nodeSupply', 'export function runScore',
  ]) assert.match(campaign, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'export function deployCost', 'export function canPickRelic', 'export function pickRelic',
    'relic: RelicBonus', 'offer: string[]', 'bossRule: BossRule', 'nodeKind: MapNodeKind',
    'state.relic.counter', 'next.relic.energyRegen', 'unlockPoints: number',
  ]) assert.match(siege, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'siege-intel', 'siege-intent', 'siege-relics', 'siege-asc-chip', 'siege-offer',
    'siege-offer-card', 'siege-ascension', 'siege-asc-btn', 'siege-route', 'siege-route-node',
    'canPickRelic(state, id)', 'pickRelic(s, c, id)', 'mapLayers(routeNodes)',
    'mapNodesOfLayer(routeNodes, layer)', 'NODE_KINDS', 'nodeSupply(node.kind)',
    'runScore({', 'deployCost(state, card)', '远征路线',
  ]) assert.match(page, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const rule of [
    '.siege-intel {', '.siege-offer {', '.siege-offer-list {', '.siege-asc-list {',
    '.siege-route-layer {', '.siege-route-node {',
  ]) assert.match(css, new RegExp(rule.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(css, /@media \(max-width: 600px\)[\s\S]*\.siege-offer-list \{ grid-template-columns: minmax\(0, 1fr\)/)
  for (const marker of [
    'roguelikeCheck', 'siege-asc-btn', 'siege-route-node', 'siege-intent small',
    'checked: rows.length + 5',
  ]) assert.match(keyboard, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
})

test('知识点深度融合：天赋树/遗物锚点/战术标记三层在引擎、页面、样式、闸门都接上', () => {
  const insight = read('src/course/insight.ts')
  for (const marker of [
    'export function insightTree', 'export function insightBonus', 'export function relicAnchor',
    'export function quizTactic', 'export const TOKEN_KINDS', 'export function emptyInsight',
    'magnitudeBonus', 'actRanges',
  ]) assert.match(insight, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'export function canSpendToken', 'export function spendToken', 'insight: InsightBonus',
    'tokens: InsightToken[]', 'state.insight.damage', 'state.insight.range',
    'next.insight.quizEnergy', 'state.insight.waveEnergy', 'quizTactic(pending.quiz, card)',
    'codexSeen?: string[]',
  ]) assert.match(siege, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'siege-insight', 'siege-insight-node', 'siege-insight-summary', 'siege-offer-anchor',
    'siege-tokens', 'siege-token', 'siege-quiz-token', 'insightBonus(codex, save.codexSeen)',
    'relicAnchor(one, codex)', 'quizTactic(state.pendingQuiz.quiz, card)',
    'canSpendToken(state, at)', 'spendToken(s, at)', 'codexSeen: save.codexSeen', '知识天赋',
  ]) assert.match(page, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const rule of ['.siege-insight-tree {', '.siege-insight-node {', '.siege-tokens {', '.siege-token {', '.siege-quiz-token {']) {
    assert.match(css, new RegExp(rule.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }
  for (const marker of ['insightCheck', 'siege-insight-node', 'siege-tokens', 'checked: rows.length + 5']) {
    assert.match(keyboard, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }
})

test('R692 画布不空与 ComfyUI 立绘：渲染时机、像素判据、真图资源三层都接上', () => {
  for (const marker of [
    // 画布在剧情阶段没挂载，rAF 必须每帧现取 ctx，不能在 effect 启动时取一次就锁死 null。
    'canvasRef.current?.getContext', '每帧现取才能拿到真正的 2d 上下文',
    "console.warn('[siege] 画布绘制失败', error)",
  ]) assert.match(page, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'heroImage', 'function HeroPortrait', 'onError=', 'portraitUri(hero, full ? 512 : 64)',
  ]) assert.match(page, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'export function heroImage', 'public/heroes', "full ? '-full' : ''",
  ]) assert.match(heroes, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const rule of [
    '.siege-hero-portrait {', 'object-position: center 20%',
    '.siege-team-chip img {', '.siege-team-member img {', 'object-fit: cover',
  ]) assert.match(css, new RegExp(rule.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  // 七位人物各有方头像与竖版大图
  for (const id of ['signals', 'dsp', 'dsp-downey', 'comm', 'circuit', 'mit6003', 'image']) {
    assert.ok(existsSync(new URL(`../public/heroes/${id}.webp`, import.meta.url)), `${id} 头像缺失`)
    assert.ok(existsSync(new URL(`../public/heroes/${id}-full.webp`, import.meta.url)), `${id} 大图缺失`)
  }
})

test('波间提示：banner 明确催促布塔，相干度低时警告，平衡回归判据在', () => {
  for (const marker of [
    '趁现在选手牌点空地布塔', 'siege-wave-warn',
    'state.core <= 40 ?', '先补一道防线再开波',
  ]) assert.match(page, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(css, /\.siege-wave-warn \{/)
  // 引擎层的平衡回归测试钉住「不布塔必败、每波一塔能守」。
  const siegeTest = read('tests/siege.test.ts')
  assert.match(siegeTest, /平衡回归：不布塔必败/)
  assert.ok(siegeTest.includes("assert.equal(bare.phase, 'lost'"))
  assert.ok(siegeTest.includes("assert.equal(guarded.phase, 'won'"))
})

test('R695 布阵期与战术暂停：引擎、页面、闸门、样式四层都接上', () => {
  for (const marker of [
    'preparing: boolean', 'preparing: true', 'export function launchWave',
    'state.preparing || state.pendingQuiz', 'const speed = spec.speed * (0.04 + Math.min(wave, 12) * 0.0045)',
  ]) assert.match(siege, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'launchWave', 'beginBattle(s, true)', 'const planning = !!selRef.current || !!twRef.current',
    'state.preparing ?', '放怪 · 开打第', '布阵期 · 现在摆塔不会掉相干度',
  ]) assert.match(page, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(css, /\.siege-launch \{/)
  assert.match(keyboard, /siegeCheck\.preparing/)
})

test('R696 设计合理性：波次呼吸、意图透明、射程环常驻、经济稀缺四层接上', () => {
  for (const marker of [
    'export type WaveKind', 'export function waveRecipe', "kinds[(wave - 1) % kinds.length]",
    "state.bandwidth += enemy.boss ? 2 : 0.12", 'const upkeep = state.towers.length',
    'Math.max(2, 7 + Math.floor(state.wave * 0.6)', 'card.cost * (tower.level + 1)',
  ]) assert.match(siege, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'waveRecipe', 'const composition', 'siege-composition', 'siege-wave-kind',
    'recipe.hint', 'recipe.bands.filter', '射程环常驻',
  ]) assert.match(page, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const rule of ['.siege-composition {', '.siege-comp-chip {', '.siege-wave-kind {']) {
    assert.match(css, new RegExp(rule.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }
})

test('R697 塔融合：配方模块、引擎、页面、样式与图鉴五层接上', () => {
  for (const marker of [
    'export const FUSION_RECIPES', 'export function recipeOf', 'export const FUSION_MULTIPLIER',
    'fusionLevel', 'bandOf',
  ]) assert.match(read('src/course/fusion.ts'), new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'fused: TowerClass[]', 'fusion: string | null', 'export function canFuse',
    'export function fuseTowers', 'export function fusionPreview',
    'Math.max(...(tower.fused ?? [tower.tower])', 'next.stats.fusions',
  ]) assert.match(siege, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const marker of [
    'FUSION_RECIPES', 'fusionPreview', 'canFuse', 'fuseTowers',
    'siege-fusion-codex', 'siege-fusion-btn', '塔融合 · 选另一座塔合流',
  ]) assert.match(page, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  for (const rule of ['.siege-fusion {', '.siege-fusion-codex {', '.siege-fusion-grid {', '.siege-fusion-btn {']) {
    assert.match(css, new RegExp(rule.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }
})

test('R698 全操作检定 + 塔位上限 + 星级消耗：引擎、页面、样式三层都接上', () => {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  for (const marker of [
    'maxTowers: number', 'maxTowers: TOWER_CAP_START', 'state.towers.length >= state.maxTowers',
    'function applyPickRelic', 'function applyHeroSkill',
    "{ kind: 'relic'; relicId: string }", "{ kind: 'hero' }",
    '本波奖励额度已用完',
  ]) assert.match(siege, new RegExp(esc(marker)))
  for (const marker of [
    'siege-tower-limit', 'siege-card-full', '塔位已满', 'pickRelic(s, c, id)',
    '选定前有一道知识检定', '本波奖励剩余', '本波奖励额度已用完',
  ]) assert.match(page, new RegExp(esc(marker)))
  for (const rule of ['.siege-tower-limit', '.siege-card-full']) {
    assert.match(css, new RegExp(esc(rule)))
  }
  assert.match(read('src/course/codex.ts'), /rarity <= 2 \? 2 \+ rarity : rarity \* 2/)
})

test('R699 题目每次现抽：armQuiz 从全题库抽样、记住上一题、状态带 lastQuizId', () => {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  for (const marker of [
    'const pool = codex.filter((one) => one.quiz)',
    'state.lastQuizId = pick.id',
    'lastQuizId: string',
    "lastQuizId: ''",
    'pool[idx].id === state.lastQuizId',
  ]) assert.match(siege, new RegExp(esc(marker)))
  assert.match(siege, /state\.pendingQuiz = \{ quiz: pick\.quiz, cardId: pick\.id, action \}/)
})

test('R700 可读性修补：旧语义文案纠偏、满位/带宽不足点击反馈、战报按波归因', () => {
  const relics = read('src/course/relics.ts')
  const campaign = read('src/course/campaign.ts')
  assert.ok(relics.includes('每波答对奖励次数 +1'), '软判决文案要按新语义写')
  assert.ok(relics.includes('每波答对奖励 +1 次'), '最大似然文案要按新语义写')
  assert.ok(!relics.includes('知识检定次数每波'), '旧的检定次数文案不许残留')
  assert.ok(campaign.includes('每波答对奖励次数 −1') && campaign.includes('每波答对奖励次数 −2'))
  assert.ok(!campaign.includes('每波检定次数'), '进阶词条旧文案不许残留')
  for (const marker of ['leaksByWave: Record<string, number>', 'state.stats.leaksByWave[wKey]', 'leakWaves: { wave: number; count: number }[]']) {
    assert.ok(siege.includes(marker), marker)
  }
  for (const marker of [
    'cardNote', 'siege-tip-warn', '塔位已满', '带宽不足：这张卡要', '漏怪按波归因', 'report.leakWaves',
  ]) assert.ok(page.includes(marker), `页面少了：${marker}`)
  assert.ok(css.includes('.siege-tip-warn') && css.includes('.siege-result-leaks'))
})

test('R701 交互四件套：敌人特性 / 集火点 / 拦截闸 / 换手牌 在引擎、图元、页面、样式都接上', () => {
  for (const marker of [
    "trait?: EnemyTrait", 'export function phaseScale', "trait: spec.trait",
    "if (enemy.trait === 'split')", 'export function focusAtCell', 'focusUid: string | null',
    'export function canPlaceBlocker', 'export function placeBlocker', 'export function removeBlocker',
    'BLOCKER_COST', 'export function canRedrawHand', 'export function redrawHand',
  ]) assert.ok(siege.includes(marker), `siege 少了：${marker}`)
  const lore = read('src/course/lore.ts')
  for (const marker of ["trait: 'phase'", "trait: 'split'", "trait: 'dash'", 'export type EnemyTrait']) {
    assert.ok(lore.includes(marker), `lore 少了：${marker}`)
  }
  const draw = read('src/course/siegeDraw.ts')
  for (const marker of ['trait: string', 'focus: boolean', 'blockers: BoardBlocker[]']) {
    assert.ok(draw.includes(marker), `siegeDraw 少了：${marker}`)
  }
  for (const marker of [
    'focusAtCell', 'placeBlocker', 'canRedrawHand', 'redrawHand', 'BLOCKER_COST',
    'siege-hand-tools', 'siege-blocker-toggle', '重抽手牌', '拦截闸', '点路径上的敌人标集火',
    'blockers', 'board.blockers', 'enemy.focus', 'enemy.trait',
  ]) assert.ok(page.includes(marker), `页面少了：${marker}`)
  for (const rule of ['.siege-hand-tools', '.siege-blocker-toggle']) assert.ok(css.includes(rule), `样式少了：${rule}`)
})

test('R703 答错作废 + 塔位生长 + 初始塔削弱：引擎、页面文案都改到位', () => {
  for (const marker of ['WRONG_QUIZ_FINE', 'TOWER_CAP_START', 'state.wave % 2 === 0', 'if (right) {']) {
    assert.ok(siege.includes(marker), `siege 少了：${marker}`)
  }
  for (const marker of ['答对才执行', '答错：这一步作废并扣 2 带宽', '每清 2 波 +1']) {
    assert.ok(page.includes(marker), `页面文案没改：${marker}`)
  }
  assert.ok(!page.includes('答错照常执行'), '旧的「答错照常执行」文案必须清掉')
  assert.ok(!siege.includes('答错照常落塔'), '引擎旧注释要清掉')
})


test('R715 补漏四件套的源码闸门：章节白名单、射程遗物回溯、队伍白名单、能量封顶', () => {
  assert.ok(page.includes('TOPIC_RE = /^ch(0[1-9]|1[0-3])$/'), '页面章节参数只认 ch01–ch13')
  assert.ok(page.includes('stored && TOPIC_RE.test(stored)'), '本地存的章号也要过白名单')
  for (const marker of ["relic.hook === 'range'", 'function sanitizeTeam', 'next.energy = Math.min(120, next.energy + 10', 'ch(0[1-9]|1[0-3])']) {
    assert.ok(siege.includes(marker), `siege 少了：${marker}`)
  }
  const enterBlock = page.slice(page.indexOf('const enterChapter'), page.indexOf('/** 选一个分支抉择'))
  assert.ok(enterBlock.includes('setPlacingBlocker(false)') && enterBlock.includes('setCardNote('), '换章要清掉拦截闸放置态与旧提示')
})


test('R717 换章与回选关时地址栏同步：?ch= 不再停在旧章', () => {
  const enterBlock = page.slice(page.indexOf('const enterChapter'), page.indexOf('/** 选一个分支抉择'))
  assert.ok(enterBlock.includes("replaceState(null, '', `#/siege?ch=${encodeURIComponent(nextTopic)}`)"), '灯塔防线换章没同步地址栏')
  const arcade = read('src/labs/ArcadePage.tsx')
  const leaveBlock = arcade.slice(arcade.indexOf('const leave ='), arcade.indexOf('const choose ='))
  assert.ok(leaveBlock.includes("replaceState(null, '', '#/arcade')"), '闯关回选关地图没清掉 ?ch=')
})

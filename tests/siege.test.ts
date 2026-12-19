/**
 * 《熵潮 · 灯塔防线》战斗引擎（siege.ts）单测。
 *
 * 钉住：13 章路径连续、六类塔/六频段/四技能/任务成就齐；767 卡现算成手牌与检定题；
 * 克制环与协同叠乘、部署/升级/出售/技能/检定的资源账；波次推进、胜负、存档；
 * 同 seed + 同操作序列逐位可复现；真包模拟一局能通关并给出报告。
 * 全用真实内容包，断言写的是不变量，加书加屏后跟着变但不该挂。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { CoursePack } from '../src/content/schema.ts'
import { TOPICS } from '../src/course/concepts.ts'
import { codexOf, codexStats, type CodexCard } from '../src/course/codex.ts'
import { boardOf } from '../src/course/siegeDraw.ts'
import {
  ACHIEVEMENTS, CHAPTER_LORE, ENEMY_BANDS, TOWER_CLASSES, chapterMissions,
  counterMultiplier, waveCount,
} from '../src/course/lore.ts'
import {
  answerQuiz, applySkill, beginBattle, canDeploy, canUseSkill, castSkill, damageOf, SKILLS,
  deployTower, drawHand, GRID_H, GRID_W, mergeSiegeRun, nextWave, parseSiegeSave,
  pathPoint, sellTower, serializeSiegeSave, siegePath, siegeReport, siegeSummary,
  startSiege, stepSiege, synergyOf, upgradeTower, waveQueue,
  type SiegeState,
} from '../src/course/siege.ts'

const index = JSON.parse(
  readFileSync(new URL('../public/content/index.json', import.meta.url), 'utf8'),
) as { packs: Array<{ id: string; path: string }> }
const packs: CoursePack[] = index.packs.map((entry) =>
  JSON.parse(readFileSync(new URL(`../public/content/${entry.path}`, import.meta.url), 'utf8')) as CoursePack,
)
const codex = codexOf(packs)

/** 一副靠近路径的落点，供部署测试用。 */
function freeCells(topicId: string): number[] {
  const path = siegePath(topicId)
  const dist = (cell: number) => {
    const x = cell % GRID_W
    const y = Math.floor(cell / GRID_W)
    return Math.min(...path.map((p) => Math.hypot(x - p % GRID_W, y - Math.floor(p / GRID_W))))
  }
  return [...Array(GRID_W * GRID_H).keys()].filter((c) => !path.includes(c)).sort((a, b) => dist(a) - dist(b))
}

/** 自动打完一局：答对所有检定、按稀有度布 14 塔、有能量放技能、过波即开。 */
function play(topicId: string, seed = 20261219, answerRight = true, smart = true): SiegeState {
  let s = beginBattle(startSiege(codex, topicId, seed))
  const cells = smart ? freeCells(topicId) : [...Array(GRID_W * GRID_H).keys()].filter((c) => !siegePath(topicId).includes(c))
  let di = 0
  let ticks = 0
  while (s.phase === 'battle' && ticks < 30000) {
    if (s.pendingQuiz) {
      const q = s.pendingQuiz.quiz
      s = answerQuiz(s, codex, answerRight ? q.answer : (q.answer + 1) % q.options.length)
      continue
    }
    if (smart && ticks % 25 === 0 && di < cells.length && s.towers.length < 14) {
      const order = [...s.hand].sort((a, b) => (codex.find((c) => c.id === b)?.rarity ?? 0) - (codex.find((c) => c.id === a)?.rarity ?? 0))
      for (const card of order) {
        if (canDeploy(s, codex, card, cells[di])) { s = deployTower(s, codex, card, cells[di]); di += 1; break }
      }
    }
    if (smart) {
      for (const sk of SKILLS) if (canUseSkill(s, sk.id)) { s = castSkill(s, codex, sk.id); break }
    }
    if (s.betweenWaves) s = nextWave(s)
    s = stepSiege(s)
    ticks += 1
  }
  return s
}

test('13 章各有一条现算且连续的折线路径，起终点贴左右边界', () => {
  for (const topic of TOPICS) {
    const path = siegePath(topic.topicId)
    assert.ok(path.length >= GRID_W, `${topic.topicId} 路径太短`)
    assert.equal(path[0] % GRID_W, 0)
    assert.equal(path[path.length - 1] % GRID_W, GRID_W - 1)
    for (let i = 1; i < path.length; i += 1) {
      const a = path[i - 1], b = path[i]
      const dist = Math.abs(a % GRID_W - b % GRID_W) + Math.abs(Math.floor(a / GRID_W) - Math.floor(b / GRID_W))
      assert.equal(dist, 1, `${topic.topicId} 路径第 ${i} 步不连续`)
    }
    assert.ok(path.every((c) => Math.floor(c / GRID_W) >= 0 && Math.floor(c / GRID_W) < GRID_H))
  }
  const p = pathPoint(siegePath('ch01'), 0)
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y))
})

test('手牌 12 张、六类塔齐、多学派、同 seed 恒定，且都指向真卡', () => {
  const hand = drawHand(codex, 'ch08', 42)
  assert.equal(hand.length, 12)
  assert.equal(new Set(hand).size, 12)
  const cards = hand.map((id) => codex.find((c) => c.id === id))
  assert.ok(cards.every((c): c is CodexCard => !!c))
  assert.equal(new Set(cards.map((c) => c.tower)).size, 6)
  assert.ok(new Set(cards.map((c) => c.faction)).size >= 4)
  assert.deepEqual(drawHand(codex, 'ch08', 42), hand)
  assert.notDeepEqual(drawHand(codex, 'ch08', 43), hand)
})

test('波次：末波带 Boss、主频段加权、数量随波次与章号涨', () => {
  for (const topic of TOPICS) {
    const total = waveCount(topic.topicId)
    assert.ok(total >= 8 && total <= 12)
    const first = waveQueue(topic.topicId, 1, total, 7)
    const last = waveQueue(topic.topicId, total, total, 7)
    assert.ok(first.length >= 5)
    assert.ok(last.length > first.length)
    assert.ok(first.every((band) => ENEMY_BANDS.some((e) => e.band === band)))
    assert.equal(last.filter((b) => b === CHAPTER_LORE.find((l) => l.topicId === topic.topicId)!.dominant).length >= 3, true)
    assert.deepEqual(waveQueue(topic.topicId, total, total, 7), last)
  }
})

test('克制环：天敌 1.6 倍、被抗 0.62 倍、其余 1 倍', () => {
  for (const spec of ENEMY_BANDS) {
    assert.equal(counterMultiplier(spec.weakTo, spec.band), 1.6)
    for (const tower of TOWER_CLASSES) {
      const m = counterMultiplier(tower.id, spec.band)
      assert.ok(m === 1.6 || m === 1 || m === 0.62)
    }
  }
  assert.ok(ENEMY_BANDS.some((e) => TOWER_CLASSES.some((t) => counterMultiplier(t.id, e.band) === 0.62)))
})

test('图鉴把 767 屏现算成 767 卡 767 题，7 学派 13 章 6 类塔齐', () => {
  const st = codexStats(codex)
  assert.equal(st.cards, 767)
  assert.equal(st.quizzes, 767)
  assert.equal(st.factions, 7)
  assert.equal(st.chapters, 13)
  assert.equal(Object.keys(st.towers).length, 6)
  assert.ok(Object.values(st.towers).every((n) => n > 0))
  for (const card of codex) {
    assert.ok(card.quiz.answer >= 0 && card.quiz.answer < card.quiz.options.length)
    assert.equal(new Set(card.quiz.options).size, card.quiz.options.length)
    assert.ok(card.quiz.href.startsWith('#/pack'))
    assert.ok(card.power > 0 && card.range >= 2 && card.cooldown >= 5 && card.cost >= 3)
  }
})

test('开局：story 阶段、手牌与波次就绪、资源与进度归位', () => {
  const s = startSiege(codex, 'ch08', 99)
  assert.equal(s.phase, 'story')
  assert.equal(s.wave, 1)
  assert.equal(s.waveTotal, waveCount('ch08'))
  assert.equal(s.hand.length, 12)
  assert.ok(s.spawnQueue.length >= 5)
  assert.equal(s.core, 100)
  assert.equal(s.pendingQuiz, null)
  assert.equal(s.missionsDone.length, 0)
  assert.equal(beginBattle(beginBattle(s)).phase, 'battle')
})

test('部署：带宽/路径格/占用格/手牌四道校验，检定挂起时不落地', () => {
  const s = beginBattle(startSiege(codex, 'ch01', 5))
  const path = siegePath('ch01')
  const free = freeCells('ch01')
  const card = s.hand[0]
  assert.equal(canDeploy(s, codex, card, path[0]), false)
  assert.equal(canDeploy(s, codex, 'not-a-card', free[0]), false)
  assert.equal(canDeploy(s, codex, card, GRID_W * GRID_H + 1), false)
  const withQuiz = deployTower(s, codex, card, free[0])
  assert.ok(withQuiz.pendingQuiz, '前两次部署要挂知识检定')
  assert.equal(withQuiz.towers.length, 0)
  // 答对 → 落到 2 级；答错 → 落到 1 级
  const right = answerQuiz(withQuiz, codex, withQuiz.pendingQuiz!.quiz.answer)
  assert.equal(right.towers.length, 1)
  assert.equal(right.towers[0].level, 2)
  assert.equal(right.quizRight, 1)
  assert.equal(right.combo, 1)
  const wrong = answerQuiz(withQuiz, codex, (withQuiz.pendingQuiz!.quiz.answer + 1) % withQuiz.pendingQuiz!.quiz.options.length)
  assert.equal(wrong.towers[0].level, 1)
  assert.equal(wrong.combo, 0)
  assert.equal(canDeploy(right, codex, right.hand[0], free[0]), false, '占过的格不能再放')
})

test('升级与出售：等级封顶 3、回收带宽、卡回手牌', () => {
  let s = beginBattle(startSiege(codex, 'ch02', 3))
  const cells = freeCells('ch02')
  s = deployTower(s, codex, s.hand[0], cells[0])
  if (s.pendingQuiz) s = answerQuiz(s, codex, s.pendingQuiz.quiz.answer)
  const uid = s.towers[0].uid
  const before = s.bandwidth
  let up = upgradeTower(s, codex, uid)
  if (up.pendingQuiz) up = answerQuiz(up, codex, up.pendingQuiz.quiz.answer)
  assert.ok(up.towers[0].level >= 2)
  assert.ok(up.bandwidth < before)
  const sold = sellTower(up, codex, uid)
  assert.equal(sold.towers.length, 0)
  assert.ok(sold.bandwidth > up.bandwidth)
  assert.ok(sold.hand.includes(up.towers[0].cardId))
})

test('技能：四种都有消耗与冷却，检定答对威力翻倍', () => {
  const s = beginBattle(startSiege(codex, 'ch01', 4))
  assert.equal(SKILLS.length, 4)
  let withEnemy = s
  for (let i = 0; i < 60 && withEnemy.enemies.length === 0; i += 1) withEnemy = stepSiege(withEnemy)
  const base = applySkill(withEnemy, 'purge', false)
  const boost = applySkill(withEnemy, 'purge', true)
  assert.ok(base.cooldowns.purge > 0)
  assert.equal(base.stats.skillsUsed, 1)
  const dmgBase = withEnemy.enemies.reduce((a, e) => a + e.hp, 0) - base.enemies.reduce((a, e) => a + e.hp, 0)
  const dmgBoost = withEnemy.enemies.reduce((a, e) => a + e.hp, 0) - boost.enemies.reduce((a, e) => a + e.hp, 0)
  assert.equal(dmgBoost, dmgBase * 2)
  const repair = applySkill(withEnemy, 'repair', true)
  assert.ok(repair.core >= withEnemy.core)
  assert.ok(repair.towers.every((t) => t.shield >= 0))
})

test('协同与伤害：同学派/同章/阵列光环叠乘，连击再加成', () => {
  let s = beginBattle(startSiege(codex, 'ch01', 11))
  const cells = freeCells('ch01')
  s = deployTower(s, codex, s.hand[0], cells[0])
  if (s.pendingQuiz) s = answerQuiz(s, codex, s.pendingQuiz.quiz.answer)
  const tower = s.towers[0]
  const alone = damageOf(s, tower, 'noise')
  const withCombo = damageOf({ ...s, combo: 6 }, tower, 'noise')
  assert.ok(withCombo > alone)
  const synergy = synergyOf(s, tower)
  assert.ok(synergy >= 0 && synergy <= 0.9)
  // 相邻同学派塔会带来协同
  const neighbor = { ...tower, uid: 'tx', cell: tower.cell + 1 }
  const s2 = { ...s, towers: [...s.towers, neighbor] }
  assert.ok(synergyOf(s2, tower) >= synergy)
})

test('推进确定性：战斗冻结在检定弹窗，同状态同 tick 输出逐位相同', () => {
  let s = beginBattle(startSiege(codex, 'ch08', 77))
  s = deployTower(s, codex, s.hand[0], freeCells('ch08')[0])
  assert.ok(s.pendingQuiz)
  assert.equal(stepSiege(s), s, '检定弹窗期间战斗冻结')
  const a = answerQuiz(s, codex, s.pendingQuiz!.quiz.answer)
  const b = answerQuiz(s, codex, s.pendingQuiz!.quiz.answer)
  assert.deepEqual(a, b)
  assert.deepEqual(stepSiege(a), stepSiege(b))
})

test('真包模拟一局能通关，报告给出星级/任务/成就，笨阵会输', () => {
  const won = play('ch01', 20261219, true, true)
  assert.equal(won.phase, 'won')
  const report = siegeReport(won)
  assert.equal(report.won, true)
  assert.ok(report.stars >= 1 && report.stars <= 3)
  assert.ok(report.kills > 0)
  assert.equal(report.missionCount, chapterMissions('ch01').length)
  assert.ok(report.missions.length >= 1)
  assert.ok(report.achievements.every((id) => ACHIEVEMENTS.some((a) => a.id === id)))
  assert.equal(play('ch01', 20261219, true, true).phase, 'won')
  const dumb = play('ch13', 20261219, false, false)
  assert.equal(dumb.phase, 'lost', '乱放塔且检定全错，后期章节应当守不住')
})

test('可复现：同 seed 同操作序列逐位相同', () => {
  const a = play('ch08', 777)
  const b = play('ch08', 777)
  assert.deepEqual(a, b)
  assert.notDeepEqual(a, play('ch08', 778))
})

test('存档：坏 JSON 当新档，合并去重，汇总口径', () => {
  assert.deepEqual(parseSiegeSave('{{{'), { runs: [], achievements: [], codexSeen: [] })
  assert.deepEqual(parseSiegeSave('{"runs":[{"chapter":"ch01"}]}'), { runs: [], achievements: [], codexSeen: [] })
  const report = siegeReport(play('ch01', 1))
  let save = mergeSiegeRun(parseSiegeSave(null), report, ['a:1', 'b:2'], 1000)
  assert.equal(save.runs.length, 1)
  assert.ok(save.runs[0].won)
  assert.equal(save.codexSeen.length, 2)
  save = mergeSiegeRun(save, report, ['a:1', 'c:3'], 1001)
  assert.equal(save.codexSeen.length, 3)
  assert.equal(serializeSiegeSave(save).length > 0, true)
  assert.deepEqual(parseSiegeSave(serializeSiegeSave(save)), save)
  const summary = siegeSummary(save)
  assert.equal(summary.cleared, 1)
  assert.ok(summary.totalStars >= 1)
  assert.deepEqual(summary.chapters, ['ch01'])
})

test('图元层：路径、塔、敌人、弹道、粒子、落点预览都由状态现算', () => {
  let s = beginBattle(startSiege(codex, 'ch01', 8))
  s = deployTower(s, codex, s.hand[0], freeCells('ch01')[0])
  if (s.pendingQuiz) s = answerQuiz(s, codex, s.pendingQuiz.quiz.answer)
  for (let i = 0; i < 120; i += 1) s = stepSiege(s)
  const board = boardOf(s, codex, { selectedCard: s.hand[0], hoverCell: freeCells('ch01')[3] })
  assert.ok(board.path.length >= GRID_W)
  assert.equal(board.towers.length, s.towers.length)
  assert.equal(board.enemies.length, s.enemies.length)
  assert.equal(board.shots.length, s.projectiles.length)
  assert.equal(board.particles.length, s.particles.length)
  assert.ok(board.preview && typeof board.preview.ok === 'boolean')
  assert.equal(boardOf(s, codex).preview, null)
})

test('图元层：键盘准星单独画框，没悬停时顶上来算落点，鼠标仍优先', () => {
  let s = beginBattle(startSiege(codex, 'ch01', 8))
  const cursor = freeCells('ch01')[3]
  const hover = freeCells('ch01')[4]
  const at = (cell: number) => ({ x: cell % GRID_W + 0.5, y: Math.floor(cell / GRID_W) + 0.5 })
  assert.equal(boardOf(s, codex).cursor, null)
  const withCursor = boardOf(s, codex, { selectedCard: s.hand[0], cursorCell: cursor })
  assert.deepEqual(withCursor.cursor, at(cursor))
  assert.ok(withCursor.preview, '没有 hoverCell 时准星要顶上来算落点预览')
  assert.equal(withCursor.preview?.x, at(cursor).x)
  assert.equal(withCursor.preview?.y, at(cursor).y)
  const both = boardOf(s, codex, { selectedCard: s.hand[0], hoverCell: hover, cursorCell: cursor })
  assert.deepEqual(both.cursor, at(cursor))
  assert.equal(both.preview?.x, at(hover).x, '鼠标悬停优先于键盘准星')
  assert.equal(boardOf(s, codex, { cursorCell: -1 }).cursor, null)
  assert.equal(boardOf(s, codex, { cursorCell: GRID_W * GRID_H }).cursor, null)
})

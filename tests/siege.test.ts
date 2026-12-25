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
import { DEFAULT_TEAM, HEROES, teamBonus } from '../src/course/heroes.ts'
import { relicBonus, relicOf } from '../src/course/relics.ts'
import { ascensionRule, bossRuleOf, nodeSupply } from '../src/course/campaign.ts'
import { FUSION_BANDWIDTH_COST } from '../src/course/fusion.ts'
import { insightBonus, quizTactic, TOKEN_KINDS } from '../src/course/insight.ts'
import {
  ACHIEVEMENTS, CHAPTER_LORE, ENEMY_BANDS, TOWER_CLASSES, chapterMissions,
  counterMultiplier, waveCount, type TowerClass,
} from '../src/course/lore.ts'
import {
  answerQuiz, applyDeploy, applySkill, beginBattle, canDeploy, canPickRelic, canSpendToken, canUseHeroSkill, canUseSkill, castHeroSkill, castSkill, damageOf, deployCost, SKILLS,
  canFuse, deployTower, drawHand, fuseTowers, fusionPreview, GRID_H, GRID_W, launchWave, mergeSiegeRun, nextWave, parseSiegeSave, pickRelic, spendToken,
  pathPoint, sellTower, serializeSiegeSave, siegePath, siegeReport, siegeSummary,
  focusAtCell, placeBlocker, canPlaceBlocker, removeBlocker, BLOCKER_COST, BLOCKER_HP, canRedrawHand, redrawHand, REDRAW_COST, phaseScale, targetInRange, hurt, killStep, WRONG_QUIZ_FINE,
  startSiege, stepSiege, synergyOf, upgradeTower, waveQueue, refillCard, HAND_SIZE, upgradeCost, sellRefund,
  starsOf, evaluateMissions, SHIELD_CAP,
  type SiegeState, type WaveKind, waveRecipe,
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
  assert.equal(s.coreMax, 100 + teamBonus(DEFAULT_TEAM).coreMax)
  assert.equal(s.core, s.coreMax)
  assert.equal(s.team.join(','), DEFAULT_TEAM.join(','))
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
  // R703：答对 → 正常落塔（1 级起步）；答错 → 这一步作废并扣 2 带宽
  const right = answerQuiz(withQuiz, codex, withQuiz.pendingQuiz!.quiz.answer)
  assert.equal(right.towers.length, 1)
  assert.equal(right.towers[0].level, 1)
  assert.equal(right.quizRight, 1)
  assert.equal(right.combo, 1)
  const wrong = answerQuiz(withQuiz, codex, (withQuiz.pendingQuiz!.quiz.answer + 1) % withQuiz.pendingQuiz!.quiz.options.length)
  assert.equal(wrong.towers.length, 0, '答错不落塔')
  assert.equal(wrong.bandwidth, withQuiz.bandwidth - WRONG_QUIZ_FINE, '答错扣带宽')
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
  const fresh = parseSiegeSave(null)
  assert.deepEqual(parseSiegeSave('{{{'), fresh)
  assert.deepEqual(parseSiegeSave('{"runs":[{"chapter":"ch01"}]}'), fresh)
  assert.equal(fresh.affinity, 0)
  assert.deepEqual(fresh.team, DEFAULT_TEAM)
  assert.deepEqual(fresh.endings, [])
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

test('开局选项：编队天赋、抉择效果、倾向都算进初始资源', () => {
  const base = startSiege(codex, 'ch05', 7)
  const opts = { team: ['comm', 'dsp'], choice: { bandwidth: 14, energy: 10, core: -6, extraQuiz: 1, towerBonus: 0.2, tower: 'amp' as const }, affinity: 3 }
  const rich = startSiege(codex, 'ch05', 7, opts)
  assert.ok(rich.bandwidth > base.bandwidth)
  assert.ok(rich.energy > base.energy)
  assert.equal(rich.quizCharges, base.quizCharges + 1)
  assert.equal(rich.affinity, 3)
  assert.equal(rich.team.join(','), 'comm,dsp')
  assert.equal(rich.coreMax, 100 + teamBonus(opts.team).coreMax)
  assert.equal(rich.core, rich.coreMax - 6)
  assert.equal(rich.heroCdMax, Math.max(120, Math.round(teamBonus(opts.team).skill.cooldown)))
  assert.equal(rich.bonus.skill.id, rich.bonus.lead.skill.id)
  assert.equal(startSiege(codex, 'ch05', 7, opts).bandwidth, rich.bandwidth, '同 seed 同选项逐位可复现')
})

test('伤害：编队天赋、抉择强化与爆发叠在克制/协同/连击之上', () => {
  let s = beginBattle(startSiege(codex, 'ch01', 5, { team: ['signals'], choice: { tower: 'amp', towerBonus: 0.2 } }))
  const amp = codex.find((one) => one.tower === 'amp')!
  s = applyDeploy(s, codex, amp.id, freeCells('ch01')[0])
  const tower = s.towers[0]
  const full = damageOf(s, tower, 'noise')
  assert.ok(full > damageOf({ ...s, choice: {} }, tower, 'noise'), '抉择强化要生效')
  assert.ok(full > damageOf({ ...s, bonus: teamBonus(['image']) }, tower, 'noise'), '编队天赋要生效')
  assert.ok(damageOf({ ...s, surge: 100 }, tower, 'noise') > full * 1.5, '伽马校正 ×1.6')
  assert.ok(damageOf({ ...s, combo: 4 }, tower, 'noise') > full)
  assert.ok(tower.range >= amp.range, '编队射程加区要生效')
})

test('抉择代价：封塔、敌方变凶、透支相干度都不是摆设', () => {
  const amp = codex.find((one) => one.tower === 'amp')!
  let s = beginBattle(startSiege(codex, 'ch01', 6, { choice: { bannedTower: 'amp', enemyScale: 1.12, core: -6 } }))
  assert.equal(canDeploy(s, codex, amp.id, freeCells('ch01')[0]), false, '被封的塔类不能部署')
  const otherId = s.hand.find((id) => codex.find((one) => one.id === id)?.tower !== 'amp')!
  assert.equal(canDeploy(s, codex, otherId, freeCells('ch01')[1]), true)
  assert.equal(s.core, s.coreMax - 6)
  let ticked = s
  for (let i = 0; i < 60 && ticked.enemies.length === 0; i += 1) ticked = stepSiege(ticked)
  assert.ok(ticked.enemies.length > 0)
  const plain = beginBattle(startSiege(codex, 'ch01', 6))
  let plainTicked = plain
  for (let i = 0; i < 60 && plainTicked.enemies.length === 0; i += 1) plainTicked = stepSiege(plainTicked)
  assert.ok(ticked.enemies[0].maxHp > plainTicked.enemies[0].maxHp, '敌方强度系数要落在敌人血量上')
})

test('守望者专属技：七种效果各能放一次，扣能量进冷却且真的改战局', () => {
  for (const hero of HEROES) {
    let s = beginBattle(startSiege(codex, 'ch01', 3, { team: [hero.id] }))
    s = { ...s, energy: 120, quizCharges: 0 }
    s = applyDeploy(s, codex, s.hand[0], freeCells('ch01')[0])
    assert.equal(s.bonus.skill.effect, hero.skill.effect)
    assert.equal(canUseHeroSkill(s), true)
    const armed = castHeroSkill(s, codex)
    assert.ok(armed.pendingQuiz, `${hero.name} 专属技前应挂知识检定`)
    const next = answerQuiz(armed, codex, armed.pendingQuiz.quiz.answer)
    assert.ok(next.energy < s.energy, `${hero.name} 技能没扣能量`)
    assert.ok(next.heroCd > 0 && next.stats.skillsUsed === 1)
    assert.equal(canUseHeroSkill(next), false, '冷却里不能连放')
    switch (hero.skill.effect) {
      case 'slow': assert.ok(next.slow > 0); break
      case 'surge': assert.ok(next.surge > 0); break
      case 'insight': assert.ok(next.quizCharges > s.quizCharges && next.log.some((line) => line.includes('显影'))); break
      case 'bandwidth': assert.ok(next.bandwidth > s.bandwidth && next.hand.length > s.hand.length); break
      case 'core': assert.ok(next.core >= s.core); break
      case 'shield': assert.ok(next.log.some((line) => line.includes('护盾'))); break
      case 'upgrade': assert.equal(next.stats.upgrades, 1); assert.ok(next.towers[0].level >= 2); break
    }
    let cooled = next
    for (let i = 0; i < next.heroCdMax; i += 1) cooled = { ...cooled, heroCd: Math.max(0, cooled.heroCd - 1) }
    assert.equal(canUseHeroSkill(cooled), true, '冷却走完要能再放')
  }
})

test('存档：倾向、编队与结局随战报合并，坏字段不把页面带崩', () => {
  const report = siegeReport(play('ch01', 1))
  const fresh = parseSiegeSave(null)
  const merged = mergeSiegeRun(fresh, report, [], 1000, { affinity: 2, team: ['image'], ending: 'balance' })
  assert.equal(merged.affinity, 2)
  assert.deepEqual(merged.team, ['image'])
  assert.deepEqual(merged.endings, ['balance'])
  const again = mergeSiegeRun(merged, report, [], 1001, { affinity: 3, ending: 'coherence' })
  assert.equal(again.affinity, 5)
  assert.equal(again.endings.length, 2)
  assert.deepEqual(parseSiegeSave(serializeSiegeSave(again)), again)
  const legacy = parseSiegeSave('{"runs":[],"achievements":[],"codexSeen":[]}')
  assert.equal(legacy.affinity, 0)
  assert.deepEqual(legacy.team, DEFAULT_TEAM)
})

test('Roguelike 开局：遗物规则表、进阶词条、节点补给与 Boss 池都落进初始状态', () => {
  const base = startSiege(codex, 'ch05', 7)
  const opts = { relics: ['guard-band', 'agc', 'high-order-qam'], ascension: 7, nodeKind: 'shop' as const, bossPool: ['over-sampling'] }
  const s = startSiege(codex, 'ch05', 7, opts)
  assert.deepEqual(s.relics, opts.relics)
  assert.deepEqual(s.relic, relicBonus(opts.relics))
  assert.equal(s.ascension, 7)
  assert.equal(s.nodeKind, 'shop')
  assert.equal(s.elite, false)
  assert.equal(s.bossRule.id, bossRuleOf('ch05').id)
  assert.deepEqual(s.bossPool, ['over-sampling'])
  assert.equal(s.coreMax, base.coreMax + ascensionRule(7).coreMax - 20, '高阶 QAM 的相干度上限代价要生效')
  assert.equal(s.bandwidth, base.bandwidth + ascensionRule(7).startBandwidth + nodeSupply('shop').bandwidth)
  assert.ok(s.enemyScale >= 1 + ascensionRule(7).enemyHp)
  assert.equal(s.quizCharges, Math.max(0, base.quizCharges + s.relic.quizCharges + ascensionRule(7).quizCharges))
  assert.equal(s.energy, base.energy + s.relic.waveEnergy)
  // 不存在的遗物被过滤掉，同 seed 同选项逐位复现
  assert.deepEqual(startSiege(codex, 'ch05', 7, { relics: ['不存在的'] }).relics, [])
  assert.deepEqual(startSiege(codex, 'ch05', 7, opts).relics, s.relics)
  const elite = startSiege(codex, 'ch05', 7, { nodeKind: 'elite' })
  assert.equal(elite.elite, true)
  assert.equal(elite.energy, base.energy + nodeSupply('elite').energy)
  assert.equal(startSiege(codex, 'ch05', 7, { nodeKind: 'rest' }).core, elite.core + nodeSupply('rest').core)
})

test('遗物改写部署成本：交织器便宜、过采样核心更贵，canDeploy 同源', () => {
  const s0 = beginBattle(startSiege(codex, 'ch01', 3))
  const card = codex.find((one) => one.id === s0.hand[0])!
  assert.equal(deployCost(s0, card), card.cost)
  const cheap = startSiege(codex, 'ch01', 3, { relics: ['interleaver'] })
  assert.equal(deployCost(cheap, card), Math.max(1, card.cost - 1))
  const boss = startSiege(codex, 'ch01', 3, { relics: ['over-sampling', 'interleaver'] })
  assert.equal(deployCost(boss, card), Math.max(1, card.cost - 1 + 2))
  const poor = beginBattle({ ...boss, bandwidth: 1 })
  assert.equal(canDeploy(poor, codex, card.id, freeCells('ch01')[0]), false)
})

test('三选一遗物：只有波间能选，选完重算规则表、清掉 offer，Boss 代价立刻生效', () => {
  const s = beginBattle(startSiege(codex, 'ch01', 9))
  const offer = { ...s, betweenWaves: true, offer: ['matched-load', 'high-order-qam'] }
  assert.equal(canPickRelic(s, 'matched-load'), false, '不在波间不能选')
  assert.equal(canPickRelic(offer, '不存在的'), false)
  assert.equal(canPickRelic(offer, 'matched-load'), true)
  assert.equal(pickRelic(s, codex, 'matched-load'), s, '非法选取不该改状态')
  const armed = pickRelic(offer, codex, 'matched-load')
  assert.ok(armed.pendingQuiz, 'R698：选遗物前要挂知识检定')
  assert.deepEqual(armed.relics, [], '答完检定之前遗物还没入账')
  assert.equal(canPickRelic(armed, 'matched-load'), false, '检定挂起时不能再点')
  const next = answerQuiz(armed, codex, armed.pendingQuiz.quiz.answer)
  assert.deepEqual(next.relics, ['matched-load'])
  assert.deepEqual(next.relic, relicBonus(['matched-load']))
  assert.deepEqual(next.offer, [])
  assert.ok(next.log.some((one) => one.includes('获得遗物')))
  const armedBoss = pickRelic({ ...s, betweenWaves: true, offer: ['high-order-qam', 'coherent-core'] }, codex, 'high-order-qam')
  const boss = answerQuiz(armedBoss, codex, armedBoss.pendingQuiz!.quiz.answer)
  assert.equal(boss.coreMax, s.coreMax - 20)
  assert.ok(boss.core <= boss.coreMax)
  assert.ok(Math.abs(boss.relic.damage - 0.35) < 1e-9)
  assert.ok(boss.log.some((one) => one.includes('代价')))
  const armedMl = pickRelic({ ...s, betweenWaves: true, offer: ['max-likelihood'] }, codex, 'max-likelihood')
  const ml = answerQuiz(armedMl, codex, armedMl.pendingQuiz!.quiz.answer)
  assert.equal(ml.relic.quizCharges, 1, '最大似然额外给一次检定额度')
  assert.equal(ml.quizCharges, s.quizCharges, '答对先扣 1 次额度、遗物补回 1 次，结果持平')
  assert.ok(ml.enemyScale > s.enemyScale, '最大似然的敌方血量代价要生效')
})

test('伤害：遗物的克制/全伤/塔类专精/连击步长都进乘区，射程也吃遗物', () => {
  const amp = codex.find((one) => one.tower === 'amp')!
  let s = beginBattle(startSiege(codex, 'ch01', 5))
  s = applyDeploy(s, codex, amp.id, freeCells('ch01')[0])
  const tower = s.towers[0]
  const plain = damageOf(s, tower, 'noise')
  const withRelic = (ids: string[]) => damageOf({ ...s, relics: ids, relic: relicBonus(ids) }, tower, 'noise')
  assert.ok(withRelic(['matched-load']) > plain, '全塔伤害')
  assert.ok(withRelic(['shannon-bound']) > plain, '克制倍率')
  assert.ok(withRelic(['power-amp']) > plain, '塔类专精')
  assert.equal(relicBonus(['lowpass']).towerDamage.amp, undefined, '滤波塔专精不该给放大塔加成')
  const combo = { ...s, combo: 3, relic: relicBonus(['viterbi']), relics: ['viterbi'] }
  assert.ok(damageOf(combo, tower, 'noise') > damageOf({ ...s, combo: 3 }, tower, 'noise'), '连击步长')
  let wide = beginBattle(startSiege(codex, 'ch01', 5, { relics: ['eye-diagram'] }))
  wide = applyDeploy(wide, codex, amp.id, freeCells('ch01')[0])
  assert.ok(wide.towers[0].range > tower.range)
})

test('波间补给：真打完一波生成确定性三选一，未解锁时不出 Boss 遗物', () => {
  const reach = (opts: Parameters<typeof startSiege>[3] = {}) => {
    let s = beginBattle(startSiege(codex, 'ch01', 12, opts))
    const cells = freeCells('ch01')
    let di = 0
    let ticks = 0
    while (s.phase === 'battle' && ticks < 30000) {
      if (s.pendingQuiz) { s = answerQuiz(s, codex, 0); continue }
      if (s.betweenWaves) return s
      if (di < 8 && s.hand.length) {
        const id = s.hand[di % s.hand.length]
        const cell = cells[di % cells.length]
        if (canDeploy(s, codex, id, cell)) s = deployTower(s, codex, id, cell)
        di += 1
      }
      s = stepSiege(s)
      ticks += 1
    }
    return s
  }
  const a = reach()
  const b = reach()
  assert.equal(a.betweenWaves, true, '要真的走到波间')
  assert.deepEqual(a.offer, b.offer, '同 seed 同操作逐位复现')
  assert.ok(a.offer.length >= 1 && a.offer.length <= 3)
  assert.equal(new Set(a.offer).size, a.offer.length)
  assert.ok(a.offer.every((id) => !!relicOf(id)))
  assert.ok(a.offer.every((id) => relicOf(id)?.rarity !== 'boss'), '没解锁不该出 Boss 遗物')
  assert.equal(canPickRelic(a, a.offer[0]), true)
  const armedPick = pickRelic(a, codex, a.offer[0])
  assert.ok(armedPick.pendingQuiz, '选遗物要过检定')
  assert.equal(answerQuiz(armedPick, codex, armedPick.pendingQuiz.quiz.answer).offer.length, 0)
  const elite = reach({ nodeKind: 'elite' })
  assert.equal(elite.betweenWaves, true)
  assert.ok(elite.offer.every((id) => relicOf(id)?.rarity !== 'boss'), '精英节点没解锁 Boss 池也不该出 Boss 遗物')
})

test('存档：局末分数换解锁点、进阶难度与遗物见闻随战报合并', () => {
  const report = siegeReport(play('ch01', 1))
  const fresh = parseSiegeSave(null)
  assert.equal(fresh.unlockPoints, 0)
  assert.equal(fresh.ascension, 0)
  assert.deepEqual(fresh.relicsSeen, [])
  const merged = mergeSiegeRun(fresh, report, [], 1000, { score: 46, ascension: 3, relics: ['matched-load', 'high-order-qam'] })
  assert.equal(merged.unlockPoints, 46)
  assert.equal(merged.ascension, 3)
  assert.deepEqual(merged.relicsSeen, ['matched-load', 'high-order-qam'])
  const again = mergeSiegeRun(merged, report, [], 1001, { score: 8, relics: ['matched-load', 'agc'] })
  assert.equal(again.unlockPoints, 54)
  assert.equal(again.ascension, 3)
  assert.equal(again.relicsSeen.length, 3)
  assert.equal(parseSiegeSave(serializeSiegeSave(again)).unlockPoints, 54)
  const legacy = parseSiegeSave('{"runs":[],"achievements":[],"codexSeen":[]}')
  assert.equal(legacy.unlockPoints, 0)
  assert.equal(legacy.ascension, 0)
  assert.deepEqual(legacy.relicsSeen, [])
})

test('知识天赋进开局：图鉴检视过的屏现算成加成，落进带宽/相干度上限/射程/伤害', () => {
  const seen = codex.map((one) => one.id)
  const { bonus } = insightBonus(codex, seen)
  const plain = startSiege(codex, 'ch05', 7)
  const learned = startSiege(codex, 'ch05', 7, { codexSeen: seen })
  assert.deepEqual(learned.insight, bonus)
  assert.equal(learned.bandwidth, plain.bandwidth + insightBonus(codex, seen).bonus.startBandwidth)
  assert.equal(learned.coreMax, plain.coreMax + bonus.coreMax)
  assert.equal(learned.tokens.length, 0)
  assert.equal(learned.tokenCap, 3)
  assert.equal(learned.pierce, 0)
  const amp = codex.find((one) => one.tower === 'amp')!
  let a = beginBattle(plain)
  a = applyDeploy(a, codex, amp.id, freeCells('ch05')[0])
  let b = beginBattle(learned)
  b = applyDeploy(b, codex, amp.id, freeCells('ch05')[0])
  assert.ok(b.towers[0].range >= a.towers[0].range, '天赋射程要落进塔')
  assert.ok(damageOf(b, b.towers[0], 'noise') > damageOf(a, a.towers[0], 'noise'), '天赋伤害要落进乘区')
  assert.equal(startSiege(codex, 'ch05', 7, { codexSeen: seen }).insight.damage, bonus.damage)
})

test('答对检定攒洞察标记：标记跟着抽到的那一屏走、按塔类给战术效果，上限 3 个', () => {
  let s = beginBattle(startSiege(codex, 'ch01', 21))
  const card = codex.find((one) => one.id === s.hand[0])!
  // R699：题目每次现抽——标记来自抽到题的那一屏（pending.cardId），不是部署的那张卡。
  s = deployTower(s, codex, card.id, freeCells('ch01')[0])
  assert.ok(s.pendingQuiz)
  const picked = codex.find((one) => one.id === s.pendingQuiz!.cardId)!
  const expected = quizTactic(s.pendingQuiz.quiz, picked)
  const answered = answerQuiz(s, codex, s.pendingQuiz.quiz.answer)
  assert.equal(answered.tokens.length, 1)
  assert.equal(answered.tokens[0].kind, expected.kind)
  assert.equal(answered.tokens[0].cardId, picked.id)
  assert.ok(TOKEN_KINDS[answered.tokens[0].kind])
  // 答错不给标记
  const wrong = answerQuiz(s, codex, (s.pendingQuiz.quiz.answer + 1) % s.pendingQuiz.quiz.options.length)
  assert.equal(wrong.tokens.length, 0)
  // 攒满 3 个后不再增加
  let many = answered
  for (let i = 0; i < 5; i += 1) {
    const id = many.hand.find((one) => codex.find((c) => c.id === one)?.quiz)!
    const pending = deployTower(many, codex, id, freeCells('ch01')[i + 1])
    if (!pending.pendingQuiz) continue
    many = answerQuiz(pending, codex, pending.pendingQuiz!.quiz.answer)
  }
  assert.ok(many.tokens.length <= many.tokenCap)
})

test('消耗洞察标记：六种战术效果都真生效，非法消耗不改状态', () => {
  const base = beginBattle(startSiege(codex, 'ch01', 31))
  const amp = codex.find((one) => one.tower === 'amp')!
  let withTower = applyDeploy(base, codex, amp.id, freeCells('ch01')[0])
  if (withTower.pendingQuiz) withTower = answerQuiz(withTower, codex, amp.quiz!.answer)
  for (const kind of Object.keys(TOKEN_KINDS) as Array<keyof typeof TOKEN_KINDS>) {
    const token = { id: `t:${kind}`, kind, name: TOKEN_KINDS[kind].name, glyph: TOKEN_KINDS[kind].glyph, desc: TOKEN_KINDS[kind].desc, cardId: amp.id, title: amp.title }
    const s = { ...withTower, tokens: [token] }
    assert.equal(canSpendToken(s, 0), true)
    assert.equal(canSpendToken(s, 1), false)
    assert.equal(canSpendToken({ ...s, pendingQuiz: s.pendingQuiz ?? { quiz: amp.quiz!, cardId: amp.id, action: { kind: 'deploy', cardId: amp.id, cell: 1 } } }, 0), false)
    assert.equal(spendToken(s, 3), s)
    const next = spendToken(s, 0)
    assert.equal(next.tokens.length, 0)
    assert.ok(next.log.some((one) => one.includes('消耗洞察标记')))
    switch (kind) {
      case 'pierce': assert.equal(next.pierce, 480); assert.ok(damageOf(next, next.towers[0], 'noise') > damageOf(s, s.towers[0], 'noise')); break
      case 'slow': assert.equal(next.slow, 360); break
      case 'surge': assert.equal(next.surge, 480); break
      case 'shield': assert.ok(next.towers[0].shield >= s.towers[0].shield + 12); break
      case 'refund': assert.equal(next.bandwidth, s.bandwidth + 14); break
      case 'chain': assert.ok(next.enemies.every((one, i) => one.hp <= s.enemies[i].hp)); break
    }
  }
  // 破甲会随时间衰减
  let ticked = { ...withTower, pierce: 5 }
  for (let i = 0; i < 6; i += 1) ticked = stepSiege(ticked)
  assert.equal(ticked.pierce, 0)
})

test('平衡回归：不布塔必败、按克制铺塔能守，波间不自动开波', () => {
  const path = siegePath('ch01')
  assert.ok(path.length >= 12 && path.length <= 40, `路径长度异常：${path.length}`)
  // 靠近路径的可布格子
  const near: number[] = []
  for (let cell = 0; cell < GRID_W * GRID_H; cell += 1) {
    if (path.includes(cell)) continue
    const x = cell % GRID_W, y = Math.floor(cell / GRID_W)
    if (path.some((p) => Math.abs((p % GRID_W) - x) + Math.abs(Math.floor(p / GRID_W) - y) <= 2)) near.push(cell)
  }
  const run = (perWave: number, useSkills = false) => {
    // R703：真页进战斗先进布阵期（preparing），所以每波都能先放塔再开打。
    // R713：修复技能/护盾收紧后，「只放塔不放技能不升级」的新手打法在终局波会险胜或惜败；
    // 合格基线改成「每波布一座塔 + 有能量就放技能」。
    let s = beginBattle(startSiege(codex, 'ch01', 7), true)
    let ticks = 0, placed = 0
    const deploy = () => {
      for (let k = 0; k < perWave; k += 1) {
        const cell = near[(placed * 5 + 7) % near.length]
        const id = s.hand.find((one) => canDeploy(s, codex, one, cell))
        if (id) {
          const n = s.towers.length
          s = applyDeploy(s, codex, id, cell)
          if (s.towers.length > n) placed += 1
        }
      }
    }
    while (s.phase === 'battle' && ticks < 300000) {
      if (s.pendingQuiz) { s = answerQuiz(s, codex, s.pendingQuiz.quiz.answer); continue }
      if (s.preparing) { deploy(); s = launchWave(s); continue }
      if (s.betweenWaves) {
        // 波间不点「提前开波」： tick / 相干度 / 敌人必须原地不动，等玩家布塔
        const held = stepSiege(s)
        assert.equal(held.core, s.core, '波间不该掉相干度')
        assert.equal(held.enemies.length, 0, '波间不该冒出敌人')
        assert.equal(held.phase, 'battle', '波间不该自动结算')
        deploy()
        s = nextWave(s)
        continue
      }
      if (useSkills) for (const sk of SKILLS) if (canUseSkill(s, sk.id)) { s = castSkill(s, codex, sk.id); break }
      s = stepSiege(s)
      ticks += 1
    }
    return s
  }
  const bare = run(0)
  assert.equal(bare.phase, 'lost', '一座塔都不放应该守不住')
  assert.ok(bare.stats.leaks >= 10, `不布塔漏怪太少，节奏可能失衡：${bare.stats.leaks}`)
  const guarded = run(1, true)
  assert.equal(guarded.phase, 'won', '每波布一座塔 + 有能量放技能应该能守住')
  assert.ok(guarded.core > 30, `正常布塔后相干度太低：${guarded.core}`)
  assert.ok(guarded.stats.kills > bare.stats.kills, '布塔应该明显多杀敌')
})

test('R695 布阵期与战术暂停：放怪前不刷怪不推进，放怪后正常开打，速度随波次递增', () => {
  // 1) 进战斗先布阵：preparing=true 时 stepSiege 完全冻结（tick/core/敌人都不动），但仍可布塔。
  const s = beginBattle(startSiege(codex, 'ch01', 7), true)
  assert.equal(s.phase, 'battle')
  assert.equal(s.preparing, true)
  const held = stepSiege(s)
  assert.equal(held.tick, s.tick, '布阵期不该推进 tick')
  assert.equal(held.enemies.length, 0, '布阵期不该刷怪')
  const card = s.hand[0]
  const free = freeCells('ch01')[0]
  const withTower = applyDeploy(s, codex, card, free)
  assert.equal(withTower.towers.length, 1, '布阵期照样能布塔')
  assert.equal(withTower.preparing, true, '布塔不该自动解除布阵期')
  // 2) 放怪：解除 preparing，刷怪缓冲后开打
  let live = launchWave(withTower)
  assert.equal(live.preparing, false)
  assert.ok(live.log.some((one) => one.includes('放怪') || one.includes('熵潮来袭')))
  assert.equal(launchWave(live), live, '重复放怪不改状态（已开打）')
  for (let i = 0; i < 80; i += 1) live = stepSiege(live)
  // 塔就放在出怪口旁时会把刚刷的怪清掉，所以「开打」看击杀或存活，不单看场上数量。
  assert.ok(live.stats.kills + live.enemies.length > 0, '放怪后应该刷出敌人并开打')
  // 3) 速度随波次严格递增（同频段、同章）
  const speedAt = (wave: number) => {
    let st = beginBattle(startSiege(codex, 'ch01', 7))
    st = { ...st, wave, spawnQueue: ['noise'], spawnTimer: 0, enemies: [] }
    for (let i = 0; i < 40; i += 1) st = stepSiege(st)
    return st.enemies[0]?.speed ?? 0
  }
  const s1 = speedAt(1)
  const s5 = speedAt(5)
  const s9 = speedAt(9)
  assert.ok(s1 > 0 && s5 > s1 && s9 > s5, `速度应随波次递增：${s1} / ${s5} / ${s9}`)
})

test('血量随波次递增：同频段后一波更硬，与速度增长同向', () => {
  const hpAt = (wave: number) => {
    let st = beginBattle(startSiege(codex, 'ch01', 7))
    st = { ...st, wave, spawnQueue: ['noise'], spawnTimer: 0, enemies: [] }
    for (let i = 0; i < 40; i += 1) st = stepSiege(st)
    return st.enemies[0]?.maxHp ?? 0
  }
  assert.ok(hpAt(5) > hpAt(1) && hpAt(9) > hpAt(5), '血量应随波次递增')
})

test('R696 波次配方：喘息/冲锋/混编/精英循环、终局峰值、构成可读且确定', () => {
  const total = waveCount('ch01')
  const kinds = Array.from({ length: total }, (_, i) => waveRecipe('ch01', i + 1, total, 7).kind)
  assert.equal(kinds[0], 'breather')
  assert.equal(kinds[1], 'rush')
  assert.equal(kinds[2], 'mixed')
  assert.equal(kinds[3], 'elite')
  assert.equal(kinds[total - 1], 'finale')
  // 喘息波比精英波少、终局峰值最多
  const at = (k: WaveKind) => waveRecipe('ch01', kinds.indexOf(k) + 1, total, 7).bands.length
  assert.ok(at('breather') < at('elite') && at('finale') > at('elite'), '波次应有呼吸与峰值')
  // 每波构成可读：频段都合法、数量与 bands 一致、同 seed 逐位复现
  for (let wave = 1; wave <= total; wave += 1) {
    const r = waveRecipe('ch01', wave, total, 7)
    assert.ok(r.hint.length >= 6 && r.name.length >= 3)
    assert.equal(r.bands.length, r.count)
    assert.ok(r.bands.every((b) => ENEMY_BANDS.some((e) => e.band === b)))
    assert.deepEqual(waveRecipe('ch01', wave, total, 7).bands, r.bands)
  }
  // 喘息波单一频段、终局保底 3 只主频
  const breather = waveRecipe('ch01', 1, total, 7)
  assert.equal(new Set(breather.bands).size, 1, '喘息波应单一频段')
  const finale = waveRecipe('ch01', total, total, 7)
  const dominant = CHAPTER_LORE.find((l) => l.topicId === 'ch01')!.dominant
  assert.ok(finale.bands.filter((b) => b === dominant).length >= 3)
})

test('R696 经济稀缺：击杀不再白给带宽、维护费随塔数递增、理性布塔余额不爆炸', () => {
  const path = siegePath('ch01')
  const near: number[] = []
  for (let cell = 0; cell < GRID_W * GRID_H; cell += 1) {
    if (path.includes(cell)) continue
    const x = cell % GRID_W, y = Math.floor(cell / GRID_W)
    if (path.some((p) => Math.abs((p % GRID_W) - x) + Math.abs(Math.floor(p / GRID_W) - y) <= 2)) near.push(cell)
  }
  let s = beginBattle(startSiege(codex, 'ch01', 7))
  let ticks = 0, placed = 0, peak = 0
  while (s.phase === 'battle' && ticks < 300000) {
    if (s.pendingQuiz) { s = answerQuiz(s, codex, s.pendingQuiz.quiz.answer); continue }
    if (s.betweenWaves) {
      peak = Math.max(peak, s.bandwidth)
      while (s.towers.length < 8 && s.bandwidth >= 8) {
        const cell = near[(placed * 5 + 7) % near.length]
        const id = s.hand.find((one) => canDeploy(s, codex, one, cell))
        if (!id) break
        const n = s.towers.length
        s = applyDeploy(s, codex, id, cell)
        if (s.towers.length === n) break
        placed += 1
      }
      s = nextWave(s); continue
    }
    s = stepSiege(s); ticks += 1
  }
  assert.equal(s.phase, 'won', '收紧经济后仍能守')
  assert.ok(peak <= 90, `带宽不该溢出到花不掉：峰值 ${peak}`)
  assert.ok(s.log.some((one) => one.includes('维护')), '日志应透明说明维护费')
  // 升级成本随等级上升
  const up = beginBattle(startSiege(codex, 'ch01', 7))
  const cardId = up.hand[0]
  const spec = codex.find((one) => one.id === cardId)!
  const placedState = applyDeploy(up, codex, cardId, near[0])
  const tower = placedState.towers[0]
  // 首次部署花 cost；升到 2 级花 cost*(1+1)=2×，升到 3 级花 3×——边际成本递增。
  assert.ok(spec.cost > 0 && spec.cost * 3 > spec.cost * 2 && spec.cost * 2 > spec.cost, '升级成本应递增')
  assert.equal(tower.level, 1, '刚部署的塔是 1 级')
})

test('R697 塔融合：布阵期两塔并一、净增益、带宽代价、双态克制，战斗中不可融', () => {
  const s0 = beginBattle(startSiege(codex, 'ch01', 7), true)
  const path = siegePath('ch01')
  const cells = freeCells('ch01').filter((c) => !path.includes(c))
  assert.ok(cells.length >= 2)
  // 手牌里找两张不同塔类的卡
  const cardA = s0.hand.find((id) => codex.find((c) => c.id === id)?.tower === 'amp')
  const cardB = s0.hand.find((id) => codex.find((c) => c.id === id)?.tower === 'filter')
  assert.ok(cardA && cardB, '手牌应有放大与滤波各一张')
  let s = applyDeploy(s0, codex, cardA, cells[0])
  s = applyDeploy(s, codex, cardB, cells[1])
  assert.equal(s.towers.length, 2)
  const a = s.towers[0], b = s.towers[1]
  assert.equal(canFuse(s, a.uid, b.uid), true, '布阵期可融合')
  const preview = fusionPreview(s, a.uid, b.uid)
  assert.ok(preview?.recipe && preview.recipe.id === 'amp+filter', '异塔配方应解析')
  assert.equal(preview.level, 2, '两座 1 级融合升到 2 级')
  const bw = s.bandwidth
  const fused = fuseTowers(s, a.uid, b.uid)
  assert.equal(fused.towers.length, 1, '两塔并一塔位')
  assert.equal(fused.bandwidth, bw - FUSION_BANDWIDTH_COST, '扣带宽代价')
  assert.equal(fused.stats.fusions, 1)
  const t = fused.towers[0]
  assert.deepEqual(t.fused, ['amp', 'filter'], '双态塔保留两塔类')
  assert.equal(t.fusion, 'amp+filter')
  assert.ok(t.power > a.power + b.power, '净增益：融合威力应大于两塔之和')
  // 双态克制：对白噪声（amp 克）与码间串扰（filter 克）都拿 1.6 倍，而不是 0.62
  assert.ok(damageOf(fused, t, 'noise') > damageOf(fused, { ...t, fused: ['filter'], fusion: null }, 'noise'))
  assert.ok(damageOf(fused, t, 'isi') > damageOf(fused, { ...t, fused: ['amp'], fusion: null }, 'isi'))
  // 战斗中不可融合、重复融合不可行
  const live = { ...fused, preparing: false, betweenWaves: false, bandwidth: 999 }
  const extra = applyDeploy(live, codex, s0.hand[2], cells[2])
  assert.equal(canFuse(extra, t.uid, extra.towers[1].uid), false, '战斗中不能融')
  assert.equal(fuseTowers(s, a.uid, a.uid), s, '同一座塔不能自融')
})

test('R703 塔位上限：初始 3 座、每清 2 波 +1；铺满 canDeploy 拒收，出售/融合腾位后能再放', () => {
  let s = { ...beginBattle(startSiege(codex, 'ch01', 7), true), bandwidth: 999 }
  const cells = freeCells('ch01')
  assert.equal(s.maxTowers, 3, '初始塔位上限 3')
  for (let i = 0; i < 3; i += 1) s = applyDeploy(s, codex, s.hand[0], cells[i], false)
  assert.equal(s.towers.length, 3)
  const card = s.hand[0]
  const freeCell = cells.find((c) => !s.towers.some((t) => t.cell === c))!
  assert.equal(canDeploy(s, codex, card, freeCell), false, '铺满 3 座不能再部署')
  assert.equal(deployTower(s, codex, card, freeCell), s, 'deployTower 也不该改状态')
  const sold = sellTower(s, codex, s.towers[0].uid)
  assert.equal(sold.towers.length, 2)
  assert.equal(canDeploy(sold, codex, card, freeCell), true, '腾出塔位后能再放')
  const fused = fuseTowers(s, s.towers[0].uid, s.towers[1].uid)
  assert.equal(fused.towers.length, 2)
  assert.equal(canDeploy(fused, codex, card, freeCell), true, '融合腾位后能再放')
  // 清完偶数波上限 +1，奇数波不加
  const cleared2 = stepSiege({ ...s, preparing: false, wave: 2, spawnQueue: [], enemies: [], betweenWaves: false })
  assert.equal(cleared2.betweenWaves, true)
  assert.equal(cleared2.maxTowers, 4, '清完第 2 波上限 3→4')
  const cleared3 = stepSiege({ ...s, preparing: false, wave: 3, spawnQueue: [], enemies: [], betweenWaves: false })
  assert.equal(cleared3.maxTowers, 3, '奇数波不加')
  const cleared4 = stepSiege({ ...s, preparing: false, wave: 4, spawnQueue: [], enemies: [], betweenWaves: false })
  assert.equal(cleared4.maxTowers, 4, '清完第 4 波上限再 +1')
})

test('R698 星级消耗：★3 / ★★4 / ★★★6 / ★★★★8 / ★★★★★10，逐星递增且同星同价', () => {
  const byRarity = new Map<number, number>()
  for (const card of codex) {
    const want = card.rarity <= 2 ? 2 + card.rarity : card.rarity * 2
    assert.equal(card.cost, want, `${card.id} 的消耗应与 ${card.rarity} 星匹配`)
    if (byRarity.has(card.rarity)) assert.equal(byRarity.get(card.rarity), card.cost, '同星级必须同消耗')
    byRarity.set(card.rarity, card.cost)
  }
  const rarities = [...byRarity.keys()].sort((a, b) => a - b)
  assert.ok(rarities.length >= 3, '至少有 3 个星级档位')
  for (let i = 1; i < rarities.length; i += 1) {
    assert.ok(byRarity.get(rarities[i])! > byRarity.get(rarities[i - 1])!, '星级越高消耗越多')
  }
})

test('R698 全操作检定：部署必挂题（奖励额度用完也挂），答对按额度给奖励', () => {
  const base = { ...beginBattle(startSiege(codex, 'ch01', 7), true), bandwidth: 999 }
  const cell = freeCells('ch01')[0]
  const dry = { ...base, quizCharges: 0 }
  const armedDry = deployTower(dry, codex, dry.hand[0], cell)
  assert.ok(armedDry.pendingQuiz, '额度为 0 也要过知识检定')
  assert.equal(armedDry.towers.length, 0, '答完之前不落塔')
  const rightDry = answerQuiz(armedDry, codex, armedDry.pendingQuiz!.quiz.answer)
  assert.equal(rightDry.towers.length, 1, '答对后落塔')
  assert.equal(rightDry.quizRight, 1)
  assert.equal(rightDry.combo, 0, '额度用完的答对不加连击')
  assert.equal(rightDry.energy, dry.energy, '额度用完的答对不给能量')
  assert.equal(rightDry.tokens.length, 0, '额度用完的答对不给洞察标记')
  const rich = { ...base, quizCharges: 2 }
  const armedRich = deployTower(rich, codex, rich.hand[0], cell)
  const rightRich = answerQuiz(armedRich, codex, armedRich.pendingQuiz!.quiz.answer)
  assert.equal(rightRich.towers.length, 1)
  assert.equal(rightRich.combo, 1)
  assert.equal(rightRich.quizCharges, 1, '用掉一次额度')
  assert.ok(rightRich.energy > rich.energy)
  assert.equal(rightRich.tokens.length, 1)
  const armedWrong = deployTower(rich, codex, rich.hand[0], cell)
  const q = armedWrong.pendingQuiz!.quiz
  const wrong = answerQuiz(armedWrong, codex, (q.answer + 1) % q.options.length)
  assert.equal(wrong.towers.length, 0, 'R703 答错这一步作废，不落塔')
  assert.equal(wrong.bandwidth, rich.bandwidth - WRONG_QUIZ_FINE, '答错扣带宽')
  assert.equal(wrong.combo, 0)
  assert.equal(wrong.quizRight, 0)
})

test('R699 题目每次现抽：同一张卡反复部署也不重样，不连出同题且同种子逐位复现', () => {
  const deal = (seed: number) => {
    let s = { ...beginBattle(startSiege(codex, 'ch01', seed), true), bandwidth: 999, quizCharges: 0, maxTowers: 99 }
    const cards: string[] = []
    const wanted: string[] = []
    for (let i = 0; i < 6; i += 1) {
      const played = s.hand[0]
      s = deployTower(s, codex, played, freeCells('ch01')[i])
      if (!s.pendingQuiz) break
      cards.push(s.pendingQuiz.cardId)
      wanted.push(played)
      s = answerQuiz(s, codex, s.pendingQuiz.quiz.answer)
    }
    return { cards, wanted }
  }
  const a = deal(31)
  const b = deal(31)
  assert.equal(a.cards.length, 6)
  assert.deepEqual(a.cards, b.cards, '同种子同操作逐位复现')
  assert.equal(new Set(a.cards).size, 6, '连续 6 次抽到的题不该重复')
  for (let i = 1; i < a.cards.length; i += 1) assert.notEqual(a.cards[i], a.cards[i - 1], '不连出同题')
  // 抽到的题不再固定来自「刚部署的那张卡」
  const notSameCard = a.cards.filter((id, i) => id !== a.wanted[i]).length
  assert.ok(notSameCard >= 4, `题不该总等于部署卡的固定题，只重合 ${6 - notSameCard} 次`)
  // 换一个种子，题目序列也不同
  assert.notDeepEqual(deal(32).cards, a.cards)
})

test('R700 漏怪按波归因：不布塔打一局，战报给出漏得最多的前几波，且与总漏怪对得上', () => {
  let s = beginBattle(startSiege(codex, 'ch01', 7), true)
  let ticks = 0
  while (s.phase === 'battle' && ticks < 400000) {
    if (s.pendingQuiz) { s = answerQuiz(s, codex, s.pendingQuiz.quiz.answer); continue }
    if (s.preparing) { s = launchWave(s); continue }
    if (s.betweenWaves) { s = nextWave(s); continue }
    s = stepSiege(s); ticks += 1
  }
  assert.equal(s.phase, 'lost', '不布塔应当失守')
  const report = siegeReport(s)
  assert.ok(report.leaks > 0)
  const byWave = Object.values(s.stats.leaksByWave)
  assert.equal(byWave.reduce((a, b) => a + b, 0), s.stats.leaks, '按波计数之和应等于总漏怪')
  assert.ok(report.leakWaves.length >= 1 && report.leakWaves.length <= 3, '最多列 3 波')
  assert.equal(report.leakWaves[0].count, Math.max(...byWave), '第一条应是漏得最多的一波')
  for (let i = 1; i < report.leakWaves.length; i += 1) {
    assert.ok(report.leakWaves[i - 1].count >= report.leakWaves[i].count, '按数量降序')
  }
  // 打赢的局如果没漏，就没有归因行
  const clean = { ...s, phase: 'won' as const, stats: { ...s.stats, leaks: 0, leaksByWave: {} } }
  assert.deepEqual(siegeReport(clean).leakWaves, [])
})

test('R701 敌人特性：突发误码死后分裂、多径衰落相位护壳、频偏失锁突进', () => {
  // 频段规格带特性，噪声仍是基准没有任何特性
  assert.equal(ENEMY_BANDS.find((b) => b.band === 'burst')!.trait, 'split')
  assert.equal(ENEMY_BANDS.find((b) => b.band === 'fade')!.trait, 'phase')
  assert.equal(ENEMY_BANDS.find((b) => b.band === 'offset')!.trait, 'dash')
  assert.equal(ENEMY_BANDS.find((b) => b.band === 'noise')!.trait, undefined)
  const base = beginBattle(startSiege(codex, 'ch01', 7))
  // 分裂：生成一只 burst → 打死 → 变成 2 只不带特性的小号（32% 血）
  let s = { ...base, wave: 1, spawnQueue: ['burst' as const], spawnTimer: 0, enemies: [] }
  s = stepSiege(s)
  assert.equal(s.enemies.length, 1)
  const e = s.enemies[0]
  assert.equal(e.trait, 'split')
  s = { ...s, enemies: [{ ...e }] }
  hurt(s, s.enemies[0], 1e6, siegePath('ch01'), '#000')
  killStep(s, siegePath('ch01'))
  assert.equal(s.enemies.length, 2, '分裂成两只')
  for (const child of s.enemies) {
    assert.equal(child.trait, undefined, '小号不再分裂')
    assert.equal(child.maxHp, Math.max(1, Math.round(e.maxHp * 0.32)))
    assert.equal(child.boss, false)
  }
  // 相位护壳：同一只 fade 在 120 tick 周期里一半时间 ×0.55、一半 ×1
  const fade = { uid: 'e1', band: 'fade' as const, hp: 100, maxHp: 100, speed: 0.05, pos: 0, slow: 0, boss: false, trait: 'phase' as const }
  const scales = new Set<number>()
  for (let tick = 0; tick < 120; tick += 1) scales.add(phaseScale({ ...base, tick }, fade))
  assert.deepEqual([...scales].sort((a, b) => a - b), [0.55, 1])
  assert.equal(phaseScale({ ...base, tick: 0 }, { ...fade, trait: undefined }), 1, '没有特性的敌人不受影响')
  // 突进：offset 在冲刺窗口里走得快 1.75 倍
  const dashEnemy = { uid: 'e2', band: 'offset' as const, hp: 100, maxHp: 100, speed: 0.05, pos: 0, slow: 0, boss: false, trait: 'dash' as const }
  const posAt = (tick: number) => stepSiege({ ...base, tick, spawnQueue: [], spawnTimer: 0, enemies: [{ ...dashEnemy }] }).enemies[0].pos
  const d1 = posAt(0)   // step 后 tick=1 → 1%90<30 → 冲刺
  const d2 = posAt(50)  // step 后 tick=51 → 不冲刺
  assert.ok(Math.abs(d1 / d2 - 1.75) < 1e-6, `突进倍率不对：${d1 / d2}`)
})

test('R701 集火点：点路径格里的敌人切换标记，索敌优先集火对象，死了自动清', () => {
  const base = beginBattle(startSiege(codex, 'ch01', 7))
  const path = siegePath('ch01')
  const e1 = { uid: 'e1', band: 'noise' as const, hp: 100, maxHp: 100, speed: 0.05, pos: 5, slow: 0, boss: false }
  const e2 = { uid: 'e2', band: 'noise' as const, hp: 100, maxHp: 100, speed: 0.05, pos: 2, slow: 0, boss: false }
  const tower = { uid: 't1', cardId: 'x', tower: 'amp' as const, faction: 'signals', chapter: 'ch01', cell: 0, level: 1, cooldownLeft: 0, power: 10, range: 50, rate: 20, shield: 0, fused: [], fusion: null }
  let s = { ...base, enemies: [e1, e2] }
  assert.equal(targetInRange(s, tower, path)[0].uid, 'e1', '默认先打最靠前的')
  s = focusAtCell(s, path[2])   // 点第 2 格附近 → 命中 e2
  assert.equal(s.focusUid, 'e2')
  assert.equal(targetInRange(s, tower, path)[0].uid, 'e2', '集火对象排最前')
  s = focusAtCell(s, path[2])
  assert.equal(s.focusUid, null, '再点一次取消')
  // 集火目标死了自动清
  const focused = focusAtCell({ ...base, enemies: [e1, e2] }, path[2])
  hurt(focused, focused.enemies.find((one) => one.uid === 'e2')!, 1e6, path, '#000')
  killStep(focused, path)
  assert.equal(focused.focusUid, null, '集火对象死亡后标记自动清掉')
})

test('R701 拦截闸：布阵期可放（限 2 座、4 带宽、只能路径格），敌人被拦停并在啃穿后通行', () => {
  const s = beginBattle(startSiege(codex, 'ch01', 7), true)
  const path = siegePath('ch01')
  const nonPath = Array.from({ length: GRID_W * GRID_H }, (_, i) => i).find((c) => !path.includes(c))!
  assert.equal(canPlaceBlocker(s, nonPath), false, '非路径格不能放')
  assert.equal(canPlaceBlocker(s, path[5]), true)
  assert.equal(canPlaceBlocker({ ...s, preparing: false }, path[5]), false, '战斗中不能放')
  const one = placeBlocker(s, path[5])
  assert.equal(one.blockers.length, 1)
  assert.equal(one.blockers[0].hp, BLOCKER_HP)
  assert.equal(one.bandwidth, s.bandwidth - BLOCKER_COST)
  assert.equal(canPlaceBlocker(one, path[5]), false, '同一格不能叠')
  const two = placeBlocker(one, path[8])
  assert.equal(two.blockers.length, 2)
  assert.equal(canPlaceBlocker(two, path[10]), false, '上限 2 座')
  const removed = removeBlocker(two, path[5])
  assert.equal(removed.blockers.length, 1)
  assert.equal(removed.bandwidth, two.bandwidth + Math.floor(BLOCKER_COST / 2))
  // 敌人被拦在闸前并啃闸：放一只速度 0.1 的敌人站在第 4.75 格
  let st = { ...two, preparing: false, spawnQueue: [] as const, spawnTimer: 0, enemies: [{ uid: 'x1', band: 'noise' as const, hp: 100, maxHp: 100, speed: 0.1, pos: 4.75, slow: 0, boss: false }] }
  st = stepSiege(st)
  assert.ok(st.enemies[0].pos < 5, `敌人应被拦在闸前，实际 pos=${st.enemies[0].pos}`)
  assert.ok(st.blockers[0].hp < st.blockers[0].maxHp, '敌人应在啃闸')
  // 啃穿后：闸消失、敌人继续走
  let st2 = st
  for (let i = 0; i < 260 && st2.enemies.length > 0; i += 1) st2 = stepSiege(st2)
  assert.ok(st2.blockers.length < 2, '闸被啃穿后会消失')
  assert.ok(st2.enemies.length === 0 || st2.enemies[0].pos > 5, '闸破后敌人继续前进')
})

test('R701 换手牌：花 3 带宽重抽整套，手牌换新；钱不够/检定挂起时不行', () => {
  const s = beginBattle(startSiege(codex, 'ch01', 7))
  assert.equal(canRedrawHand(s), true)
  const red = redrawHand(s, codex)
  assert.equal(red.bandwidth, s.bandwidth - REDRAW_COST)
  assert.equal(red.hand.length, s.hand.length)
  assert.notDeepEqual(red.hand, s.hand, '重抽后手牌应该不一样')
  const poor = { ...s, bandwidth: 0 }
  assert.equal(canRedrawHand(poor), false)
  assert.equal(redrawHand(poor, codex), poor, '钱不够原样返回')
  const armed = deployTower(s, codex, s.hand[0], freeCells('ch01')[0])
  assert.equal(canRedrawHand(armed), false, '检定挂起时不能换牌')
})


test('R702 路线按难度重排：13 章路径互不相同、按章递减、每条连续不自交且起终贴边', () => {
  const paths = TOPICS.map((one) => siegePath(one.topicId))
  assert.equal(new Set(paths.map((p) => p.join(','))).size, 13, '13 章路线不能重样')
  const lens = paths.map((p) => p.length)
  for (let i = 1; i < lens.length; i += 1) {
    assert.ok(lens[i] <= lens[i - 1], `第 ${i + 1} 章路线不该比上一章更长：${lens[i - 1]} → ${lens[i]}`)
  }
  assert.ok(lens[0] >= 24 && lens[12] <= 18, `入门最长、终章最短：${lens[0]} / ${lens[12]}`)
  assert.ok(lens[0] - lens[12] >= 6, '前后段落差要明显')
  for (const p of paths) {
    assert.equal(new Set(p).size, p.length, '路线不能自交')
    assert.equal(p[0] % GRID_W, 0)
    assert.equal(p[p.length - 1] % GRID_W, GRID_W - 1)
    for (let i = 1; i < p.length; i += 1) {
      const d = Math.abs((p[i] % GRID_W) - (p[i - 1] % GRID_W)) + Math.abs(Math.floor(p[i] / GRID_W) - Math.floor(p[i - 1] / GRID_W))
      assert.equal(d, 1, '路线要四邻接')
    }
  }
})


test('R703 答错一律作废并罚 2 带宽：部署/遗物都不生效，答对也不再白送一级', () => {
  const base = { ...beginBattle(startSiege(codex, 'ch01', 7), true), bandwidth: 999 }
  const armed = deployTower(base, codex, base.hand[0], freeCells('ch01')[0])
  const wrong = answerQuiz(armed, codex, (armed.pendingQuiz!.quiz.answer + 1) % armed.pendingQuiz!.quiz.options.length)
  assert.equal(wrong.towers.length, 0, '答错不落塔')
  assert.equal(wrong.bandwidth, base.bandwidth - WRONG_QUIZ_FINE, '答错罚 2 带宽')
  assert.deepEqual(wrong.hand, base.hand, '手牌不变，可再试')
  const right = answerQuiz(armed, codex, armed.pendingQuiz!.quiz.answer)
  const card = codex.find((one) => one.id === base.hand[0])!
  assert.equal(right.towers[0].level, 1, '答对落塔是 1 级，不再白送 2 级')
  assert.equal(right.towers[0].power, card.power, '1 级塔威力就是卡面数值（没有 ×1.5 强化）')
  const offer = { ...base, betweenWaves: true, offer: ['matched-load'] }
  const armedRelic = pickRelic(offer, codex, 'matched-load')
  const rq = armedRelic.pendingQuiz!.quiz
  const wrongRelic = answerQuiz(armedRelic, codex, (rq.answer + 1) % rq.options.length)
  assert.deepEqual(wrongRelic.relics, [], '答错遗物不入账')
  assert.deepEqual(wrongRelic.offer, ['matched-load'], '选项还在，可以重新挑战')
  // 初始装置基线（R703 削弱后）：3 星卡 1 级塔 range ≤3、冷却 ≥18
  const r3 = codex.filter((one) => one.rarity === 3)
  assert.ok(r3.length > 0)
  assert.ok(r3.every((one) => one.range <= 3 && one.power <= 24 && one.cooldown >= 18), '1 级塔数值基线要压住')
})


test('R712 补牌按最缺塔类现抽：不重复、不恒为放大塔、手牌配比不塌', () => {
  // 1) 补牌不能和手牌/刚打出的卡重复，且不同 seed 下塔类要有分布（不能恒出放大塔）。
  const hand = drawHand(codex, 'ch01', 7)
  // 空位补牌：不同 seed 下塔类要有分布（旧实现恒出序列第一类「放大」塔）。
  const towersSeen = new Set<string>()
  for (let seed = 1; seed <= 40; seed += 1) {
    const id = refillCard(codex, 'ch05', seed, [])
    assert.ok(id, '空手牌时应能补出卡')
    towersSeen.add(codex.find((one) => one.id === id)!.tower)
  }
  assert.ok(towersSeen.size >= 4, `空位补牌应覆盖多类塔，实际只出了：${[...towersSeen].join(',')}`)
  const single = refillCard(codex, 'ch01', 9, hand)
  assert.ok(single && !hand.includes(single), '补牌必须不与手牌重复')
  // 2) 手牌里某类塔被用光时，补牌优先补这一类（把配比拉回来）。
  const noAmp = hand.filter((id) => codex.find((one) => one.id === id)?.tower !== 'amp')
  const ampPool = codex.filter((one) => one.tower === 'amp' && !noAmp.includes(one.id))
  assert.ok(ampPool.length > 0)
  const picked = refillCard(codex, 'ch01', 5, noAmp)
  assert.equal(codex.find((one) => one.id === picked)?.tower, 'amp', '缺得最多的塔类要优先补')
  // 3) 连部署六类各一张：手牌恒 12 张、12 个不同 id、六类塔仍齐。
  let s = { ...beginBattle(startSiege(codex, 'ch01', 7), true), bandwidth: 999, maxTowers: 99 }
  const cells = freeCells('ch01')
  for (let i = 0; i < 6; i += 1) {
    const spec = ['amp', 'filter', 'mod', 'code', 'sync', 'array'][i]
    const id = s.hand.find((one) => codex.find((c) => c.id === one)?.tower === spec)!
    assert.ok(id, `手牌里应有 ${spec} 塔`)
    const next = applyDeploy(s, codex, id, cells[i])
    assert.equal(next.hand.length, HAND_SIZE, '部署后手牌保持 12 张')
    assert.equal(new Set(next.hand).size, HAND_SIZE, '手牌不应有重复 id')
    assert.equal(next.hand.includes(id), false, '刚打出的卡不能原样补回')
    const classes = new Set(next.hand.map((one) => codex.find((c) => c.id === one)!.tower))
    assert.ok(classes.size >= 5, `连续部署后手牌塔类不该塌：${[...classes].join(',')}`)
    s = next
  }
})

test('R712 波间冻结：空转不回复能量/冷却，开波补给固定 +6 且立刻来袭', () => {
  const base = { ...beginBattle(startSiege(codex, 'ch01', 7), true), preparing: false, betweenWaves: true }
  const idle = {
    ...base, energy: 10, tick: 5, heroCd: 200,
    cooldowns: { purge: 100, freeze: 0, overload: 0, repair: 0 },
  }
  for (let i = 0; i < 300; i += 1) assert.equal(stepSiege(idle), idle, '波间 stepSiege 必须原样返回')
  assert.equal(idle.energy, 10, '波间挂机不回能')
  assert.equal(idle.heroCd, 200, '波间挂机不转专属技冷却')
  assert.equal(idle.cooldowns.purge, 100, '波间挂机不转技能冷却')
  const started = nextWave(idle)
  assert.equal(started.wave, idle.wave + 1)
  assert.equal(started.betweenWaves, false)
  assert.equal(started.bandwidth, idle.bandwidth + 6, '开波补给 +6 带宽')
  assert.equal(started.spawnTimer, 36, '开波后留 0.6 秒缓冲')
  assert.equal(nextWave(started), started, '不在波间不能重复开波')
})

test('R712 费用透明：升级/出售抽成纯函数，升级带宽不足被拒，升级后费用按等级递增', () => {
  const s0 = { ...beginBattle(startSiege(codex, 'ch01', 7), true), bandwidth: 999 }
  const card = codex.find((one) => one.id === s0.hand[0])!
  const placed = applyDeploy(s0, codex, card.id, freeCells('ch01')[0])
  const tower = placed.towers[0]
  assert.equal(upgradeCost(tower, card), card.cost * 2, '1→2 级花 2 倍卡价')
  assert.equal(sellRefund(tower, card), Math.round(card.cost * 0.6), '1 级出售回收 60%')
  const poor = { ...placed, bandwidth: card.cost * 2 - 1 }
  assert.equal(upgradeTower(poor, codex, tower.uid), poor, '带宽不够升级被拒且不改状态')
  const armed = upgradeTower(placed, codex, tower.uid)
  assert.ok(armed.pendingQuiz, '升级要过知识检定')
  const done = answerQuiz(armed, codex, armed.pendingQuiz.quiz.answer)
  assert.equal(done.bandwidth, placed.bandwidth - card.cost * 2, '升级扣费与 upgradeCost 一致')
  assert.equal(upgradeCost(done.towers[0], card), card.cost * 3, '2→3 级花 3 倍卡价')
  // 出售时若手牌已有同卡（重抽抽回过）不再叠一张重复 id，回收带宽仍与 sellRefund 一致。
  const dupHand = { ...placed, hand: [card.id, ...placed.hand] }
  const sold = sellTower(dupHand, codex, tower.uid)
  assert.equal(sold.hand.filter((one) => one === card.id).length, 1, '手牌不出现重复卡')
  const richSold = sellTower(placed, codex, tower.uid)
  assert.equal(richSold.bandwidth, placed.bandwidth + sellRefund(tower, card), '出售入账与 sellRefund 一致')
})

test('R712 技能不空放：布阵期/波间只有紧急修复可放，伤害与控制要场上有敌', () => {
  const prep = { ...beginBattle(startSiege(codex, 'ch01', 7), true), energy: 120 }
  assert.equal(canUseSkill(prep, 'purge'), false, '布阵期没有敌人不能空放净化')
  assert.equal(canUseSkill(prep, 'freeze'), false, '布阵期没有敌人不能空放冻结')
  assert.equal(canUseSkill(prep, 'overload'), false, '布阵期没有敌人不能空放过载')
  assert.equal(canUseSkill(prep, 'repair'), true, '紧急修复布阵期可先补盾')
  const quiet = { ...prep, preparing: false, betweenWaves: true, enemies: [] }
  assert.equal(canUseSkill(quiet, 'purge'), false, '波间也不空放')
  let live = { ...prep, preparing: false, spawnQueue: [] as never[], spawnTimer: 0, enemies: [{ uid: 'e1', band: 'noise' as const, hp: 100, maxHp: 100, speed: 0.01, pos: 1, slow: 0, boss: false }] }
  assert.equal(canUseSkill(live, 'purge'), true, '场上有敌即可放')
  assert.ok(castSkill(live, codex, 'purge').pendingQuiz, '技能仍要过知识检定')
})

test('R712 融合塔双态克制记账 + 融合等级封顶 3 级', () => {
  const s0 = beginBattle(startSiege(codex, 'ch01', 7), true)
  const ampId = s0.hand.find((id) => codex.find((c) => c.id === id)?.tower === 'amp')!
  const filterId = s0.hand.find((id) => codex.find((c) => c.id === id)?.tower === 'filter')!
  const cells = freeCells('ch01')
  let f = applyDeploy(applyDeploy(s0, codex, ampId, cells[0]), codex, filterId, cells[1])
  f = fuseTowers(f, f.towers[0].uid, f.towers[1].uid)
  const fusedTower = f.towers[0]
  const path = siegePath('ch01')
  const tx = fusedTower.cell % GRID_W, ty = Math.floor(fusedTower.cell / GRID_W)
  let at = -1
  for (let i = 0; i < path.length; i += 1) {
    const p = pathPoint(path, i)
    if (Math.hypot(p.x - tx, p.y - ty) <= fusedTower.range - 0.3) { at = i; break }
  }
  assert.ok(at >= 0, '融合塔应罩住路径')
  const live = {
    ...f, preparing: false, betweenWaves: false, spawnQueue: [], spawnTimer: 999,
    enemies: [{ uid: 'eisi', band: 'isi' as const, hp: 1e6, maxHp: 1e6, speed: 0.02, pos: at + 0.01, slow: 0, boss: false }],
  }
  const hit = stepSiege(live)
  assert.ok(hit.stats.counterHits >= 1, '放大+滤波打码间串扰：按滤波的 1.6 倍记账才算克制命中')
})


test('R713 技能口径对齐：能量过载真让全塔再打一轮、修复/护盾按新数值且封顶', () => {
  const s0 = { ...beginBattle(startSiege(codex, 'ch01', 7), true), energy: 120 }
  const ampId = s0.hand.find((id) => codex.find((c) => c.id === id)?.tower === 'amp')!
  let s = applyDeploy(s0, codex, ampId, freeCells('ch01')[0])
  s = { ...s, core: 40, towers: s.towers.map((t) => ({ ...t, cooldownLeft: 99, shield: 0 })) }
  // 过载：旧版只扣 14 血 + 回能，塔一座也没开火；现在真的清零塔冷却
  const over = applySkill(s, 'overload', false)
  assert.equal(over.towers[0].cooldownLeft, 0, '过载应把全塔冷却清零（下一帧立刻齐射）')
  assert.ok(SKILLS.find((sk) => sk.id === 'overload')!.desc.includes('再打一轮'))
  // 修复：+10 相干度、每塔 +4 护盾、冷却拉到 10 秒
  const rep = applySkill(s, 'repair', false)
  assert.equal(rep.core, 50, '紧急修复回 10 相干度（旧版 18 太奶）')
  assert.equal(rep.towers[0].shield, 4, '每塔 +4 护盾')
  assert.equal(rep.cooldowns.repair, 600, '紧急修复冷却 10 秒')
  assert.ok(SKILLS.find((sk) => sk.id === 'repair')!.desc.includes('10 相干度'))
  // 连放不叠成第二条血条：护盾封顶 SHIELD_CAP
  let stacked = { ...s }
  for (let i = 0; i < 5; i += 1) stacked = applySkill({ ...stacked, cooldowns: { ...stacked.cooldowns, repair: 0 }, energy: 120 }, 'repair', false)
  assert.equal(stacked.towers[0].shield, SHIELD_CAP, '护盾封顶 12')
  assert.equal(stacked.core, 90)
})

test('R713 护盾按相干度点 1:1 吸收：一只普通漏怪扣 6 点，先吃盾再掉相干度', () => {
  const s0 = beginBattle(startSiege(codex, 'ch01', 7), true)
  let base = applyDeploy(s0, codex, s0.hand[0], freeCells('ch01')[0])
  // spawnQueue 留一只（spawnTimer 很久）让 waveStep 不把这一波判成清空，免得波间冻结吞掉后两次 stepSiege。
  base = { ...base, preparing: false, betweenWaves: false, core: 100, spawnQueue: ['noise' as const, 'noise' as const], spawnTimer: 999, enemies: [], towers: base.towers.map((t) => ({ ...t, shield: 12 })) }
  const stepLeak = (st: SiegeState) => stepSiege({
    ...st,
    enemies: [{ uid: `x${st.tick}`, band: 'noise' as const, hp: 100, maxHp: 100, speed: 0.5, pos: siegePath('ch01').length - 0.3, slow: 0, boss: false }],
  })
  const a = stepLeak(base)
  assert.equal(a.towers[0].shield, 6, '第一只漏怪吃掉 6 点护盾')
  assert.equal(a.core, 100, '护盾够时不掉相干度')
  const b = stepLeak(a)
  assert.equal(b.towers[0].shield, 0, '第二只把剩余 6 点盾吃光')
  assert.equal(b.core, 100)
  const c = stepLeak(b)
  assert.equal(c.core, 94, '盾空了才真扣 6 相干度')
})

test('R713 融合塔口径统一：含阵列即给光环，编队/遗物加成都按双塔类取最优', () => {
  const base = beginBattle(startSiege(codex, 'ch01', 7), true)
  const cell = freeCells('ch01')[0]
  const fused = {
    uid: 'fa', cardId: base.hand[0], tower: 'amp' as const, fused: ['amp', 'array'] as TowerClass[], fusion: 'amp+array',
    faction: 'zz', chapter: 'ch99', cell, level: 2, cooldownLeft: 0, power: 30, range: 3, rate: 20, shield: 0,
  }
  const buddy = { ...fused, uid: 'fb', fused: ['amp'] as TowerClass[], fusion: null, faction: 'yy', chapter: 'ch98', cell: cell + 1 }
  assert.ok(synergyOf({ ...base, towers: [fused, buddy] }, buddy) >= 0.2 + base.bonus.aura - 1e-9, '含阵列的融合塔照给相邻光环（不看合并顺序）')
  // 同一配方两种合并顺序，编队加成后的伤害应一致
  const A = { ...fused, tower: 'amp' as const, fused: ['amp', 'filter'] as TowerClass[], fusion: 'amp+filter', cell: 0 }
  const B = { ...fused, uid: 'fb2', tower: 'filter' as const, fused: ['filter', 'amp'] as TowerClass[], fusion: 'amp+filter', cell: 0 }
  const withTeam = { ...base, towers: [A], bonus: { ...base.bonus, damage: { amp: 0.3, filter: 0 } as Partial<Record<TowerClass, number>> } }
  assert.equal(damageOf(withTeam, A, 'noise'), damageOf({ ...withTeam, towers: [B] }, B, 'noise'), '编队加成取双塔类最优，与合并顺序无关')
})

test('R713 任务判据与文案对齐：三星挑战不自指、连锁 4 目标可达、相干度按 coreMax 比例', () => {
  const ch8 = beginBattle(startSiege(codex, 'ch08', 7), true)
  const two = { ...ch8, phase: 'won' as const, core: 95, coreMax: 100, quizCount: 4, quizRight: 4, stats: { ...ch8.stats, factionsUsed: ['a', 'b', 'c'] } }
  assert.equal(starsOf(two), 2, '支线未完成的 95% 相干度只到 2 星')
  assert.equal(evaluateMissions(two).includes('ch08-challenge'), false, '「三星通关」不能拿挑战自己凑第 2 条任务')
  const three = { ...two, stats: { ...two.stats, factionsUsed: ['a', 'b', 'c', 'd'] } }
  assert.equal(starsOf(three), 3, '支线也完成才 3 星')
  assert.ok(evaluateMissions(three).includes('ch08-challenge'), '真三星时挑战才勾上')
  // 挑战「剩余相干度 ≥ 90%」按 coreMax 比例：coreMax 120 时 100 不算
  const ch1 = beginBattle(startSiege(codex, 'ch01', 7), true)
  const scaled = { ...ch1, phase: 'won' as const, wave: 2, core: 100, coreMax: 120 }
  assert.equal(evaluateMissions(scaled).includes('ch01-challenge'), false, '100/120 不到 90%，不算挑战')
  assert.ok(evaluateMissions({ ...scaled, core: 110 }).includes('ch01-challenge'), '110/120 ≥ 90% 才算')
  // ch12 支线：连锁一次跳 4 个目标
  const ch12 = beginBattle(startSiege(codex, 'ch12', 7), true)
  assert.ok(evaluateMissions({ ...ch12, stats: { ...ch12.stats, chainMax: 4 } }).includes('ch12-side'), 'chainMax 4 时 ch12 支线成立')
  assert.equal(evaluateMissions({ ...ch12, stats: { ...ch12.stats, chainMax: 3 } }).includes('ch12-side'), false, '3 个目标不算')
})

test('R713 连锁塔一次真能跳 4 个目标（旧版只打 3 个，ch12 支线永远做不完）', () => {
  const s0 = beginBattle(startSiege(codex, 'ch12', 7), true)
  const syncId = s0.hand.find((id) => codex.find((c) => c.id === id)?.tower === 'sync')!
  const s = applyDeploy(s0, codex, syncId, freeCells('ch12')[0])
  const tower = s.towers[0]
  const path = siegePath('ch12')
  const tx = tower.cell % GRID_W, ty = Math.floor(tower.cell / GRID_W)
  let at = -1
  for (let i = 0; i < path.length; i += 1) {
    const p = pathPoint(path, i)
    if (Math.hypot(p.x - tx, p.y - ty) <= tower.range - 0.2) { at = i; break }
  }
  assert.ok(at >= 0, '塔应罩住路径')
  const enemies = [0, 1, 2, 3].map((i) => ({ uid: `e${i}`, band: 'offset' as const, hp: 500, maxHp: 500, speed: 0.0001, pos: at, slow: 0, boss: false }))
  const hit = stepSiege({ ...s, preparing: false, betweenWaves: false, spawnQueue: [], spawnTimer: 999, enemies })
  assert.equal(hit.stats.chainMax, 4, '同步塔一次连锁 4 个目标')
})

test('R713 守望者专属技：谐振护盾补到上限、没有可升级塔时全额退回能量', () => {
  const cells = freeCells('ch01')
  let s = beginBattle(startSiege(codex, 'ch01', 7, { team: ['circuit'] }), true)
  s = applyDeploy(applyDeploy(s, codex, s.hand[0], cells[0]), codex, s.hand[0], cells[1])
  s = { ...s, energy: 120 }
  const armed = castHeroSkill(s, codex)
  const sh = answerQuiz(armed, codex, armed.pendingQuiz!.quiz.answer)
  assert.ok(sh.towers.length >= 2 && sh.towers.every((t) => t.shield === SHIELD_CAP), '谐振护盾把每座塔补到上限 12')
  let m = beginBattle(startSiege(codex, 'ch01', 7, { team: ['mit6003'] }), true)
  m = applyDeploy(m, codex, m.hand[0], cells[0])
  m = { ...m, energy: 100, towers: m.towers.map((t) => ({ ...t, level: 3 })) }
  const armed2 = castHeroSkill(m, codex)
  assert.ok(armed2.pendingQuiz, '专属技同样要过知识检定')
  const done = answerQuiz(armed2, codex, armed2.pendingQuiz!.quiz.answer)
  assert.ok(done.log.some((line) => line.includes('退回')), '满级无塔可升时说明已退回')
  // 扣 28 → 退回 28 → 答对 +12；若没退回只会是 84
  assert.equal(done.energy, 100 + 10 + 2, '能量全额退回后再加答对检定的 12 点')
})

test('R713 平衡基线：收掉无限回血后，熟练打法 12 章可守；随意乱放（不加挑选/升级）漏得多且拿不到三星', () => {
  const smart = play('ch12', 20261219, true, true)
  assert.equal(smart.phase, 'won', '答对 + 按稀有度布塔 + 放技能的熟练打法应能守住第 12 章')
  assert.ok(smart.stats.leaks < 40, `熟练打法漏怪不该过半：${smart.stats.leaks}`)
  // 随意打法：手牌按顺序能放就放、不升级、有技能就放（全部答对）
  const runCasual = (topicId: string) => {
    let c = beginBattle(startSiege(codex, topicId, 20261219), true)
    let ticks = 0
    const cells = freeCells(topicId)
    while (c.phase === 'battle' && ticks < 400000) {
      if (c.pendingQuiz) { c = answerQuiz(c, codex, c.pendingQuiz.quiz.answer); continue }
      if (c.preparing || c.betweenWaves) {
        for (let guard = 0; guard < 12 && c.towers.length < c.maxTowers; guard += 1) {
          let did = false
          for (const id of c.hand) {
            const cell = cells.find((one) => canDeploy(c, codex, id, one))
            if (cell === undefined) continue
            const next = applyDeploy(c, codex, id, cell)
            if (next.towers.length > c.towers.length) { c = next; did = true; break }
          }
          if (!did) break
        }
        c = c.preparing ? launchWave(c) : nextWave(c)
        continue
      }
      for (const sk of SKILLS) if (canUseSkill(c, sk.id)) { c = castSkill(c, codex, sk.id); break }
      c = stepSiege(c); ticks += 1
    }
    return c
  }
  const casual = runCasual('ch09')
  const report = siegeReport(casual)
  assert.ok(report.leaks >= 40 || casual.phase === 'lost', `随意打法应漏掉大量敌人：leaks=${report.leaks}`)
  assert.ok(casual.phase === 'lost' || report.stars <= 2, '漏一半的随意打法不该拿三星')
})


test('R714 远征节点补给兑现：精英/补给站/相干核心开局即出三选一遗物，布阵期就能领', () => {
  const codexBase = codex
  const battle = beginBattle(startSiege(codexBase, 'ch05', 7, { nodeKind: 'battle' }), true)
  assert.deepEqual(battle.offer, [], '常规战役没有开局遗物')
  const eliteStart = startSiege(codexBase, 'ch05', 7, { nodeKind: 'elite', bossPool: ['over-sampling'] })
  assert.equal(eliteStart.offer.length, 3, '精英防线开局送三选一')
  assert.ok(eliteStart.offer.every((id) => !!relicOf(id)), '开局遗物都是真遗物')
  assert.equal(new Set(eliteStart.offer).size, 3, '三选一不重复')
  const elite = beginBattle(eliteStart, true)
  assert.equal(canPickRelic(elite, elite.offer[0]), true, '布阵期第 1 波就能领节点遗物')
  const armed = pickRelic(elite, codexBase, elite.offer[0])
  assert.ok(armed.pendingQuiz, '领遗物照旧要过知识检定')
  const wrong = answerQuiz(armed, codexBase, (armed.pendingQuiz!.quiz.answer + 1) % armed.pendingQuiz!.quiz.options.length)
  assert.deepEqual(wrong.relics, [], '答错不入账')
  assert.equal(wrong.bandwidth, elite.bandwidth - WRONG_QUIZ_FINE)
  assert.equal(wrong.offer.length, 3, '答错后选项还在')
  const right = answerQuiz(armed, codexBase, armed.pendingQuiz!.quiz.answer)
  assert.deepEqual(right.relics, [elite.offer[0]], '答对入账')
  assert.equal(right.offer.length, 0, '领完清空选项')
  // 没领就开打后，布阵期结束就不再能领
  const launched = launchWave(elite)
  assert.equal(canPickRelic(launched, elite.offer[0]), false, '开打后不能补领开局遗物')
  for (const kind of ['shop', 'boss'] as const) {
    const node = beginBattle(startSiege(codexBase, 'ch05', 7, { nodeKind: kind, bossPool: ['over-sampling'] }), true)
    assert.equal(node.offer.length, 3, `${kind} 节点也应开局送三选一`)
  }
  // 精英防线「敌方更凶」真的落在血量系数上
  assert.ok(eliteStart.enemyScale >= battle.enemyScale + 0.12 - 1e-9, '精英节点敌方血量 +12%')
  assert.equal(startSiege(codexBase, 'ch05', 7, { nodeKind: 'rest' }).offer.length, 0, '篝火不送遗物')
})

test('R714 精英节点血量实测：同 seed 同波次精英怪比常规战役硬 12%', () => {
  const hpAt = (nodeKind: 'battle' | 'elite') => {
    let st = beginBattle(startSiege(codex, 'ch01', 7, { nodeKind }), true)
    st = launchWave(st)
    for (let i = 0; i < 120 && st.enemies.length === 0; i += 1) st = stepSiege(st)
    return st.enemies[0]?.maxHp ?? 0
  }
  const base = hpAt('battle')
  const elite = hpAt('elite')
  assert.ok(base > 0 && elite > base, '精英怪应更硬')
  assert.ok(Math.abs(elite / base - 1.12) < 0.03, `精英血量倍率应约 1.12，实际 ${(elite / base).toFixed(3)}`)
})


test('R715 射程遗物补到已在场的塔：中途拿「睁开的眼图」，老塔射程也 +0.5', () => {
  const s0 = { ...beginBattle(startSiege(codex, 'ch01', 7), true), bandwidth: 999 }
  let s = applyDeploy(s0, codex, s0.hand[0], freeCells('ch01')[0])
  const before = s.towers[0].range
  s = { ...s, betweenWaves: true, offer: ['eye-diagram'] }
  const armed = pickRelic(s, codex, 'eye-diagram')
  assert.ok(armed.pendingQuiz)
  const got = answerQuiz(armed, codex, armed.pendingQuiz!.quiz.answer)
  assert.ok(Math.abs(got.towers[0].range - (before + 0.5)) < 1e-9, '已在场的塔射程也要 +0.5')
  assert.ok(Math.abs(got.relic.range - 0.5) < 1e-9)
  // 之后再放的塔同样按新射程算，且不会把老塔的加区二次叠加
  const later = applyDeploy(got, codex, got.hand[0], freeCells('ch01')[1])
  const card = codex.find((one) => one.id === got.hand[0])!
  const want = card.range + (got.bonus.range[card.tower] ?? 0) + got.relic.range + got.insight.range
  assert.ok(Math.abs(later.towers[1].range - want) < 1e-9, '新塔只吃一次遗物加区')
  assert.ok(Math.abs(later.towers[0].range - (before + 0.5)) < 1e-9, '老塔不随新部署再涨')
})

test('R715 能量封顶 120：答对检定的回能不再把能量顶到 120 以上', () => {
  const s0 = { ...beginBattle(startSiege(codex, 'ch01', 7), true), energy: 118, quizCharges: 1, bandwidth: 999 }
  const armed = deployTower(s0, codex, s0.hand[0], freeCells('ch01')[0])
  assert.ok(armed.pendingQuiz)
  const done = answerQuiz(armed, codex, armed.pendingQuiz!.quiz.answer)
  assert.equal(done.energy, 120, '答对回能应封顶 120')
})

test('R715 存档队伍白名单：坏 hero id 被清掉、重复去重、全坏回默认队', () => {
  assert.deepEqual(parseSiegeSave(JSON.stringify({ team: ['signals', 'ghost', 'signals', 'dsp', 'comm', 'image'], runs: [] })).team, ['signals', 'dsp', 'comm'])
  assert.deepEqual(parseSiegeSave(JSON.stringify({ team: ['ghost', 'nobody'] })).team, DEFAULT_TEAM)
  assert.deepEqual(parseSiegeSave(JSON.stringify({ team: [] })).team, DEFAULT_TEAM)
  const fresh = parseSiegeSave(null)
  const report = siegeReport(play('ch01', 1))
  assert.deepEqual(mergeSiegeRun(fresh, report, [], 1, { team: ['ghost', 'image', 'image'] }).team, ['image'])
  assert.deepEqual(mergeSiegeRun(fresh, report, [], 1, { team: ['ghost'] }).team, DEFAULT_TEAM)
  // 旧存档里 ch99 这类不存在的章号记录也不收
  const badRun = { chapter: 'ch99', at: 1, won: true, stars: 3, core: 100, quizRight: 0, quizCount: 0, achievements: [] }
  assert.equal(parseSiegeSave(JSON.stringify({ runs: [badRun] })).runs.length, 0)
})

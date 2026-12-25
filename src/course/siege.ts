/**
 * 《熵潮 · 灯塔防线》战斗引擎：塔防 + 策略 + 知识检定，全部纯函数、可复现。
 *
 * 分层：`codex.ts` 把 767 屏现算成卡，`lore.ts` 给故事与任务，这里只管「这一仗怎么打」。
 * 页面（SiegePage）不自己算任何游戏数值：requestAnimationFrame 调 `stepSiege` 拿新状态，
 * 再照状态画 canvas、填 HUD。每一步都返回新 state，入参从不被改。
 *
 * 策略深度的十个来源（都能在单测里单独钉住）：
 *  1. 六类塔六种机制：直伤 / 减速 / 溅射 / 修复护盾 / 连锁 / 光环；
 *  2. 6×6 克制环：天敌塔 1.6 倍、被抗 0.62 倍，其余 1 倍；
 *  3. 协同：同学派相邻 +15%、同章相邻 +10%、阵列光环 +20%，可叠；
 *  4. 资源三角：带宽（部署）、能量（技能）、相干度（基地血），击杀与过波补给；
 *  5. 四种主动技能：净化脉冲 / 相干冻结 / 能量过载 / 紧急修复；
 *  6. 知识检定：767 道题挂接部署/升级/技能，答对强化、连击加成、答错不白给；
 *  7. 波次：每章 8–12 波，敌方主频段加权，末波带 Boss；
 *  8. 每章三条任务 + 十项跨章成就，判据全从战报现算；
 *  9. 每章不同的现算路径（12×8 网格蜿蜒折线），塔落点要挑、要卖要升；
 * 10. 同 seed + 同操作序列 → 逐位相同（rngState 每 tick 定步进，不碰 Math.random）。
 */

import type { CodexCard, CodexQuiz } from './codex.ts'
import { cardById, cardsOfChapter } from './codex.ts'
import type { EnemyBand, EnemyTrait, TowerClass } from './lore.ts'
import {
  ACHIEVEMENTS, chapterLore, chapterMissions, counterMultiplier, ENEMY_BANDS,
  enemyBandOf, SIEGE_KEY, SIEGE_LIMIT, TOWER_CLASSES, waveCount, waveSize,
} from './lore.ts'
import { TOPICS } from './concepts.ts'
import { DEFAULT_TEAM, HEROES, teamBonus, type TeamBonus } from './heroes.ts'
import type { ChoiceEffect } from './story.ts'
import { relicBonus, relicOffer, relicOf, type RelicBonus } from './relics.ts'
import { ascensionRule, bossRuleOf, nodeSupply, type BossRule, type MapNodeKind } from './campaign.ts'
import { emptyInsight, insightBonus, quizTactic, relicAnchor, type InsightBonus, type InsightToken } from './insight.ts'
import { FUSION_BANDWIDTH_COST, FUSION_MULTIPLIER, fusionLevel, recipeOf, type FusionRecipe } from './fusion.ts'
import { createRng } from '../core/rng.ts'

// ---------------------------------------------------------------- 网格 / 路径

export const GRID_W = 12
export const GRID_H = 8
export const CELL = 48

/** 本章路径：由章号现算的蜿蜒折线，返回一串连续的网格 cell 索引。 */
/**
 * 13 章路线图（R702）：手工按难度排的路线，不再随机游走。
 *
 * 规则：路径越长，敌人暴露在塔火下的时间越久 → 越容易；越靠后的章路线越短、越直。
 * 每章一条、互不相同；都是 12×8 网格里的四邻接折线，起点贴左边界、终点贴右边界。
 * 这里写的是拐点 [x, y]，`siegePath` 会把拐点之间的格点展开成完整路径。
 */
export const SIEGE_ROUTES: Array<Array<[number, number]>> = [
  // ch01 绪论灯塔 · 26 格 · 入门长蛇
  [[0, 1], [8, 1], [8, 3], [3, 3], [3, 5], [11, 5]],
  // ch02 频谱栈桥 · 25 格 · 回旋大 U
  [[0, 3], [3, 3], [3, 0], [7, 0], [7, 7], [10, 7], [10, 4], [11, 4]],
  // ch03 随机回廊 · 24 格 · 折返双弯
  [[0, 6], [5, 6], [5, 2], [2, 2], [2, 0], [11, 0]],
  // ch04 信道峡口 · 24 格 · 左绕长路
  [[0, 1], [3, 1], [3, 4], [0, 4], [0, 7], [11, 7]],
  // ch05 调制台 · 23 格 · 三折台阶
  [[0, 2], [6, 2], [6, 5], [3, 5], [3, 7], [11, 7]],
  // ch06 眼图哨所 · 23 格 · 上下穿行
  [[0, 7], [0, 4], [5, 4], [5, 1], [9, 1], [9, 6], [11, 6]],
  // ch07 键控要塞 · 21 格 · 高架折返
  [[0, 3], [5, 3], [5, 0], [9, 0], [9, 6], [11, 6]],
  // ch08 星座方阵 · 20 格 · 标准回字
  [[0, 6], [3, 6], [3, 2], [7, 2], [7, 6], [11, 6]],
  // ch09 最佳接收坞 · 20 格 · 错层台阶
  [[0, 5], [2, 5], [2, 1], [6, 1], [6, 3], [8, 3], [8, 5], [11, 5]],
  // ch10 信源闸 · 19 格 · 短折三连
  [[0, 5], [4, 5], [4, 1], [8, 1], [8, 4], [11, 4]],
  // ch11 纠错长城 · 18 格 · 直进直出
  [[0, 1], [3, 1], [3, 4], [7, 4], [7, 7], [11, 7]],
  // ch12 正交高地 · 18 格 · 窄折两弯
  [[0, 4], [2, 4], [2, 2], [5, 2], [5, 4], [7, 4], [7, 6], [11, 6]],
  // ch13 相干核心 · 17 格 · 最短最直
  [[0, 0], [4, 0], [4, 2], [8, 2], [8, 5], [11, 5]],
]

export function siegePath(topicId: string): number[] {
  const index = Math.max(0, TOPICS.findIndex((one) => one.topicId === topicId))
  const waypoints = SIEGE_ROUTES[index % SIEGE_ROUTES.length]
  const path: number[] = [waypoints[0][1] * GRID_W + waypoints[0][0]]
  for (let i = 1; i < waypoints.length; i += 1) {
    const [x, y] = waypoints[i]
    const [px, py] = waypoints[i - 1]
    const sx = Math.sign(x - px)
    const sy = Math.sign(y - py)
    let cx = px
    let cy = py
    while (cx !== x || cy !== y) {
      cx += sx
      cy += sy
      path.push(cy * GRID_W + cx)
    }
  }
  return path
}

/** 路径上的浮点位置 → 格坐标（渲染与射程判定共用）。 */
export function pathPoint(path: number[], pos: number): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(path.length - 1, pos))
  const i = Math.floor(clamped)
  const j = Math.min(path.length - 1, i + 1)
  const f = clamped - i
  const a = path[i]
  const b = path[j]
  const ax = a % GRID_W
  const ay = Math.floor(a / GRID_W)
  const bx = b % GRID_W
  const by = Math.floor(b / GRID_W)
  return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f }
}

// ---------------------------------------------------------------- 类型

export type SiegePhase = 'story' | 'battle' | 'won' | 'lost'

export type PlacedTower = {
  uid: string
  cardId: string
  tower: TowerClass
  /** 融合塔拥有的全部塔类（单塔为 [tower]）；双态塔对两种频段都有克制。 */
  fused: TowerClass[]
  /** 异塔融合配方 id；同塔融合为 null。 */
  fusion: string | null
  faction: string
  chapter: string
  cell: number
  level: number
  cooldownLeft: number
  power: number
  range: number
  rate: number
  shield: number
}

export type SiegeEnemy = {
  uid: string
  band: EnemyBand
  hp: number
  maxHp: number
  speed: number
  pos: number
  slow: number
  boss: boolean
  /** 行为特性（R701）：来自频段规格；分裂出来的小号不再带特性。 */
  trait?: EnemyTrait
}

/** 拦截闸：放在路径格上的路障，敌人被拦在它前面并啃它（R701）。 */
export type SiegeBlocker = {
  uid: string
  cell: number
  hp: number
  maxHp: number
}

export const BLOCKER_COST = 4
/** 知识检定答错：这一步作废，并扣这么多带宽（R703）。 */
export const WRONG_QUIZ_FINE = 2
/** 手牌基准张数（R712）：补牌不重复、优先补齐手牌里最缺的塔类。 */
export const HAND_SIZE = 12
/** 初始塔位上限：每清 2 波 +1（R703）。 */
export const TOWER_CAP_START = 3
export const BLOCKER_MAX = 2
export const BLOCKER_HP = 28
/** 重抽手牌的花费（带宽）。 */
export const REDRAW_COST = 3
/** 每座塔的护盾上限（R713）：护盾按相干度点 1:1 吸收漏怪伤害，但不能再无限叠成第二条血条。 */
export const SHIELD_CAP = 12
function addShield(tower: PlacedTower, amount: number): void {
  tower.shield = Math.min(SHIELD_CAP, tower.shield + amount)
}

export type Projectile = { fromX: number; fromY: number; toX: number; toY: number; life: number; color: string; chain: number }
export type Particle = { x: number; y: number; life: number; color: string; kind: 'hit' | 'boom' | 'heal' }

export type Skill = 'purge' | 'freeze' | 'overload' | 'repair'
export const SKILLS: Array<{ id: Skill; name: string; glyph: string; cost: number; desc: string }> = [
  { id: 'purge', name: '净化脉冲', glyph: '✷', cost: 40, desc: '全场敌人受一次高额伤害' },
  { id: 'freeze', name: '相干冻结', glyph: '❄', cost: 35, desc: '全场敌人大幅减速' },
  { id: 'overload', name: '能量过载', glyph: '⚡', cost: 45, desc: '全塔冷却清零立刻再打一轮，震伤全场并回 14 能量' },
  { id: 'repair', name: '紧急修复', glyph: '✚', cost: 35, desc: '回复 10 相干度并给全塔 +4 护盾（每塔护盾上限 12）' },
]
const SKILL_COST: Record<Skill, number> = { purge: 40, freeze: 35, overload: 45, repair: 35 }
// R713：冷却拆成每技能独立——旧版全 360（6 秒），修复技能 6 秒一次 + 能量充盈 = 无限回血。
const SKILL_CD: Record<Skill, number> = { purge: 360, freeze: 420, overload: 420, repair: 600 }

export type PendingAction =
  | { kind: 'deploy'; cardId: string; cell: number }
  | { kind: 'upgrade'; uid: string }
  | { kind: 'skill'; skill: Skill }
  | { kind: 'relic'; relicId: string }
  | { kind: 'hero' }

export type PendingQuiz = { quiz: CodexQuiz; cardId: string; action: PendingAction }

export type SiegeStats = {
  kills: number
  leaks: number
  counterHits: number
  deploys: number
  upgrades: number
  fusions: number
  sells: number
  skillsUsed: number
  chainMax: number
  factionsUsed: string[]
  towersUsed: string[]
  byBand: Record<string, number>
  /** 每波漏怪数（键是波次）：结算按波归因用。 */
  leaksByWave: Record<string, number>
}

export type SiegeState = {
  topicId: string
  seed: number
  phase: SiegePhase
  tick: number
  bandwidth: number
  energy: number
  core: number
  coreMax: number
  wave: number
  waveTotal: number
  spawnQueue: EnemyBand[]
  spawnTimer: number
  betweenWaves: boolean
  /** 布阵准备期：进战斗后先冻结刷怪，玩家点「放怪」才开打；波间也复用它。 */
  preparing: boolean
  quizCharges: number
  /** 上一次抽到的题所在屏：避免连续两道同题（R699 随机抽题）。 */
  lastQuizId: string
  /** 场上知识塔上限：铺满后只能升级/出售/融合，不能再新部署（R698）。 */
  maxTowers: number
  towers: PlacedTower[]
  enemies: SiegeEnemy[]
  projectiles: Projectile[]
  particles: Particle[]
  hand: string[]
  cooldowns: Record<Skill, number>
  pendingQuiz: PendingQuiz | null
  quizCount: number
  quizRight: number
  combo: number
  maxCombo: number
  stats: SiegeStats
  log: string[]
  missionsDone: string[]
  rngState: number
  uid: number
  // ---- 人物与叙事层（R689）：编队、天赋、抉择效果、英雄技能、倾向 ----
  team: string[]
  bonus: TeamBonus
  choice: ChoiceEffect
  heroCd: number
  heroCdMax: number
  /** 伽马校正：全场伤害 ×1.6 的剩余 tick。 */
  surge: number
  /** 卷积回溯：全场减速的剩余 tick。 */
  slow: number
  affinity: number
  // ---- Roguelike 层（R690）：局内遗物构筑 / 三选一 / Boss 规则 / 难度词条 ----
  relics: string[]
  relic: RelicBonus
  offer: string[]
  elite: boolean
  ascension: number
  bossRule: BossRule
  nodeKind: MapNodeKind
  enemyScale: number
  bossPool: string[]
  // ---- 知识点深度融合层（R691）：天赋加成、洞察标记与破甲剩余 tick ----
  insight: InsightBonus
  tokens: InsightToken[]
  tokenCap: number
  pierce: number
  // ---- 交互层（R701）：集火标记 / 拦截闸 ----
  /** 手动集火标记：点中的敌人 uid，所有塔优先打它。 */
  focusUid: string | null
  blockers: SiegeBlocker[]
}

// ---------------------------------------------------------------- 工具

function hashId(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function cloneState(state: SiegeState): SiegeState {
  return {
    ...state,
    towers: state.towers.map((one) => ({ ...one })),
    enemies: state.enemies.map((one) => ({ ...one })),
    projectiles: state.projectiles.map((one) => ({ ...one })),
    particles: state.particles.map((one) => ({ ...one })),
    hand: [...state.hand],
    relics: [...state.relics],
    tokens: [...state.tokens],
    offer: [...state.offer],
    bossPool: [...state.bossPool],
    spawnQueue: [...state.spawnQueue],
    cooldowns: { ...state.cooldowns },
    stats: {
      ...state.stats,
      factionsUsed: [...state.stats.factionsUsed],
      towersUsed: [...state.stats.towersUsed],
      byBand: { ...state.stats.byBand },
      leaksByWave: { ...state.stats.leaksByWave },
    },
    log: [...state.log],
    missionsDone: [...state.missionsDone],
    pendingQuiz: state.pendingQuiz ? { ...state.pendingQuiz } : null,
    blockers: state.blockers.map((one) => ({ ...one })),
  }
}

function note(state: SiegeState, text: string): void {
  state.log.push(text)
  if (state.log.length > 40) state.log.shift()
}

function addUnique(list: string[], value: string): string[] {
  return list.includes(value) ? list : [...list, value]
}

/** 六类塔每类至少一张、学派尽量铺开的手牌：本章卡优先，不足从全局补，seed 决定洗牌。 */
export function drawHand(codex: CodexCard[], topicId: string, seed: number, size = 12): string[] {
  const rng = createRng(hashId(`${topicId}:${seed}:hand`))
  const chapter = cardsOfChapter(codex, topicId)
  const chosen: CodexCard[] = []
  const used = new Set<string>()
  const take = (card: CodexCard) => {
    if (!used.has(card.id)) { used.add(card.id); chosen.push(card) }
  }
  // 1. 六类塔各保底一张，优先从本章取，取不到从全局取
  for (const cls of TOWER_CLASSES) {
    if (chosen.length >= size) break
    const local = chapter.filter((one) => one.tower === cls.id)
    const global = codex.filter((one) => one.tower === cls.id)
    const pool = local.length > 0 ? local : global
    if (pool.length > 0) take(pool[Math.floor(rng.next() * pool.length)])
  }
  // 2. 尽量覆盖七个学派
  for (const faction of [...new Set(codex.map((one) => one.faction))]) {
    if (chosen.length >= size) break
    if (chosen.some((one) => one.faction === faction)) continue
    const local = chapter.filter((one) => one.faction === faction)
    const pool = local.length > 0 ? local : codex.filter((one) => one.faction === faction)
    if (pool.length > 0) take(pool[Math.floor(rng.next() * pool.length)])
  }
  // 3. 本章卡洗牌填满，再不够用全局高稀有度补
  const rest = [...chapter].sort((a, b) => hashId(a.id + seed) - hashId(b.id + seed))
  for (const card of rest) { if (chosen.length >= size) break; take(card) }
  const premium = [...codex].filter((one) => one.rarity >= 4).sort((a, b) => hashId(b.id + seed) - hashId(a.id + seed))
  for (const card of premium) { if (chosen.length >= size) break; take(card) }
  return chosen.slice(0, size).map((one) => one.id)
}

/**
 * 补一张手牌（R712）：部署/专属技回收后不再固定补成首类塔。
 *
 * 规则：排除手牌已有的与刚打出的 id（手牌不出现重复卡）；优先补「手牌里现存最少」的塔类，
 * 让六类塔的配比不会越打越偏；同塔类里本章卡优先。同 seed 恒出同一张，便于复现。
 */
export function refillCard(codex: CodexCard[], topicId: string, seed: number, hand: string[], exclude: string[] = []): string | null {
  const taken = new Set([...hand, ...exclude])
  const avail = codex.filter((one) => !taken.has(one.id))
  if (avail.length === 0) return null
  const countOf = (cls: TowerClass) => hand.filter((id) => cardById(codex, id)?.tower === cls).length
  const minCount = Math.min(...TOWER_CLASSES.map((one) => countOf(one.id)))
  const scarce = TOWER_CLASSES.filter((one) => countOf(one.id) === minCount).map((one) => one.id)
  const pool = avail.filter((one) => scarce.includes(one.tower))
  const anyPool = pool.length > 0 ? pool : avail
  const local = anyPool.filter((one) => one.chapter === topicId)
  const from = local.length > 0 ? local : anyPool
  const rng = createRng(hashId(`${topicId}:${seed}:refill:${hand.length}`))
  return from[Math.floor(rng.next() * from.length)].id
}

/**
 * 波次配方（R696）：波次不是「随机撒频段」，而是有呼吸的形状——
 * 喘息波（少而单一，补经济窗口）→ 冲锋波（快速频段）→ 混编波（逼构筑变宽）→ 精英波（主频+重甲）循环，
 * 末波是峰值。每波给一个可读的 `kind` 与 `hint`，HUD 直接告诉玩家这波该摆什么塔。
 */
export type WaveKind = 'breather' | 'rush' | 'mixed' | 'elite' | 'finale'
export type WaveRecipe = {
  kind: WaveKind
  name: string
  hint: string
  bands: EnemyBand[]
  count: number
}

export function waveRecipe(topicId: string, wave: number, waveTotal: number, seed: number): WaveRecipe {
  const lore = chapterLore(topicId)
  const rng = createRng(hashId(`${topicId}:${wave}:${seed}:wave`))
  const base = waveSize(topicId, wave)
  const dominant = lore.dominant
  const kinds: WaveKind[] = ['breather', 'rush', 'mixed', 'elite']
  const kind: WaveKind = wave >= waveTotal ? 'finale' : kinds[(wave - 1) % kinds.length]
  const nameOf: Record<WaveKind, string> = {
    breather: '喘息波', rush: '冲锋波', mixed: '混编波', elite: '精英波', finale: '终局峰值',
  }
  const hintOf: Record<WaveKind, string> = {
    breather: '单频段小股，趁机补塔攒带宽',
    rush: '高频快速病害，摆减速与连锁',
    mixed: '多频段混编，单塔堆叠会漏',
    elite: '主频混重甲，克制塔加高伤',
    finale: 'Boss 波，全克制阵型上阵',
  }
  // 喘息波比同序号少 2 只但保底 5 只；终局峰值多 3 只；其余按 waveSize。
  const count = Math.max(5, base + (kind === 'breather' ? -2 : kind === 'finale' ? 3 : 0))
  const bands: EnemyBand[] = []
  const fast: EnemyBand[] = ['burst', 'offset', 'alias']
  const heavy: EnemyBand[] = ['isi', 'fade']
  for (let i = 0; i < count; i += 1) {
    if (kind === 'breather') bands.push(dominant)
    else if (kind === 'rush') bands.push(rng.next() < 0.6 ? fast[Math.floor(rng.next() * fast.length)] : dominant)
    else if (kind === 'elite') bands.push(rng.next() < 0.55 ? dominant : heavy[Math.floor(rng.next() * heavy.length)])
    else if (kind === 'finale') bands.push(rng.next() < 0.6 ? dominant : ENEMY_BANDS[Math.floor(rng.next() * ENEMY_BANDS.length)].band)
    else bands.push(rng.next() < 0.5 ? dominant : ENEMY_BANDS[Math.floor(rng.next() * ENEMY_BANDS.length)].band)
  }
  // 末波保底 3 只主频（历史判据），并让配方确定。
  if (kind === 'finale') {
    for (let i = 0; i < 3; i += 1) bands[Math.min(i, bands.length - 1)] = dominant
  }
  return { kind, name: nameOf[kind], hint: hintOf[kind], bands, count }
}

/** 一波敌人：从波次配方取频段序列（形状优先于随机撒点）。 */
export function waveQueue(topicId: string, wave: number, waveTotal: number, seed: number): EnemyBand[] {
  return waveRecipe(topicId, wave, waveTotal, seed).bands
}

function enemyOf(band: EnemyBand, wave: number, topicId: string, boss: boolean, uid: number): SiegeEnemy {
  const spec = enemyBandOf(band)
  const index = Math.max(0, TOPICS.findIndex((one) => one.topicId === topicId))
  // R713：曲线从 16 + 5·波 + 2·章 调到 14 + 3.6·波 + 1.4·章——后期塔位封顶 6–8 座、塔面已被 R711 压低，
  // 旧曲线到 9 波以后伤害缺口一倍，正常打法也漏一半，只能靠修复技能硬拖。
  const hp = Math.round(spec.hp * (12 + wave * 3.2 + index * 2.0) * (boss ? 2.8 : 1))
  // 速度随波次递增：第一波留给玩家布阵的余裕，末波明显更急。血量本来就是线性增长。
  const speed = spec.speed * (0.04 + Math.min(wave, 12) * 0.0045)
  return {
    uid: `e${uid}`,
    band,
    hp,
    maxHp: hp,
    speed,
    pos: 0,
    slow: 0,
    boss,
    trait: spec.trait,
  }
}

// ---------------------------------------------------------------- 开局

/** 开一局：phase='story'，序章/本章剧情放完由 `beginBattle` 进战斗。 */
/** 开局选项：编队、本章抉择效果、累积倾向。不传时与旧版完全同参。 */
export type StartOptions = {
  team?: string[]
  choice?: ChoiceEffect
  affinity?: number
  relics?: string[]
  ascension?: number
  nodeKind?: MapNodeKind
  bossPool?: string[]
  /** 图鉴已检视的屏：天赋树解锁条件，直接由存档现算。 */
  codexSeen?: string[]
}

export function startSiege(codex: CodexCard[], topicId: string, seed = 20261219, options: StartOptions = {}): SiegeState {
  const index = Math.max(0, TOPICS.findIndex((one) => one.topicId === topicId))
  const waveTotal = waveCount(topicId)
  const bonus = teamBonus(options.team ?? DEFAULT_TEAM)
  const choice = options.choice ?? {}
  const relics = (options.relics ?? []).filter((id) => !!relicOf(id))
  const relic = relicBonus(relics)
  const asc = ascensionRule(options.ascension ?? 0)
  const nodeKind = options.nodeKind ?? 'battle'
  const supply = nodeSupply(nodeKind)
  const insight = options.codexSeen?.length ? insightBonus(codex, options.codexSeen).bonus : emptyInsight()
  const drawbackCore = (relics.includes('high-order-qam') ? 20 : 0) + (relics.includes('coherent-core') ? 15 : 0)
  // 篝火休整的补给要落进上限，否则开局 core 已满、+18 会被 min(coreMax, …) 直接吃掉。
  const coreMax = Math.max(50, 100 + bonus.coreMax + asc.coreMax - drawbackCore + supply.core + insight.coreMax)
  // R714：精英防线节点承诺「敌方更凶」——补上 +12% 血量；其余节点不变。
  const enemyScale = 1 + asc.enemyHp + (relics.includes('max-likelihood') ? 0.15 : 0) + ((choice.enemyScale ?? 1) - 1)
    + (nodeKind === 'elite' ? 0.12 : 0)
  const state: SiegeState = {
    topicId,
    seed,
    phase: 'story',
    tick: 0,
    bandwidth: Math.max(8, 34 + index + bonus.startBandwidth + (choice.bandwidth ?? 0) + asc.startBandwidth + supply.bandwidth + insight.startBandwidth),
    energy: 30 + bonus.startEnergy + (choice.energy ?? 0) + supply.energy,
    core: Math.min(coreMax, Math.max(20, coreMax + (choice.core ?? 0) + supply.core)),
    coreMax,
    wave: 1,
    waveTotal,
    spawnQueue: waveQueue(topicId, 1, waveTotal, seed),
    spawnTimer: 30,
    betweenWaves: false,
    preparing: true,
    quizCharges: Math.max(0, 2 + (choice.extraQuiz ?? 0) + relic.quizCharges + asc.quizCharges),
    lastQuizId: '',
    maxTowers: TOWER_CAP_START,
    towers: [],
    enemies: [],
    projectiles: [],
    particles: [],
    hand: drawHand(codex, topicId, seed),
    cooldowns: { purge: 0, freeze: 0, overload: 0, repair: 0 },
    pendingQuiz: null,
    quizCount: 0,
    quizRight: 0,
    combo: 0,
    maxCombo: 0,
    stats: {
      kills: 0, leaks: 0, counterHits: 0, deploys: 0, upgrades: 0, fusions: 0, sells: 0,
      skillsUsed: 0, chainMax: 0, factionsUsed: [], towersUsed: [], byBand: {}, leaksByWave: {},
    },
    log: [`【${chapterLore(topicId).node}】${chapterLore(topicId).epigraph}`, `第一波 · ${chapterLore(topicId).objective}`],
    missionsDone: [],
    rngState: hashId(`${topicId}:${seed}:battle`),
    uid: 1,
    team: bonus.members.map((one) => one.id),
    bonus,
    choice,
    heroCd: 0,
    heroCdMax: Math.max(120, Math.round(bonus.skill.cooldown * (choice.skillCdScale ?? 1))),
    surge: 0,
    slow: 0,
    affinity: options.affinity ?? 0,
    relics,
    relic,
    // R714：节点补给里的 relicOffer 以前只写在提示里、引擎从没兑现；现在精英/补给站/相干核心开局即出三选一。
    offer: supply.relicOffer ? relicOffer(relics, seed, 0, true, options.bossPool ?? []).map((one) => one.id) : [],
    elite: nodeKind === 'elite' || nodeKind === 'boss',
    ascension: asc.level,
    bossRule: bossRuleOf(topicId),
    nodeKind,
    enemyScale,
    bossPool: options.bossPool ?? [],
    insight,
    tokens: [],
    tokenCap: 3,
    pierce: 0,
    focusUid: null,
    blockers: [],
  }
  return state
}

/**
 * 剧情结束进入战斗。`prepare=true` 时先进布阵期（冻结刷怪，玩家点「放怪」开打）；
 * 默认 false 保持旧行为（直接开打），历史测试与脚本不用改。
 */
export function beginBattle(state: SiegeState, prepare = false): SiegeState {
  if (state.phase !== 'story') return state
  const next = cloneState(state)
  next.phase = 'battle'
  next.preparing = prepare
  note(next, prepare ? '相干核心已接入 · 布阵期，先摆好塔再点「放怪」。' : '相干核心已接入，防线开始运转。')
  return next
}

// ---------------------------------------------------------------- 协同 / 伤害

function cellXY(cell: number): { x: number; y: number } {
  return { x: cell % GRID_W, y: Math.floor(cell / GRID_W) }
}

/** 一座塔的协同加成：同学派相邻 +15%、同章相邻 +10%、相邻阵列光环 +20%。 */
export function synergyOf(state: SiegeState, tower: PlacedTower): number {
  const here = cellXY(tower.cell)
  let bonus = 0
  for (const other of state.towers) {
    if (other.uid === tower.uid) continue
    const there = cellXY(other.cell)
    if (Math.abs(here.x - there.x) + Math.abs(here.y - there.y) > 2) continue
    if (other.faction === tower.faction) bonus += 0.15
    if (other.chapter === tower.chapter) bonus += 0.1
    // R713：融合塔只要含阵列（如「聚光阵列」），无论 a/b 谁是被保留的主塔，都给相邻光环。
    if ((other.fused ?? [other.tower]).includes('array')) bonus += 0.2 + state.bonus.aura
  }
  return Math.min(0.9, bonus)
}

/** 一次攻击的实际伤害：卡面强度 × 克制 × 协同 × 连击 × 编队天赋 × 抉择强化 × 爆发。 */
export function damageOf(state: SiegeState, tower: PlacedTower, band: EnemyBand): number {
  // 双态塔对两种频段都按最优克制结算（融合的「兼得两种克制」承诺）。
  const raw = Math.max(...(tower.fused ?? [tower.tower]).map((one) => counterMultiplier(one, band)))
  const counter = raw + (state.relic.counter + state.insight.counter) * (raw > 1 ? 1 : 0.5)
  const synergy = 1 + synergyOf(state, tower)
  const combo = 1 + Math.min(6, state.combo) * (0.05 + state.relic.comboStep)
  // R713：融合塔的双塔类在编队/遗物/洞见/抉择加成里都取最优——否则同一配方换个合并顺序，加成就不同。
  const classes = tower.fused ?? [tower.tower]
  const best = (table: Partial<Record<TowerClass, number>>) => Math.max(0, ...classes.map((one) => table[one] ?? 0))
  const team = 1 + best(state.bonus.damage)
  const relic = 1 + state.relic.damage + best(state.relic.towerDamage)
    + state.insight.damage + best(state.insight.towerDamage)
  const picked = state.choice.tower && classes.includes(state.choice.tower) ? 1 + (state.choice.towerBonus ?? 0) : 1
  const surge = state.surge > 0 ? 1.6 : 1
  const pierce = state.pierce > 0 ? 1.25 : 1
  return tower.power * counter * synergy * combo * team * relic * picked * surge * pierce
}

// ---------------------------------------------------------------- 部署 / 升级 / 出售 / 技能

function armQuiz(state: SiegeState, codex: CodexCard[], cardId: string, action: PendingAction): boolean {
  // R699：每题现抽——不再复用「这张卡 / 这一屏」的固定题。
  // 用 seed + 已答题数 + 时刻 + 动作 + 上一题做确定性抽样：同种子同操作序列逐位复现，且不连出同一题。
  const pool = codex.filter((one) => one.quiz)
  if (!pool.length) return false
  let idx = hashId(`${state.seed}:${state.quizCount}:${state.tick}:${action.kind}:${cardId}:${state.lastQuizId}`) % pool.length
  if (pool[idx].id === state.lastQuizId) idx = (idx + 1) % pool.length
  const pick = pool[idx]
  state.lastQuizId = pick.id
  state.pendingQuiz = { quiz: pick.quiz, cardId: pick.id, action }
  note(state, `知识检定 · ${pick.title.slice(0, 18)}：答对才放行，答错作废`)
  return true
}

function towerFromCard(state: SiegeState, card: CodexCard, cell: number, boost: boolean): PlacedTower {
  const level = boost ? 2 : 1
  return {
    uid: `t${state.uid}`,
    cardId: card.id,
    tower: card.tower,
    fused: [card.tower],
    fusion: null,
    faction: card.faction,
    chapter: card.chapter,
    cell,
    level,
    cooldownLeft: 0,
    power: Math.round(card.power * (level === 2 ? 1.5 : 1)),
    range: card.range + (state.bonus.range[card.tower] ?? 0) + state.relic.range + state.insight.range,
    rate: card.cooldown,
    shield: 0,
  }
}

/** 部署成本：遗物能改规则（便宜/更贵），Boss 遗物的负面也落在这里。 */
export function deployCost(state: SiegeState, card: CodexCard): number {
  const extra = state.relic.costScale + (state.relics.includes('over-sampling') ? 2 : 0)
  return Math.max(1, card.cost + extra)
}

export function canDeploy(state: SiegeState, codex: CodexCard[], cardId: string, cell: number): boolean {
  const card = cardById(codex, cardId)
  if (!card || state.phase !== 'battle' || state.pendingQuiz) return false
  if (!state.hand.includes(cardId) || state.bandwidth < deployCost(state, card)) return false
  if (state.towers.length >= state.maxTowers) return false
  if (state.choice.bannedTower && state.choice.bannedTower === card.tower) return false
  if (state.bossRule.kind === 'banTower' && state.wave === state.waveTotal && state.bossRule.tower === card.tower) return false
  if (!Number.isInteger(cell) || cell < 0 || cell >= GRID_W * GRID_H) return false
  if (siegePath(state.topicId).includes(cell)) return false
  if (state.towers.some((one) => one.cell === cell)) return false
  return true
}

export function deployTower(state: SiegeState, codex: CodexCard[], cardId: string, cell: number): SiegeState {
  if (!canDeploy(state, codex, cardId, cell)) return state
  const next = cloneState(state)
  // R698 部署必挂知识检定；R703 答错不再照常落塔——作废并扣带宽。
  if (armQuiz(next, codex, cardId, { kind: 'deploy', cardId, cell })) return next
  return applyDeploy(next, codex, cardId, cell, false)
}

export function applyDeploy(state: SiegeState, codex: CodexCard[], cardId: string, cell: number, boost: boolean): SiegeState {
  const card = cardById(codex, cardId)
  if (!card) return state
  const next = cloneState(state)
  next.bandwidth -= deployCost(next, card)
  const tower = towerFromCard(next, card, cell, boost)
  next.uid += 1
  next.towers.push(tower)
  next.hand = next.hand.filter((one) => one !== cardId)
  // R712：补牌按「手牌里最缺的塔类」现抽，不再恒补第一类（放大）塔。
  const refill = refillCard(codex, next.topicId, next.seed + next.uid * 17, next.hand, [cardId])
  if (refill) next.hand.push(refill)
  next.stats.deploys += 1
  next.stats.factionsUsed = addUnique(next.stats.factionsUsed, card.faction)
  next.stats.towersUsed = addUnique(next.stats.towersUsed, card.tower)
  note(next, `部署「${card.title.slice(0, 16)}」(${card.faction} · ${card.tower}${boost ? ' · 检定强化' : ''})`)
  return next
}

/** 升级要花多少带宽（R712 抽成纯函数，页面与结算共用）。 */
export function upgradeCost(tower: PlacedTower, card: CodexCard): number {
  return card.cost * (tower.level + 1)
}

/** 出售回收多少带宽（R712 抽成纯函数，页面与结算共用）。 */
export function sellRefund(tower: PlacedTower, card: CodexCard): number {
  return Math.round(card.cost * (0.6 + 0.2 * (tower.level - 1)))
}

export function upgradeTower(state: SiegeState, codex: CodexCard[], uid: string): SiegeState {
  const tower = state.towers.find((one) => one.uid === uid)
  const card = tower ? cardById(codex, tower.cardId) : undefined
  if (!tower || !card || tower.level >= 3 || state.phase !== 'battle' || state.pendingQuiz) return state
  const cost = upgradeCost(tower, card)
  if (state.bandwidth < cost) return state
  const next = cloneState(state)
  if (armQuiz(next, codex, tower.cardId, { kind: 'upgrade', uid })) return next
  return applyUpgrade(next, codex, uid, false)
}

export function applyUpgrade(state: SiegeState, codex: CodexCard[], uid: string, boost: boolean): SiegeState {
  const tower = state.towers.find((one) => one.uid === uid)
  const card = tower ? cardById(codex, tower.cardId) : undefined
  if (!tower || !card || tower.level >= 3) return state
  const next = cloneState(state)
  const live = next.towers.find((one) => one.uid === uid)!
  next.bandwidth -= upgradeCost(live, card)
  live.level += 1
  live.power = Math.round(live.power * (boost ? 1.8 : 1.5))
  if (live.level === 3) live.range += 1
  live.rate = Math.max(5, live.rate - 3)
  next.stats.upgrades += 1
  note(next, `升级「${card.title.slice(0, 16)}」到 ${live.level} 级${boost ? '（检定强化）' : ''}`)
  return next
}

// ---------------------------------------------------------------- 塔融合（R697）

/** 融合是否允许：布阵期或波间、两塔存在且不同 uid、带宽够、不能是已融合塔。 */
export function canFuse(state: SiegeState, uidA: string, uidB: string): boolean {
  if (state.phase !== 'battle' || state.pendingQuiz) return false
  if (!state.preparing && !state.betweenWaves) return false
  if (uidA === uidB) return false
  const a = state.towers.find((one) => one.uid === uidA)
  const b = state.towers.find((one) => one.uid === uidB)
  if (!a || !b) return false
  if (a.fused.length > 1 || b.fused.length > 1) return false
  if (state.bandwidth < FUSION_BANDWIDTH_COST) return false
  return true
}

/** 融合预览：同名同塔走升阶、异塔走确定性配方；界面照它显示「会变成什么」。 */
export function fusionPreview(state: SiegeState, uidA: string, uidB: string): { name: string; glyph: string; desc: string; level: number; recipe: FusionRecipe | null } | null {
  const a = state.towers.find((one) => one.uid === uidA)
  const b = state.towers.find((one) => one.uid === uidB)
  if (!a || !b) return null
  const recipe = recipeOf(a.tower, b.tower)
  return {
    name: recipe?.name ?? `${TOWER_CLASSES.find((one) => one.id === a.tower)!.short}·进阶`,
    glyph: recipe?.glyph ?? '✦',
    desc: recipe?.desc ?? '同类合流，阶级 +1，威力 ×1.85',
    level: fusionLevel(a.level, b.level),
    recipe,
  }
}

/** 执行融合：两座塔并成一座双态塔，威力 ×1.85、等级 +1、带宽成本、占用 1 格。 */
export function fuseTowers(state: SiegeState, uidA: string, uidB: string): SiegeState {
  if (!canFuse(state, uidA, uidB)) return state
  const next = cloneState(state)
  const a = next.towers.find((one) => one.uid === uidA)!
  const b = next.towers.find((one) => one.uid === uidB)!
  const recipe = recipeOf(a.tower, b.tower)
  const fused = [...new Set([...a.fused, ...b.fused])] as TowerClass[]
  const level = fusionLevel(a.level, b.level)
  const kept = { ...a }
  kept.fused = fused
  kept.fusion = recipe?.id ?? null
  kept.level = level
  kept.power = Math.round((a.power + b.power) * FUSION_MULTIPLIER / 2 * (1 + (level - Math.max(a.level, b.level)) * 0.2))
  kept.range = Math.max(a.range, b.range) + (recipe ? 1 : 0)
  kept.rate = Math.max(5, Math.min(a.rate, b.rate) - 1)
  kept.shield = Math.min(SHIELD_CAP, a.shield + b.shield)
  kept.cooldownLeft = 0
  next.towers = next.towers.filter((one) => one.uid !== uidA && one.uid !== uidB).concat(kept)
  next.bandwidth -= FUSION_BANDWIDTH_COST
  next.stats.fusions = (next.stats.fusions ?? 0) + 1
  note(next, `融合「${recipe?.name ?? a.tower + '·进阶'}」· ${fused.join('+')} · ${level} 级（两塔并一，净增益 ×${FUSION_MULTIPLIER}）`)
  return next
}

export function sellTower(state: SiegeState, codex: CodexCard[], uid: string): SiegeState {
  const tower = state.towers.find((one) => one.uid === uid)
  const card = tower ? cardById(codex, tower.cardId) : undefined
  if (!tower || !card || state.phase !== 'battle' || state.pendingQuiz) return state
  const next = cloneState(state)
  next.towers = next.towers.filter((one) => one.uid !== uid)
  next.bandwidth += sellRefund(tower, card)
  // R712：手牌已有同一张（重抽时抽回过）就不再叠一张，避免同 id 重复卡与删除时一次删两格。
  if (!next.hand.includes(card.id)) next.hand.push(card.id)
  next.stats.sells += 1
  note(next, `出售「${card.title.slice(0, 16)}」，回收 ${sellRefund(tower, card)} 带宽`)
  return next
}

export function canUseSkill(state: SiegeState, skill: Skill): boolean {
  if (state.phase !== 'battle' || state.pendingQuiz) return false
  if (state.energy < SKILL_COST[skill] || state.cooldowns[skill] > 0) return false
  // R712：伤害/控制类技能场上没有敌人时不可空放（布阵期、波间误点只会白扣能量还挂一道检定）。
  if (skill !== 'repair' && state.enemies.length === 0) return false
  return true
}

export function castSkill(state: SiegeState, codex: CodexCard[], skill: Skill): SiegeState {
  if (!canUseSkill(state, skill)) return state
  const next = cloneState(state)
  // 技能恒定挂一次知识检定：题从场上/手牌里挑一张卡，767 题都能被抽到
  const source = next.towers.length > 0
    ? next.towers[next.uid % next.towers.length].cardId
    : next.hand[next.uid % Math.max(1, next.hand.length)]
  if (armQuiz(next, codex, source, { kind: 'skill', skill })) return next
  return applySkill(next, skill, false)
}

export function applySkill(state: SiegeState, skill: Skill, boost: boolean): SiegeState {
  const next = cloneState(state)
  const power = boost ? 2 : 1
  next.energy -= SKILL_COST[skill]
  next.cooldowns[skill] = SKILL_CD[skill]
  next.stats.skillsUsed += 1
  if (skill === 'purge') {
    const dmg = 26 * power
    for (const enemy of next.enemies) enemy.hp -= dmg
    next.particles.push({ x: 6, y: 4, life: 24, color: '#e0a03a', kind: 'boom' })
    note(next, `净化脉冲：全场 ${Math.round(dmg)} 点伤害${boost ? '（检定翻倍）' : ''}`)
  } else if (skill === 'freeze') {
    for (const enemy of next.enemies) enemy.slow = 120 * power
    note(next, '相干冻结：全场减速')
  } else if (skill === 'overload') {
    // R713：旧版只扣 14 血 + 回能，塔一座也没开火（文案「全塔齐射」名不副实）。
    // 现在真的把全塔冷却清零（下一帧立刻齐射），震伤全场并回 14 能量。
    for (const enemy of next.enemies) enemy.hp -= 14 * power
    for (const tower of next.towers) tower.cooldownLeft = 0
    next.energy = Math.min(120, next.energy + 14)
    note(next, '能量过载：全塔立即再打一轮，回能 +14')
  } else {
    // R713：旧版 +18 相干度 + 8 盾 / 30 能量 / 6 秒冷却，漏 6 只都追得上，相干度失去张力。
    next.core = Math.min(next.coreMax, next.core + 10 * power)
    for (const tower of next.towers) addShield(tower, 4 * power)
    note(next, `紧急修复：相干度 +${10 * power}，全塔护盾 +${4 * power}`)
  }
  return next
}

/**
 * 守望者主动技能：编队主将专属的第五手牌，与四个通用技能并列。
 * 通用技能挂知识检定，守望者技能给即时战术效果——两条线互不抢资源。
 */
export function canUseHeroSkill(state: SiegeState): boolean {
  return state.phase === 'battle' && !state.pendingQuiz && state.heroCd <= 0 && state.energy >= state.bonus.skill.cost
}

export function castHeroSkill(state: SiegeState, codex: CodexCard[]): SiegeState {
  if (!canUseHeroSkill(state)) return state
  const next = cloneState(state)
  // R698：主将专属技同样挂知识检定（与通用技能一致，答对强化这一步）。
  const source = next.towers.length > 0
    ? next.towers[next.uid % next.towers.length].cardId
    : next.hand[next.uid % Math.max(1, next.hand.length)]
  if (armQuiz(next, codex, source, { kind: 'hero' })) return next
  return applyHeroSkill(next, codex)
}

function applyHeroSkill(state: SiegeState, codex: CodexCard[]): SiegeState {
  const next = cloneState(state)
  const skill = next.bonus.skill
  next.energy -= skill.cost
  next.heroCd = next.heroCdMax
  next.stats.skillsUsed += 1
  switch (skill.effect) {
    case 'slow':
      next.slow = 240
      note(next, `${skill.name}：全场病害减速 4 秒`)
      break
    case 'bandwidth': {
      next.bandwidth += 12
      const extra = refillCard(codex, next.topicId, next.seed + next.uid * 23, next.hand)
      if (extra) next.hand.push(extra)
      note(next, `${skill.name}：回收 12 带宽并抽一张新卡`)
      break
    }
    case 'insight': {
      next.energy = Math.min(120, next.energy + 14)
      next.quizCharges += 1
      const nextNo = Math.min(next.waveTotal, next.wave + 1)
      const preview = waveQueue(next.topicId, nextNo, next.waveTotal, next.seed)[0]
      note(next, `${skill.name}：显影${nextNo === next.wave ? '终局' : '下一波'}主频段「${enemyBandOf(preview).name}」，能量 +14`)
      break
    }
    case 'core':
      next.core = Math.min(next.coreMax, next.core + 10)
      for (const tower of next.towers) addShield(tower, 3)
      note(next, `${skill.name}：相干度 +10，全塔护盾 +3`)
      break
    case 'shield':
      // R713：文案原写「补满护盾并短暂免伤」，实际只有护盾；现在按实际上限给满盾（12/塔）。
      for (const tower of next.towers) addShield(tower, SHIELD_CAP)
      note(next, `${skill.name}：全塔护盾补到上限 ${SHIELD_CAP}`)
      break
    case 'upgrade': {
      // R713：旧版按 uid 轮转可能点到满级塔（只退 10 能量却花 28）；现在只在未满级塔里挑，
      // 全满了就全额退能量并说明，不让技能白扣。
      const candidates = next.towers.filter((one) => one.level < 3)
      const target = candidates.length ? candidates[next.uid % candidates.length] : undefined
      if (target) {
        target.level += 1
        target.power = Math.round(target.power * 1.35)
        target.range += 0.4
        next.stats.upgrades += 1
        note(next, `${skill.name}：「${cardById(codex, target.cardId)?.title.slice(0, 14) ?? '一座塔'}」升到 ${target.level} 级`)
      } else {
        next.energy = Math.min(120, next.energy + skill.cost)
        note(next, `${skill.name}：没有未满级的塔可升，能量已退回`)
      }
      break
    }
    case 'surge':
      next.surge = 480
      note(next, `${skill.name}：8 秒内全场伤害 ×1.6`)
      break
  }
  return next
}

/** 判一次知识检定：答对执行强化动作 + 连击与能量，答错只给基础效果。 */
export function answerQuiz(state: SiegeState, codex: CodexCard[], choice: number): SiegeState {
  if (!state.pendingQuiz) return state
  const pending = state.pendingQuiz
  const right = Number.isInteger(choice) && choice === pending.quiz.answer
  let next = cloneState(state)
  next.pendingQuiz = null
  next.quizCount += 1
  if (right) {
    next.quizRight += 1
    if (next.quizCharges > 0) {
      next.quizCharges -= 1
      next.combo += 1
      next.maxCombo = Math.max(next.maxCombo, next.combo)
      // R715：能量统一封顶 120（此前答对回能是唯一没封顶的入口，能涨到 140+）。
      next.energy = Math.min(120, next.energy + 10 + 2 * next.combo + next.bonus.comboEnergy * next.combo + next.relic.quizEnergy + next.insight.quizEnergy)
      // 答对哪一屏的题，就拿到哪一屏对应的战术标记：知识点直接变战斗资源。
      const card = cardById(codex, pending.cardId)
      if (card && next.tokens.length < next.tokenCap) {
        const token = quizTactic(pending.quiz, card)
        next.tokens = [...next.tokens, token]
        note(next, `获得洞察标记「${token.name}」· 来自「${token.title.slice(0, 14)}」`)
      }
      note(next, `检定答对（连击 ${next.combo}）· ${pending.quiz.hint.slice(0, 24)}`)
    } else {
      // R698：每波只有前 quizCharges 次答对拿满额奖励；之后题照答、账照记，不再叠连击与能量。
      note(next, `检定答对（本波奖励额度已用完，只记账）· ${pending.quiz.hint.slice(0, 24)}`)
    }
  } else {
    next.combo = 0
    // R703：答错这一步作废（不落塔/不升级/不放技能/不选遗物），并扣一点带宽当试错成本。
    const fine = Math.min(next.bandwidth, WRONG_QUIZ_FINE)
    next.bandwidth -= fine
    note(next, `检定答错 · 这一步作废${fine > 0 ? `（扣 ${Math.ceil(fine)} 带宽）` : ''} · 正确答案：${pending.quiz.options[pending.quiz.answer]}`)
  }
  if (right) {
    // R703：答对 = 放行（不再额外送强化等级）；答错已在上面作废。
    const action = pending.action
    if (action.kind === 'deploy') next = applyDeploy(next, codex, action.cardId, action.cell, false)
    else if (action.kind === 'upgrade') next = applyUpgrade(next, codex, action.uid, false)
    else if (action.kind === 'relic') next = applyPickRelic(next, action.relicId)
    else if (action.kind === 'hero') next = applyHeroSkill(next, codex)
    else next = applySkill(next, action.skill, false)
  }
  return next
}

/** 波间点「开始下一波」（betweenWaves 时可用）：发开波补给并放行。 */
export function nextWave(state: SiegeState): SiegeState {
  if (state.phase !== 'battle' || !state.betweenWaves || state.pendingQuiz) return state
  const next = cloneState(state)
  next.betweenWaves = false
  next.preparing = false
  // R698：每波答对奖励额度跟着遗物/进阶词条一起重置。
  next.quizCharges = Math.max(0, 2 + (next.choice.extraQuiz ?? 0) + next.relic.quizCharges + ascensionRule(next.ascension).quizCharges)
  // R712：波间已冻结（挂机不再回能/转冷却），这 6 带宽是每波固定的开波补给，不再叫「提前开波奖励」。
  next.bandwidth += 6
  next.wave += 1
  next.spawnQueue = waveQueue(next.topicId, next.wave, next.waveTotal, next.seed)
  next.spawnTimer = 36
  note(next, `第 ${next.wave} 波 · 开波补给 6 带宽，熵潮来袭`)
  return next
}

/**
 * 布阵期点「放怪」开打：解除冻结，给一小段缓冲才刷第一只。
 * 只认 preparing 状态，重复点不会重复刷怪。
 */
export function launchWave(state: SiegeState): SiegeState {
  if (state.phase !== 'battle' || !state.preparing || state.pendingQuiz) return state
  const next = cloneState(state)
  next.preparing = false
  next.spawnTimer = 36
  note(next, `第 ${next.wave} 波 · 防线已就位，熵潮来袭`)
  return next
}

/** 三选一遗物：局内构筑的核心动作，选完立刻重算规则表并清掉本次 offer。 */
export function canPickRelic(state: SiegeState, relicId: string): boolean {
  // R714：布阵期（第 1 波开打前）也允许领节点开局遗物；波间照旧。
  const opening = state.preparing && state.wave === 1
  return state.phase === 'battle' && (state.betweenWaves || opening) && !state.pendingQuiz
    && state.offer.includes(relicId) && !!relicOf(relicId)
}

export function pickRelic(state: SiegeState, codex: CodexCard[], relicId: string): SiegeState {
  if (!canPickRelic(state, relicId)) return state
  const next = cloneState(state)
  const relic = relicOf(relicId)!
  // R698：选遗物也要过知识检定——题目取自遗物锚定的那一屏（教材锚点同源）。
  const anchor = relicAnchor(relic, codex)
  if (anchor.cardId && armQuiz(next, codex, anchor.cardId, { kind: 'relic', relicId })) return next
  return applyPickRelic(next, relicId)
}

/** 遗物入账本体（不挂检定；由 pickRelic 或 answerQuiz 调用）。 */
function applyPickRelic(state: SiegeState, relicId: string): SiegeState {
  if (!canPickRelic(state, relicId)) return state
  const next = cloneState(state)
  const before = next.relic
  next.relics = [...next.relics, relicId]
  next.relic = relicBonus(next.relics)
  next.offer = []
  next.quizCharges = Math.max(0, next.quizCharges + next.relic.quizCharges - before.quizCharges)
  const relic = relicOf(relicId)!
  if (relic.id === 'high-order-qam' || relic.id === 'coherent-core') {
    next.coreMax = Math.max(50, next.coreMax - (relic.id === 'high-order-qam' ? 20 : 15))
    next.core = Math.min(next.core, next.coreMax)
  }
  if (relic.id === 'max-likelihood') next.enemyScale += 0.15
  // R715：射程是部署时烘进塔里的，旧版「全塔射程 +X」只对之后新放的塔生效；现在补到已在场的塔上。
  if (relic.hook === 'range') for (const tower of next.towers) tower.range += relic.value
  note(next, `获得遗物「${relic.name}」：${relic.desc}${relic.drawback ? `（代价：${relic.drawback}）` : ''}`)
  return next
}

/** 洞察标记：答对检定攒下的战术资源，消耗后按知识点所属塔类给出对应效果。 */
export function canSpendToken(state: SiegeState, at: number): boolean {
  return state.phase === 'battle' && !state.pendingQuiz
    && Number.isInteger(at) && at >= 0 && at < state.tokens.length
}

export function spendToken(state: SiegeState, at: number): SiegeState {
  if (!canSpendToken(state, at)) return state
  const next = cloneState(state)
  const token = next.tokens[at]
  next.tokens = next.tokens.filter((_, i) => i !== at)
  switch (token.kind) {
    case 'pierce': next.pierce = 480; break
    case 'slow': next.slow = Math.max(next.slow, 360); break
    case 'surge': next.surge = Math.max(next.surge, 480); break
    case 'shield': for (const tower of next.towers) addShield(tower, SHIELD_CAP); break
    case 'refund': next.bandwidth += 14; break
    case 'chain': {
      const hit = next.towers.reduce((sum, one) => sum + one.power, 0) / Math.max(1, next.towers.length)
      for (const enemy of next.enemies) enemy.hp -= Math.max(8, Math.round(hit * 1.5))
      next.particles.push({ x: 6, y: 4, life: 12, color: '#b0455f', kind: 'boom' })
      break
    }
  }
  note(next, `消耗洞察标记「${token.name}」：${token.desc}`)
  return next
}

// ---------------------------------------------------------------- 单步推进

function spawnStep(state: SiegeState, rng: () => number): void {
  if (state.spawnQueue.length === 0) return
  if (state.spawnTimer > 0) { state.spawnTimer -= 1; return }
  const band = state.spawnQueue.shift()!
  const boss = state.wave === state.waveTotal && state.spawnQueue.length < 3 && enemyBandOf(band).hp > 0 && rng() < 0.34
  const spawned = enemyOf(band, state.wave, state.topicId, boss, state.uid)
  const scale = state.enemyScale
  spawned.hp *= scale
  spawned.maxHp *= scale
  if (boss) {
    const rule = state.bossRule
    if (rule.kind === 'shield') { spawned.hp *= rule.value; spawned.maxHp *= rule.value }
    if (rule.kind === 'haste') spawned.speed *= rule.value
    if (rule.kind === 'bandShift' && rule.band) spawned.band = rule.band
  }
  state.enemies.push(spawned)
  state.uid += 1
  state.spawnTimer = 16 + Math.floor(rng() * 10)
}

function moveStep(state: SiegeState, path: number[]): void {
  const survivors: SiegeEnemy[] = []
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue
    const factor = enemy.slow > 0 || state.slow > 0 ? 0.45 : 1
    // R701：频偏失锁会突进——每 90 tick 里 30 tick 速度 ×1.75。
    const dash = enemy.trait === 'dash' && (state.tick % 90) < 30 ? 1.75 : 1
    const nextPos = enemy.pos + enemy.speed * factor * dash
    // R701 拦截闸：路径格上有栏杆时，敌人被拦在它前面、每 tick 啃它一点，啃穿才继续走。
    let held = false
    if (state.blockers.length > 0) {
      for (const blocker of state.blockers) {
        const bi = path.indexOf(blocker.cell)
        if (bi < 0 || blocker.hp <= 0) continue
        if (enemy.pos < bi && nextPos >= bi - 0.2) {
          enemy.pos = Math.min(nextPos, bi - 0.05)
          blocker.hp -= 0.35
          held = true
          break
        }
      }
    }
    if (!held) enemy.pos = nextPos
    if (enemy.slow > 0) enemy.slow -= 1
    if (enemy.pos >= path.length - 1) {
      if (state.focusUid === enemy.uid) state.focusUid = null
      // 漏过：先扣塔上护盾，再扣相干度
      const leak = enemyBandOf(enemy.band).leak * (enemy.boss ? 2 : 1)
        * (enemy.boss && state.bossRule.kind === 'heavyLeak' ? state.bossRule.value : 1)
      // R713：旧版护盾按“漏怪点数”1:1 吸收、每点抵 6 相干度，而修复技能一次给 7 座塔 +42 盾，
      // 等于每 6 秒白挡 7 只漏怪——相干度永远掉不下去。现在护盾按相干度点 1:1 吸收。
      let hurtCore = leak * 6
      for (const tower of state.towers) {
        if (hurtCore <= 0) break
        if (tower.shield <= 0) continue
        const absorbed = Math.min(tower.shield, hurtCore)
        tower.shield -= absorbed
        hurtCore -= absorbed
      }
      state.core = Math.max(0, state.core - hurtCore)
      state.stats.leaks += 1
      {
        const wKey = String(state.wave)
        state.stats.leaksByWave[wKey] = (state.stats.leaksByWave[wKey] ?? 0) + 1
      }
      note(state, `${enemyBandOf(enemy.band).name}${enemy.boss ? '（Boss）' : ''}漏过防线！`)
    } else {
      survivors.push(enemy)
    }
  }
  state.blockers = state.blockers.filter((one) => one.hp > 0)
  state.enemies = survivors
}

export function targetInRange(state: SiegeState, tower: PlacedTower, path: number[]): SiegeEnemy[] {
  const here = cellXY(tower.cell)
  return state.enemies
    .filter((enemy) => enemy.hp > 0)
    .map((enemy) => ({ enemy, at: pathPoint(path, enemy.pos) }))
    .filter((one) => Math.hypot(one.at.x - here.x, one.at.y - here.y) <= tower.range)
    .sort((a, b) => {
      // R701 集火点：手点过的敌人排在最前，其余按最靠前（pos 大）算。
      if (state.focusUid) {
        const fa = a.enemy.uid === state.focusUid ? 1 : 0
        const fb = b.enemy.uid === state.focusUid ? 1 : 0
        if (fa !== fb) return fb - fa
      }
      return b.enemy.pos - a.enemy.pos
    })
    .map((one) => one.enemy)
}

/**
 * 多径衰落的相位护壳（R701）：每 120 tick 里有 60 tick 减伤 45%（忽强忽弱，可预判）。
 * 用 uid 的哈希错开相位，避免全场同拍。
 */
export function phaseScale(state: SiegeState, enemy: SiegeEnemy): number {
  if (enemy.trait !== 'phase') return 1
  let h = 0
  for (let i = 0; i < enemy.uid.length; i += 1) h = (h * 31 + enemy.uid.charCodeAt(i)) >>> 0
  return (state.tick + (h % 120)) % 120 < 60 ? 0.55 : 1
}

export function hurt(state: SiegeState, enemy: SiegeEnemy, amount: number, path: number[], color: string): void {
  enemy.hp -= amount * phaseScale(state, enemy)
  if (state.relic.slowOnHit > 0) enemy.slow = Math.max(enemy.slow, state.relic.slowOnHit)
  const at = pathPoint(path, enemy.pos)
  state.particles.push({ x: at.x, y: at.y, life: 10, color, kind: 'hit' })
}

function attackStep(state: SiegeState, path: number[]): void {
  for (const tower of state.towers) {
    if (tower.cooldownLeft > 0) { tower.cooldownLeft -= 1; continue }
    const targets = targetInRange(state, tower, path)
    if (targets.length === 0) continue
    const main = targets[0]
    const dmg = damageOf(state, tower, main.band)
    const color = TOWER_CLASSES.find((one) => one.id === tower.tower)!.color
    // R712：融合塔按两种塔类的最优克制记账（与 damageOf 同口径），否则双态塔的克制命中永远少算。
    if (Math.max(...tower.fused.map((one) => counterMultiplier(one, main.band))) > 1) state.stats.counterHits += 1
    const here = cellXY(tower.cell)
    const at = pathPoint(path, main.pos)
    state.projectiles.push({ fromX: here.x, fromY: here.y, toX: at.x, toY: at.y, life: 8, color, chain: tower.tower === 'sync' ? 4 : 1 })
    if (tower.tower === 'amp') {
      hurt(state, main, dmg, path, color)
    } else if (tower.tower === 'filter') {
      hurt(state, main, dmg * 0.8, path, color)
      main.slow = 90
    } else if (tower.tower === 'mod') {
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0) continue
        const p = pathPoint(path, enemy.pos)
        if (Math.hypot(p.x - at.x, p.y - at.y) <= 1.6 + state.bonus.splash + state.relic.splash) hurt(state, enemy, dmg * 0.65, path, color)
      }
      state.particles.push({ x: at.x, y: at.y, life: 14, color, kind: 'boom' })
    } else if (tower.tower === 'code') {
      // R713：旧版每发 dmg×0.12 回相干度、全塔 dmg×0.08 护盾，三座编码塔就能把漏怪全奶回来。
      state.core = Math.min(state.coreMax, state.core + dmg * 0.02)
      for (const other of state.towers) addShield(other, dmg * 0.015)
      state.particles.push({ x: here.x, y: here.y, life: 12, color, kind: 'heal' })
    } else if (tower.tower === 'sync') {
      // R713：旧版只跳 3 个目标，而第 12 章支线要求「一次跳到 4 个目标」——永远无法完成。
      let chain = 0
      for (const enemy of targets.slice(0, 4)) {
        hurt(state, enemy, dmg * Math.pow(0.72, chain), path, color)
        chain += 1
      }
      state.stats.chainMax = Math.max(state.stats.chainMax, chain)
    } else {
      hurt(state, main, dmg * 0.9, path, color)
    }
    // R697：异塔融合的专属机制在主塔行为之上叠加（双态塔兼得两种打法）。
    if (tower.fusion) {
      const recipe = recipeOf(tower.fused[0], tower.fused[1] ?? tower.fused[0])
      if (recipe) {
        if (recipe.mechanic === 'chain') {
          for (const enemy of targets.slice(1, 3)) hurt(state, enemy, dmg * 0.5, path, color)
        } else if (recipe.mechanic === 'splash') {
          for (const enemy of targets.slice(1, 3)) {
            const p = pathPoint(path, enemy.pos)
            if (Math.hypot(p.x - at.x, p.y - at.y) <= 1.8) hurt(state, enemy, dmg * 0.45, path, color)
          }
        } else if (recipe.mechanic === 'slow') {
          for (const enemy of targets.slice(0, 3)) enemy.slow = Math.max(enemy.slow, 60)
        } else if (recipe.mechanic === 'repair') {
          state.core = Math.min(state.coreMax, state.core + dmg * 0.04)
        } else if (recipe.mechanic === 'aura') {
          for (const other of state.towers) {
            if (other.uid === tower.uid) continue
            const a = cellXY(other.cell)
            if (Math.hypot(a.x - here.x, a.y - here.y) <= 2) addShield(other, dmg * 0.02)
          }
        }
      }
    }
    tower.cooldownLeft = tower.rate
  }
}

export function killStep(state: SiegeState, path: number[]): void {
  const survivors: SiegeEnemy[] = []
  for (const enemy of state.enemies) {
    if (enemy.hp > 0) { survivors.push(enemy); continue }
    state.stats.kills += 1
    state.stats.byBand[enemy.band] = (state.stats.byBand[enemy.band] ?? 0) + 1
    if (!state.relics.includes('error-propagation')) state.energy = Math.min(120, state.energy + (enemy.boss ? 6 : 1.2))
    // R696：击杀主要回能量，带宽不再白给（原来 0.4/只让后期钱多到花不掉，取舍消失）。
    state.bandwidth += enemy.boss ? 2 : 0.12
    if (state.relic.coreOnKill > 0) state.core = Math.min(state.coreMax, state.core + state.relic.coreOnKill)
    const at = pathPoint(path, enemy.pos)
    state.particles.push({ x: at.x, y: at.y, life: 16, color: enemyBandOf(enemy.band).color, kind: 'boom' })
    // R701：突发误码死后分裂成两只小号——"一个错变一串"。
    if (enemy.trait === 'split') {
      for (let i = 0; i < 2; i += 1) {
        const hp = Math.max(1, Math.round(enemy.maxHp * 0.32))
        survivors.push({
          uid: `${enemy.uid}s${i}`, band: enemy.band, hp, maxHp: hp,
          speed: enemy.speed * 1.08, pos: enemy.pos, slow: 0, boss: false,
        })
      }
    }
    if (state.focusUid === enemy.uid) state.focusUid = null
  }
  state.enemies = survivors
}

function fxStep(state: SiegeState): void {
  state.projectiles = state.projectiles.filter((one) => one.life-- > 0)
  state.particles = state.particles.filter((one) => one.life-- > 0)
}

function waveStep(state: SiegeState): void {
  if (state.spawnQueue.length > 0 || state.enemies.length > 0 || state.betweenWaves) return
  if (state.wave >= state.waveTotal) {
    state.phase = 'won'
    note(state, `【${chapterLore(state.topicId).node}】${chapterLore(state.topicId).victory}`)
    return
  }
  state.betweenWaves = true
  // R703：每清 2 波，塔位上限 +1（初始 3 → 8 波内长到 6）。
  if (state.wave % 2 === 0) state.maxTowers += 1
  const asc = ascensionRule(state.ascension)
  const gain = Math.max(2, 7 + Math.floor(state.wave * 0.6) + state.relic.waveBandwidth + asc.waveBandwidth
    - (state.relics.includes('wideband-array') ? 4 : 0))
  // R696：灯塔维护费——每座塔每波扣 1 带宽，铺得越多维护越贵。
  // 这把「多铺低级塔 vs 少铺高级塔」变成真取舍（边际成本上升），也堵住后期带宽溢出。
  const upkeep = state.towers.length
  state.bandwidth = Math.max(0, state.bandwidth + gain - upkeep)
  state.energy = Math.min(120, state.energy + 12 + state.bonus.waveEnergy + state.relic.waveEnergy + state.insight.waveEnergy)
  state.quizCharges = Math.max(0, 2 + (state.choice.extraQuiz ?? 0) + state.relic.quizCharges + asc.quizCharges)
  if (state.relic.shieldOnWave > 0) for (const tower of state.towers) addShield(tower, state.relic.shieldOnWave)
  state.offer = relicOffer(state.relics, state.seed, state.wave, state.elite || state.wave + 1 >= state.waveTotal, state.bossPool)
    .map((one) => one.id)
  note(state, `第 ${state.wave} 波清空 · 补给 带宽 +${gain} − 维护 ${upkeep}（${state.towers.length} 座塔）${state.offer.length ? ' · 三选一遗物' : ''}`)
}

/**
 * 推进一个 tick：纯函数，返回新 state；检定弹窗、布阵期与波间都冻结（画面静止、不刷怪、不回能）。
 * 这样「挂机等回能/等冷却」不存在，布阵与波间整理都是无时间成本的纯决策。
 */
export function stepSiege(state: SiegeState): SiegeState {
  if (state.phase !== 'battle' || state.pendingQuiz || state.preparing || state.betweenWaves) return state
  const next = cloneState(state)
  const rng = createRng(next.rngState).next
  const path = siegePath(next.topicId)
  next.tick += 1
  // R713：自然回能从 0.2/tick 降到 0.08/tick——旧值 12 能量/秒让技能（30–45 能量、冷却 6 秒）几乎常驻，
  // 能量不再稀缺、修复技能无限回血。现在能量更多要靠击杀与答对来挣。
  next.energy = Math.min(120, next.energy + 0.08 + next.relic.energyRegen)
  for (const skill of Object.keys(next.cooldowns) as Skill[]) {
    if (next.cooldowns[skill] > 0) next.cooldowns[skill] -= 1
  }
  if (next.heroCd > 0) next.heroCd -= 1
  if (next.surge > 0) next.surge -= 1
  if (next.slow > 0) next.slow -= 1
  if (next.pierce > 0) next.pierce -= 1
  spawnStep(next, rng)
  moveStep(next, path)
  attackStep(next, path)
  killStep(next, path)
  fxStep(next)
  waveStep(next)
  if (next.core <= 0) {
    next.phase = 'lost'
    note(next, `【${chapterLore(next.topicId).node}】${chapterLore(next.topicId).defeat}`)
  } else {
    next.missionsDone = evaluateMissions(next)
  }
  next.rngState = (next.rngState + 1) >>> 0
  return next
}

// ---------------------------------------------------------------- 任务 / 成就 / 结算

/** 13 条支线判据，与 lore.SIDE_POOL 同序；8 条挑战判据循环取。 */
/** 两格以内（曼哈顿距离）——与协同光环的作用范围同一口径。 */
function withinTwo(a: number, b: number): boolean {
  const ax = a % GRID_W, ay = Math.floor(a / GRID_W), bx = b % GRID_W, by = Math.floor(b / GRID_W)
  return Math.abs(ax - bx) + Math.abs(ay - by) <= 2
}

// R713：逐条与 lore 的文案对齐——旧判据里有 6 条与任务说明对不上（例如文案说“同一学派 3 张”，判据算的是
// 3 个不同学派；「一次跳到 4 个目标」因连锁只打 3 个永远不可能完成；「三星通关」实际只看 core ≥ 95）。
const SIDE_CHECKS: Array<(s: SiegeState) => boolean> = [
  // 1. 部署覆盖三个不同学派的塔
  (s) => s.stats.factionsUsed.length >= 3,
  // 2. 检定答对过，并成功释放过至少一次主动技能（技能本身要过检定，答对即隐含）
  (s) => s.quizRight >= 1 && s.stats.skillsUsed >= 1,
  // 3. 全程不上编码塔并通关
  (s) => s.phase === 'won' && !s.stats.towersUsed.includes('code'),
  // 4. 把一张塔升到三级
  (s) => s.towers.some((one) => one.level >= 3),
  // 5. 两格内同时有阵列塔与放大塔（含融合塔的双塔类）
  (s) => s.towers.some((a) => (a.fused ?? [a.tower]).includes('array')
    && s.towers.some((b) => b.uid !== a.uid && (b.fused ?? [b.tower]).includes('amp') && withinTwo(a.cell, b.cell))),
  // 6. 天敌克制累计命中 6 次以上
  (s) => s.stats.counterHits >= 6,
  // 7. 进入最后一波（倒数第二波起）时相干度仍 ≥ 80%
  (s) => s.core >= s.coreMax * 0.8 && s.wave >= s.waveTotal - 1,
  // 8. 部署覆盖四个不同学派
  (s) => s.stats.factionsUsed.length >= 4,
  // 9. 连续三次检定全对（连击到 3）
  (s) => s.maxCombo >= 3,
  // 10. 出售过一座塔，并累计部署 2 张
  (s) => s.stats.sells >= 1 && s.stats.deploys >= 2,
  // 11. 前三波零漏怪
  (s) => s.wave >= 3 && s.stats.leaks === 0,
  // 12. 连锁塔一次跳到 4 个目标
  (s) => s.stats.chainMax >= 4,
  // 13. 用过三种以上不同塔类
  (s) => s.stats.towersUsed.length >= 3,
]

function sideIndex(state: SiegeState): number {
  return Math.max(0, TOPICS.findIndex((one) => one.topicId === state.topicId)) % SIDE_CHECKS.length
}
function sideDone(state: SiegeState): boolean {
  return SIDE_CHECKS[sideIndex(state)](state)
}

/** 星级：只看通关 + 相干度比例 + 支线 + 检定正确率，不把挑战任务算进来（否则「三星通关」会自指）。 */
export function starsOf(state: SiegeState, sideOk = sideDone(state)): number {
  if (state.phase !== 'won') return 0
  const acc = state.quizCount === 0 || state.quizRight / state.quizCount >= 0.6
  if (state.core >= state.coreMax * 0.9 && sideOk && acc) return 3
  if (state.core >= state.coreMax * 0.7 || sideOk) return 2
  return 1
}

const CHALLENGE_CHECKS: Array<(s: SiegeState) => boolean> = [
  // 1. 剩余相干度 ≥ 90%（按上限比例，coreMax 会随编队/洞见/进阶变化）
  (s) => s.core >= s.coreMax * 0.9,
  // 2. 检定正确率 100%（至少答过 2 题）
  (s) => s.quizCount >= 2 && s.quizRight === s.quizCount,
  // 3. 波次全清且零漏过
  (s) => s.phase === 'won' && s.stats.leaks === 0,
  // 4. 达成 5 连击
  (s) => s.maxCombo >= 5,
  // 5. 全程不使用主动技能
  (s) => s.stats.skillsUsed === 0,
  // 6. 用不超过 6 张塔通关
  (s) => s.phase === 'won' && s.stats.deploys <= 6,
  // 7. 天敌克制命中 ≥ 20 次
  (s) => s.stats.counterHits >= 20,
  // 8. 三星通关本章（不把这条挑战自身算进支线条件）
  (s) => starsOf(s, sideDone(s)) >= 3,
]

/** 当前已完成的任务 id：主线在通关时置位，支线/挑战随时按战报现算。 */
export function evaluateMissions(state: SiegeState): string[] {
  const missions = chapterMissions(state.topicId)
  const index = Math.max(0, TOPICS.findIndex((one) => one.topicId === state.topicId))
  const done: string[] = []
  if (state.phase === 'won') done.push(missions[0].id)
  if (SIDE_CHECKS[index % SIDE_CHECKS.length](state)) done.push(missions[1].id)
  const challenge = CHALLENGE_CHECKS[index % CHALLENGE_CHECKS.length]
  if (challenge(state) && (state.phase === 'won' || state.wave >= 2)) done.push(missions[2].id)
  return done
}

export type SiegeReport = {
  topicId: string
  won: boolean
  core: number
  wave: number
  waveTotal: number
  stars: number
  quizCount: number
  quizRight: number
  maxCombo: number
  missions: string[]
  missionCount: number
  achievements: string[]
  kills: number
  leaks: number
  counterHits: number
  factions: number
  classes: number
  /** 漏怪按波归因：漏得最多的前几波（count 降序、同数按波次升序）。 */
  leakWaves: { wave: number; count: number }[]
}

/** 结算：星级按相干度、任务数、检定正确率三项现算；成就按单局战报判定。 */
export function siegeReport(state: SiegeState): SiegeReport {
  const missions = evaluateMissions(state)
  const all = chapterMissions(state.topicId)
  // R713：星级由 starsOf 现算（与「三星通关」挑战同一口径）。
  const stars = starsOf(state)
  const achievements: string[] = []
  const push = (id: string, ok: boolean) => { if (ok) achievements.push(id) }
  push('first-light', state.phase === 'won')
  push('seven-books', state.stats.factionsUsed.length >= 7)
  push('all-classes', state.stats.towersUsed.length >= 6)
  push('perfect-quiz', state.quizCount >= 3 && state.quizRight === state.quizCount)
  push('no-leak', state.phase === 'won' && state.stats.leaks === 0)
  push('flawless', state.phase === 'won' && state.core >= state.coreMax)
  push('chain-master', state.maxCombo >= 6)
  return {
    topicId: state.topicId,
    won: state.phase === 'won',
    core: Math.round(state.core),
    wave: state.wave,
    waveTotal: state.waveTotal,
    stars,
    quizCount: state.quizCount,
    quizRight: state.quizRight,
    maxCombo: state.maxCombo,
    missions,
    missionCount: all.length,
    achievements,
    kills: state.stats.kills,
    leaks: state.stats.leaks,
    counterHits: state.stats.counterHits,
    factions: state.stats.factionsUsed.length,
    classes: state.stats.towersUsed.length,
    leakWaves: Object.entries(state.stats.leaksByWave)
      .map(([wave, count]) => ({ wave: Number(wave), count }))
      .filter((one) => Number.isFinite(one.wave) && one.count > 0)
      .sort((a, b) => b.count - a.count || a.wave - b.wave)
      .slice(0, 3),
  }
}

// ---------------------------------------------------------------- 存档

export type SiegeRun = {
  chapter: string
  at: number
  won: boolean
  stars: number
  core: number
  quizRight: number
  quizCount: number
  achievements: string[]
}
export type SiegeSave = {
  runs: SiegeRun[]
  achievements: string[]
  codexSeen: string[]
  /** 分支抉择累积的相干倾向，决定结局。旧档没有这个字段时按 0 处理。 */
  affinity: number
  team: string[]
  endings: string[]
  /** 局末分数换来的永久解锁点，决定 Boss 遗物池。 */
  unlockPoints: number
  ascension: number
  relicsSeen: string[]
}

function isRun(value: unknown): value is SiegeRun {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  const num = (key: string) => typeof row[key] === 'number' && Number.isFinite(row[key] as number) && (row[key] as number) >= 0
  return (
    typeof row.chapter === 'string' && /^ch(0[1-9]|1[0-3])$/.test(row.chapter) &&
    typeof row.won === 'boolean' && num('at') && num('stars') && num('core') &&
    num('quizRight') && num('quizCount') && (row.stars as number) <= 3 &&
    Array.isArray(row.achievements) && (row.achievements as unknown[]).every((one) => typeof one === 'string')
  )
}

/** 读存档：坏 JSON / 坏字段一律当新档，绝不把页面带崩。 */
/** 队伍白名单：只留真存在的守望者、去重、最多三人；一个都不剩就用默认队（防坏存档让编队变成空/幽灵位）。 */
function sanitizeTeam(list: string[]): string[] {
  const clean = [...new Set(list)].filter((id) => HEROES.some((one) => one.id === id)).slice(0, 3)
  return clean.length ? clean : [...DEFAULT_TEAM]
}

export function parseSiegeSave(raw: string | null): SiegeSave {
  const empty: SiegeSave = {
    runs: [], achievements: [], codexSeen: [], affinity: 0,
    team: [...DEFAULT_TEAM], endings: [], unlockPoints: 0, ascension: 0, relicsSeen: [],
  }
  if (!raw) return empty
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return empty
    const row = parsed as Record<string, unknown>
    const strList = (value: unknown) => Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : []
    return {
      runs: Array.isArray(row.runs) ? row.runs.filter(isRun).slice(-SIEGE_LIMIT) : [],
      achievements: strList(row.achievements).filter((one) => ACHIEVEMENTS.some((a) => a.id === one)),
      codexSeen: strList(row.codexSeen),
      affinity: typeof row.affinity === 'number' && Number.isFinite(row.affinity) ? row.affinity : 0,
      team: strList(row.team).length ? sanitizeTeam(strList(row.team)) : [...DEFAULT_TEAM],
      endings: strList(row.endings),
      unlockPoints: typeof row.unlockPoints === 'number' && Number.isFinite(row.unlockPoints) ? row.unlockPoints : 0,
      ascension: typeof row.ascension === 'number' && Number.isFinite(row.ascension) ? Math.max(0, Math.min(9, row.ascension)) : 0,
      relicsSeen: strList(row.relicsSeen),
    }
  } catch {
    return empty
  }
}

export function serializeSiegeSave(save: SiegeSave): string {
  return JSON.stringify(save)
}

/** 合并一局战报进存档：通关章数、成就、图鉴检视都累加去重。 */
export function mergeSiegeRun(save: SiegeSave, report: SiegeReport, seen: string[], now: number, extra: {
  affinity?: number; team?: string[]; ending?: string; score?: number; ascension?: number; relics?: string[]
} = {}): SiegeSave {
  const run: SiegeRun = {
    chapter: report.topicId, at: now, won: report.won, stars: report.stars,
    core: report.core, quizRight: report.quizRight, quizCount: report.quizCount,
    achievements: report.achievements,
  }
  return {
    runs: [...save.runs.filter((one) => !(one.chapter === run.chapter && one.at === now)), run].slice(-SIEGE_LIMIT),
    achievements: [...new Set([...save.achievements, ...report.achievements])],
    codexSeen: [...new Set([...save.codexSeen, ...seen])].slice(-800),
    affinity: save.affinity + (extra.affinity ?? 0),
    team: extra.team?.length ? sanitizeTeam(extra.team) : save.team,
    endings: extra.ending ? [...new Set([...save.endings, extra.ending])] : save.endings,
    unlockPoints: save.unlockPoints + (extra.score ?? 0),
    ascension: extra.ascension ?? save.ascension,
    relicsSeen: [...new Set([...save.relicsSeen, ...(extra.relics ?? [])])],
  }
}

/** 存档汇总：通关章、总星、成就、图鉴检视数，战役地图与成就面板共用。 */
export function siegeSummary(save: SiegeSave) {
  const cleared = new Set(save.runs.filter((one) => one.won).map((one) => one.chapter))
  const stars: Record<string, number> = {}
  for (const run of save.runs) stars[run.chapter] = Math.max(stars[run.chapter] ?? 0, run.stars)
  return {
    cleared: cleared.size,
    chapters: [...cleared].sort(),
    totalStars: Object.values(stars).reduce((a, b) => a + b, 0),
    achievements: save.achievements,
    codexSeen: save.codexSeen.length,
    best: stars,
  }
}

export const SIEGE_STORAGE_KEY = SIEGE_KEY


// ---------------------------------------------------------------- R701 交互层：集火 / 拦截闸 / 换手牌

/** 点画布上路径格里的敌人来切换集火标记：同一只再点一次就取消。 */
export function focusAtCell(state: SiegeState, cell: number): SiegeState {
  if (state.phase !== 'battle' || state.pendingQuiz) return state
  const path = siegePath(state.topicId)
  const idx = path.indexOf(cell)
  if (idx < 0) return state
  const hit = state.enemies
    .filter((one) => one.hp > 0)
    .map((one) => ({ one, d: Math.abs(one.pos - idx) }))
    .filter((x) => x.d <= 1.5)
    .sort((a, b) => a.d - b.d)[0]?.one
  if (!hit) return state
  const next = cloneState(state)
  next.focusUid = next.focusUid === hit.uid ? null : hit.uid
  note(next, next.focusUid ? `集火标记：${enemyBandOf(hit.band).name}（所有塔优先打它）` : '已取消集火标记')
  return next
}

/** 拦截闸只能放在路径格上，且只限布阵期/波间、最多 2 座、带宽够。 */
export function canPlaceBlocker(state: SiegeState, cell: number): boolean {
  if (state.phase !== 'battle' || state.pendingQuiz) return false
  if (!(state.preparing || state.betweenWaves)) return false
  if (state.blockers.length >= BLOCKER_MAX) return false
  if (state.bandwidth < BLOCKER_COST) return false
  if (!Number.isInteger(cell) || cell < 0 || cell >= GRID_W * GRID_H) return false
  if (!siegePath(state.topicId).includes(cell)) return false
  if (state.blockers.some((one) => one.cell === cell)) return false
  return true
}

export function placeBlocker(state: SiegeState, cell: number): SiegeState {
  if (!canPlaceBlocker(state, cell)) return state
  const next = cloneState(state)
  next.bandwidth -= BLOCKER_COST
  next.blockers.push({ uid: `b${next.uid}`, cell, hp: BLOCKER_HP, maxHp: BLOCKER_HP })
  next.uid += 1
  note(next, `拦截闸就位：路径第 ${siegePath(next.topicId).indexOf(cell) + 1} 格，敌人会在此被拦下`)
  return next
}

/** 移除路径格上的拦截闸（退还一半带宽）。 */
export function removeBlocker(state: SiegeState, cell: number): SiegeState {
  const one = state.blockers.find((b) => b.cell === cell)
  if (!one || state.phase !== 'battle' || state.pendingQuiz) return state
  const next = cloneState(state)
  next.blockers = next.blockers.filter((b) => b.cell !== cell)
  next.bandwidth += Math.floor(BLOCKER_COST / 2)
  note(next, '拆除拦截闸，退还一半带宽')
  return next
}

/** 换手牌：花 3 带宽重抽 12 张（战斗中随时可用，检定挂起时不行）。 */
export function canRedrawHand(state: SiegeState): boolean {
  return state.phase === 'battle' && !state.pendingQuiz && state.bandwidth >= REDRAW_COST
}

export function redrawHand(state: SiegeState, codex: CodexCard[]): SiegeState {
  if (!canRedrawHand(state)) return state
  const next = cloneState(state)
  next.bandwidth -= REDRAW_COST
  next.hand = drawHand(codex, next.topicId, next.seed + next.uid * 13 + next.quizCount * 7 + next.tick + 1)
  next.uid += 1
  note(next, `重抽手牌（花 ${REDRAW_COST} 带宽）`)
  return next
}

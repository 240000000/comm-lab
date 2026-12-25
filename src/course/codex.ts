/**
 * 知识图鉴（Codex）：把七本书的 767 屏，一屏不落地现算成一张「知识塔」卡。
 *
 * 这是「覆盖知识点」的地基，硬约束与项目其余引擎一致：
 * - 每张卡的伤害/射程/冷却/能耗，全部由 `viewOfPoint` 在这一屏算出来的**真实读数**派生；
 *   内容包一改，卡面数值跟着改，不手抄一个数字；
 * - 塔的类别由这一屏的字面概念打分决定（六类塔各有一组关键词），不是随手轮转；
 * - 每屏顺带现算一道「知识检定」题（数值命中 / 定义配对 / 结论判断），
 *   767 张卡 = 767 道题，部署、升级、放主动技能时抽出来考，答对才给强化；
 * - 纯函数、零依赖、同输入同输出，能被 npm test 直接 import 对着真包跑。
 *
 * `siege.ts` 只认这一层产出的卡，页面只渲染 `siege.ts` 的战报——三层各自纯函数。
 */

import type { CoursePack, PackPoint } from '../content/schema.ts'
import { viewOfPoint } from '../content/engine.ts'
import { splitReadoutValue } from './challenge.ts'
import { chapterOfPoint } from './arcade.ts'
import type { TowerClass } from './lore.ts'
import { FACTIONS, TOWER_CLASSES } from './lore.ts'
import { packHash } from '../router.ts'

export type QuizKind = 'hit' | 'match' | 'judge'

export type CodexQuiz = {
  kind: QuizKind
  prompt: string
  options: string[]
  answer: number
  hint: string
  href: string
}

export type CodexCard = {
  /** 全站唯一：`包id:屏id`。 */
  id: string
  pointId: string
  packId: string
  title: string
  chapter: string
  faction: string
  tower: TowerClass
  /** 1..5，由理论/硬件/另讲的丰富度现算。 */
  rarity: number
  /** 部署带宽。 */
  cost: number
  /** 基础效果强度（伤害 / 减速量 / 修复量 / 光环量按塔类解释）。 */
  power: number
  /** 射程（格）。 */
  range: number
  /** 冷却（tick）。 */
  cooldown: number
  /** 这一屏现算出来的代表读数数值。 */
  reading: number
  /** 读数原串（带单位）。 */
  readingText: string
  /** 词条：公式、硬件约束、取舍里抽出来的短标签。 */
  affixes: string[]
  /** 协同标签：学派 / 章 / 塔类。 */
  synergy: string[]
  /** 去这一屏自己拖一遍。 */
  href: string
  quiz: CodexQuiz
}

/** 六类塔各自的概念词：字面打分决定一屏归哪类塔，是「内容现算」而非位置轮转。 */
export const TOWER_TERMS: Record<TowerClass, string[]> = {
  amp: ['功率', '增益', '放大', '电平', '信噪比', '幅度', '衰减', '损耗', '峰均', '分贝', '瓦'],
  filter: ['滤波', '卷积', '冲激', '频率响应', '滚降', '均衡', '低通', '窗', '响应', '拖尾', '带限', '平滑', '模糊'],
  mod: ['调制', '边带', '载波', '星座', '映射', '子载波', '频分', '键控', '格雷', '调制度', '解调', '搬移', '复用'],
  code: ['编码', '纠错', '校验', '码率', '汉明', '卷积码', '量化', '压缩', '冗余', '译码', '最小距离', '分组码', '伽马'],
  sync: ['同步', '锁相', '相位', '时钟', '判决', '相关', '序列', '抽头', '定时', '环路', '捕捉', '跟踪', '抽样'],
  array: ['阵列', '多径', '分集', '正交', '矩阵', '自相关', '互相关', '信道', '容量', '扩频', '叠加', '谐波', '频谱'],
}

const TOWER_ORDER: TowerClass[] = ['amp', 'filter', 'mod', 'code', 'sync', 'array']

/** FNV-1a：把一屏的 id 折成稳定的 32 位数，用来打破平手与挑题型，纯确定性。 */
function hashId(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function pointText(point: PackPoint): string {
  return [
    point.title,
    point.question,
    point.conclusion,
    point.theory?.definition,
    point.theory?.formula,
    point.theory?.magnitude,
    point.hardware?.constraint,
    ...(point.hardware?.figures ?? []),
    ...(point.readouts ?? []).map((one) => one.label),
    ...(point.params ?? []).map((one) => one.label),
    ...(point.handsOn ?? []),
    ...(point.tradeoffs ?? []),
  ].join(' ')
}

/** 一屏归哪类塔：六组词面打分，命中长词权重略高；唯一最高分说了算，平手/全不中用 id 哈希均衡兜底。 */
export function towerOfPoint(point: PackPoint): TowerClass {
  const text = pointText(point)
  const scores = TOWER_ORDER.map((tower) => {
    let score = 0
    for (const term of TOWER_TERMS[tower]) {
      if (text.includes(term)) score += 1 + Math.min(2, Math.floor(term.length / 3))
    }
    return { tower, score }
  })
  const max = Math.max(...scores.map((one) => one.score))
  if (max <= 0) return TOWER_ORDER[hashId(point.id) % 6]
  const top = scores.filter((one) => one.score === max).map((one) => one.tower)
  return top.length === 1 ? top[0] : top[hashId(point.id + ':tie') % top.length]
}

/** 稀有度：理论定义/公式/量级、硬件约束、另讲、取舍、参数数量各加一点，夹到 1..5。 */
function rarityOf(point: PackPoint): number {
  let score = 1
  if (point.theory?.definition) score += 1
  if (point.theory?.formula) score += 1
  if (point.theory?.magnitude) score += 1
  if (point.hardware?.constraint) score += 1
  if ((point.alternates ?? []).length > 0) score += 1
  if ((point.tradeoffs ?? []).length > 0) score += 1
  if ((point.params ?? []).length >= 3) score += 1
  return Math.max(1, Math.min(5, Math.round(score / 1.6)))
}

/** 代表读数：优先带 answer 的读数，没有就取第一条能拆出数值的；都拆不出返回 0。 */
function readingOf(point: PackPoint): { value: number; text: string; label: string } {
  try {
    const view = viewOfPoint(point)
    let fallback: { value: number; text: string; label: string } | null = null
    for (const readout of view.readouts) {
      const parts = splitReadoutValue(readout.value)
      if (!parts || !Number.isFinite(parts.value)) continue
      const row = { value: parts.value, text: readout.value.trim(), label: readout.label }
      if (readout.answer) return row
      if (!fallback) fallback = row
    }
    return fallback ?? { value: 0, text: '', label: '' }
  } catch {
    return { value: 0, text: '', label: '' }
  }
}

/** 把任意量级的读数压成 0..12 的加值：log10 压缩，坏值一律 0。 */
function magnitudeBonus(reading: number): number {
  const mag = Math.log10(Math.abs(reading) + 1)
  if (!Number.isFinite(mag)) return 0
  return Math.max(0, Math.min(12, Math.round(mag * 3)))
}

function clip(text: string, max: number): string {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim()
  return flat.length > max ? flat.slice(0, max) + '…' : flat
}

function affixesOf(point: PackPoint): string[] {
  const out: string[] = []
  if (point.theory?.formula) out.push(clip(point.theory.formula, 22))
  if (point.hardware?.constraint) out.push(clip(point.hardware.constraint, 22))
  if (point.tradeoffs?.[0]) out.push(clip(point.tradeoffs[0], 22))
  if (point.theory?.magnitude) out.push(clip(point.theory.magnitude, 22))
  return [...new Set(out.filter(Boolean))].slice(0, 3)
}

/** 数值/机制：全由 rarity、现算读数、塔类派生，保证内容一改数值跟着改。 */
function statsOf(tower: TowerClass, rarity: number, reading: number) {
  const bonus = magnitudeBonus(reading)
  // R698：星级越高越贵——★3 / ★★4 / ★★★6 / ★★★★8 / ★★★★★10，配合塔数上限形成「少而精 vs 多而杂」的取舍。
  const cost = rarity <= 2 ? 2 + rarity : rarity * 2
  // R703：初始（1 级）装置整体削弱——威力、射程、攻速都压下来，让升级与合成更值。
  let power = 3 + rarity + Math.round(bonus * 0.5)
  let range = 1 + Math.floor(rarity / 2)
  let cooldown = Math.max(8, 30 - rarity * 3)
  if (tower === 'amp') { power = Math.round(power * 1.35); range += 1 }
  if (tower === 'filter') { power = Math.round(power * 0.8); cooldown -= 3 }
  if (tower === 'mod') { power = Math.round(power * 0.95); cooldown += 4 }
  if (tower === 'code') { power = Math.round(power * 0.7); range = 3 }
  if (tower === 'sync') { power = Math.round(power * 0.9); range += 1 }
  if (tower === 'array') { power = Math.round(power * 0.75); range = 3 }
  return { cost, power, range, cooldown: Math.max(5, cooldown) }
}

type Draft = Omit<CodexCard, 'quiz'>

function draftOf(pack: CoursePack, point: PackPoint): Draft {
  const tower = towerOfPoint(point)
  const rarity = rarityOf(point)
  const reading = readingOf(point)
  const stats = statsOf(tower, rarity, reading.value)
  const chapter = chapterOfPoint(point)
  const faction = FACTIONS.some((one) => one.id === pack.id) ? pack.id : FACTIONS[0].id
  return {
    id: `${pack.id}:${point.id}`,
    pointId: point.id,
    packId: pack.id,
    title: point.title,
    chapter,
    faction,
    tower,
    rarity,
    ...stats,
    reading: Number.isFinite(reading.value) ? reading.value : 0,
    readingText: reading.text,
    affixes: affixesOf(point),
    synergy: [`f:${faction}`, `ch:${chapter}`, `tw:${tower}`],
    href: packHash(pack.id, point.id),
  }
}

/** 洗牌用的确定性伪随机：由卡 id 派生一颗种子，保证同卡同题。 */
function quizRandom(card: Draft): () => number {
  let state = hashId(card.id) || 1
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(list: T[], random: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** 数值命中：正确值来自这屏现算，干扰值取自同章/全局别屏现算，不足用数值扰动补齐。 */
function hitQuiz(card: Draft, point: PackPoint, pool: Draft[], random: () => number): CodexQuiz | null {
  if (!card.readingText) return null
  const texts = shuffle(
    [...new Set(pool
      .filter((one) => one.id !== card.id && one.readingText && one.readingText !== card.readingText)
      .map((one) => one.readingText))],
    random,
  )
  const distractors = texts.slice(0, 3)
  const unit = splitReadoutValue(card.readingText)?.unit ?? ''
  for (const factor of [2, 0.5, 1.5, 3]) {
    if (distractors.length >= 3) break
    const v = Math.round(card.reading * factor * 1000) / 1000
    if (!Number.isFinite(v)) continue
    const text = `${v}${unit ? ' ' + unit : ''}`
    if (text === card.readingText || distractors.includes(text)) continue
    distractors.push(text)
  }
  if (distractors.length < 3) return null
  const options = shuffle([card.readingText, ...distractors], random)
  const label = readingOf(point).label
  return {
    kind: 'hit',
    prompt: `「${clip(point.title, 30)}」默认参数下，读数「${label}」该命中哪个值？`,
    options,
    answer: options.indexOf(card.readingText),
    hint: clip(point.conclusion, 96),
    href: card.href,
  }
}

/** 定义配对：给一句理论定义/结论，从四个标题里认出它属于哪一屏。 */
function matchQuiz(card: Draft, point: PackPoint, pool: Draft[], random: () => number): CodexQuiz | null {
  const definition = clip(point.theory?.definition ?? point.question, 84)
  if (!definition) return null
  const titles = shuffle(
    [...new Set(pool.filter((one) => one.id !== card.id).map((one) => clip(one.title, 26)))],
    random,
  ).filter((one) => one !== clip(point.title, 26)).slice(0, 3)
  while (titles.length < 3) titles.push(`干扰项 ${titles.length + 1}`)
  const options = shuffle([clip(point.title, 26), ...titles], random)
  return {
    kind: 'match',
    prompt: `哪一屏讲的是：${definition}`,
    options,
    answer: options.indexOf(clip(point.title, 26)),
    hint: clip(point.conclusion, 96),
    href: card.href,
  }
}

/** 结论判断：真陈述是这屏的结论，假陈述借别屏结论张冠李戴。 */
function judgeQuiz(card: Draft, point: PackPoint, pool: Draft[], texts: Map<string, PackPoint>, random: () => number): CodexQuiz | null {
  const truth = clip(point.conclusion, 80)
  if (!truth) return null
  const others = shuffle(pool.filter((one) => one.id !== card.id), random)
  const donor = others.length > 0 ? texts.get(others[0].id) : undefined
  const lie = donor ? clip(donor.conclusion, 80) : '以上结论与这一屏无关'
  const isTrue = hashId(card.id) % 2 === 0
  const statement = isTrue ? truth : lie
  return {
    kind: 'judge',
    prompt: `「${clip(point.title, 28)}」的结论是不是：${statement}`,
    options: ['对，正是这屏的结论', '不对，配错了屏'],
    answer: isTrue ? 0 : 1,
    hint: isTrue ? truth : `那句话其实出自别屏；本屏结论是：${truth}`,
    href: card.href,
  }
}

/**
 * 造整部图鉴：先出 767 张基础卡，再为每张卡现算一道检定题。
 * 题型按屏的现算特征挑：有 answer 读数优先数值命中，有理论定义优先配对，其余判断；
 * 每题都保证四个（或两个）选项、答案下标自洽、解释来自内容包。
 */
export function codexOf(packs: CoursePack[]): CodexCard[] {
  const drafts: Draft[] = []
  const texts = new Map<string, PackPoint>()
  for (const pack of packs) {
    for (const point of pack.points) {
      const draft = draftOf(pack, point)
      drafts.push(draft)
      texts.set(draft.id, point)
    }
  }
  const byChapter = new Map<string, Draft[]>()
  for (const draft of drafts) {
    const list = byChapter.get(draft.chapter) ?? []
    list.push(draft)
    byChapter.set(draft.chapter, list)
  }
  return drafts.map((draft) => {
    const point = texts.get(draft.id)!
    const pool = byChapter.get(draft.chapter) ?? drafts
    const random = quizRandom(draft)
    let quiz: CodexQuiz | null = null
    const prefer = hashId(draft.id) % 3
    const order: QuizKind[] = prefer === 0 ? ['hit', 'match', 'judge'] : prefer === 1 ? ['match', 'hit', 'judge'] : ['judge', 'hit', 'match']
    for (const kind of order) {
      if (kind === 'hit') quiz = hitQuiz(draft, point, pool, random)
      else if (kind === 'match') quiz = matchQuiz(draft, point, pool, random)
      else quiz = judgeQuiz(draft, point, pool, texts, random)
      if (quiz) break
    }
    if (!quiz) {
      quiz = {
        kind: 'judge',
        prompt: `「${clip(point.title, 28)}」讲的是下面这件事吗？${clip(point.conclusion, 70)}`,
        options: ['对', '不对'],
        answer: 0,
        hint: clip(point.conclusion, 96),
        href: draft.href,
      }
    }
    return { ...draft, quiz }
  })
}

export function cardsOfChapter(codex: CodexCard[], topicId: string): CodexCard[] {
  return codex.filter((one) => one.chapter === topicId)
}
export function cardsOfFaction(codex: CodexCard[], faction: string): CodexCard[] {
  return codex.filter((one) => one.faction === faction)
}
export function cardById(codex: CodexCard[], id: string): CodexCard | undefined {
  return codex.find((one) => one.id === id)
}

/** 覆盖统计：页面图鉴与静态闸门共用，一句话说清「767 屏全在」。 */
export type CodexStats = {
  cards: number
  quizzes: number
  factions: number
  chapters: number
  towers: Record<TowerClass, number>
  byChapter: Record<string, number>
  byFaction: Record<string, number>
}
export function codexStats(codex: CodexCard[]): CodexStats {
  const towers = {} as Record<TowerClass, number>
  for (const one of TOWER_CLASSES) towers[one.id] = 0
  const byChapter: Record<string, number> = {}
  const byFaction: Record<string, number> = {}
  let quizzes = 0
  for (const card of codex) {
    towers[card.tower] = (towers[card.tower] ?? 0) + 1
    byChapter[card.chapter] = (byChapter[card.chapter] ?? 0) + 1
    byFaction[card.faction] = (byFaction[card.faction] ?? 0) + 1
    if (card.quiz && card.quiz.options.length >= 2 && card.quiz.answer >= 0) quizzes += 1
  }
  return {
    cards: codex.length,
    quizzes,
    factions: Object.keys(byFaction).length,
    chapters: Object.keys(byChapter).length,
    towers,
    byChapter,
    byFaction,
  }
}

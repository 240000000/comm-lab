/**
 * 十三章闯关小游戏：把七本书的 767 屏按概念词表归到 13 章，每章从内容包现算一组混合题。
 *
 * 硬约束（与项目其余引擎一致）：
 * - 题目、选项、答案、干扰项全部由 `viewOfPoint` 与词表现算，不手抄一道题；内容包一改，题目跟着改；
 * - 纯函数、零依赖、random 可注入，同一章同一 seed 出的题恒定（能复习、能复现）；
 * - 判分、连击计分、通关、本机进度都是纯数据/纯函数，页面不自己算游戏数值。
 *
 * 三种题型各考一样东西：
 * - hit（数值命中）：默认参数下这条 answer 读数该命中哪个值，干扰项取自同章别的屏现算出来的值；
 * - judge（判断）：把同章另一屏的结论张冠李戴，认出这屏真正的结论；
 * - match（配对）：给一条理论定义，从四个标题里认出它属于哪一屏。
 */

import type { CoursePack, PackPoint } from '../content/schema.ts'
import { viewOfPoint } from '../content/engine.ts'
import { splitReadoutValue } from './challenge.ts'
import { scoreSectionRare, TOPICS } from './concepts.ts'
import { createRng } from '../core/rng.ts'
import { packHash } from '../router.ts'

/** 每章一轮出几题；三类轮转，不够就按实际候选数减。 */
export const GAME_ROUND_SIZE = 6
export const GAME_KEY = 'commlab.game.v1'
export const GAME_LIMIT = 60

export type GameKind = 'hit' | 'judge' | 'match'

export type GameQuestion = {
  kind: GameKind
  chapter: string
  pointId: string
  packId: string
  prompt: string
  options: string[]
  answer: number
  /** 答完给的解释：结论或理论要点，从内容包现算。 */
  hint: string
  /** 去这一屏自己拖一遍。 */
  href: string
}

export type GameEntry = { packId: string; point: PackPoint }

export type GameChapter = {
  topicId: string
  title: string
  entries: GameEntry[]
  bookIds: string[]
  pointCount: number
}

export type GameRound = {
  topicId: string
  title: string
  bookIds: string[]
  pointCount: number
  questions: GameQuestion[]
}

/** 归类只读一屏里能被人搜到的字，与 concepts.scoreSectionRare 共用一套词表。 */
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
    ...(point.alternates ?? []).map((one) => one.title + ' ' + one.conclusion),
  ].join(' ')
}

/**
 * 一屏归到哪一章：按词的稀有度加权打分，Top1 说了算；一个词都没命中就归绪论。
 * 词面归类是刻意边界（不引模型、不联网），R686 存档里写明了它的口径。
 */
export function chapterOfPoint(point: PackPoint): string {
  const ranked = scoreSectionRare(pointText(point))
  const top = ranked[0]
  return top && top.score > 0 ? top.topicId : 'ch01'
}

/** 13 章目录：每章带归进来的屏与覆盖到的书，顺序固定按 TOPICS。 */
export function gameChapters(packs: CoursePack[]): GameChapter[] {
  const byTopic = new Map<string, GameEntry[]>()
  for (const topic of TOPICS) byTopic.set(topic.topicId, [])
  for (const pack of packs) {
    for (const point of pack.points) {
      byTopic.get(chapterOfPoint(point))!.push({ packId: pack.id, point })
    }
  }
  return TOPICS.map((topic) => {
    const entries = byTopic.get(topic.topicId) ?? []
    const bookIds = [...new Set(entries.map((one) => one.packId))].sort()
    return { topicId: topic.topicId, title: topic.title, entries, bookIds, pointCount: entries.length }
  })
}

/** 洗牌：Fisher–Yates，random 注入，测试里给固定序列就能复现。 */
function shuffle<T>(list: T[], random: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

type HitCandidate = {
  entry: GameEntry
  label: string
  value: number
  text: string
  unit: string
  conclusion: string
}

/** 命中题候选：answer 读数能拆出有限数值才算，坏屏直接跳过不拖垮整章。 */
function hitCandidates(entries: GameEntry[]): HitCandidate[] {
  const out: HitCandidate[] = []
  for (const entry of entries) {
    try {
      const view = viewOfPoint(entry.point)
      for (const readout of view.readouts) {
        if (!readout.answer) continue
        const parts = splitReadoutValue(readout.value)
        if (!parts || !Number.isFinite(parts.value)) continue
        out.push({
          entry,
          label: readout.label,
          value: parts.value,
          text: readout.value.trim(),
          unit: parts.unit,
          conclusion: view.conclusion,
        })
        break
      }
    } catch {
      // 表达式算不出来的屏不进题库
    }
  }
  return out
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? flat.slice(0, max) + '…' : flat
}

/** 数值命中：正确值来自这屏现算，干扰值来自同章别的屏现算，凑不够再用数值扰动补齐。 */
function hitQuestion(candidate: HitCandidate, pool: HitCandidate[], random: () => number): GameQuestion | null {
  const others = pool
    .filter((one) => one.entry.point.id !== candidate.entry.point.id && one.value !== candidate.value)
    .map((one) => one.text)
  const seen = new Set([candidate.text, ...others])
  const distractors: string[] = []
  for (const text of shuffle([...new Set(others)], random)) {
    if (distractors.length >= 3) break
    if (!seen.has(text)) continue
    seen.delete(text)
    distractors.push(text)
  }
  // 同章不同值不足三条时用同一答案的数值扰动补齐（仍然从现算值派生，不手抄）。
  for (const factor of [2, 0.5, 1.5]) {
    if (distractors.length >= 3) break
    const value = Math.round(candidate.value * factor * 1000) / 1000
    const text = `${Number.isFinite(value) ? value : 0}${candidate.unit ? ' ' + candidate.unit : ''}`
    if (text === candidate.text || distractors.includes(text)) continue
    distractors.push(text)
  }
  if (distractors.length < 3) return null
  const options = shuffle([candidate.text, ...distractors], random)
  return {
    kind: 'hit',
    chapter: '',
    pointId: candidate.entry.point.id,
    packId: candidate.entry.packId,
    prompt: `「${clip(candidate.entry.point.title, 30)}」默认参数下，读数「${candidate.label}」该命中哪个值？`,
    options,
    answer: options.indexOf(candidate.text),
    hint: clip(candidate.conclusion, 90),
    href: packHash(candidate.entry.packId, candidate.entry.point.id),
  }
}

/** 判断：真陈述是这屏的结论，假陈述借同章另一屏的结论张冠李戴。 */
function judgeQuestion(
  entry: GameEntry,
  entries: GameEntry[],
  trueOrFalse: boolean,
  random: () => number,
): GameQuestion | null {
  const others = entries.filter((one) => one.point.id !== entry.point.id)
  if (others.length === 0) return null
  const donor = others[Math.floor(random() * others.length)]
  const statement = trueOrFalse ? clip(entry.point.conclusion, 76) : clip(donor.point.conclusion, 76)
  if (!statement || statement === clip(entry.point.conclusion, 76) && !trueOrFalse) return null
  const options = ['对，就是这屏的结论', '不对，配错了屏']
  return {
    kind: 'judge',
    chapter: '',
    pointId: entry.point.id,
    packId: entry.packId,
    prompt: `「${clip(entry.point.title, 30)}」的结论是不是：${statement}`,
    options,
    answer: trueOrFalse ? 0 : 1,
    hint: trueOrFalse
      ? clip(entry.point.conclusion, 90)
      : `这句话其实出自「${clip(donor.point.title, 24)}」；本屏结论是：${clip(entry.point.conclusion, 70)}`,
    href: packHash(entry.packId, entry.point.id),
  }
}

/** 配对：给一条理论定义，从四个标题里认出它属于哪一屏。 */
function matchQuestion(entry: GameEntry, entries: GameEntry[], random: () => number): GameQuestion | null {
  const definition = clip(entry.point.theory?.definition ?? entry.point.question, 76)
  if (!definition) return null
  const others = entries.filter((one) => one.point.id !== entry.point.id)
  if (others.length < 3) return null
  const titles = shuffle(others, random)
    .slice(0, 3)
    .map((one) => clip(one.point.title, 26))
  const options = shuffle([clip(entry.point.title, 26), ...titles], random)
  const correct = options.indexOf(clip(entry.point.title, 26))
  return {
    kind: 'match',
    chapter: '',
    pointId: entry.point.id,
    packId: entry.packId,
    prompt: `哪屏讲的是：${definition}`,
    options,
    answer: correct,
    hint: clip(entry.point.conclusion, 90),
    href: packHash(entry.packId, entry.point.id),
  }
}

/**
 * 一章一轮：三类题型轮转，seed 决定洗牌，同章同 seed 恒定。
 * 章号写进 seed，所以十三章互不串题；不传 seed 时用章号做默认值，页面不用记随机状态。
 */
export function gameRound(
  chapters: GameChapter[],
  topicId: string,
  seed = 0,
): GameRound {
  const chapter = chapters.find((one) => one.topicId === topicId)
  if (!chapter) return { topicId, title: '', bookIds: [], pointCount: 0, questions: [] }
  const random = createRng((seed || 1) * 7919 + TOPICS.findIndex((t) => t.topicId === topicId) * 104729).next
  const pool = hitCandidates(chapter.entries)
  const hitPool = shuffle(pool, random)
  const judgePool = shuffle(chapter.entries, random)
  const matchPool = shuffle(chapter.entries.filter((one) => one.point.theory?.definition), random)
  const kinds: GameKind[] = ['hit', 'judge', 'match']
  const questions: GameQuestion[] = []
  let hi = 0
  let ji = 0
  let mi = 0
  for (let i = 0; i < GAME_ROUND_SIZE; i += 1) {
    const kind = kinds[i % kinds.length]
    let question: GameQuestion | null = null
    for (let attempt = 0; attempt < 12 && !question; attempt += 1) {
      if (kind === 'hit') {
        const candidate = hitPool[hi % Math.max(1, hitPool.length)]
        hi += 1
        if (candidate) question = hitQuestion(candidate, pool, random)
      } else if (kind === 'judge') {
        const entry = judgePool[ji % Math.max(1, judgePool.length)]
        ji += 1
        if (entry) question = judgeQuestion(entry, chapter.entries, (i + attempt) % 2 === 0, random)
      } else {
        const entry = matchPool[mi % Math.max(1, matchPool.length)]
        mi += 1
        if (entry) question = matchQuestion(entry, chapter.entries, random)
      }
    }
    if (question) questions.push({ ...question, chapter: topicId })
  }
  return {
    topicId,
    title: chapter.title,
    bookIds: chapter.bookIds,
    pointCount: chapter.pointCount,
    questions,
  }
}

/** 判分：只认选项下标，越界、NaN 一律判错。 */
export function judgeAnswer(question: GameQuestion, choice: number): boolean {
  return Number.isInteger(choice) && choice >= 0 && choice < question.options.length && choice === question.answer
}

export type GameScore = {
  correct: number
  total: number
  score: number
  maxCombo: number
  cleared: boolean
  stars: number
}

/** 连击计分：连对第 k 题得 10 + 2·(k−1)，答错断连击；六题对五题通关，星级按正确率。 */
export function scoreRound(results: boolean[]): GameScore {
  let score = 0
  let combo = 0
  let maxCombo = 0
  let correct = 0
  for (const right of results) {
    if (right) {
      correct += 1
      combo += 1
      maxCombo = Math.max(maxCombo, combo)
      score += 10 + 2 * (combo - 1)
    } else {
      combo = 0
    }
  }
  const total = results.length
  const cleared = total > 0 && correct >= Math.max(1, total - 1)
  const stars = total === 0 ? 0 : correct === total ? 3 : cleared ? 2 : correct >= Math.ceil(total / 2) ? 1 : 0
  return { correct, total, score, maxCombo, cleared, stars }
}

export type GameRun = {
  chapter: string
  at: number
  correct: number
  total: number
  score: number
  stars: number
}

function isRun(value: unknown): value is GameRun {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  const count = (key: string) => typeof row[key] === 'number' && Number.isInteger(row[key]) && (row[key] as number) >= 0
  return (
    typeof row.chapter === 'string' && /^ch\d\d$/.test(row.chapter) &&
    typeof row.at === 'number' && Number.isFinite(row.at) && row.at >= 0 &&
    count('correct') && count('total') && count('score') && count('stars') &&
    (row.total as number) > 0 && (row.correct as number) <= (row.total as number) && (row.stars as number) <= 3
  )
}

/** 读进度：坏 JSON、坏字段一律当没玩过。 */
export function parseGameLog(raw: string | null): GameRun[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isRun) : []
  } catch {
    return []
  }
}

export function serializeGameLog(log: GameRun[]): string {
  return JSON.stringify(log)
}

/** 追加一轮；超上限丢最旧。 */
export function appendGameRun(log: GameRun[], run: GameRun, limit = GAME_LIMIT): GameRun[] {
  if (!isRun(run)) return [...log]
  const next = [...log, run]
  return next.length > limit ? next.slice(next.length - limit) : next
}

export type GameChapterRecord = { chapter: string; runs: number; bestScore: number; bestStars: number; cleared: boolean }
export type GameSummary = { rounds: number; cleared: number; chapters: GameChapterRecord[]; recent: GameRun[] }

/** 汇总：总轮数、通关章数、每章最好成绩、最近五轮。 */
export function gameSummary(log: GameRun[]): GameSummary {
  const runs = log.filter(isRun)
  const byChapter = new Map<string, GameChapterRecord>()
  for (const run of runs) {
    const row = byChapter.get(run.chapter) ?? { chapter: run.chapter, runs: 0, bestScore: 0, bestStars: 0, cleared: false }
    row.runs += 1
    row.bestScore = Math.max(row.bestScore, run.score)
    row.bestStars = Math.max(row.bestStars, run.stars)
    row.cleared = row.cleared || run.stars >= 2
    byChapter.set(run.chapter, row)
  }
  return {
    rounds: runs.length,
    cleared: [...byChapter.values()].filter((one) => one.cleared).length,
    chapters: [...byChapter.values()].sort((a, b) => a.chapter.localeCompare(b.chapter)),
    recent: [...runs].sort((a, b) => b.at - a.at).slice(0, 5),
  }
}

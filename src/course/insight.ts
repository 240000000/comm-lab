/**
 * 知识点深度融合层（R691）：把 780 屏从「背景文字」变成「数值来源、天赋解锁与战术资源」。
 *
 * 三件事都在这一层现算，不手填：
 *  1. 天赋树：六类塔 × 两阶 + 三幕共 15 个节点，解锁条件 = 图鉴里**真看过**该组多少屏；
 *     解锁后的加成按该组代表屏的真实读数 `reading` 现算派生（log10 压缩，与 codex.ts 同源）。
 *  2. 遗物锚点：每条遗物按 `lore` 知识点关键词，从 780 屏里找最贴合的一屏，
 *     卡面显示这一屏的真实读数与「去这一屏」链接，规则不再凭空而来。
 *  3. 检定战术：答对检定按题目类型与塔类产出可消耗的「洞察标记」，把答题变成战斗内资源。
 */
import type { CodexCard, CodexQuiz } from './codex.ts'
import { TOWER_CLASSES, type TowerClass } from './lore.ts'
import type { Relic } from './relics.ts'

function hashId(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/** 与 codex.ts 的 magnitudeBonus 同源：任意量级读数压成 0..12 的加值。 */
function magnitudeBonus(reading: number): number {
  const mag = Math.log10(Math.abs(reading) + 1)
  return Number.isFinite(mag) ? Math.max(0, Math.min(12, Math.round(mag * 3))) : 0
}

export type InsightAnchor = {
  cardId: string
  title: string
  readingText: string
  reading: number
  href: string
}

function anchorOf(codex: CodexCard[], cards: string[]): InsightAnchor {
  // 代表屏：该组里读数绝对值最大的那屏，平手用 id 哈希打破，保证确定性。
  const ids = new Set(cards)
  const pool = codex.filter((one) => ids.has(one.id))
  const best = [...pool].sort((a, b) =>
    Math.abs(b.reading) - Math.abs(a.reading) || hashId(a.id) - hashId(b.id))[0]
  return best
    ? { cardId: best.id, title: best.title, readingText: best.readingText, reading: best.reading, href: best.href }
    : { cardId: '', title: '', readingText: '', reading: 0, href: '#/pack' }
}

export type InsightHook = 'damage' | 'towerDamage' | 'range' | 'counter' | 'quizEnergy'
  | 'startBandwidth' | 'coreMax' | 'waveEnergy'

export type InsightNode = {
  id: string
  name: string
  glyph: string
  desc: string
  group: string
  cards: string[]
  required: number
  hook: InsightHook
  value: number
  tower?: TowerClass
  anchor: InsightAnchor
}

export type InsightBonus = {
  damage: number
  towerDamage: Partial<Record<TowerClass, number>>
  range: number
  counter: number
  quizEnergy: number
  startBandwidth: number
  coreMax: number
  waveEnergy: number
  unlocked: string[]
}

export function emptyInsight(): InsightBonus {
  return {
    damage: 0, towerDamage: {}, range: 0, counter: 0, quizEnergy: 0,
    startBandwidth: 0, coreMax: 0, waveEnergy: 0, unlocked: [],
  }
}

const TOWER_HOOKS: Array<[InsightHook, string]> = [
  ['towerDamage', '伤害'], ['range', '射程'], ['counter', '克制'], ['quizEnergy', '检定能量'],
]

/**
 * 天赋树：六类塔各两阶（初阶看 2 屏、进阶看 5 屏），三幕各一条（看 8 屏）。
 * 加成幅度由代表屏真实读数派生，屏数决定 required，全部从 codex 现算。
 */
export function insightTree(codex: CodexCard[]): InsightNode[] {
  const nodes: InsightNode[] = []
  for (const cls of TOWER_CLASSES) {
    const cards = codex.filter((one) => one.tower === cls.id).map((one) => one.id)
    for (let tier = 0; tier < 2; tier += 1) {
      const [hook, hookName] = TOWER_HOOKS[(hashId(`${cls.id}:${tier}`) + tier) % TOWER_HOOKS.length]
      const anchor = anchorOf(codex, cards)
      const scale = 1 + tier
      const raw = magnitudeBonus(anchor.reading)
      const value = hook === 'quizEnergy' || hook === 'towerDamage'
        ? Math.round((hook === 'quizEnergy' ? 0.6 : 0.008) * raw * scale * 10) / 10
        : Math.round((hook === 'range' ? 0.03 : 0.004) * raw * scale * 100) / 100
      nodes.push({
        id: `${cls.id}-t${tier}`,
        name: `${cls.name}${tier === 0 ? '·初识' : '·精研'}`,
        glyph: cls.glyph,
        desc: `看过 ${cards.length} 屏${cls.short}知识点中的 ${tier === 0 ? 2 : 5} 屏，解锁${hookName}加成（由「${anchor.title}」真实读数 ${anchor.readingText || '—'} 派生）`,
        group: cls.name,
        cards,
        required: Math.min(cards.length, tier === 0 ? 2 : 5),
        hook,
        value: Math.max(value, hook === 'quizEnergy' ? 1 : 0.01),
        tower: hook === 'towerDamage' ? cls.id : undefined,
        anchor,
      })
    }
  }
  // 三幕与 lore.ts 的 CHAPTER_LORE.act 完全同源：ch01-04 / ch05-09 / ch10-13。
  const actRanges = [/^ch0[1-4]$/, /^ch0[5-9]$/, /^ch1[0-3]$/]
  const actHooks: Array<[InsightHook, string]> = [
    ['startBandwidth', '起始带宽'], ['coreMax', '相干度上限'], ['waveEnergy', '每波能量'],
  ]
  for (let at = 0; at < actRanges.length; at += 1) {
    const cards = codex.filter((one) => actRanges[at].test(one.chapter)).map((one) => one.id)
    const anchor = anchorOf(codex, cards)
    const [hook, hookName] = actHooks[at]
    const value = Math.max(1, Math.round(magnitudeBonus(anchor.reading) * (at === 2 ? 0.8 : 0.5)))
    nodes.push({
      id: `act-${at + 1}`,
      name: `第 ${at + 1} 幕·通读`,
      glyph: '✧',
      desc: `第 ${at + 1} 幕看过 8 屏，解锁${hookName}（锚定「${anchor.title}」读数 ${anchor.readingText || '—'}）`,
      group: `第 ${at + 1} 幕`,
      cards,
      required: Math.min(cards.length, 8),
      hook,
      value,
      anchor,
    })
  }
  return nodes
}

/** 图鉴检视进度 → 已解锁节点与一张加成表；引擎只读这张表。 */
export function insightBonus(codex: CodexCard[], seen: string[]): { bonus: InsightBonus; nodes: Array<InsightNode & { seen: number; unlocked: boolean }> } {
  const seenSet = new Set(seen)
  const bonus = emptyInsight()
  const nodes = insightTree(codex).map((node) => {
    const count = node.cards.filter((id) => seenSet.has(id)).length
    const unlocked = count >= node.required && node.required > 0
    if (!unlocked) return { ...node, seen: count, unlocked }
    bonus.unlocked.push(node.id)
    switch (node.hook) {
      case 'damage': bonus.damage += node.value; break
      case 'towerDamage':
        if (node.tower) bonus.towerDamage[node.tower] = (bonus.towerDamage[node.tower] ?? 0) + node.value
        break
      case 'range': bonus.range += node.value; break
      case 'counter': bonus.counter += node.value; break
      case 'quizEnergy': bonus.quizEnergy += node.value; break
      case 'startBandwidth': bonus.startBandwidth += node.value; break
      case 'coreMax': bonus.coreMax += node.value; break
      case 'waveEnergy': bonus.waveEnergy += node.value; break
    }
    return { ...node, seen: count, unlocked }
  })
  return { bonus, nodes }
}

// ---------------------------------------------------------------- 遗物教材锚点

/** lore 里的知识点词 → 屏的标题/词条/协同标签打分，挑最贴合的一屏。 */
export function relicAnchor(relic: Relic, codex: CodexCard[]): InsightAnchor {
  const terms = [...new Set(relic.lore.replace(/[，。：、（）()]/g, ' ').split(/\s+/).filter((one) => one.length >= 2))]
  let best: CodexCard | undefined
  let bestScore = -1
  for (const card of codex) {
    const hay = `${card.title} ${card.affixes.join(' ')} ${card.synergy.join(' ')}`
    let score = 0
    for (const term of terms) if (hay.includes(term)) score += 3
    for (const ch of relic.lore) if (card.title.includes(ch)) score += 0.2
    score += (hashId(`${relic.id}:${card.id}`) % 100) / 1000 // 平手打破
    if (score > bestScore) { bestScore = score; best = card }
  }
  return best
    ? { cardId: best.id, title: best.title, readingText: best.readingText, reading: best.reading, href: best.href }
    : { cardId: '', title: '', readingText: '', reading: 0, href: '#/pack' }
}

// ---------------------------------------------------------------- 检定战术资源

export type InsightTokenKind = 'pierce' | 'slow' | 'chain' | 'shield' | 'refund' | 'surge'

export type InsightToken = {
  id: string
  kind: InsightTokenKind
  name: string
  glyph: string
  desc: string
  cardId: string
  title: string
}

export const TOKEN_KINDS: Record<InsightTokenKind, { name: string; glyph: string; desc: string }> = {
  pierce: { name: '破甲洞察', glyph: '◈', desc: '消耗后 8 秒全塔伤害 +25%' },
  slow: { name: '缓滞洞察', glyph: '❄', desc: '消耗后全场敌人减速 6 秒' },
  chain: { name: '连锁洞察', glyph: '≋', desc: '消耗后立刻对全场敌人造成一次连锁伤害' },
  shield: { name: '护壳洞察', glyph: '▣', desc: '消耗后把全场知识塔的护盾补到上限 12' },
  refund: { name: '回收洞察', glyph: '↻', desc: '消耗后立刻返还 14 带宽' },
  surge: { name: '相干洞察', glyph: '✦', desc: '消耗后 8 秒全塔伤害 ×1.6' },
}

const TOWER_TOKEN: Record<TowerClass, InsightTokenKind> = {
  amp: 'pierce', filter: 'slow', mod: 'chain', code: 'shield', sync: 'refund', array: 'surge',
}

/** 答对哪道题，就拿到哪一屏对应的战术标记：知识点直接决定战斗资源。 */
export function quizTactic(quiz: CodexQuiz, card: CodexCard): InsightToken {
  const kind = TOWER_TOKEN[card.tower]
  const info = TOKEN_KINDS[kind]
  return {
    id: `${card.id}:${quiz.kind}:${kind}`,
    kind,
    name: info.name,
    glyph: info.glyph,
    desc: info.desc,
    cardId: card.id,
    title: card.title,
  }
}

/**
 * 局内构筑层：每波清空三选一「战术遗物」，一局之内攒出一套自己的 build。
 *
 * 借鉴主流 Roguelike 的「遗物被动改规则」：遗物不是数值贴纸，而是改带宽成本、克制倍率、
 * 检定收益、波次补给、塔类机制等规则；Boss 遗物更强但带明确负面，逼玩家权衡。
 * 每条遗物都带 `lore`（对应的教材知识点），R691 会把这一层与 780 屏现算挂钩。
 * 全部效果汇总成一张 RelicBonus，战斗引擎只读这张表，不散落 if-else。
 */
import type { TowerClass } from './lore.ts'

export type RelicRarity = 'common' | 'rare' | 'boss'

export type Relic = {
  id: string
  name: string
  glyph: string
  rarity: RelicRarity
  desc: string
  /** 教学落点：这条规则在通信原理里对应哪一屏/哪个知识点。 */
  lore: string
  /** 效果作用点，决定汇总时进哪个字段。 */
  hook: 'damage' | 'towerDamage' | 'range' | 'counter' | 'quizEnergy' | 'comboStep'
    | 'waveBandwidth' | 'waveEnergy' | 'coreOnKill' | 'energyRegen' | 'costScale'
    | 'splash' | 'shieldOnWave' | 'quizCharges' | 'slowOnHit'
  value: number
  tower?: TowerClass
  drawback?: string
}

export type RelicBonus = {
  damage: number
  towerDamage: Partial<Record<TowerClass, number>>
  range: number
  counter: number
  quizEnergy: number
  comboStep: number
  waveBandwidth: number
  waveEnergy: number
  coreOnKill: number
  energyRegen: number
  costScale: number
  splash: number
  shieldOnWave: number
  quizCharges: number
  slowOnHit: number
  drawbacks: string[]
}

export const RELICS: Relic[] = [
  // ---- 通用小增益（common）----
  { id: 'matched-load', name: '匹配负载', glyph: '⌁', rarity: 'common', desc: '全塔伤害 +8%', lore: '最大功率传输：负载匹配时功率才全给出去', hook: 'damage', value: 0.08 },
  { id: 'eye-diagram', name: '睁开的眼图', glyph: '◉', rarity: 'common', desc: '全塔射程 +0.5 格', lore: '眼图张开越大，判决时刻看得越远', hook: 'range', value: 0.5 },
  { id: 'guard-band', name: '保护间隔', glyph: '▤', rarity: 'common', desc: '每波补给 +4 带宽', lore: 'OFDM 循环前缀留出保护间隔，换来抗多径的余量', hook: 'waveBandwidth', value: 4 },
  { id: 'agc', name: '自动增益', glyph: '▲', rarity: 'common', desc: '每 tick 额外 +0.08 能量', lore: 'AGC 把起伏的信号拉回工作区', hook: 'energyRegen', value: 0.08 },
  { id: 'parity-bit', name: '校验位', glyph: '▣', rarity: 'common', desc: '知识检定答对额外 +6 能量', lore: '汉明码多出的一位是拿来查错的，也是拿来换资源的', hook: 'quizEnergy', value: 6 },
  { id: 'interleaver', name: '交织器', glyph: '≋', rarity: 'common', desc: '部署成本 −1 带宽', lore: '交织把突发误码拆散，等于降低了纠错代价', hook: 'costScale', value: -1 },
  { id: 'matched-filter', name: '匹配滤波器', glyph: '◇', rarity: 'common', desc: '克制倍率 +0.12', lore: '匹配滤波在采样时刻给出最大信噪比', hook: 'counter', value: 0.12 },
  { id: 'cyclic-prefix', name: '循环前缀', glyph: '↻', rarity: 'common', desc: '每波给全塔 +6 护盾', lore: 'CP 用一段冗余换掉码间串扰', hook: 'shieldOnWave', value: 6 },
  { id: 'step-size', name: '细量化台阶', glyph: '▥', rarity: 'common', desc: '连击每层额外 +0.015 伤害', lore: '量化级数越细，误差越小', hook: 'comboStep', value: 0.015 },
  { id: 'diversity', name: '分集接收', glyph: '❖', rarity: 'common', desc: '击杀回 +0.6 相干度', lore: '分集把多条独立路径合起来对抗衰落', hook: 'coreOnKill', value: 0.6 },
  // ---- 塔类专精（common / rare）----
  { id: 'power-amp', name: '功率放大管', glyph: '▲', rarity: 'common', desc: '放大塔伤害 +22%', lore: '功放把小信号推到大功率，代价是噪声一起放大', hook: 'towerDamage', tower: 'amp', value: 0.22 },
  { id: 'lowpass', name: '理想低通', glyph: '◈', rarity: 'common', desc: '滤波塔伤害 +22%', lore: '理想低通切掉带外，也带来 sinc 拖尾', hook: 'towerDamage', tower: 'filter', value: 0.22 },
  { id: 'qam-constellation', name: '星座扩展', glyph: '✺', rarity: 'common', desc: '调制塔伤害 +20%', lore: '阶数越高星座越密，抗噪越差', hook: 'towerDamage', tower: 'mod', value: 0.2 },
  { id: 'convolutional', name: '卷积记忆', glyph: '▣', rarity: 'common', desc: '编码塔伤害 +22%', lore: '卷积码把历史比特编进当前输出', hook: 'towerDamage', tower: 'code', value: 0.22 },
  { id: 'pll', name: '锁相环', glyph: '⌁', rarity: 'common', desc: '同步塔伤害 +22%', lore: 'PLL 追着相位跑，失锁就是频偏', hook: 'towerDamage', tower: 'sync', value: 0.22 },
  { id: 'phased-array', name: '相控阵', glyph: '❖', rarity: 'common', desc: '阵列塔伤害 +22%', lore: '相控阵靠相位差把波束转向', hook: 'towerDamage', tower: 'array', value: 0.22 },
  { id: 'splash-kernel', name: '扩散卷积核', glyph: '▦', rarity: 'rare', desc: '溅射半径 +0.8', lore: '图像卷积核越大，一个点影响越多邻域', hook: 'splash', value: 0.8 },
  { id: 'soft-decision', name: '软判决', glyph: '◎', rarity: 'rare', desc: '每波答对奖励次数 +1', lore: '软判决比硬判决多留了置信度信息', hook: 'quizCharges', value: 1 },
  { id: 'raised-cosine', name: '升余弦滚降', glyph: '∿', rarity: 'rare', desc: '命中附带 40 tick 减速', lore: '滚降系数压掉码间串扰，代价是带宽变宽', hook: 'slowOnHit', value: 40 },
  { id: 'shannon-bound', name: '香农上限', glyph: '⇄', rarity: 'rare', desc: '全塔伤害 +14%、克制 +0.1', lore: '香农给出容量的天花板，也指明该怎么逼近它', hook: 'damage', value: 0.14 },
  { id: 'ofdm-subcarriers', name: '子载波组', glyph: '✺', rarity: 'rare', desc: '每波补给 +6 能量', lore: 'OFDM 把一条信道拆成许多正交子载波', hook: 'waveEnergy', value: 6 },
  { id: 'viterbi', name: '维特比路径', glyph: '⌁', rarity: 'rare', desc: '连击每层额外 +0.03 伤害', lore: '维特比在网格图里挑一条最可能的路径', hook: 'comboStep', value: 0.03 },
  { id: 'kalman', name: '递推估计', glyph: '△', rarity: 'rare', desc: '每 tick 额外 +0.14 能量', lore: '卡尔曼用上一步的估计推下一步', hook: 'energyRegen', value: 0.14 },
  { id: 'hamming-window', name: '汉明窗', glyph: '▤', rarity: 'rare', desc: '全塔射程 +0.8 格', lore: '加窗压低频谱泄漏，主瓣会变宽', hook: 'range', value: 0.8 },
  // ---- Boss 遗物：强但带明确负面（++-）----
  { id: 'high-order-qam', name: '高阶 QAM', glyph: '✦', rarity: 'boss', desc: '全塔伤害 +35%', lore: '256QAM 频谱效率高，但对 EVM 极其敏感', hook: 'damage', value: 0.35, drawback: '相干度上限 −20' },
  { id: 'over-sampling', name: '过采样核心', glyph: '✦', rarity: 'boss', desc: '克制倍率 +0.3', lore: '过采样把量化噪声摊到更宽的频带', hook: 'counter', value: 0.3, drawback: '部署成本 +2 带宽' },
  { id: 'max-likelihood', name: '最大似然', glyph: '✦', rarity: 'boss', desc: '知识检定答对额外 +16 能量、每波答对奖励 +1 次', lore: '最大似然在已知噪声分布下才是最优判决', hook: 'quizEnergy', value: 16, drawback: '敌方血量 +15%' },
  { id: 'wideband-array', name: '宽带阵列', glyph: '✦', rarity: 'boss', desc: '全塔射程 +1.4、溅射 +0.6', lore: '阵列孔径越大波束越窄，宽带下却难保持', hook: 'range', value: 1.4, drawback: '每波补给 −4 带宽' },
  { id: 'error-propagation', name: '误差扩散', glyph: '✦', rarity: 'boss', desc: '连击每层额外 +0.05 伤害', lore: '反馈结构里一个错会一路传下去', hook: 'comboStep', value: 0.05, drawback: '击杀不再回能量' },
  { id: 'coherent-core', name: '相干核', glyph: '✦', rarity: 'boss', desc: '每波补给 +10 带宽、+8 能量', lore: '相干解调要一路稳定的参考载波', hook: 'waveBandwidth', value: 10, drawback: '相干度上限 −15' },
]

export function relicOf(id: string): Relic | undefined {
  return RELICS.find((one) => one.id === id)
}

/** 汇总一局持有的遗物：所有规则改写集中在这一张表里，引擎只读不加 if-else。 */
export function relicBonus(ids: string[]): RelicBonus {
  const bonus: RelicBonus = {
    damage: 0, towerDamage: {}, range: 0, counter: 0, quizEnergy: 0, comboStep: 0,
    waveBandwidth: 0, waveEnergy: 0, coreOnKill: 0, energyRegen: 0, costScale: 0,
    splash: 0, shieldOnWave: 0, quizCharges: 0, slowOnHit: 0, drawbacks: [],
  }
  for (const id of new Set(ids)) {
    const relic = relicOf(id)
    if (!relic) continue
    switch (relic.hook) {
      case 'damage': bonus.damage += relic.value; break
      case 'towerDamage':
        if (relic.tower) bonus.towerDamage[relic.tower] = (bonus.towerDamage[relic.tower] ?? 0) + relic.value
        break
      case 'range': bonus.range += relic.value; break
      case 'counter': bonus.counter += relic.value; break
      case 'quizEnergy': bonus.quizEnergy += relic.value; if (relic.id === 'max-likelihood') bonus.quizCharges += 1; break
      case 'comboStep': bonus.comboStep += relic.value; break
      case 'waveBandwidth': bonus.waveBandwidth += relic.value; break
      case 'waveEnergy': bonus.waveEnergy += relic.value; break
      case 'coreOnKill': bonus.coreOnKill += relic.value; break
      case 'energyRegen': bonus.energyRegen += relic.value; break
      case 'costScale': bonus.costScale += relic.value; break
      case 'splash': bonus.splash += relic.value; break
      case 'shieldOnWave': bonus.shieldOnWave += relic.value; break
      case 'quizCharges': bonus.quizCharges += relic.value; break
      case 'slowOnHit': bonus.slowOnHit += relic.value; break
    }
    if (relic.id === 'shannon-bound') bonus.counter += 0.1
    if (relic.id === 'wideband-array') bonus.splash += 0.6
    if (relic.id === 'coherent-core') bonus.waveEnergy += 8
    if (relic.drawback) bonus.drawbacks.push(relic.drawback)
  }
  return bonus
}

function hashId(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/**
 * 每波清空后的三选一：去掉已持有的，按 seed 与波次确定性抽取；
 * 末波/精英波才有机会出 Boss 遗物（强但带代价），且同一次不重复。
 */
export function relicOffer(owned: string[], seed: number, wave: number, elite: boolean, allowedBoss: string[] = []): Relic[] {
  const held = new Set(owned)
  const pool = RELICS.filter((one) => !held.has(one.id)
    && (one.rarity !== 'boss' || (elite && allowedBoss.includes(one.id))))
  const base = hashId(`${seed}:${wave}:${elite ? 1 : 0}:offer`)
  const picked: Relic[] = []
  const used = new Set<number>()
  for (let i = 0; i < 3 && picked.length < 3; i += 1) {
    let cursor = (base + i * 7919) % Math.max(1, pool.length)
    let guard = 0
    while (used.has(cursor) && guard < pool.length) { cursor = (cursor + 1) % pool.length; guard += 1 }
    if (used.has(cursor)) break
    used.add(cursor)
    if (pool[cursor]) picked.push(pool[cursor])
  }
  return picked
}

/** 解锁层级：局末分数换解锁点，逐组把 Boss 遗物放进池子（参考主流 Roguelite 的永久解锁）。 */
export const UNLOCK_TIERS: Array<{ points: number; relics: string[]; name: string }> = [
  { points: 0, relics: [], name: '初始遗物池' },
  { points: 40, relics: ['high-order-qam'], name: '解锁：高阶 QAM' },
  { points: 100, relics: ['over-sampling', 'max-likelihood'], name: '解锁：过采样核心 / 最大似然' },
  { points: 180, relics: ['wideband-array', 'error-propagation', 'coherent-core'], name: '解锁：宽带阵列 / 误差扩散 / 相干核' },
]

export function unlockedRelics(points: number): string[] {
  return UNLOCK_TIERS.filter((one) => points >= one.points).flatMap((one) => one.relics)
}

export function unlockTier(points: number): { tier: number; next: number | null } {
  let tier = 0
  for (let i = 0; i < UNLOCK_TIERS.length; i += 1) if (points >= UNLOCK_TIERS[i].points) tier = i
  const next = tier + 1 < UNLOCK_TIERS.length ? UNLOCK_TIERS[tier + 1].points : null
  return { tier, next }
}

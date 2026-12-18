/**
 * 答题卡图形的白名单与校验。
 *
 * 模型只允许返回这里列出的几种图；任何一项不合规就整体判 null，界面改成
 * 一句「画不了」，绝不把半个图硬画出来。物理与排版都不在这里，这里只做
 * 「什么样的数才算数」。
 */

export const DIAGRAM_KINDS = ['psk-time', 'fsk-time', 'constellation', 'eye', 'spectrum', 'block'] as const

export type DiagramKind = (typeof DIAGRAM_KINDS)[number]

/** 2ASK / 2PSK / 2DPSK 的时间波形：一个载波频率。 */
export type PskTimeDiagram = {
  kind: 'psk-time'
  bits: string
  bitRate: number
  carrierHz: number
  showBlock: boolean
}

/** 2FSK 的时间波形：两个独立振荡器，按比特在这两个频率之间切换。 */
export type FskTimeDiagram = {
  kind: 'fsk-time'
  bits: string
  bitRate: number
  carrierHzLow: number
  carrierHzHigh: number
}

export type TimeDiagram = PskTimeDiagram | FskTimeDiagram

/** 星座图：只画理想星座点（不带噪声），四档方形星座。 */
export type ConstellationDiagram = {
  kind: 'constellation'
  /** 星座点数：2（BPSK）/ 4（QPSK）/ 16（16QAM）/ 64（64QAM）。 */
  order: 2 | 4 | 16 | 64
}

/** 眼图：一段极性码元经升余弦成形后，按码元边界对齐叠画的 2 个码元窗口（理想、无噪声）。 */
export type EyeDiagram = {
  kind: 'eye'
  /** 滚降系数 α，0–1；越小越省带宽、拖尾越长、眼越窄。 */
  alpha: number
}

/** 单音调幅类频谱：AM（载波 + 双边带）、DSB-SC（只有双边带）、SSB（只留上边带）。 */
export type SpectrumModulation = 'am' | 'dsb' | 'ssb'

export type SpectrumDiagram = {
  kind: 'spectrum'
  modulation: SpectrumModulation
  /** 载波频率（Hz）。 */
  carrierHz: number
  /** 单音消息频率（Hz）。 */
  messageHz: number
  /** 调幅系数 m（0.1–1.5）；边带幅度 = m/2。 */
  m: number
}

/** 原理框图：数字通信系统或数字基带系统的组成链（方框 + 箭头，不含物理量）。 */
export type BlockChain = 'digital' | 'baseband'

export type BlockDiagram = {
  kind: 'block'
  chain: BlockChain
}

export type DiagramSpec = TimeDiagram | ConstellationDiagram | EyeDiagram | SpectrumDiagram | BlockDiagram

export const BLOCK_CHAINS = ['digital', 'baseband'] as const

const BLOCK_LABELS: Record<BlockChain, string[]> = {
  digital: ['信源', '信源编码', '信道编码', '调制', '信道', '解调', '信道译码', '信源译码', '信宿'],
  baseband: ['信源', '码型变换', '信道', '接收滤波', '抽样判决', '信宿'],
}

/** 框图链上的方框名称（从左到右）；测试与画布共用这一份。 */
export function blockChain(spec: BlockDiagram): string[] {
  return [...BLOCK_LABELS[spec.chain]]
}

/** 框图的底注：一句话说清这条链路在干什么。 */
export function blockFootnote(spec: BlockDiagram): string {
  if (spec.chain === 'digital') {
    return '数字通信系统：信源→信源编码→信道编码→调制→信道→解调→信道译码→信源译码→信宿；噪声加在信道里'
  }
  return '数字基带系统：信源→码型变换→信道→接收滤波→抽样判决→信宿；噪声加在信道里'
}

export const SPECTRUM_MODULATIONS = ['am', 'dsb', 'ssb'] as const

/** 频谱里的谱线：频率、幅度与它在调制里扮演的角色。 */
export type SpectrumLine = {
  /** carrier 载波、usb 上边带、lsb 下边带。 */
  role: 'carrier' | 'usb' | 'lsb'
  freq: number
  amp: number
}

/**
 * 单音调制的谱线：载波在 fc、幅度 1（只有 AM 有）；两条边带在 fc ± fm、幅度 m/2；
 * SSB 只留上边带。返回按频率从低到高排好的谱线，画布与测试共用这一份。
 */
export function spectrumLines(spec: SpectrumDiagram): SpectrumLine[] {
  const lines: SpectrumLine[] = []
  if (spec.modulation === 'am') {
    lines.push({ role: 'carrier', freq: spec.carrierHz, amp: 1 })
  }
  if (spec.modulation !== 'ssb') {
    lines.push({ role: 'lsb', freq: spec.carrierHz - spec.messageHz, amp: spec.m / 2 })
  }
  lines.push({ role: 'usb', freq: spec.carrierHz + spec.messageHz, amp: spec.m / 2 })
  return lines.sort((left, right) => left.freq - right.freq)
}

/** 底注：带宽与边带位置。 */
export function spectrumFootnote(spec: SpectrumDiagram): string {
  const name = spec.modulation === 'am' ? 'AM' : spec.modulation === 'dsb' ? 'DSB-SC' : 'SSB'
  const band = spec.modulation === 'ssb' ? spec.messageHz : 2 * spec.messageHz
  const bandText = band >= 1000 ? `${Number((band / 1000).toFixed(2))} kHz` : `${hzText(band)} Hz`
  return `${name} 单音频谱：fc = ${hzText(spec.carrierHz)} Hz、fm = ${hzText(spec.messageHz)} Hz、m = ${spec.m}，带宽 ${bandText}`
}

/** 升余弦脉冲的时域值，t 以码元周期为单位（与课程视图同一公式）。 */
export function raisedCosinePulse(t: number, alpha: number): number {
  if (Math.abs(t) < 1e-9) return 1
  const sinc = Math.sin(Math.PI * t) / (Math.PI * t)
  const denom = 1 - (2 * alpha * t) ** 2
  if (Math.abs(denom) < 1e-9) return (Math.PI / 4) * sinc
  return (sinc * Math.cos(Math.PI * alpha * t)) / denom
}

/** 眼图用的默认极性序列（±1），覆盖连续同号与翻转，叠出来眼图自然张开。 */
export const EYE_SYMBOLS: readonly number[] = [1, -1, -1, 1, 1, 1, -1, 1, -1, -1, 1, 1, -1, 1, 1, -1]

/**
 * 逐条叠画的眼图轨迹：每条以第 k 个码元为中心，横轴 t ∈ [k−1, k+1]，
 * 纵轴是 Σ symbols[j]·h(t−j)。返回 symbols.length−2 条，每条 samples*2+1 个点。
 */
export function eyeTraces(
  alpha: number,
  symbols: readonly number[] = EYE_SYMBOLS,
  samples = 32,
): Array<Array<[number, number]>> {
  const traces: Array<Array<[number, number]>> = []
  for (let center = 1; center + 1 < symbols.length; center += 1) {
    const line: Array<[number, number]> = []
    for (let step = -samples; step <= samples; step += 1) {
      const t = center + step / samples
      let sum = 0
      for (let j = 0; j < symbols.length; j += 1) sum += symbols[j]! * raisedCosinePulse(t - j, alpha)
      line.push([t - center, sum])
    }
    traces.push(line)
  }
  return traces
}

/** 底注：滚降系数与采样点。 */
export function eyeFootnote(spec: EyeDiagram): string {
  return `升余弦眼图 α = ${spec.alpha.toFixed(2)}：码元中心采到 ±1，理想眼高 2；α 越小拖尾越长、眼越窄`
}

export const CONSTELLATION_ORDERS = [2, 4, 16, 64] as const

/** 方形星座的格点坐标：order=2 是 ±1 两点，其余是 n×n（n=√order）的奇整数格。 */
export function constellationPoints(order: 2 | 4 | 16 | 64): Array<{ i: number; q: number }> {
  if (order === 2) {
    return [
      { i: -1, q: 0 },
      { i: 1, q: 0 },
    ]
  }
  const n = Math.sqrt(order)
  const points: Array<{ i: number; q: number }> = []
  for (let row = 0; row < n; row += 1) {
    for (let col = 0; col < n; col += 1) {
      points.push({ i: 2 * col - (n - 1), q: 2 * row - (n - 1) })
    }
  }
  return points
}

export const CONSTELLATION_NAMES: Record<2 | 4 | 16 | 64, string> = {
  2: 'BPSK',
  4: 'QPSK',
  16: '16QAM',
  64: '64QAM',
}

export const DIAGRAM_LIMITS = {
  bitsMin: 4,
  bitsMax: 16,
  bitRateMin: 100,
  bitRateMax: 10_000,
  carrierMin: 100,
  carrierMax: 20_000,
  /** 频谱图里的消息频率与调幅系数范围。 */
  freqMin: 20,
  freqMax: 5_000,
  mMin: 0.1,
  mMax: 1.5,
} as const

/** 比特串只收 4–16 个 0 / 1。 */
export const BIT_SEGMENT_TEXT = /^[01]{4,16}$/

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function bitsOk(value: unknown): value is string {
  return typeof value === 'string' && BIT_SEGMENT_TEXT.test(value)
}

/** 校验一份模型给的图形规格；不合规返回 null。 */
export function parseDiagram(value: unknown): DiagramSpec | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  if (typeof row.kind !== 'string') return null
  if (row.kind === 'constellation') {
    if (!CONSTELLATION_ORDERS.includes(row.order as 2 | 4 | 16 | 64)) return null
    return { kind: 'constellation', order: row.order as 2 | 4 | 16 | 64 }
  }
  if (row.kind === 'eye') {
    if (!inRange(row.alpha, 0, 1)) return null
    return { kind: 'eye', alpha: row.alpha }
  }
  if (row.kind === 'block') {
    if (!BLOCK_CHAINS.includes(row.chain as BlockChain)) return null
    return { kind: 'block', chain: row.chain as BlockChain }
  }
  if (row.kind === 'spectrum') {
    if (!SPECTRUM_MODULATIONS.includes(row.modulation as SpectrumModulation)) return null
    if (!inRange(row.carrierHz, DIAGRAM_LIMITS.carrierMin, DIAGRAM_LIMITS.carrierMax)) return null
    if (!inRange(row.messageHz, DIAGRAM_LIMITS.freqMin, DIAGRAM_LIMITS.freqMax)) return null
    if (!inRange(row.m, DIAGRAM_LIMITS.mMin, DIAGRAM_LIMITS.mMax)) return null
    return {
      kind: 'spectrum',
      modulation: row.modulation as SpectrumModulation,
      carrierHz: row.carrierHz,
      messageHz: row.messageHz,
      m: row.m,
    }
  }
  if (!bitsOk(row.bits)) return null
  if (!inRange(row.bitRate, DIAGRAM_LIMITS.bitRateMin, DIAGRAM_LIMITS.bitRateMax)) return null

  if (row.kind === 'psk-time') {
    if (!inRange(row.carrierHz, DIAGRAM_LIMITS.carrierMin, DIAGRAM_LIMITS.carrierMax)) return null
    // showBlock 必须是真布尔：写成 'yes' 这类字符串就当整份不合规。
    if (typeof row.showBlock !== 'boolean') return null
    return {
      kind: 'psk-time',
      bits: row.bits,
      bitRate: row.bitRate,
      carrierHz: row.carrierHz,
      showBlock: row.showBlock,
    }
  }

  if (row.kind === 'fsk-time') {
    const low = row.carrierHzLow
    const high = row.carrierHzHigh
    if (!inRange(low, DIAGRAM_LIMITS.carrierMin, DIAGRAM_LIMITS.carrierMax)) return null
    if (!inRange(high, DIAGRAM_LIMITS.carrierMin, DIAGRAM_LIMITS.carrierMax)) return null
    if (high <= low) return null
    return { kind: 'fsk-time', bits: row.bits, bitRate: row.bitRate, carrierHzLow: low, carrierHzHigh: high }
  }

  return null
}

/** 一个码元多少秒。 */
export function symbolSeconds(spec: TimeDiagram): number {
  return 1 / spec.bitRate
}

/** 整段波形多少秒。 */
export function diagramSeconds(spec: TimeDiagram): number {
  return spec.bits.length * symbolSeconds(spec)
}

/** 每个码元边界的时刻（毫秒），含两端，共 bits.length + 1 个。 */
export function bitBoundariesMs(spec: TimeDiagram): number[] {
  const step = symbolSeconds(spec) * 1000
  return Array.from({ length: spec.bits.length + 1 }, (_, index) => Number((index * step).toFixed(6)))
}

/** 载波周期 / 码元周期；整数才有意义（相位翻转正好落在峰点）。 */
export function cyclesPerSymbol(spec: PskTimeDiagram): number | null {
  const ratio = spec.carrierHz / spec.bitRate
  return Math.abs(ratio - Math.round(ratio)) < 1e-9 ? Math.round(ratio) : null
}

/** 2FSK 每个码元画几个完整周期：向下取整，两个频率各一个数。 */
export function fskCyclesPerSymbol(spec: FskTimeDiagram): { high: number; low: number } {
  return {
    high: Math.floor(spec.carrierHzHigh / spec.bitRate),
    low: Math.floor(spec.carrierHzLow / spec.bitRate),
  }
}

/** 2FSK 的带宽估计：B ≈ |f1 − f0| + 2R_B。 */
export function fskBandwidth(spec: FskTimeDiagram): number {
  return Math.abs(spec.carrierHzHigh - spec.carrierHzLow) + 2 * spec.bitRate
}

/** 一个频率值的写法：整数就不带小数点。 */
export function hzText(hz: number): string {
  const rounded = Math.round(hz * 100) / 100
  return Number.isInteger(rounded) ? `${rounded}` : `${rounded.toFixed(2)}`
}

/** 底注：`f_c·T_b` 与每码元几个周期（2ASK / 2PSK / 2DPSK）。 */
export function diagramFootnote(spec: PskTimeDiagram): string {
  const cycles = cyclesPerSymbol(spec)
  if (cycles !== null) {
    return `f_c·T_b = ${cycles}，每码元 ${cycles} 个载波周期，相位翻转落在峰点`
  }
  const ratio = (spec.carrierHz / spec.bitRate).toFixed(2)
  return `非整数个载波周期（f_c/f_b = ${ratio}），相位翻转不在峰点`
}

/** 底注：两个频率各几个周期，再加带宽估计（2FSK）。 */
export function fskFootnote(spec: FskTimeDiagram): string {
  const cycles = fskCyclesPerSymbol(spec)
  const band = fskBandwidth(spec)
  const bandText = band >= 1000 ? `${Number((band / 1000).toFixed(2))} kHz` : `${hzText(band)} Hz`
  return `f1 = ${hzText(spec.carrierHzHigh)} Hz、f0 = ${hzText(spec.carrierHzLow)} Hz；每码元 ${cycles.high} / ${cycles.low} 个周期；B ≈ |f1−f0| + 2R_B = ${bandText}`
}
/** 底注：星座图的点数、bit 数与格点形状。 */
export function constellationFootnote(spec: ConstellationDiagram): string {
  const name = CONSTELLATION_NAMES[spec.order]
  const bits = Math.log2(spec.order)
  const n = Math.sqrt(spec.order)
  const shape = spec.order === 2 ? '±1 两点' : `${n}×${n} 格点`
  return `${name} 星座图：${spec.order} 个点（${shape}），每符号 ${bits} bit，理想格点、无噪声`
}

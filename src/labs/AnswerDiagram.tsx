import { useEffect, useRef } from 'react'
import {
  bitBoundariesMs,
  blockChain,
  blockFootnote,
  constellationFootnote,
  constellationPoints,
  CONSTELLATION_NAMES,
  diagramFootnote,
  diagramSeconds,
  eyeFootnote,
  eyeTraces,
  fskFootnote,
  parseDiagram,
  spectrumFootnote,
  spectrumLines,
  symbolSeconds,
  type BlockDiagram,
  type ConstellationDiagram,
  type DiagramSpec,
  type EyeDiagram,
  type FskTimeDiagram,
  type PskTimeDiagram,
  type SpectrumDiagram,
} from '../answer/diagram.ts'
import { basebandLevel, carrierSample, differentialBits } from '../core/course.ts'

/**
 * 答题模式的课本级图形：原理框图 + 基带 + 带通，三段共用一条时间轴。
 *
 * 只画 `diagram.ts` 校验通过的规格；校验不过就整个不渲染（那边在卡上写一句
 * 「没有配图」）。波形一律用 `core/course.ts` 的基带极性 / 载波样值生成，
 * 这里只负责排版与上色，不掺物理。
 */

export type DiagramScheme = '2ASK' | '2PSK' | '2DPSK'

const SCHEME_INDEX: Record<DiagramScheme, number> = { '2ASK': 0, '2PSK': 2, '2DPSK': 3 }

/** 画布逻辑宽度；高度随 showBlock 变。 */
const WIDTH = 980
const PAD_LEFT = 92
const PAD_RIGHT = 28
/** 方框高、行距、上下留白；框图区高度由内容算出来，不写死。 */
const BOX_HEIGHT = 56
const BLOCK_PAD = 16
const CARRIER_GAP = 36
const BLOCK_HEIGHT = BLOCK_PAD * 2 + BOX_HEIGHT + CARRIER_GAP + BOX_HEIGHT
/** 位标签行高与它与载波源盒之间至少留的空隙。 */
const LABEL_ROW_HEIGHT = 18
const BLOCK_LABEL_GAP = 12
const BASE_HEIGHT = 96
const BAND_HEIGHT = 156
/** 每个载波周期至少取这么多点，再按像素抽稀画。 */
const SAMPLES_PER_CYCLE = 48
const MAX_DRAW_POINTS = 24000

const INK = '#dbe6ff'
const DIM = '#8ea2c6'
const GRID = 'rgba(142,162,198,0.42)'
const ACCENT = '#3ce3c6'
const ACCENT2 = '#8f7fd4'
const BOX = '#16203a'
const BOX_EDGE = '#3d5f8f'

type Pane = {
  ctx: CanvasRenderingContext2D
  scaleX: (seconds: number) => number
  totalSeconds: number
  baseTop: number
  blockTop: number
  bandTop: number
  baseAmp: number
  bandAmp: number
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = 8) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  sub?: string,
) {
  ctx.save()
  roundRect(ctx, x, y, w, h, 9)
  ctx.fillStyle = BOX
  ctx.fill()
  ctx.strokeStyle = BOX_EDGE
  ctx.lineWidth = 1.4
  ctx.stroke()
  ctx.fillStyle = INK
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 15px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillText(title, x + w / 2, y + h / 2 - (sub ? 9 : 0))
  if (sub) {
    ctx.fillStyle = DIM
    ctx.font = '12px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillText(sub, x + w / 2, y + h / 2 + 11)
  }
  ctx.restore()
}

function arrow(ctx: CanvasRenderingContext2D, from: number, to: number, y: number) {
  ctx.save()
  ctx.strokeStyle = DIM
  ctx.fillStyle = DIM
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(from, y)
  ctx.lineTo(to - 7, y)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(to, y)
  ctx.lineTo(to - 8, y - 4.5)
  ctx.lineTo(to - 8, y + 4.5)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

/** 短竖箭头：从下面的盒子顶往上指，长度不许超过 40 px。 */
function vArrow(ctx: CanvasRenderingContext2D, x: number, fromY: number, toY: number) {
  ctx.save()
  ctx.strokeStyle = DIM
  ctx.fillStyle = DIM
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(x, fromY)
  ctx.lineTo(x, toY + 7)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x, toY)
  ctx.lineTo(x - 4.5, toY + 8)
  ctx.lineTo(x + 4.5, toY + 8)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function blockDiagram(pane: Pane, spec: PskTimeDiagram, scheme: DiagramScheme) {
  const { ctx } = pane
  const top = pane.blockTop
  const rowY = top + BLOCK_PAD
  const h = BOX_HEIGHT
  const w = 132
  const gap = 44
  const left = PAD_LEFT + 20
  const xs = [0, 1, 2, 3].map((i) => left + i * (w + gap))

  const bitsPreview = spec.bits.split('').slice(0, 6).join(' ')
  box(ctx, xs[0], rowY, w, h, '数字信息', bitsPreview)
  box(ctx, xs[1], rowY, w, h, '极性变换', scheme === '2ASK' ? '单极性 NRZ' : '单极性→双极性')
  box(ctx, xs[2], rowY, w, h, '乘法器')
  box(ctx, xs[3], rowY, w, h, '带通滤波器', 'BPF')
  for (let i = 0; i < 3; i += 1) arrow(ctx, xs[i] + w, xs[i + 1], rowY + h / 2)

  // 乘号与其它方框正文同字号，别缩成小点。
  ctx.save()
  ctx.fillStyle = DIM
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 15px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillText('×', xs[2] + w / 2, rowY + h / 2 + 11)
  ctx.restore()

  // 载波源从下面用一根短竖箭头进乘法器，画面里不许出现贯穿式长横箭头。
  const carrierY = rowY + h + CARRIER_GAP
  box(ctx, xs[2], carrierY, w, h, '载波源', 'cos ω_c t')
  vArrow(ctx, xs[2] + w / 2, carrierY, rowY + h)
}

/**
 * 2FSK 的时间波形：两个独立振荡器按比特切换，每个码元都从相位 0 重新起振，
 * 所以码元边界上相位是跳的——教材习题的默认画法。只画一段波形，不画框图。
 */
function drawFsk(canvas: HTMLCanvasElement, spec: FskTimeDiagram) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const bits = spec.bits.split('').map(Number)
  const stepSeconds = symbolSeconds(spec)
  const totalSeconds = diagramSeconds(spec)

  const labelTop = 30
  const waveTop = labelTop + 22
  const waveHeight = 196
  const waveBottom = waveTop + waveHeight
  const midY = waveTop + waveHeight / 2
  const amp = waveHeight / 2 - 12
  const height = waveBottom + 46

  canvas.width = Math.round(WIDTH * dpr)
  canvas.height = Math.round(height * dpr)
  canvas.style.width = '100%'
  canvas.style.height = 'auto'

  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, WIDTH, height)
  ctx.fillStyle = '#0c1424'
  ctx.fillRect(0, 0, WIDTH, height)

  const plotW = WIDTH - PAD_LEFT - PAD_RIGHT
  const scaleX = (seconds: number) => PAD_LEFT + (seconds / totalSeconds) * plotW

  ctx.save()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = '13px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillStyle = INK
  ctx.fillText(`1 → f1 = ${Math.round(spec.carrierHzHigh)} Hz`, PAD_LEFT, 14)
  ctx.fillStyle = DIM
  ctx.fillText(`0 → f0 = ${Math.round(spec.carrierHzLow)} Hz`, PAD_LEFT + 168, 14)
  ctx.restore()

  // ±1 包络与零轴。
  ctx.save()
  ctx.strokeStyle = GRID
  ctx.setLineDash([5, 6])
  ctx.lineWidth = 1
  for (const y of [midY - amp, midY + amp]) {
    ctx.beginPath()
    ctx.moveTo(PAD_LEFT, y)
    ctx.lineTo(WIDTH - PAD_RIGHT, y)
    ctx.stroke()
  }
  ctx.setLineDash([])
  ctx.strokeStyle = 'rgba(142,162,198,0.28)'
  ctx.beginPath()
  ctx.moveTo(PAD_LEFT, midY)
  ctx.lineTo(WIDTH - PAD_RIGHT, midY)
  ctx.stroke()
  ctx.restore()

  // 码元边界：竖虚线 + 上方 0 / 1。
  for (const [index, ms] of bitBoundariesMs(spec).entries()) {
    const x = scaleX(ms / 1000)
    ctx.save()
    ctx.strokeStyle = GRID
    ctx.setLineDash([4, 5])
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, labelTop)
    ctx.lineTo(x, waveBottom + 6)
    ctx.stroke()
    ctx.restore()
    if (index < bits.length) {
      const center = scaleX((index + 0.5) * stepSeconds)
      ctx.save()
      ctx.fillStyle = ACCENT
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      ctx.font = '600 13px "Consolas", "Microsoft YaHei", monospace'
      ctx.fillText(spec.bits[index], center, labelTop + 14)
      ctx.restore()
    }
  }

  // 每个码元从相位 0 起振：f 取这一位的频率，时间是码元内的相对时间。
  const cyclesMax = Math.max(1, Math.ceil(spec.carrierHzHigh / spec.bitRate))
  const samplesPerSymbol = SAMPLES_PER_CYCLE * cyclesMax
  const totalPoints = bits.length * samplesPerSymbol
  const stride = Math.max(1, Math.ceil(totalPoints / MAX_DRAW_POINTS))
  ctx.save()
  ctx.strokeStyle = ACCENT2
  ctx.lineWidth = 1.6
  ctx.beginPath()
  for (let k = 0; k <= totalPoints; k += stride) {
    const seconds = (k / samplesPerSymbol) * stepSeconds
    const index = Math.min(bits.length - 1, Math.floor(seconds / stepSeconds))
    const offset = seconds - index * stepSeconds
    const carrierHz = bits[index] === 1 ? spec.carrierHzHigh : spec.carrierHzLow
    const y = midY - carrierSample(carrierHz, offset) * amp
    const x = scaleX(seconds)
    if (k === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.restore()

  // 横轴：t / ms。
  const axisY = waveBottom + 20
  ctx.save()
  ctx.strokeStyle = DIM
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PAD_LEFT, axisY)
  ctx.lineTo(WIDTH - PAD_RIGHT, axisY)
  ctx.stroke()
  ctx.fillStyle = DIM
  ctx.font = '12px "Consolas", "Microsoft YaHei", monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for (const ms of bitBoundariesMs(spec)) {
    ctx.fillText(`${Math.round(ms * 10) / 10}`, scaleX(ms / 1000), axisY + 6)
  }
  ctx.textAlign = 'left'
  ctx.fillText('t / ms', PAD_LEFT - 10, axisY + 6)
  ctx.restore()
}

/** 星座图：只画理想格点与 I/Q 轴，不叠噪声。 */
function drawConstellation(canvas: HTMLCanvasElement, spec: ConstellationDiagram) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const W = 520
  const H = 420
  canvas.width = Math.round(W * dpr)
  canvas.height = Math.round(H * dpr)
  canvas.style.width = '100%'
  canvas.style.height = 'auto'
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = '#0c1424'
  ctx.fillRect(0, 0, W, H)

  const cx = W / 2
  const cy = H / 2 - 10
  const span = spec.order === 2 ? 2.2 : Math.sqrt(spec.order) + 1.4
  const scale = (H - 90) / 2 / span * 1.05

  // 坐标轴与网格
  ctx.save()
  ctx.strokeStyle = GRID
  ctx.lineWidth = 1
  ctx.setLineDash([5, 5])
  const n = Math.sqrt(spec.order)
  const gridEdge = spec.order === 2 ? 1 : n - 1
  for (let v = -gridEdge; v <= gridEdge; v += 2) {
    ctx.beginPath()
    ctx.moveTo(cx + v * scale, cy - (gridEdge + 1) * scale)
    ctx.lineTo(cx + v * scale, cy + (gridEdge + 1) * scale)
    ctx.moveTo(cx - (gridEdge + 1) * scale, cy - v * scale)
    ctx.lineTo(cx + (gridEdge + 1) * scale, cy - v * scale)
    ctx.stroke()
  }
  ctx.setLineDash([])
  ctx.strokeStyle = DIM
  ctx.beginPath()
  ctx.moveTo(cx - (gridEdge + 1.2) * scale, cy)
  ctx.lineTo(cx + (gridEdge + 1.2) * scale, cy)
  ctx.moveTo(cx, cy - (gridEdge + 1.2) * scale)
  ctx.lineTo(cx, cy + (gridEdge + 1.2) * scale)
  ctx.stroke()
  ctx.fillStyle = DIM
  ctx.font = '12px "Consolas", "Microsoft YaHei", monospace'
  ctx.textAlign = 'left'
  ctx.fillText('I', cx + (gridEdge + 1.2) * scale + 6, cy + 4)
  ctx.fillText('Q', cx + 6, cy - (gridEdge + 1.2) * scale - 6)
  ctx.restore()

  // 星座点：格点坐标在屏幕上是 y 向下，Q 因此取负。
  ctx.save()
  ctx.fillStyle = ACCENT
  for (const point of constellationPoints(spec.order)) {
    const x = cx + point.i * scale
    const y = cy - point.q * scale
    ctx.beginPath()
    ctx.arc(x, y, spec.order === 64 ? 4 : 5.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // 标题
  ctx.save()
  ctx.fillStyle = ACCENT
  ctx.font = '600 14px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(`${CONSTELLATION_NAMES[spec.order]} 星座图`, 16, 26)
  ctx.restore()
}

/** 眼图：升余弦成形后按码元中心对齐叠画，理想无噪声。 */
function drawEye(canvas: HTMLCanvasElement, spec: EyeDiagram) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const W = 720
  const H = 420
  canvas.width = Math.round(W * dpr)
  canvas.height = Math.round(H * dpr)
  canvas.style.width = '100%'
  canvas.style.height = 'auto'
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = '#0c1424'
  ctx.fillRect(0, 0, W, H)

  const left = 56
  const right = W - 24
  const top = 40
  const bottom = H - 44
  const midY = (top + bottom) / 2
  const amp = (bottom - top) / 2 / 1.6 // 纵轴留到 ±1.6
  const scaleX = (t: number) => left + ((t + 1) / 2) * (right - left)
  const plotY = (v: number) => midY - v * amp

  // 网格：±1 实线（采样目标电平）、码元边界（t=±1、0）虚线
  ctx.save()
  ctx.strokeStyle = GRID
  ctx.lineWidth = 1
  for (const level of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(left, plotY(level))
    ctx.lineTo(right, plotY(level))
    ctx.stroke()
  }
  ctx.setLineDash([5, 5])
  for (const t of [-1, 0, 1]) {
    ctx.beginPath()
    ctx.moveTo(scaleX(t), top)
    ctx.lineTo(scaleX(t), bottom)
    ctx.stroke()
  }
  ctx.setLineDash([])
  ctx.strokeStyle = DIM
  ctx.beginPath()
  ctx.moveTo(left, midY)
  ctx.lineTo(right, midY)
  ctx.stroke()
  ctx.fillStyle = DIM
  ctx.font = '12px "Consolas", "Microsoft YaHei", monospace'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillText('+1', left - 8, plotY(1))
  ctx.fillText('0', left - 8, midY)
  ctx.fillText('-1', left - 8, plotY(-1))
  ctx.textAlign = 'center'
  ctx.fillText('-1T', scaleX(-1), bottom + 18)
  ctx.fillText('0', scaleX(0), bottom + 18)
  ctx.fillText('+1T', scaleX(1), bottom + 18)
  ctx.restore()

  // 轨迹：同色半透明叠画，眼张开的地方自然留白
  ctx.save()
  ctx.strokeStyle = ACCENT
  ctx.lineWidth = 1.3
  ctx.globalAlpha = 0.55
  for (const trace of eyeTraces(spec.alpha)) {
    ctx.beginPath()
    trace.forEach(([t, v], index) => {
      const x = scaleX(t)
      const y = plotY(v)
      if (index === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.stroke()
  }
  ctx.restore()

  ctx.save()
  ctx.fillStyle = ACCENT
  ctx.font = '600 14px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(`眼图 · 升余弦 α = ${spec.alpha.toFixed(2)}`, 16, 26)
  ctx.restore()
}

/** 频谱图：单音 AM / DSB-SC / SSB 的谱线（杆状图）。 */
function drawSpectrum(canvas: HTMLCanvasElement, spec: SpectrumDiagram) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const W = 720
  const H = 420
  canvas.width = Math.round(W * dpr)
  canvas.height = Math.round(H * dpr)
  canvas.style.width = '100%'
  canvas.style.height = 'auto'
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = '#0c1424'
  ctx.fillRect(0, 0, W, H)

  const left = 72
  const right = W - 28
  const base = H - 76
  const top = 56
  const span = spec.messageHz * 2.2
  const lo = spec.carrierHz - span
  const hi = spec.carrierHz + span
  const scaleX = (freq: number) => left + ((freq - lo) / (hi - lo)) * (right - left)
  const ampMax = 1.25
  const scaleY = (amp: number) => base - (amp / ampMax) * (base - top)

  // 坐标轴
  ctx.save()
  ctx.strokeStyle = DIM
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(left, base)
  ctx.lineTo(right, base)
  ctx.moveTo(left, top - 10)
  ctx.lineTo(left, base)
  ctx.stroke()
  ctx.fillStyle = DIM
  ctx.font = '12px "Consolas", "Microsoft YaHei", monospace'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillText('1', left - 8, scaleY(1))
  ctx.fillText('1/2', left - 8, scaleY(0.5))
  ctx.textBaseline = 'top'
  ctx.fillText('0', left - 8, base + 4)
  ctx.textAlign = 'left'
  ctx.fillText('幅度', left - 52, top - 30)
  ctx.textAlign = 'right'
  ctx.fillText('f / Hz', right, base + 22)
  ctx.restore()

  // 谱线杆 + 圆点 + 频率标注
  ctx.save()
  for (const line of spectrumLines(spec)) {
    const x = scaleX(line.freq)
    const y = scaleY(line.amp)
    ctx.strokeStyle = ACCENT
    ctx.fillStyle = ACCENT
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x, base)
    ctx.lineTo(x, y)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x, y, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = ACCENT
    ctx.font = '12px "Consolas", "Microsoft YaHei", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText(`${Math.round(line.freq)}`, x, base + 6)
  }
  ctx.restore()

  ctx.save()
  ctx.fillStyle = ACCENT
  ctx.font = '600 14px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const title = spec.modulation === 'am' ? 'AM' : spec.modulation === 'dsb' ? 'DSB-SC' : 'SSB'
  ctx.fillText(`${title} 频谱 · fc = ${Math.round(spec.carrierHz)} Hz · fm = ${Math.round(spec.messageHz)} Hz`, 16, 26)
  ctx.restore()
}

/** 原理框图：一条链上的方框 + 箭头；数字通信系统在「信道」上方标一格噪声。 */
function drawBlock(canvas: HTMLCanvasElement, spec: BlockDiagram) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const W = 980
  const H = 300
  canvas.width = Math.round(W * dpr)
  canvas.height = Math.round(H * dpr)
  canvas.style.width = '100%'
  canvas.style.height = 'auto'
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = '#0c1424'
  ctx.fillRect(0, 0, W, H)

  const labels = blockChain(spec)
  const count = labels.length
  const padX = 26
  const gap = count > 7 ? 8 : 18
  const boxW = Math.min(110, (W - padX * 2 - gap * (count - 1)) / count)
  const boxH = 64
  const totalW = boxW * count + gap * (count - 1)
  const startX = (W - totalW) / 2
  const boxY = spec.chain === 'digital' ? 150 : 150

  ctx.save()
  ctx.font = '600 13px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  labels.forEach((label, index) => {
    const x = startX + index * (boxW + gap)
    // 方框
    ctx.fillStyle = BOX
    ctx.strokeStyle = BOX_EDGE
    ctx.lineWidth = 1.4
    roundRect(ctx, x, boxY, boxW, boxH, 8)
    ctx.fill()
    ctx.stroke()
    // 文字（窄框自动缩字号）
    ctx.fillStyle = INK
    const fontSize = label.length > 3 && boxW < 80 ? 10.5 : 13
    ctx.font = `600 ${fontSize}px "Microsoft YaHei", "PingFang SC", sans-serif`
    ctx.fillText(label, x + boxW / 2, boxY + boxH / 2)
    // 箭头
    if (index < count - 1) {
      const ax = x + boxW + 2
      const bx = x + boxW + gap - 2
      const ay = boxY + boxH / 2
      ctx.strokeStyle = DIM
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.lineTo(bx, ay)
      ctx.moveTo(bx - 5, ay - 4)
      ctx.lineTo(bx, ay)
      ctx.lineTo(bx - 5, ay + 4)
      ctx.stroke()
    }
  })
  ctx.restore()

  // 噪声：信道上方的细箭头指向信道方框
  const channelIndex = labels.indexOf('信道')
  if (channelIndex >= 0) {
    const cx = startX + channelIndex * (boxW + gap) + boxW / 2
    ctx.save()
    ctx.strokeStyle = ACCENT2
    ctx.fillStyle = ACCENT2
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(cx, boxY - 34)
    ctx.lineTo(cx, boxY - 2)
    ctx.moveTo(cx - 4, boxY - 8)
    ctx.lineTo(cx, boxY - 2)
    ctx.lineTo(cx + 4, boxY - 8)
    ctx.stroke()
    ctx.font = '12px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText('噪声', cx, boxY - 42)
    ctx.restore()
  }

  ctx.save()
  ctx.fillStyle = ACCENT
  ctx.font = '600 14px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(spec.chain === 'digital' ? '数字通信系统组成框图' : '数字基带系统组成框图', 16, 26)
  ctx.restore()
}

function draw(canvas: HTMLCanvasElement, spec: DiagramSpec, scheme: DiagramScheme) {
  if (spec.kind === 'fsk-time') {
    drawFsk(canvas, spec)
    return
  }
  if (spec.kind === 'constellation') {
    drawConstellation(canvas, spec)
    return
  }
  if (spec.kind === 'eye') {
    drawEye(canvas, spec)
    return
  }
  if (spec.kind === 'spectrum') {
    drawSpectrum(canvas, spec)
    return
  }
  if (spec.kind === 'block') {
    drawBlock(canvas, spec)
    return
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const showBlock = spec.showBlock
  const bits = spec.bits.split('').map(Number)
  const totalSeconds = diagramSeconds(spec)
  const stepSeconds = symbolSeconds(spec)

  const blockTop = 14
  // 波形段必须落在「载波源盒底 + 位标签行高 + 12 px」之下，位标签行本身也留 12 px。
  const blockBottom = blockTop + (showBlock ? BLOCK_HEIGHT : 0)
  const labelTop = blockBottom + BLOCK_LABEL_GAP + 4
  const baseTop = showBlock ? labelTop + LABEL_ROW_HEIGHT + 12 : blockTop + 28
  const bandTop = baseTop + BASE_HEIGHT + 42
  const height = bandTop + BAND_HEIGHT + 42

  canvas.width = Math.round(WIDTH * dpr)
  canvas.height = Math.round(height * dpr)
  canvas.style.width = '100%'
  canvas.style.height = 'auto'

  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, WIDTH, height)
  ctx.fillStyle = '#0c1424'
  ctx.fillRect(0, 0, WIDTH, height)

  const plotW = WIDTH - PAD_LEFT - PAD_RIGHT
  const scaleX = (seconds: number) => PAD_LEFT + (seconds / totalSeconds) * plotW
  const pane: Pane = {
    ctx,
    scaleX,
    totalSeconds,
    baseTop,
    blockTop,
    bandTop,
    baseAmp: BASE_HEIGHT / 2 - 10,
    bandAmp: BAND_HEIGHT / 2 - 12,
  }

  if (showBlock) blockDiagram(pane, spec, scheme)

  const baseMid = baseTop + BASE_HEIGHT / 2
  const bandMid = bandTop + BAND_HEIGHT / 2
  const baseAmp = pane.baseAmp
  const bandAmp = pane.bandAmp

  // 每码元送出的极性：2DPSK 先差分编码，其余按比特直取。
  const phaseBits = scheme === '2DPSK' ? differentialBits(bits) : bits
  const schemeIndex = SCHEME_INDEX[scheme]
  const levels = phaseBits.map((bit) => basebandLevel(schemeIndex, bit))

  ctx.save()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = ACCENT
  ctx.font = '600 13px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillText(scheme === '2ASK' ? '基带（单极性）' : '双极性基带 s(t)', 12, labelTop - 2)
  ctx.fillText('带通信号', 12, bandTop - 24)
  ctx.restore()

  // 上下两条 ±1 虚线（2ASK 用 0 / 1 两条实线的位置，仍按同一比例画）。
  const dashed = (y: number) => {
    ctx.save()
    ctx.setLineDash([5, 5])
    ctx.strokeStyle = GRID
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(PAD_LEFT, y)
    ctx.lineTo(PAD_LEFT + plotW, y)
    ctx.stroke()
    ctx.restore()
  }
  dashed(baseMid - baseAmp)
  dashed(baseMid + baseAmp)
  dashed(bandMid - bandAmp)
  dashed(bandMid + bandAmp)

  // 纵轴刻度：基带段与带通段左侧各标 1 / 0 / −1，字号与横轴刻度一致。
  ctx.save()
  ctx.fillStyle = DIM
  ctx.font = '12px "Consolas", "Microsoft YaHei", monospace'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillText('1', PAD_LEFT - 10, baseMid - baseAmp)
  ctx.fillText('0', PAD_LEFT - 10, baseMid)
  ctx.fillText('−1', PAD_LEFT - 10, baseMid + baseAmp)
  ctx.fillText('1', PAD_LEFT - 10, bandMid - bandAmp)
  ctx.fillText('0', PAD_LEFT - 10, bandMid)
  ctx.fillText('−1', PAD_LEFT - 10, bandMid + bandAmp)
  ctx.restore()

  // 码元边界：竖虚线从上贯到底。
  const boundariesMs = bitBoundariesMs(spec)
  boundariesMs.forEach((ms, index) => {
    const x = scaleX(ms / 1000)
    ctx.save()
    ctx.setLineDash([5, 5])
    // 码元分界要看得见：中间的分界比两端更实一点。
    ctx.strokeStyle = index === 0 || index === boundariesMs.length - 1 ? GRID : 'rgba(142,162,198,0.72)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    // 竖虚线只在基带段与带通段之间贯穿，不许穿进上面的框图区。
    ctx.moveTo(x, labelTop)
    ctx.lineTo(x, bandTop + BAND_HEIGHT + 6)
    ctx.stroke()
    ctx.restore()
  })

  // 每位上方标 0 / 1。
  ctx.save()
  ctx.fillStyle = INK
  ctx.font = '600 13px "Consolas", "Microsoft YaHei", monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  bits.forEach((bit, index) => {
    const x = scaleX((index + 0.5) * stepSeconds)
    ctx.fillText(String(bit), x, baseTop - 26)
  })
  ctx.restore()

  // 第二段：基带方波，一个码元一段。
  ctx.save()
  ctx.strokeStyle = ACCENT
  ctx.lineWidth = 2
  ctx.beginPath()
  levels.forEach((level, index) => {
    const x0 = scaleX(index * stepSeconds)
    const x1 = scaleX((index + 1) * stepSeconds)
    const y = scheme === '2ASK' ? baseMid - level * baseAmp : baseMid - level * baseAmp
    if (index === 0) ctx.moveTo(x0, y)
    else ctx.lineTo(x0, y)
    ctx.lineTo(x1, y)
  })
  ctx.stroke()
  ctx.restore()

  // 第三段：带通波形 = 基带极性 × 载波。每个载波周期至少 48 点，画时按像素抽稀。
  const dt = 1 / (SAMPLES_PER_CYCLE * spec.carrierHz)
  const count = Math.max(2, Math.floor(totalSeconds / dt) + 1)
  const stride = Math.max(1, Math.ceil(count / MAX_DRAW_POINTS))
  ctx.save()
  ctx.strokeStyle = ACCENT2
  ctx.lineWidth = 1.4
  ctx.beginPath()
  let started = false
  for (let i = 0; i < count; i += stride) {
    const seconds = i * dt
    const index = Math.min(levels.length - 1, Math.floor(seconds / stepSeconds))
    const value = levels[index] * carrierSample(spec.carrierHz, seconds)
    const x = scaleX(seconds)
    const y = bandMid - value * bandAmp
    if (!started) {
      ctx.moveTo(x, y)
      started = true
    } else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.restore()

  // 第三段上方标相位（或 2ASK 的有无载波）。
  ctx.save()
  ctx.fillStyle = DIM
  ctx.font = '12px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.textAlign = 'center'
  phaseBits.forEach((bit, index) => {
    const x = scaleX((index + 0.5) * stepSeconds)
    const text = scheme === '2ASK' ? (bit === 1 ? '有载波' : '无') : bit === 1 ? '0' : 'π'
    ctx.fillText(text, x, bandTop - 8)
  })
  ctx.restore()

  // 横轴：t / ms。
  const axisY = bandTop + BAND_HEIGHT + 18
  ctx.save()
  ctx.strokeStyle = GRID
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PAD_LEFT, axisY)
  ctx.lineTo(PAD_LEFT + plotW, axisY)
  ctx.stroke()
  ctx.fillStyle = DIM
  ctx.font = '12px "Consolas", "Microsoft YaHei", monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  const stepLabel = boundariesMs.length > 9 ? 2 : 1
  boundariesMs.forEach((ms, index) => {
    if (index % stepLabel !== 0 && index !== boundariesMs.length - 1) return
    const x = scaleX(ms / 1000)
    ctx.beginPath()
    ctx.moveTo(x, axisY)
    ctx.lineTo(x, axisY + 4)
    ctx.stroke()
    ctx.fillText(ms.toFixed(ms % 1 === 0 ? 0 : 1), x, axisY + 6)
  })
  ctx.textAlign = 'right'
  ctx.fillStyle = DIM
  ctx.fillText('t / ms', PAD_LEFT - 10, axisY + 6)
  ctx.restore()
}

/** 相位映射的说明：取决于这一题按哪种调制讲。 */
function schemeNote(scheme: DiagramScheme, fsk = false): string {
  if (fsk) return '2FSK：比特 1 发 f1、比特 0 发 f0，码元边界相位跳变'
  if (scheme === '2ASK') return '2ASK：比特 1 有载波，比特 0 无载波'
  if (scheme === '2DPSK') return '2DPSK：差分编码后 1 记 0 相位，0 记 π 相位'
  return '2PSK：比特 1 记 0 相位，比特 0 记 π 相位'
}

/** 底注：三种图各说各的物理量。 */
function footnoteOf(diagram: DiagramSpec): string {
  if (diagram.kind === 'constellation') return constellationFootnote(diagram)
  if (diagram.kind === 'eye') return eyeFootnote(diagram)
  if (diagram.kind === 'spectrum') return spectrumFootnote(diagram)
  if (diagram.kind === 'block') return blockFootnote(diagram)
  return diagram.kind === 'fsk-time' ? fskFootnote(diagram) : diagramFootnote(diagram)
}

export function AnswerDiagram({ spec, scheme = '2PSK' }: { spec: unknown; scheme?: DiagramScheme }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const diagram = parseDiagram(spec)
  const key = diagram ? JSON.stringify(diagram) : ''
  const isFsk = diagram?.kind === 'fsk-time'
  const label = !diagram
    ? '波形'
    : diagram.kind === 'constellation'
      ? `${CONSTELLATION_NAMES[diagram.order]} 星座图（${diagram.order} 点）`
      : diagram.kind === 'eye'
        ? `眼图（升余弦 α=${diagram.alpha.toFixed(2)}）`
        : diagram.kind === 'spectrum'
          ? `${diagram.modulation.toUpperCase()} 频谱图`
          : diagram.kind === 'block'
            ? diagram.chain === 'digital'
              ? '数字通信系统组成框图'
              : '数字基带系统组成框图'
            : `${isFsk ? '2FSK' : scheme} 波形：比特 ${diagram.bits}`

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !diagram) return
    draw(canvas, diagram, scheme)
    // 画布尺寸随窗口宽度变化，重画一次保证清晰度。
    const onResize = () => draw(canvas, diagram, scheme)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, scheme])

  if (!diagram) return null
  return (
    <figure className="answer-diagram">
      <canvas ref={canvasRef} role="img" aria-label={label} />
      <figcaption>
        <span>{footnoteOf(diagram)}</span>
        {diagram.kind === 'constellation' ? (
          <span>横轴 I（同相）、纵轴 Q（正交），每格等幅；理想点，判决门限在相邻点中线</span>
        ) : diagram.kind === 'eye' ? (
          <span>横轴是相对时间（码元），纵轴是幅度；多条码元轨迹对齐叠加，理想无噪声</span>
        ) : diagram.kind === 'spectrum' ? (
          <span>横轴是频率（Hz）、纵轴是幅度；杆高 1 为载波、m/2 为边带，未归一的示意</span>
        ) : diagram.kind === 'block' ? (
          <span>方框从左到右是信号经过的环节，箭头是流向；噪声从上方加进信道</span>
        ) : (
          <>
            <span>{schemeNote(scheme, isFsk)}</span>
            <span>
              {diagram.bits.length} 个码元，{diagram.bitRate} Baud
              {diagram.kind === 'fsk-time'
                ? `，f1 ${Math.round(diagram.carrierHzHigh)} Hz / f0 ${Math.round(diagram.carrierHzLow)} Hz`
                : `，载波 ${diagram.carrierHz} Hz`}
            </span>
          </>
        )}
      </figcaption>
    </figure>
  )
}
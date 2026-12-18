import test from 'node:test'
import assert from 'node:assert/strict'
import {
  bitBoundariesMs,
  cyclesPerSymbol,
  diagramFootnote,
  EYE_SYMBOLS,
  blockChain,
  blockFootnote,
  constellationFootnote,
  constellationPoints,
  diagramSeconds,
  eyeFootnote,
  eyeTraces,
  parseDiagram,
  raisedCosinePulse,
  spectrumFootnote,
  spectrumLines,
  symbolSeconds,
} from '../src/answer/diagram.ts'

const spec = (bits: string, bitRate: number, carrierHz: number, showBlock = true) => ({
  kind: 'psk-time',
  bits,
  bitRate,
  carrierHz,
  showBlock,
})

test('白名单：不合规的规格一律返回 null，不猜也不补默认值', () => {
  assert.equal(parseDiagram(null), null)
  assert.equal(parseDiagram('psk-time'), null)
  assert.equal(parseDiagram({ ...spec('1011001', 2000, 4000), kind: 'ofdm-eye' }), null)
  // 码元只有 3 位，短于 4 位下限
  assert.equal(parseDiagram(spec('011', 2000, 4000)), null)
  // 不止 0 与 1
  assert.equal(parseDiagram(spec('10a1011', 2000, 4000)), null)
  // 超过 16 位
  assert.equal(parseDiagram(spec('01'.repeat(9), 2000, 4000)), null)
  // 波特率与载波出界
  assert.equal(parseDiagram(spec('1011001', 50, 4000)), null)
  assert.equal(parseDiagram(spec('1011001', 2000, 30000)), null)
  // showBlock 必须是布尔
  assert.equal(parseDiagram({ ...spec('1011001', 2000, 4000), showBlock: 'yes' }), null)
  // 合规的那一份要原样通过
  assert.deepEqual(parseDiagram(spec('1011001', 2000, 4000)), spec('1011001', 2000, 4000))
})

test('码元段数等于比特数：分界点正好落在每个 T_b 的整数倍上', () => {
  const diagram = parseDiagram(spec('1011001', 2000, 4000))
  assert.ok(diagram)
  const boundaries = bitBoundariesMs(diagram)
  // 7 位 ⇒ 8 条边界（含首尾），也就是 7 段
  assert.equal(boundaries.length, diagram.bits.length + 1)
  const symbolMs = symbolSeconds(diagram) * 1000
  for (let index = 0; index < boundaries.length; index += 1) {
    assert.ok(Math.abs(boundaries[index] - index * symbolMs) < 1e-6)
  }
  // 相位分界：第 2 个码元的起点就是 T_b
  assert.equal(boundaries[1], symbolMs)
  assert.equal(diagramSeconds(diagram) * 1000, symbolMs * 7)
})

test('f_c 与 f_b 不是整数倍时，底注切到「不在峰点」', () => {
  const onPeak = parseDiagram(spec('010110', 1200, 2400))
  assert.ok(onPeak)
  // 2400 / 1200 = 2，整数个载波周期
  assert.equal(cyclesPerSymbol(onPeak), 2)
  assert.match(diagramFootnote(onPeak), /f_c·T_b\s*=\s*2/)
  assert.match(diagramFootnote(onPeak), /相位翻转落在峰点/)
  assert.doesNotMatch(diagramFootnote(onPeak), /不在峰点/)

  const offPeak = parseDiagram(spec('010110', 1200, 2500))
  assert.ok(offPeak)
  assert.equal(cyclesPerSymbol(offPeak), null)
  assert.match(diagramFootnote(offPeak), /非整数个载波周期/)
  assert.match(diagramFootnote(offPeak), /相位翻转不在峰点/)
})
test('星座图：只收 2 / 4 / 16 / 64 四档，格点数与点数对得上', () => {
  for (const order of [2, 4, 16, 64] as const) {
    assert.deepEqual(parseDiagram({ kind: 'constellation', order }), { kind: 'constellation', order })
    assert.equal(constellationPoints(order).length, order)
  }
  for (const bad of [8, 32, '16', 16.5, undefined]) {
    assert.equal(parseDiagram({ kind: 'constellation', order: bad }), null)
  }
  // 2 点是 BPSK 的 ±1 实轴两点
  assert.deepEqual(constellationPoints(2), [
    { i: -1, q: 0 },
    { i: 1, q: 0 },
  ])
  // 16QAM 是 4×4 奇整数格点
  const sixteen = constellationPoints(16)
  assert.deepEqual(sixteen[0], { i: -3, q: -3 })
  assert.deepEqual(sixteen[15], { i: 3, q: 3 })
  assert.match(constellationFootnote({ kind: 'constellation', order: 16 }), /16QAM 星座图：16 个点（4×4 格点），每符号 4 bit/)
})

test('眼图：alpha 只收 0–1 的数，脉冲在整数时刻只有 t=0 非零，码元中心采到 ±1', () => {
  assert.deepEqual(parseDiagram({ kind: 'eye', alpha: 0.35 }), { kind: 'eye', alpha: 0.35 })
  assert.deepEqual(parseDiagram({ kind: 'eye', alpha: 0 }), { kind: 'eye', alpha: 0 })
  assert.deepEqual(parseDiagram({ kind: 'eye', alpha: 1 }), { kind: 'eye', alpha: 1 })
  for (const bad of [-0.1, 1.1, '0.35', null, Number.NaN]) {
    assert.equal(parseDiagram({ kind: 'eye', alpha: bad }), null)
  }
  assert.equal(parseDiagram({ kind: 'eye' }), null)

  assert.equal(raisedCosinePulse(0, 0.35), 1)
  for (const k of [-2, -1, 1, 2]) assert.ok(Math.abs(raisedCosinePulse(k, 0.35)) < 1e-9)

  const traces = eyeTraces(0.35)
  assert.equal(traces.length, EYE_SYMBOLS.length - 2)
  assert.equal(traces[0].length, 65)
  // 每条轨迹的中间点（t=0，码元中心）应精确等于被测量的那个符号
  for (let index = 0; index < traces.length; index += 1) {
    const center = traces[index][32]
    assert.ok(Math.abs(center[1] - EYE_SYMBOLS[index + 1]!) < 1e-9, `第 ${index} 条轨迹中心是 ${center[1]}`)
  }
  assert.match(eyeFootnote({ kind: 'eye', alpha: 0.35 }), /α = 0\.35/)
})

test('频谱图：AM / DSB / SSB 三种调制，谱线位置与幅度对得上', () => {
  const base = { kind: 'spectrum' as const, modulation: 'am' as const, carrierHz: 1000, messageHz: 100, m: 0.6 }
  assert.deepEqual(parseDiagram(base), base)
  assert.deepEqual(parseDiagram({ ...base, modulation: 'dsb' }), { ...base, modulation: 'dsb' })
  assert.deepEqual(parseDiagram({ ...base, modulation: 'ssb' }), { ...base, modulation: 'ssb' })
  assert.equal(parseDiagram({ ...base, modulation: 'fm' }), null)
  assert.equal(parseDiagram({ ...base, carrierHz: 50 }), null)
  assert.equal(parseDiagram({ ...base, messageHz: 10 }), null)
  assert.equal(parseDiagram({ ...base, m: 0 }), null)
  assert.equal(parseDiagram({ ...base, m: 2 }), null)

  const am = spectrumLines(base)
  assert.deepEqual(am, [
    { role: 'lsb', freq: 900, amp: 0.3 },
    { role: 'carrier', freq: 1000, amp: 1 },
    { role: 'usb', freq: 1100, amp: 0.3 },
  ])
  const dsb = spectrumLines({ ...base, modulation: 'dsb' })
  assert.deepEqual(dsb.map((line) => line.role), ['lsb', 'usb'])
  assert.equal(dsb.length, 2)
  const ssb = spectrumLines({ ...base, modulation: 'ssb' })
  assert.deepEqual(ssb, [{ role: 'usb', freq: 1100, amp: 0.3 }])
  assert.match(spectrumFootnote(base), /AM 单音频谱.*带宽 200 Hz/)
  assert.match(spectrumFootnote({ ...base, modulation: 'ssb' }), /带宽 100 Hz/)
})

test('框图：digital 九格、baseband 六格，只收这两种链', () => {
  assert.deepEqual(parseDiagram({ kind: 'block', chain: 'digital' }), { kind: 'block', chain: 'digital' })
  assert.deepEqual(parseDiagram({ kind: 'block', chain: 'baseband' }), { kind: 'block', chain: 'baseband' })
  assert.equal(parseDiagram({ kind: 'block', chain: 'pcm' }), null)
  assert.equal(parseDiagram({ kind: 'block' }), null)

  const digital = blockChain({ kind: 'block', chain: 'digital' })
  assert.equal(digital.length, 9)
  assert.equal(digital[0], '信源')
  assert.equal(digital[4], '信道')
  assert.equal(digital[8], '信宿')
  const baseband = blockChain({ kind: 'block', chain: 'baseband' })
  assert.deepEqual(baseband, ['信源', '码型变换', '信道', '接收滤波', '抽样判决', '信宿'])
  assert.match(blockFootnote({ kind: 'block', chain: 'digital' }), /噪声加在信道里/)
  assert.match(blockFootnote({ kind: 'block', chain: 'baseband' }), /抽样判决/)
})

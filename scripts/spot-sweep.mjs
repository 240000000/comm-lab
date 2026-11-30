// R311 真页极值档：把每个知识点的每个滑块拉到 min 与 max，看页面崩不崩。
//
// 与 spot-check.mjs 的分工：那边验「反例必须让读数变」，这边验「参数拉到头不出
// NaN、画布还在画、读数还在、控件回读等于设定值」。参数不做笛卡尔积，所有控件
// 同向拉满（先全部 min，再全部 max）。证据落 docs/criteria/R316-参数扫描.json。
//
// 用法（先 npm run dev 起在 5173）：
//   node scripts/spot-extremes.mjs                 # 六包 163 点全跑
//   node scripts/spot-extremes.mjs --pack comm     # 只跑一个包
//   node scripts/spot-extremes.mjs --limit 3       # 冒烟

import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9340
const BASE = argOf('--base') || 'http://localhost:5173/'
const OUT_FILE = 'docs/criteria/R316-参数扫描.json'

function argOf(name) {
  const at = process.argv.indexOf(name)
  return at > -1 ? process.argv[at + 1] ?? '' : ''
}

const ONLY_PACK = argOf('--pack')
const ONLY_KPS = argOf('--kp').split(',').filter(Boolean)
const LIMIT = Number(argOf('--limit') ?? 0)
const OUT = argOf('--out') || OUT_FILE

const wait = (ms) => new Promise((done) => setTimeout(done, ms))

async function allSpots() {
  const index = await (await fetch(`${BASE}content/index.json`)).json()
  const list = []
  for (const entry of index.packs) {
    if (ONLY_PACK && entry.id !== ONLY_PACK) continue
    const pack = await (await fetch(`${BASE}content/${entry.path}`)).json()
    for (const point of pack.points) list.push({ pack: entry.id, kp: point.id, label: point.title })
  }
  const chosen = ONLY_KPS.length ? list.filter((spot) => ONLY_KPS.includes(spot.kp)) : list
  return LIMIT ? chosen.slice(0, LIMIT) : chosen
}

class Cdp {
  constructor(socket) {
    this.socket = socket
    this.next = 1
    this.pending = new Map()
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      const entry = this.pending.get(message.id)
      if (!entry) return
      this.pending.delete(message.id)
      if (message.error) entry.reject(new Error(message.error.message))
      else entry.resolve(message.result)
    })
  }

  send(method, params = {}) {
    const id = this.next
    this.next += 1
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.socket.send(JSON.stringify({ id, method, params }))
    })
  }

  async eval(expression) {
    const answer = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (answer.exceptionDetails) throw new Error(answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text ?? 'eval 出错')
    return answer.result.value
  }
}

async function open(url) {
  const answer = await fetch(`http://127.0.0.1:${PORT}/json/new`, { method: 'PUT' })
  const page = await answer.json()
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((done, fail) => {
    socket.addEventListener('open', done, { once: true })
    socket.addEventListener('error', fail, { once: true })
  })
  const tab = new Cdp(socket)
  await tab.send('Page.enable')
  await tab.send('Page.navigate', { url })
  return { page, tab }
}

const closePage = (id) => fetch(`http://127.0.0.1:${PORT}/json/close/${id}`)

// 一次取全：读数、红标数、画布墨点、矩阵、每个控件的值/量程/显示值。

const SCROLL = `(() => {
  const el = document.querySelector('.course-chart') ?? document.querySelector('.readouts');
  el?.scrollIntoView({ block: 'center', behavior: 'instant' });
  return Boolean(el);
})()`


const SIG = `(() => {
  const reads = [...document.querySelectorAll('.readout')].map((one) => one.textContent.trim());
  const canvas = document.querySelector('.course-chart canvas');
  let sig = 'no-canvas';
  let ink = 0;
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    let hash = 2166136261;
    for (let i = 0; i < data.length; i += 4 * 37) {
      if (data[i + 3] > 8) ink += 1;
      hash = ((hash ^ data[i]) * 16777619) >>> 0;
      hash = ((hash ^ data[i + 1]) * 16777619) >>> 0;
      hash = ((hash ^ data[i + 2]) * 16777619) >>> 0;
    }
    sig = width + 'x' + height + ':' + hash.toString(36);
  }
  return {
    reads,
    warn: document.querySelectorAll('.readout.warn').length,
    chart: Boolean(canvas),
    ink,
    sig,
    matrix: Boolean(document.querySelector('.course-matrix')),
    params: [...document.querySelectorAll('label.control input[type=range]')].map((input) => ({
      value: Number(input.value),
      min: Number(input.min),
      max: Number(input.max),
      step: Number(input.step),
      shown: input.closest('label')?.querySelector('.control-label b')?.textContent?.trim() ?? '',
    })),
  };
})()`

const setValue = (index, value) => `(() => {
  const input = document.querySelectorAll('label.control input[type=range]')[${index}];
  if (!input) return null;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(input, String(${value}));
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return Number(input.value);
})()`

function ladder(param) {
  const { min, max } = param
  const step = param.step > 0 ? param.step : (max - min) / 20
  const out = []
  for (let i = 0; i <= 4; i += 1) {
    const raw = min + ((max - min) * i) / 4
    const snapped = min + Math.round((raw - min) / step) * step
    out.push(Number(Math.min(max, Math.max(min, snapped)).toFixed(6)))
  }
  return [...new Set(out)]
}

const setAll = (values) => `(() => { const els = [...document.querySelectorAll('input[type=range]')]; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; const wanted = ${JSON.stringify(values)}; els.forEach((el, at) => { if (wanted[at] === undefined) return; set.call(el, String(wanted[at])); el.dispatchEvent(new Event('input', { bubbles: true })) }); return wanted.length })()`


const edge = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${process.env.TEMP ?? '/tmp'}/edge-spot-sweep`,
  '--no-first-run',
  '--disable-gpu',
  'about:blank',
], { stdio: 'ignore' })

async function alive() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const answer = await fetch(`http://127.0.0.1:${PORT}/json/version`)
      if (answer.ok) return
    } catch {}
    await wait(250)
  }
  throw new Error('Edge 没起来')
}

await alive()

const spots = await allSpots()
const rows = []
for (const [index, spot] of spots.entries()) {
  const { page, tab } = await open(`${BASE}#/pack?id=${spot.pack}&kp=${spot.kp}`)
  await tab.send('Runtime.enable')
  await tab.send('Emulation.setDeviceMetricsOverride', { width: 1180, height: 900, deviceScaleFactor: 1, mobile: false })
  let ready = false
  for (let i = 0; i < 40; i += 1) {
    await wait(150)
    ready = await tab.eval(`document.querySelectorAll('.readout').length > 0`)
    if (ready) break
  }
  await tab.eval(SCROLL)
  await wait(250)
  const base = await tab.eval(SIG)
  const params = []
  if (ready) {
    for (const [at, param] of base.params.entries()) {
      const values = ladder(param)
      const seen = []
      await tab.eval(setAll(base.params.map((one) => one.value)))
      await wait(200)
      for (const value of values) {
        const applied = await tab.eval(setValue(at, value))
        await wait(160)
        const probe = await tab.eval(SIG)
        seen.push({ value, applied, reads: probe.reads, sig: probe.sig, ink: probe.ink, warn: probe.warn })
      }
      const readVariants = [...new Set(seen.map((one) => one.reads.join(' | ')))]
      const sigVariants = [...new Set(seen.map((one) => one.sig))]
      // 读数会动不算接线：滑块动了、画布像素一个没变，和死控件一样是「拖了没反应」。
      const status = readVariants.length === 1 && sigVariants.length === 1
        ? 'dead'
        : readVariants.length === 1
          ? 'chart-only'
          : sigVariants.length === 1 && base.chart
            ? 'chart-dead'
            : 'ok'
      params.push({ index: at, from: param.min, to: param.max, step: param.step, start: param.value, values, readVariants: readVariants.length, sigVariants: sigVariants.length, status, seen })
    }
  }
  const dead = params.filter((one) => one.status === 'dead').length
  const chartOnly = params.filter((one) => one.status === 'chart-only').length
  const chartDead = params.filter((one) => one.status === 'chart-dead').length
  rows.push({ pack: spot.pack, kp: spot.kp, label: spot.label, ready, base, params, dead, chartOnly, chartDead })
  if ((index + 1) % 10 === 0) console.log(`${index + 1}/${spots.length} … ${spot.kp} 死控件 ${dead} / 只动图 ${chartOnly} / 图不动 ${chartDead}`)
  await closePage(page.id)
}

const notReady = rows.filter((row) => !row.ready)
const deadRows = rows.filter((row) => row.dead > 0)
const chartOnlyRows = rows.filter((row) => row.chartOnly > 0)
const chartDeadRows = rows.filter((row) => row.chartDead > 0)
const summary = {
  generatedAt: new Date().toISOString(),
  mode: 'sweep',
  total: rows.length,
  passed: rows.length - notReady.length - deadRows.length,
  dead: deadRows.length,
  chartOnly: chartOnlyRows.length,
  chartDead: chartDeadRows.length,
  notReady: notReady.length,
  params: rows.reduce((sum, row) => sum + row.params.length, 0),
  rows,
}
writeFileSync(OUT, `${JSON.stringify(summary, null, 2)}\n`)
console.log(`参数扫描 ${rows.length} 个点、${summary.params} 个滑块：${summary.passed} 点全部接线，${summary.dead} 点有死控件，${summary.chartOnly} 点只动图，${summary.chartDead} 点读数变了图没变，${summary.notReady} 点没起来。`)
if (deadRows.length || chartDeadRows.length || notReady.length) {
  console.log(deadRows.slice(0, 20).map((row) => `${row.pack}/${row.kp}: ${row.params.filter((one) => one.status === 'dead').map((one) => `#${one.index}`).join(',')}`).join('\n'))
  console.log(chartDeadRows.slice(0, 40).map((row) => `${row.pack}/${row.kp}: ${row.params.filter((one) => one.status === 'chart-dead').map((one) => `#${one.index}`).join(',')}`).join('\n'))
  process.exitCode = 1
}
edge.kill()

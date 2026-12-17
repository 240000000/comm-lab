// R311 真页极值档：把每个知识点的每个滑块拉到 min 与 max，看页面崩不崩。
//
// 与 spot-check.mjs 的分工：那边验「反例必须让读数变」，这边验「参数拉到头不出
// NaN、画布还在画、读数还在、控件回读等于设定值」。参数不做笛卡尔积，所有控件
// 同向拉满（先全部 min，再全部 max）。证据落 docs/criteria/R311-极值档.json。
//
// 用法（先 npm run dev 起在 5173）：
//   node scripts/spot-extremes.mjs                 # 七个包全跑
//   node scripts/spot-extremes.mjs --pack comm     # 只跑一个包
//   node scripts/spot-extremes.mjs --limit 3       # 冒烟
//   node scripts/spot-extremes.mjs --out docs/criteria/R648-极值档.json  # 本轮证据另存

import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9339
const BASE = 'http://localhost:5173/'
const OUT_FILE = 'docs/criteria/R311-极值档.json'

function argOf(name) {
  const at = process.argv.indexOf(name)
  return at > -1 ? process.argv[at + 1] ?? '' : ''
}

const ONLY_PACK = argOf('--pack')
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
  return LIMIT ? list.slice(0, LIMIT) : list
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
const PROBE = `(() => {
  const reads = [...document.querySelectorAll('.readout')];
  const canvas = document.querySelector('.course-chart canvas');
  let ink = 0;
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    if (width && height) {
      const data = ctx.getImageData(0, 0, width, height).data;
      for (let i = 0; i < data.length; i += 4 * 89) {
        if (data[i + 3] > 0 && !(data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 245)) ink += 1;
      }
    }
  }
  return {
    reads: reads.map((one) => one.textContent.trim()),
    warn: reads.filter((one) => one.classList.contains('warn')).length,
    chart: Boolean(canvas),
    ink,
    matrix: Boolean(document.querySelector('.course-matrix')),
    params: [...document.querySelectorAll('.course-params input[type=range]')].map((one) => ({
      key: one.name || one.id || '',
      value: one.value,
      min: one.min,
      max: one.max,
      step: one.step,
      shown: one.closest('label')?.querySelector('b')?.textContent.trim() ?? '',
    })),
  };
})()`

const setTier = (tier) => `(() => {
  const inputs = [...document.querySelectorAll('.course-params input[type=range]')];
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  let changed = 0;
  for (const one of inputs) {
    const target = one.${tier};
    if (String(one.value) === String(target)) continue;
    setter.call(one, target);
    one.dispatchEvent(new Event('input', { bubbles: true }));
    changed += 1;
  }
  return { changed, total: inputs.length };
})()`

const SCROLL = `(() => {
  const el = document.querySelector('.course-chart') ?? document.querySelector('.readouts');
  el?.scrollIntoView({ block: 'center', behavior: 'instant' });
  return Boolean(el);
})()`

function judge(label, probe, tier) {
  const problems = []
  const text = probe.reads.join(' | ')
  if (!probe.reads.length) problems.push(`${tier}：读数是空的`)
  if (/NaN|Infinity|undefined/.test(text)) problems.push(`${tier}：读数里出现 NaN/Infinity/undefined`)
  if (probe.chart && probe.ink === 0) problems.push(`${tier}：画布在但一个墨点都没画`)
  if (!probe.chart && !probe.matrix) problems.push(`${tier}：图和表都没有`)
  for (const one of probe.params) {
    const expect = tier === 'min' ? one.min : one.max
    if (one.value !== expect) problems.push(`${tier}：控件 ${one.key || one.shown} 回读 ${one.value}，设定 ${expect}`)
  }
  return problems
}

const edge = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${process.env.TEMP ?? '/tmp'}/edge-spot-extremes`,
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
  const debug = ready ? '' : await tab.eval(`JSON.stringify({ href: location.href, text: document.body.innerText.slice(0, 160) })`)
  await tab.eval(SCROLL)
  await wait(250)
  const fallback = await tab.eval(PROBE)
  const tiers = []
  if (ready) {
    for (const tier of ['min', 'max']) {
      const applied = await tab.eval(setTier(tier))
      await wait(300)
      const probe = await tab.eval(PROBE)
      tiers.push({ tier, applied, probe, problems: judge(spot.kp, probe, tier) })
    }
  }
  const problems = ready ? tiers.flatMap((one) => one.problems) : ['页面没起来：等不到 .readout']
  rows.push({ pack: spot.pack, kp: spot.kp, label: spot.label, ready, debug, fallback, tiers, problems })
  if ((index + 1) % 10 === 0) console.log(`${index + 1}/${spots.length} … ${spot.kp} ${problems.length ? '有毛病' : 'ok'}`)
  await closePage(page.id)
}

const bad = rows.filter((row) => row.problems.length)
const summary = {
  generatedAt: new Date().toISOString(),
  packs: [...new Set(rows.map((row) => row.pack))],
  total: rows.length,
  passed: rows.length - bad.length,
  failed: bad.length,
  rows,
}
writeFileSync(OUT, `${JSON.stringify(summary, null, 2)}\n`)
console.log(`极值档 ${rows.length} 个点：${summary.passed} 通过，${bad.length} 有问题。`)
if (bad.length) {
  console.log(bad.slice(0, 20).map((row) => `${row.pack}/${row.kp}: ${row.problems.join('；')}`).join('\n'))
  process.exitCode = 1
}
edge.kill()

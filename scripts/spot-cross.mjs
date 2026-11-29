// R313 真页跨参数档：一个参数拉满、另一个拉到零，看两个口径互相打架时页面崩不崩。
//
// 与 spot-extremes.mjs 的分工：那边所有滑块同向拉到头，这边做交叉（p_i=max 且
// p_j=min），其余参数回到默认值。每个知识点按有序对穷举，点数 n 出 n(n-1) 种组合。
// 判据与极值档同口径：读数非空、无 NaN/Infinity/undefined、有画布则墨点 > 0、无画布
// 必须有矩阵、参与交叉的两个控件回读等于设定值。证据落 docs/criteria/R313-跨参数.json。
//
// 用法（先 npm run dev 起在 5173）：
//   node scripts/spot-cross.mjs                  # 六包 163 点全跑（444 种组合）
//   node scripts/spot-cross.mjs --pack comm      # 只跑一个包
//   node scripts/spot-cross.mjs --limit 3        # 冒烟

import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9339
const BASE = 'http://localhost:5173/'
const OUT_FILE = 'docs/criteria/R313-跨参数.json'

function argOf(name) {
  const at = process.argv.indexOf(name)
  return at > -1 ? process.argv[at + 1] ?? '' : ''
}

const ONLY_PACK = argOf('--pack')
const LIMIT = Number(argOf('--limit') ?? 0)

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


const SCROLL = `(() => {
  const el = document.querySelector('.course-chart') ?? document.querySelector('.readouts');
  el?.scrollIntoView({ block: 'center', behavior: 'instant' });
  return Boolean(el);
})()`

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
const bad = []

function judgeCross(plan, probe, expect) {
  const problems = []
  if (!probe.reads.length) problems.push(plan + '：没有读数')
  for (const one of probe.reads) {
    if (/NaN|Infinity|undefined/.test(one)) problems.push(plan + '：读数里有非数 ' + one.slice(0, 40))
  }
  if (probe.chart && !(probe.ink > 0)) problems.push(plan + '：画布上没画东西')
  if (!probe.chart && !probe.matrix) problems.push(plan + '：图和表都没有')
  for (let i = 0; i < probe.params.length; i += 1) {
    const want = expect[i]
    if (want === null || want === undefined) continue
    if (probe.params[i].value !== String(want)) {
      problems.push(plan + '：第 ' + (i + 1) + ' 个控件回读 ' + probe.params[i].value + '，设定 ' + want)
    }
  }
  return problems
}

function comboScript(defaults, targets) {
  return '(() => {\n' +
    "  const inputs = [...document.querySelectorAll('.course-params input[type=range]')]\n" +
    "  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set\n" +
    '  const defaults = ' + JSON.stringify(defaults) + '\n' +
    '  const targets = ' + JSON.stringify(targets) + '\n' +
    '  let changed = 0\n' +
    '  for (let i = 0; i < inputs.length; i += 1) {\n' +
    '    const want = targets[i] === null || targets[i] === undefined ? defaults[i] : targets[i]\n' +
    '    if (String(inputs[i].value) === String(want)) continue\n' +
    '    setter.call(inputs[i], want)\n' +
    "    inputs[i].dispatchEvent(new Event('input', { bubbles: true }))\n" +
    '    changed += 1\n' +
    '  }\n' +
    '  return { changed, total: inputs.length }\n' +
    '})()'
}

for (const [index, spot] of spots.entries()) {
  const url = BASE + '#/pack?id=' + spot.pack + '&kp=' + spot.kp
  const { page, tab } = await open(url)
  let ready = false
  for (let i = 0; i < 40; i += 1) {
    await wait(150)
    ready = await tab.eval("document.querySelectorAll('.readout').length > 0")
    if (ready) break
  }
  if (!ready) {
    rows.push({ pack: spot.pack, kp: spot.kp, label: spot.label, ready: false, params: 0, combos: [] })
    bad.push(spot.kp + '：页面没起来')
    await closePage(page.id)
    continue
  }
  await tab.eval(SCROLL)
  await wait(250)
  const base = await tab.eval(PROBE)
  const defaults = base.params.map((one) => one.value)
  const combos = []
  if (base.params.length < 2) combos.push({ plan: 'skip：只有一个参数', applied: null, probe: null, problems: [] })
  for (let i = 0; i < base.params.length; i += 1) {
    for (let j = 0; j < base.params.length; j += 1) {
      if (i === j) continue
      const targets = defaults.map(() => null)
      targets[i] = base.params[i].max
      targets[j] = base.params[j].min
      const plan = 'p' + (i + 1) + '=max,p' + (j + 1) + '=min'
      const applied = await tab.eval(comboScript(defaults, targets))
      await wait(180)
      const probe = await tab.eval(PROBE)
      const problems = judgeCross(plan, probe, targets)
      combos.push({ plan, applied, probe, problems })
      if (problems.length) bad.push(spot.kp + ' ' + plan + '：' + problems.join('；'))
    }
  }
  rows.push({ pack: spot.pack, kp: spot.kp, label: spot.label, ready: true, params: base.params.length, defaults, base, combos })
  await closePage(page.id)
  if ((index + 1) % 10 === 0) console.log('进度 ' + (index + 1) + '/' + spots.length)
}

const payload = {
  generatedAt: new Date().toISOString(),
  mode: 'cross',
  total: rows.length,
  passed: rows.filter((one) => one.ready && one.combos.every((c) => c.problems.length === 0)).length,
  problems: bad.length,
  combos: rows.reduce((sum, one) => sum + one.combos.filter((c) => c.applied).length, 0),
  rows,
}
writeFileSync(OUT_FILE, JSON.stringify(payload, null, 1) + '\n')
console.log('跨参数 ' + payload.total + ' 个点、' + payload.combos + ' 种组合，' + payload.passed + ' 点通过，' + bad.length + ' 处问题')
for (const one of bad.slice(0, 20)) console.log(' - ' + one)
edge.kill()
if (bad.length) process.exitCode = 1

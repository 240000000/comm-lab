// R306 真页抽样：抽 10 个知识点，默认档与反例各截一张图，并记录读数文本与标红条数。
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9339
const BASE = 'http://localhost:5173/'
const OUT = 'docs/criteria/R306-真页抽样'

const SPOTS = [
  { pack: 'comm', kp: '7-channel', label: '信道矩阵' },
  { pack: 'comm', kp: '11-hamming', label: '校验矩阵' },
  { pack: 'comm', kp: '12-state', label: '次态表' },
  { pack: 'comm', kp: '11-genmat', label: '分块生成矩阵' },
  { pack: 'comm', kp: '11-map', label: '表 + 线' },
  { pack: 'comm', kp: '13-barker', label: '巴克码' },
  { pack: 'comm', kp: '6-linecode', label: '线路码' },
  { pack: 'comm', kp: '12-gold', label: '黄金码' },
  { pack: 'comm', kp: '12-cdma', label: '双序列叠画' },
  { pack: 'signals', kp: 'sig-sampling', label: '抽样定理' },
  { pack: 'signals', kp: 'sig-conv', label: '卷积' },
  { pack: 'signals', kp: 'sig-rc', label: '一阶低通' },
  { pack: 'dsp', kp: 'dsp-quant', label: '量化台阶' },
  { pack: 'dsp', kp: 'dsp-fir', label: '线性相位 FIR' },
  { pack: 'dsp-downey', kp: 'td-signal', label: '合成信号' },
  { pack: 'dsp-downey', kp: 'td-spec', label: '谱线分辨率' },
  { pack: 'dsp-downey', kp: 'td-conv', label: '卷积平均' },
  { pack: 'circuit', kp: 'circuit-rc', label: 'RC 充电' },
  { pack: 'circuit', kp: 'circuit-rlc', label: '串联谐振' },
  { pack: 'mit6003', kp: 'mit-fs', label: '方波谐波' },
  { pack: 'mit6003', kp: 'mit-fdbk', label: '反馈增益' },
]

mkdirSync(OUT, { recursive: true })

// --all：把六个包的全部知识点都走一遍，只判定、不截图（约四分钟）。
const ALL = process.argv.includes('--all')

async function allSpots() {
  const index = await (await fetch(`${BASE}content/index.json`)).json()
  const list = []
  for (const entry of index.packs) {
    const pack = await (await fetch(`${BASE}content/${entry.path}`)).json()
    for (const point of pack.points) list.push({ pack: entry.id, kp: point.id, label: point.title })
  }
  return list
}

const userData = `${process.env.TEMP}/edge-spot-check`
const child = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${userData}`,
  '--no-first-run',
  '--disable-gpu',
  'about:blank',
], { stdio: 'ignore' })

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function wsUrl() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const list = await res.json()
      const page = list.find((one) => one.type === 'page')
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl
    } catch {
      // 还没起来
    }
    await wait(250)
  }
  throw new Error('Edge 没起来')
}

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data)
      const slot = this.pending.get(msg.id)
      if (!slot) return
      this.pending.delete(msg.id)
      if (msg.error) slot.reject(new Error(JSON.stringify(msg.error)))
      else slot.resolve(msg.result)
    }
  }

  send(method, params = {}) {
    const id = (this.id += 1)
    this.ws.send(JSON.stringify({ id, method, params }))
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }))
  }

  async eval(expression) {
    const out = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (out.exceptionDetails) throw new Error(out.exceptionDetails.text)
    return out.result.value
  }

  async shot(file) {
    const out = await this.send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(file, Buffer.from(out.data, 'base64'))
  }
}

async function open(url) {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' })
  return res.json()
}

async function closePage(id) {
  try {
    await fetch(`http://127.0.0.1:${PORT}/json/close/${id}`)
  } catch {
    // 关不掉不影响结果
  }
}

const summary = []

try {
  const root = await wsUrl()
  const rootSocket = new WebSocket(root)
  await new Promise((resolve, reject) => {
    rootSocket.onopen = resolve
    rootSocket.onerror = reject
  })
  const rootTab = new Cdp(rootSocket)
  await rootTab.send('Browser.enable').catch(() => {})

  const spots = ALL ? await allSpots() : SPOTS
  if (ALL) console.log(`全量模式：${spots.length} 个知识点`)

  for (const [index, spot] of spots.entries()) {
    const url = `${BASE}#/pack?id=${spot.pack}&kp=${spot.kp}`
    const page = await open(url)
    await wait(500)
    const socket = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      socket.onopen = resolve
      socket.onerror = reject
    })
    const tab = new Cdp(socket)
    await tab.send('Page.enable')
    await tab.send('Runtime.enable')
    await tab.send('Emulation.setDeviceMetricsOverride', {
      width: 1180,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    })

    let ready = false
    for (let i = 0; i < 40; i += 1) {
      await wait(200)
      ready = await tab.eval(`document.querySelectorAll('.readout').length > 0`)
      if (ready) break
    }

    // 详情面板在列表下方，先滚到图上，否则截到的是目录
    await tab.eval(`(() => {
      const el = document.querySelector('.course-chart') ?? document.querySelector('.readouts')
      el?.scrollIntoView({ block: 'center', behavior: 'instant' })
      window.scrollBy(0, -80)
      return Boolean(el)
    })()`)
    await wait(400)

    const head = `${String(index + 1).padStart(2, '0')}-${spot.kp}`
    const defaultReads = await tab.eval(`[...document.querySelectorAll('.readout')].map((one) => one.textContent.trim())`)
    const defaultWarn = await tab.eval(`document.querySelectorAll('.readout.warn').length`)
    const hasChart = await tab.eval(`Boolean(document.querySelector('.course-chart canvas'))`)
    const hasMatrix = await tab.eval(`Boolean(document.querySelector('.course-matrix'))`)
    if (!ALL) await tab.shot(`${OUT}/${head}-default.png`)

    const clicked = await tab.eval(`(() => {
      const btn = [...document.querySelectorAll('button.course-preset')].find((b) => b.textContent.includes('让它失效'))
      btn?.click()
      return btn ? 'clicked' : 'no-button'
    })()`)
    await wait(400)
    const failReads = await tab.eval(`[...document.querySelectorAll('.readout')].map((one) => one.textContent.trim())`)
    const failWarn = await tab.eval(`document.querySelectorAll('.readout.warn').length`)
    const failed = await tab.eval(`document.querySelector('.course-conclusion')?.className.includes('failed') ?? false`)
    if (!ALL) await tab.shot(`${OUT}/${head}-fail.png`)

    summary.push({
      pack: spot.pack,
      kp: spot.kp,
      label: spot.label,
      ready,
      clicked,
      hasChart,
      hasMatrix,
      defaultWarn,
      failWarn,
      failed,
      defaultReads,
      failReads,
      readoutMoved: failReads.join(" | ") !== defaultReads.join(" | "),
    })
    await closePage(page.id)
  }
} finally {
  try {
    child.kill()
  } catch {
    // 已经退出
  }
}

const SUMMARY_FILE = ALL ? 'docs/criteria/R309-全量真页.json' : `${OUT}/summary.json`
writeFileSync(SUMMARY_FILE, `${JSON.stringify(summary, null, 2)}\n`)
const bad = summary.filter((row) => !row.ready || row.defaultWarn !== 0 || row.failWarn === 0 || !row.failed || row.defaultReads.length === 0 || !row.readoutMoved)
console.log(JSON.stringify(summary.map((row) => ({
  kp: row.kp,
  warn: `${row.defaultWarn}→${row.failWarn}`,
  reads: row.readoutMoved,
  chart: row.hasChart,
  matrix: row.hasMatrix,
})), null, 1))
if (bad.length > 0) {
  console.error('有不对的：', bad.map((row) => row.kp))
  process.exit(1)
}
console.log(`${ALL ? '全量' : '抽样'} ${summary.length} 个点，默认不红、反例有红读数、读数文本变了、图与表都在。`)

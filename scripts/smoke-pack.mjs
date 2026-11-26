// R267 真页探针：四个内容包各开一屏，核知识点数、读数、滑块、失效与复位。
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9337
const BASE = 'http://localhost:5173/'

const PACKS = [
  { id: 'signals', label: '信号与系统', expect: 3 },
  { id: 'dsp', label: '数字信号处理', expect: 2 },
  { id: 'comm', label: '通信原理', expect: 144 },
  { id: 'dsp-downey', label: 'Think DSP', expect: 4 },
  { id: 'circuit', label: '电路分析', expect: 2 },
  { id: 'mit6003', label: 'MIT 6.003', expect: 4 },
]

const userData = `${process.env.TEMP}/edge-proof-pack`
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
}

async function open(url) {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' })
  return res.json()
}

const summary = []

try {
  const target = await wsUrl()
  const socket = new WebSocket(target)
  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = reject
  })
  for (const pack of PACKS) {
    const page = await open(`${BASE}#/pack?id=${pack.id}`)
    await wait(400)
    const pageSocket = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      pageSocket.onopen = resolve
      pageSocket.onerror = reject
    })
    const tab = new Cdp(pageSocket)
    await tab.send('Page.enable')
    await tab.send('Runtime.enable')

    // 等 React 把内容包读出来
    let ready = false
    for (let i = 0; i < 40; i += 1) {
      await wait(200)
      ready = await tab.eval(`document.querySelectorAll('.course-item').length > 0`)
      if (ready) break
    }
    if (!ready) throw new Error(`${pack.id} 没渲染出来`)

    const points = await tab.eval(`document.querySelectorAll('.course-item').length`)
    const readouts = await tab.eval(`document.querySelectorAll('.readout').length`)
    const warnDefault = await tab.eval(`document.querySelectorAll('.readout.warn').length`)
    const boxes = await tab.eval(`document.querySelectorAll('.course-item').length`)
    const before = await tab.eval(`document.querySelector('.readouts')?.textContent ?? ''`)

    // 拖第一个滑块（受控 input 要原生 setter + input 事件）
    const changed = await tab.eval(`(() => {
      const range = document.querySelectorAll('input[type=range]')[1] ?? document.querySelector('input[type=range]')
      if (!range) return 'no-range'
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      const next = Math.min(Number(range.max), Number(range.value) + Number(range.step || 1) * 4)
      setter.call(range, String(next))
      range.dispatchEvent(new Event('input', { bubbles: true }))
      return range.value
    })()`)
    await wait(300)
    const after = await tab.eval(`document.querySelector('.readouts')?.textContent ?? ''`)

    // 让它失效 → 应该有读数标红；再回到默认 → 归零
    await tab.eval(`(() => {
      const btn = [...document.querySelectorAll('button.course-preset')].find((b) => b.textContent.includes('让它失效'))
      btn?.click()
      return btn ? 'clicked' : 'no-button'
    })()`)
    await wait(300)
    const warnFail = await tab.eval(`document.querySelectorAll('.readout.warn').length`)
    const conclusion = await tab.eval(`document.querySelector('.course-conclusion')?.className ?? ''`)

    await tab.eval(`(() => {
      const btn = [...document.querySelectorAll('button.course-preset')].find((b) => b.textContent.includes('回到默认'))
      btn?.click()
    })()`)
    await wait(300)
    const warnBack = await tab.eval(`document.querySelectorAll('.readout.warn').length`)

    summary.push({
      pack: pack.id,
      points,
      expect: pack.expect,
      readouts,
      warnDefault,
      slider: changed,
      valueMoved: before !== after,
      warnFail,
      failedClass: conclusion.includes('failed'),
      warnBack,
      listOk: boxes === points,
    })

    await fetch(`http://127.0.0.1:${PORT}/json/close/${page.id}`)
    pageSocket.close()
  }

  socket.close()
} finally {
  child.kill()
}

const json = JSON.stringify(summary, null, 2)
writeFileSync('docs/criteria/R267-内容包真页.json', `${json}\n`, 'utf8')
console.log(json)

const bad = summary.filter((row) => row.points !== row.expect
  || row.warnDefault !== 0
  || !row.valueMoved
  || row.warnFail === 0
  || !row.failedClass
  || row.warnBack !== 0)
if (bad.length > 0) {
  console.error('有不对的：', bad)
  process.exit(1)
}
console.log(`真页 ${summary.length}/${summary.length} 个包都对`)

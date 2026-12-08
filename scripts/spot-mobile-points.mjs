import { spawn } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9351
const BASE = 'http://localhost:5174/'
const OUT = 'docs/criteria/R548-手机全屏漫游.json'
const wait = (ms) => new Promise((one) => setTimeout(one, ms))

const packs = []
for (const dir of readdirSync('public/content')) {
  try {
    const course = JSON.parse(readFileSync(`public/content/${dir}/course.json`, 'utf8'))
    packs.push({ id: dir, points: (course.points || []).map((one) => one.id) })
  } catch {}
}
const routes = [
  { name: 'home', url: BASE + '#/' },
  { name: 'course', url: BASE + '#/course' },
  { name: 'path', url: BASE + '#/path' },
  { name: 'calendar', url: BASE + '#/calendar' },
  { name: 'counterexamples', url: BASE + '#/counterexamples' },
  { name: 'mission', url: BASE + '#/mission' },
  { name: 'solve', url: BASE + '#/solve' },
  { name: 'limits', url: BASE + '#/limits' },
]
for (const pack of packs) {
  routes.push({ name: 'pack:' + pack.id, url: BASE + '#/pack?id=' + pack.id })
  for (const point of pack.points) routes.push({ name: pack.id + '/' + point, url: BASE + '#/pack?id=' + pack.id + '&point=' + point })
}

class Cdp {
  constructor(ws) { this.ws = ws; this.seq = 0; this.pending = new Map() }
  static async open(url) {
    const ws = new WebSocket(url)
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
    const cdp = new Cdp(ws)
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data)
      const one = cdp.pending.get(msg.id)
      if (!one) return
      cdp.pending.delete(msg.id)
      if (msg.error) one.rej(new Error(JSON.stringify(msg.error)))
      else one.res(msg.result)
    }
    return cdp
  }
  send(method, params = {}) {
    const id = ++this.seq
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })) })
  }
  async eval(expression) {
    const out = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    return out.result?.value
  }
}

const PROBE = `(() => {
  const iw = innerWidth
  const offenders = []
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.right > iw + 1) {
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\\s+/).slice(0, 2).join('.') : ''
      offenders.push((el.tagName.toLowerCase()) + (cls ? '.' + cls : '') + '@' + Math.round(r.right))
      if (offenders.length >= 4) break
    }
  }
  return { sw: document.documentElement.scrollWidth, iw, offenders }
})()`

const edge = spawn(EDGE, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + process.env.TEMP + '/edge-spot-points', '--disable-gpu', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
const stop = () => { try { edge.kill() } catch {} }
let target = null
for (let i = 0; i < 80 && !target; i += 1) {
  await wait(250)
  try {
    const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json()
    target = list.find((one) => one.type === 'page' && one.webSocketDebuggerUrl)
  } catch {}
}
if (!target) { stop(); console.error('Edge 没有起来'); process.exit(2) }
const cdp = await Cdp.open(target.webSocketDebuggerUrl)
await cdp.send('Page.enable')
await cdp.send('Runtime.enable')
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true })

const bad = []
let done = 0
for (const route of routes) {
  await cdp.send('Page.navigate', { url: route.url })
  await wait(320)
  const one = await cdp.eval(PROBE)
  done += 1
  if (one.sw > one.iw + 1) bad.push({ name: route.name, sw: one.sw, iw: one.iw, offenders: one.offenders })
  if (done % 50 === 0) console.log('已看 ' + done + '/' + routes.length + '，横向溢出 ' + bad.length)
}
stop()
const out = { view: '375x812', total: routes.length, overflow: bad }
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n')
console.log('完成：' + routes.length + ' 页，横向溢出 ' + bad.length + ' 页 → ' + OUT)
for (const one of bad.slice(0, 12)) console.log('  ' + one.name + ' sw=' + one.sw + ' [' + one.offenders.join(' ') + ']')

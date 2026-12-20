#!/usr/bin/env node
/**
 * 运行时真页巡检：全站走一遍，抓「页面在悄悄报错」这一类闸门盲区。
 *
 * 与 spot-mobile / spot-keyboard / smoke 的分工：那些验某个功能对不对，这一条验「有没有人炸了」——
 * React 重复 key、未捕获异常、console.error、404 资源、全透明 canvas。R692 的空白画布和
 * R693 的 limits 重复 section 都是先被手工探针抓到、再补进来的，这一条把它们变成常态门禁。
 *
 * 用法：node scripts/spot-runtime.mjs [--base http://localhost:5174/] [--out docs/criteria/R693-运行时真页.json]
 */
import { spawn } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const argOf = (name) => {
  const at = process.argv.indexOf('--' + name)
  return at >= 0 ? process.argv[at + 1] : ''
}
const BASE = (argOf('base') || 'http://localhost:5174/').replace(/\/?$/, '/')
const OUT = argOf('out') ? resolve(ROOT, argOf('out')) : ''
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9388
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
// profile 放系统临时目录，不落仓库；否则浏览器被 kill 时残留目录会被 git 当成新文件。
const profile = resolve(tmpdir(), 'comm-lab-runtime-edge-' + process.pid)

const browser = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-sandbox',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, 'about:blank',
], { stdio: 'ignore' })

let ws
for (let i = 0; i < 60; i += 1) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
    const page = list.find((t) => t.type === 'page')
    if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break }
  } catch {}
  await wait(250)
}
if (!ws) { console.error('Edge 没起来'); browser.kill(); process.exit(1) }
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })

let seq = 0
const pending = new Map()
const events = []
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) {
    events.push({ kind: 'console.' + m.params.type, text: m.params.args.map((a) => a.value ?? a.description ?? JSON.stringify(a.preview ?? {})).join(' ').slice(0, 240) })
  }
  if (m.method === 'Runtime.exceptionThrown') {
    events.push({ kind: 'exception', text: (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 240) })
  }
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
    events.push({ kind: 'log.error', text: (m.params.entry.text + ' ' + (m.params.entry.url ?? '')).slice(0, 240) })
  }
  if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) {
    events.push({ kind: 'http' + m.params.response.status, text: m.params.response.url })
  }
  const one = pending.get(m.id)
  if (one) {
    pending.delete(m.id)
    if (m.error) one.rej(new Error(JSON.stringify(m.error)))
    else one.res(m.result)
  }
}
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++seq
  pending.set(id, { res, rej })
  ws.send(JSON.stringify({ id, method, params }))
})
const ev = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  return r.result?.value
}
await send('Runtime.enable')
await send('Log.enable')
await send('Page.enable')
await send('Network.enable')

// 搜索页初始态本来就只有搜索框，不算空白；其余页至少有标题+正文。
const SPARSE_OK = new Set(['#/search'])
// 每站等「专属根容器」出现再采样：固定 sleep 在慢机器上会截到加载中的 20 字骨架，造成假红。
const READY = {
  '': '.home', '#/course': '.course-tree', '#/solve': '.solve-head', '#/qam': '.lab-qam',
  '#/conv': '.bit-row', '#/ofdm': '.lab-ofdm', '#/mission': '.lab-mission',
  '#/path': '.path-page', '#/calendar': '.calendar-page', '#/counterexamples': '.counter-page',
  '#/review': '.limits-head', '#/search': '.search-head', '#/lesson': '.lesson-page',
  '#/report': '.report-page', '#/project?id=comm': '.project-page', '#/arcade': '.arcade-page',
  '#/siege': '.siege-page', '#/limits': '.limits-head',
}
const readyOf = (route) => READY[route] ?? '.readout' // 包页
const ROUTES = [
  '', '#/course', '#/solve', '#/qam', '#/conv', '#/ofdm', '#/mission', '#/path',
  '#/calendar', '#/counterexamples', '#/review', '#/search', '#/lesson', '#/report',
  '#/project?id=comm', '#/arcade', '#/siege', '#/limits',
  ...['signals', 'dsp', 'dsp-downey', 'comm', 'circuit', 'mit6003', 'image'].map((id) => '#/pack?id=' + id),
]

const problems = []
const rows = []
for (const route of ROUTES) {
  events.length = 0
  await send('Page.navigate', { url: BASE + route })
  // 等专属根容器而不是固定 sleep，慢机器上也不会截到加载骨架。
  const ready = readyOf(route)
  for (let i = 0; i < 50; i += 1) {
    await wait(100)
    if (await ev(`!!document.querySelector(${JSON.stringify(ready)})`)) break
  }
  await wait(150)
  const state = await ev(`(() => {
    const body = document.body.innerText || ''
    const main = document.querySelector('main, .lab, .home, .course-page')?.textContent?.trim() || ''
    const canvases = [...document.querySelectorAll('canvas')]
    const blank = canvases.filter((c) => {
      try {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        const s = new Set()
        for (let i = 0; i < d.length; i += 4 * 97) s.add(d[i] + ',' + d[i+1] + ',' + d[i+2] + ',' + d[i+3])
        return s.size <= 1
      } catch { return false }
    }).length
    return { bodyLen: body.length, mainLen: main.length, canvases: canvases.length, blankCanvas: blank }
  })()`)
  const real = events.filter((e) => !/favicon/.test(e.text))
  const issues = []
  if (state.bodyLen < 100 && !SPARSE_OK.has(route)) issues.push('页面几乎空白（' + state.bodyLen + ' 字）')
  if (state.blankCanvas > 0) issues.push(state.blankCanvas + ' 个全透明 canvas')
  for (const e of real) issues.push(e.kind + '：' + e.text.slice(0, 160))
  for (const issue of issues) problems.push((route || '(首页)') + '：' + issue)
  rows.push({ route: route || '(首页)', ...state, events: real, issues })
}
const result = { checked: ROUTES.length, problems, rows, generated: new Date().toISOString() }
if (OUT) { mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT, JSON.stringify(result, null, 2)) }
const cleanup = () => { try { rmSync(profile, { recursive: true, force: true }) } catch {} }

console.log('运行时真页巡检：' + ROUTES.length + ' 站，' + problems.length + ' 处问题。')
if (problems.length) {
  console.error('\n发现的问题：')
  for (const p of problems) console.error('  ' + p)
  ws.close(); browser.kill(); cleanup()
  process.exit(1)
}
ws.close(); browser.kill(); cleanup()
process.exit(0)

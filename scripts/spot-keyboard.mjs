import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * 键盘 Tab 全链路真页闸门：只用键盘，能不能把全站走一遍。
 *
 * 判据（都在真页上量，不看 CSS 猜，也不自己调 .focus() 假装按过 Tab）：
 *  1. 首 Tab 要落在站内交互元素上，且 :focus-visible 命中——键盘聚焦被浏览器认可；
 *  2. 每个焦点都要有看得见的提示：outline 可见 / box-shadow 可见，或与「同父同 class
 *     但没聚焦的克隆元素」比，边框、背景、文字、阴影里至少有一项真的变了；
 *     —— 光把 outline 抹成 none 又不给替代提示，键盘用户就不知道自己停在哪；
 *  3. 焦点不能落在看不见的元素上（display:none / visibility:hidden / aria-hidden / 尺寸为 0）；
 *  4. 相邻两 Tab 不能停在同一元素（卡住就是焦点陷阱或 tabindex 错乱）；
 *  5. 每站至少能 Tab 出 2 个不同的站内元素（页面不是完全不能键盘操作）；
 *  6. 末尾按一次 Shift+Tab 要回到上一个焦点（顺序能回退）；
 *  7. 首页链里必须出现主入口 .cta-main（进课程视图）。
 *
 * 覆盖与窄屏闸门同源：包清单现读 public/content/index.json，路由清单见 PAGES；
 * 两者由 tests/keyboard-scenes.test.ts 对着 router.ts 与包清单钉住，加页漏测会红。
 *
 * 用法：node scripts/spot-keyboard.mjs [--base http://localhost:5174/] [--out docs/criteria/R685-键盘真页.json]
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9347
const argOf = (name) => {
  const at = process.argv.indexOf('--' + name)
  return at >= 0 ? process.argv[at + 1] : ''
}
const BASE = (argOf('base') || 'http://localhost:5174/').replace(/\/?$/, '/')
const OUT = argOf('out') || ''
const PACKS = JSON.parse(readFileSync(resolve(ROOT, 'public/content/index.json'), 'utf8')).packs.map((one) => one.id)
/** 站内每个路由一个场景；ready 是这一页必然出现的根元素，命中才算加载完。 */
const PAGES = [
  { name: '首页', hash: '#/', ready: '.home' },
  { name: '课程视图', hash: '#/course', ready: '.course-tree' },
  { name: '答题模式', hash: '#/solve', ready: '.solve-head' },
  { name: 'QAM 实验台', hash: '#/qam', ready: '.lab-qam' },
  { name: '卷积码实验台', hash: '#/conv', ready: '.bit-row' },
  { name: 'OFDM 实验台', hash: '#/ofdm', ready: '.lab-ofdm' },
  { name: '任务模式', hash: '#/mission', ready: '.lab-mission' },
  { name: '学习路径', hash: '#/path', ready: '.path-page' },
  { name: '学习日历', hash: '#/calendar', ready: '.calendar-page' },
  { name: '反例索引', hash: '#/counterexamples', ready: '.counter-page' },
  { name: '复习队列', hash: '#/review', ready: '.limits-head' },
  { name: '全站搜屏', hash: '#/search', ready: '.search-head' },
  { name: '课堂模式', hash: '#/lesson', ready: '.lesson-page' },
  { name: '学习报告', hash: '#/report', ready: '.report-page' },
  { name: '项目任务卡', hash: '#/project?id=comm', ready: '.project-page' },
  { name: '十三章闯关', hash: '#/arcade', ready: '.arcade-page' },
  { name: '灯塔防线', hash: '#/siege', ready: '.siege-page' },
  { name: '已知限制', hash: '#/limits', ready: '.limits-head' },
]
const SCENES = [
  ...PACKS.map((id) => ({ name: '包 ' + id, url: BASE + '#/pack?id=' + id, ready: '.readout', home: false })),
  ...PAGES.map((one) => ({ name: one.name, url: BASE + one.hash, ready: one.ready, home: one.hash === '#/' })),
]
/** 每站最多按几次 Tab；键盘闸门看的是链的前段能不能走，不必穷举到底。 */
const TAB_STEPS = 8
const wait = (ms) => new Promise((one) => setTimeout(one, ms))

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.seq = 0
    this.pending = new Map()
  }
  static async open(url) {
    const ws = new WebSocket(url)
    await new Promise((res, rej) => {
      ws.onopen = res
      ws.onerror = rej
    })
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
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async eval(expression) {
    const out = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    return out.result?.value
  }
  /** 发真实的 Tab / Shift+Tab 键，让浏览器自己移动焦点（不碰 .focus()）。 */
  async tab(shift = false) {
    const base = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 }
    const params = shift ? { ...base, modifiers: 8 } : base
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', ...params })
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...params })
  }
  /** Enter 激活按钮：CDP 要 rawKeyDown + char('\\r') + keyUp 才会触发默认 click。 */
  async enter() {
    const base = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }
    await this.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base })
    await this.send('Input.dispatchKeyEvent', { type: 'char', text: '\r', ...base })
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
  }
  async escape() {
    const base = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base })
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
  }
}

/** 读当前焦点：焦点态样式 + 同父同 class 克隆元素的常态样式，现场比对有没有可见提示。 */
const FOCUS = `(() => {
  const el = document.activeElement
  if (!el || el === document.body || el === document.documentElement) return { tag: 'BODY' }
  const cs = getComputedStyle(el)
  const r = el.getBoundingClientRect()
  const outlineVisible = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0
  const shadowVisible = !!cs.boxShadow && cs.boxShadow !== 'none'
  // 克隆一个同父、同 tag、同 class 但不会命中 :focus/:focus-visible/:hover 的元素，作为「常态」基线。
  let differs = false
  try {
    const clone = el.cloneNode(false)
    clone.removeAttribute('id')
    clone.style.cssText += ';position:absolute;left:-9999px;top:0;pointer-events:none;'
    el.parentNode.insertBefore(clone, el)
    const base = getComputedStyle(clone)
    differs = base.borderColor !== cs.borderColor || base.backgroundColor !== cs.backgroundColor
      || base.color !== cs.color || base.boxShadow !== cs.boxShadow || base.outlineColor !== cs.outlineColor
    clone.remove()
  } catch {}
  // 结构路径做唯一标识：同 tag、同 class、同文案的不同元素（例如三个「这项怎么算」）
  // 路径必然不同，而真正的「连续两次 Tab 停在同一元素」路径相同——不误判也不漏判。
  let path = ''
  try {
    const parts = []
    let cur = el
    while (cur && cur !== document.body && parts.length < 8) {
      const parent = cur.parentElement
      const idx = parent ? [...parent.children].indexOf(cur) : 0
      parts.unshift(cur.tagName + '[' + idx + ']')
      cur = parent
    }
    path = parts.join('/')
  } catch {}
  return {
    tag: el.tagName,
    path,
    cls: (el.className || '').toString().slice(0, 60),
    text: (el.textContent || '').trim().slice(0, 40),
    focusVisible: el.matches(':focus-visible'),
    outline: cs.outlineStyle + ' ' + cs.outlineWidth,
    outlineVisible,
    shadowVisible,
    differs,
    hintVisible: outlineVisible || shadowVisible || differs,
    w: Math.round(r.width), h: Math.round(r.height),
    display: cs.display, visibility: cs.visibility,
    ariaHidden: el.getAttribute('aria-hidden'),
    inDialog: !!el.closest('[role=dialog]'),
    ctaMain: el.classList.contains('cta-main'),
  }
})()`

const edge = spawn(
  EDGE,
  [
    '--headless=new',
    '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + process.env.TEMP + '/edge-spot-keyboard',
    '--disable-gpu',
    '--hide-scrollbars',
    'about:blank',
  ],
  { stdio: 'ignore' },
)
const stop = () => {
  try {
    edge.kill()
  } catch {}
}

let target = null
for (let i = 0; i < 60 && !target; i += 1) {
  await wait(250)
  try {
    const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json()
    target = list.find((one) => one.type === 'page' && one.webSocketDebuggerUrl)
  } catch {}
}
if (!target) {
  stop()
  console.error('spot-keyboard：Edge 没起来（' + EDGE + '）')
  process.exit(1)
}

const page = await Cdp.open(target.webSocketDebuggerUrl)
await page.send('Page.enable')
await page.send('Runtime.enable')
await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })

const rows = []
const problems = []
for (const scene of SCENES) {
  await page.send('Page.navigate', { url: 'about:blank' })
  await wait(120)
  await page.send('Page.navigate', { url: scene.url })
  let ready = false
  for (let i = 0; i < 60 && !ready; i += 1) {
    await wait(200)
    ready = await page.eval('document.querySelectorAll(' + JSON.stringify(scene.ready) + ').length > 0')
  }
  await wait(300)
  // 从文档起点开始：每次都先把焦点交还给 body，避免上一站残留影响首 Tab。
  await page.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur()')
  const chain = []
  for (let i = 0; i < TAB_STEPS; i += 1) {
    await page.tab()
    await wait(70)
    chain.push(await page.eval(FOCUS))
  }
  const keys = chain.map((one) => one.tag === 'BODY' ? 'BODY' : (one.path + '|' + one.cls + '|' + one.text))
  const inPage = chain.filter((one) => one.tag !== 'BODY')
  const row = { scene: scene.name, ready, steps: chain.length, inPage: inPage.length, chain }
  rows.push(row)

  const at = (msg) => problems.push(scene.name + '：' + msg)
  if (!ready) at('页面没加载出来（' + scene.ready + ' 一直没出现）')
  if (chain[0].tag === 'BODY') at('首 Tab 没落在站内交互元素上')
  if (!chain[0].focusVisible) at('首 Tab 的 :focus-visible 没命中')
  if (inPage.length < 2) at('只 Tab 出 ' + inPage.length + ' 个站内焦点，页面几乎不能键盘操作')
  chain.forEach((one, idx) => {
    if (one.tag === 'BODY') return
    if (!one.focusVisible) at('第 ' + (idx + 1) + ' 个焦点（' + one.cls + '）:focus-visible 没命中')
    if (!one.hintVisible) at('第 ' + (idx + 1) + ' 个焦点（' + one.cls + '）看不到焦点提示（outline/阴影/颜色差异全无）')
    // 短片入口与关闭叉是键盘用户的关键出入口，只靠颜色变化不算数，必须有真焦点环。
    if (/short-film-(trigger|close)/.test(one.cls) && !(one.outlineVisible || one.shadowVisible)) {
      at('第 ' + (idx + 1) + ' 个焦点（' + one.cls + '）是关键出入口，却没有看得见的焦点环')
    }
    if (one.display === 'none' || one.visibility === 'hidden' || one.ariaHidden === 'true' || one.w === 0 || one.h === 0) {
      at('第 ' + (idx + 1) + ' 个焦点（' + one.cls + '）落在看不见的元素上')
    }
    if (idx > 0 && keys[idx] === keys[idx - 1]) at('第 ' + (idx + 1) + ' 次 Tab 与上一次停在同一元素（卡住）')
  })
  if (scene.home && !chain.some((one) => one.ctaMain)) at('首页键盘链里没出现主入口 .cta-main')

  // Shift+Tab 回退：回到上一个焦点。
  await page.tab(true)
  await wait(70)
  const back = await page.eval(FOCUS)
  const backKey = back.tag === 'BODY' ? 'BODY' : (back.path + '|' + back.cls + '|' + back.text)
  row.shiftBack = backKey === keys[keys.length - 2]
  if (!row.shiftBack) at('Shift+Tab 没回到上一个焦点（回退到了 ' + backKey + '，应是 ' + keys[keys.length - 2] + '）')
}

// 弹窗链路：Tab 到短片入口 → Enter 打开 → 焦点进 dialog 且关闭叉有焦点环 →
// Escape 关闭 → 焦点归还触发按钮。全部靠键盘，不点鼠标、不碰 .focus()。
// 不量「弹窗内 Tab 循环」：原生 video 控件的焦点在 shadow DOM 里，activeElement 恒为
// <video>，headless CDP 也不会把 Escape 的 keydown 派发到 document，会误报成卡住/关不掉。
const dialogCheck = { name: '短片弹窗键盘链路' }
await page.send('Page.navigate', { url: 'about:blank' })
await wait(120)
await page.send('Page.navigate', { url: BASE + '#/' })
for (let i = 0; i < 60; i += 1) {
  await wait(200)
  if (await page.eval("document.querySelectorAll('.home').length > 0")) break
}
await wait(300)
await page.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur()')
let trigger = null
for (let i = 0; i < 12; i += 1) {
  await page.tab()
  await wait(70)
  const one = await page.eval(FOCUS)
  if (/short-film-trigger/.test(one.cls || '')) { trigger = one; break }
}
dialogCheck.reachedTrigger = !!trigger
if (!trigger) problems.push('短片弹窗：Tab 链里没找到 short-film-trigger')
else {
  await page.enter()
  await wait(500)
  const overlay = await page.eval("!!document.querySelector('.short-film-overlay')")
  const focused = await page.eval(FOCUS)
  dialogCheck.overlay = overlay
  dialogCheck.focusInDialog = !!focused.inDialog
  dialogCheck.closeRing = !!(focused.outlineVisible || focused.shadowVisible)
  if (!overlay) problems.push('短片弹窗：Enter 没打开弹层')
  if (!focused.inDialog) problems.push('短片弹窗：打开后焦点没进 dialog')
  if (!focused.focusVisible) problems.push('短片弹窗：关闭叉 :focus-visible 没命中')
  if (!dialogCheck.closeRing) problems.push('短片弹窗：关闭叉没有看得见的键盘焦点环')
  await page.escape()
  await wait(400)
  const closed = await page.eval("!document.querySelector('.short-film-overlay')")
  const back = await page.eval(FOCUS)
  dialogCheck.closed = closed
  dialogCheck.focusReturned = /short-film-trigger/.test(back.cls || '')
  if (!closed) problems.push('短片弹窗：Escape 没关掉弹层')
  if (!dialogCheck.focusReturned) problems.push('短片弹窗：关闭后焦点没还给触发按钮')
}

stop()
const result = { checked: rows.length + 1, tabSteps: TAB_STEPS, problems, rows, dialogCheck }
if (OUT) {
  mkdirSync(dirname(resolve(ROOT, OUT)), { recursive: true })
  writeFileSync(resolve(ROOT, OUT), JSON.stringify(result, null, 2) + '\n')
}
for (const row of rows) {
  console.log((row.shiftBack ? '·' : '!') + ' ' + row.scene + '：' + row.inPage + '/' + row.steps + ' 个站内焦点，回退 ' + (row.shiftBack ? 'OK' : 'FAIL'))
}
console.log((dialogCheck.focusReturned ? '·' : '!') + ' ' + dialogCheck.name + '：Enter 开 / 焦点入 dialog / 关闭叉焦点环 / Escape 关 / 焦点归还')
if (problems.length) {
  console.error('\n键盘真页闸门发现 ' + problems.length + ' 处问题：')
  for (const one of problems.slice(0, 40)) console.error('  - ' + one)
  process.exit(1)
}
console.log('\n键盘真页闸门 ' + rows.length + ' 站 × ' + TAB_STEPS + ' Tab + Shift+Tab 全过，0 问题。')

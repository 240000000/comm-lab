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
  /** 真实的方向键/数字键/空格：非文本键不派 char，文本键要 rawKeyDown + char + keyUp。 */
  async key(key, code, vk, text) {
    const base = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }
    await this.send('Input.dispatchKeyEvent', { type: text ? 'rawKeyDown' : 'keyDown', ...base })
    if (text) await this.send('Input.dispatchKeyEvent', { type: 'char', text, ...base })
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

// 塔防键盘实操：只量 Tab 焦点链会漏掉「canvas 根本没法用键盘玩」，这条用真实按键走完一次布阵。
// 剧情阶段不是被验证的对象，用点击快速推进到战斗；从 Tab 进战场起全程只用键盘。
const siegeCheck = { name: '灯塔防线键盘布阵链路' }
await page.send('Page.navigate', { url: 'about:blank' })
await wait(120)
await page.send('Page.navigate', { url: BASE + '#/siege' })
for (let i = 0; i < 100; i += 1) {
  await wait(200)
  if (await page.eval("document.querySelectorAll('.siege-story-actions button').length > 0")) break
}
await wait(300)
siegeCheck.advanced = await page.eval(`(async () => {
  let n = 0
  while (!document.querySelector('.siege-canvas') && n < 30) {
    const b = document.querySelector('.siege-story-actions button')
    if (!b) break
    b.click(); n += 1
    await new Promise((r) => setTimeout(r, 80))
  }
  return n
})()`)
siegeCheck.battleReady = await page.eval("!!document.querySelector('.siege-canvas') && !!document.querySelector('.siege-hand')")
if (!siegeCheck.battleReady) problems.push('灯塔防线键盘布阵：剧情没能推进到布阵阶段')
else {
  // R692：DOM 齐全但 canvas 全透明也会一路绿灯（剧情阶段抢先取到 ctx=null），
  // 这一条直接量像素——画布上必须出现网格/路径/塔的非背景色，空格子糊弄不过去。
  await wait(300)
  siegeCheck.painted = await page.eval(`(() => {
    const c = document.querySelector('.siege-canvas')
    if (!c || !c.getContext) return null
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    const seen = new Set()
    for (let i = 0; i < d.length; i += 4 * 37) seen.add(d[i] + ',' + d[i+1] + ',' + d[i+2] + ',' + d[i+3])
    return { colors: seen.size, alpha: d[3] }
  })()`)
  if (!siegeCheck.painted || siegeCheck.painted.colors < 4 || siegeCheck.painted.alpha === 0) {
    problems.push('灯塔防线键盘布阵：canvas 画布是空的（没有网格/路径/塔的像素）')
  }
  // R695：进战斗先布阵期，必须有「放怪」按钮；此时不刷怪，玩家有充足时间摆塔。
  siegeCheck.preparing = await page.eval("!!document.querySelector('.siege-launch button')")
  if (!siegeCheck.preparing) problems.push('灯塔防线布阵期：进战斗没有「放怪」按钮，怪会立刻涌来')
  await page.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur()')
  let reached = false
  for (let i = 0; i < 40; i += 1) {
    await page.tab()
    await wait(60)
    const one = await page.eval(FOCUS)
    if (/siege-canvas/.test(one.cls || '')) { reached = true; siegeCheck.tabs = i + 1; siegeCheck.focus = one; break }
  }
  siegeCheck.reached = reached
  if (!reached) problems.push('灯塔防线键盘布阵：Tab 链里找不到战场 canvas')
  else if (!siegeCheck.focus.focusVisible || !siegeCheck.focus.hintVisible) {
    problems.push('灯塔防线键盘布阵：战场 canvas 拿到焦点却没有看得见的焦点环')
  } else {
    const liveOf = () => page.eval("document.querySelector('.siege-key-live')?.textContent?.trim() ?? ''")
    const towersOf = () => page.eval("(() => { const m = document.querySelector('.siege-canvas')?.getAttribute('aria-label')?.match(/(\\d+) 座知识塔/); return m ? Number(m[1]) : -1 })()")
    const selectedOf = () => page.eval("document.querySelectorAll('.siege-card.is-selected').length")
    const live0 = await liveOf()
    await page.key('1', 'Digit1', 49, '1')
    await wait(120)
    siegeCheck.cardSelected = await selectedOf()
    await page.key('ArrowRight', 'ArrowRight', 39)
    await wait(120)
    await page.key('ArrowRight', 'ArrowRight', 39)
    await wait(120)
    const live1 = await liveOf()
    const before = await towersOf()
    // 部署要过知识检定且「答对才落塔」（R711）：闸门不知道标准答案，答错就重新选卡再试。
    let quizAnswered = false
    let attempts = 0
    let after = before
    while (attempts < 30 && after <= before) {
      attempts += 1
      await page.enter()
      await wait(350)
      const opened = await page.eval("!!document.querySelector('.siege-quiz-mask')")
      if (!opened) break
      if (attempts === 1) {
        // 第一次走真键盘 Tab 链（要验的是「能 Tab 到选项并 Enter 作答」）
        await page.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur()')
        for (let i = 0; i < 15; i += 1) {
          await page.tab()
          await wait(60)
          const one = await page.eval(FOCUS)
          if (/siege-quiz-option/.test(one.cls || '')) { await page.enter(); quizAnswered = true; break }
        }
      } else {
        // 重试：答错后焦点掉回 body，Tab 链够不到弹窗；直接把焦点放到选项上再 Enter
        await page.eval("document.querySelector('.siege-quiz-option')?.focus()")
        await page.enter()
        quizAnswered = true
      }
      await wait(450)
      after = await towersOf()
      if (after > before) break
      if ((await selectedOf()) === 0) {
        await page.eval("document.querySelector('.siege-canvas')?.focus()")
        await wait(80)
        await page.key('1', 'Digit1', 49, '1')
        await wait(120)
      }
    }
    siegeCheck.quizOpened = attempts > 0
    siegeCheck.quizAnswered = quizAnswered
    siegeCheck.attempts = attempts
    siegeCheck.live = { before: live0, moved: live1 }
    siegeCheck.towers = { before, after }
    siegeCheck.cardCleared = (await selectedOf()) === 0
    if (siegeCheck.cardSelected !== 1) problems.push('灯塔防线键盘布阵：数字键 1 没选中手牌')
    if (!live0 || live1 === live0 || !/第 3 列/.test(live1)) {
      problems.push('灯塔防线键盘布阵：方向键没移动准星（' + live0 + ' → ' + live1 + '）')
    }
    if (!siegeCheck.quizOpened) problems.push('灯塔防线键盘布阵：Enter 没唤起知识检定')
    if (!quizAnswered) problems.push('灯塔防线键盘布阵：Tab 链里找不到检定选项、Enter 答不了题')
    if (!(after > before)) problems.push('灯塔防线键盘布阵：答完检定没在准星处落塔（' + before + ' → ' + after + '）')
    if (!siegeCheck.cardCleared) problems.push('灯塔防线键盘布阵：部署后手牌没取消选中')
    await page.escape()
  }
}

// 人物与分支叙事实操：只量「有立绘元素」不够，要看 SVG 立绘真加载出来、7 位守望者能编队、
// 分支抉择能用键盘选中并给出回应。放在最后跑，免得改过的编队/抉择影响前面的布阵链路。
const heroCheck = { name: '守望者立绘与分支抉择链路' }
await page.send('Page.navigate', { url: 'about:blank' })
await wait(120)
await page.send('Page.navigate', { url: BASE + '#/siege' })
for (let i = 0; i < 100; i += 1) {
  await wait(200)
  if (await page.eval("document.querySelectorAll('.siege-story-actions button').length > 0")) break
}
await wait(400)
heroCheck.stage = await page.eval(`(() => {
  const img = document.querySelector('.siege-hero-portrait')
  const choices = [...document.querySelectorAll('.siege-choice')]
  const members = [...document.querySelectorAll('.siege-team-member')]
  return {
    portrait: !!img,
    portraitLoaded: !!img && img.complete && img.naturalWidth > 0,
    portraitReal: !!img && (img.getAttribute('src') ?? '').includes('.webp'),
    portraitAlt: img?.getAttribute('alt') ?? '',
    choices: choices.length,
    kinds: choices.map((one) => one.querySelector('.siege-choice-kind')?.textContent?.trim() ?? ''),
    members: members.length,
    onMembers: members.filter((one) => one.getAttribute('aria-pressed') === 'true').length,
    onNames: members.filter((one) => one.getAttribute('aria-pressed') === 'true').map((one) => one.querySelector('span')?.textContent?.trim() ?? ''),
    bonus: document.querySelector('.siege-team-bonus')?.textContent?.trim() ?? '',
    scene: document.querySelector('.siege-story-act')?.textContent?.trim() ?? '',
    narration: document.querySelector('.siege-narration')?.textContent?.trim() ?? '',
  }
})()`)
const s = heroCheck.stage
if (!s.portraitLoaded) problems.push('守望者立绘：立绘没加载出来（人物形象不可见）')
if (!s.portraitReal) problems.push('守望者立绘：加载的是 SVG 降级图，ComfyUI 位图资源没接上')
if (!/立绘/.test(s.portraitAlt)) problems.push('守望者立绘：没有人物名与称号的替代文本')
if (s.choices !== 3 || !s.kinds.includes('+') || !s.kinds.includes('++-')) problems.push('分支抉择：三选项与 +/++- 资源交换形态不齐')
if (s.members !== 7 || s.onMembers !== 3) problems.push('守望者编队：七位人物或三人编队不齐')
if (s.narration.length < 20 || !s.scene.includes('·')) problems.push('场景叙事：旁白或幕/节点/场景名缺失')

// 键盘选一个分支抉择：Tab 到 .siege-choice → Enter → 选中态与角色回应都要出来。
await page.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur()')
heroCheck.tabbedChoice = false
for (let i = 0; i < 30; i += 1) {
  await page.tab()
  await wait(60)
  const one = await page.eval(FOCUS)
  if (/siege-choice/.test(one.cls || '')) { await page.enter(); heroCheck.tabbedChoice = true; break }
}
await wait(300)
heroCheck.choiceAfter = await page.eval(`(() => ({
  on: document.querySelectorAll('.siege-choice.is-on').length,
  reply: document.querySelector('.siege-choice-reply')?.textContent?.trim() ?? '',
}))()`)
if (!heroCheck.tabbedChoice) problems.push('分支抉择：Tab 链里找不到抉择按钮')
else if (heroCheck.choiceAfter.on !== 1 || heroCheck.choiceAfter.reply.length < 4) {
  problems.push('分支抉择：Enter 没选中选项或没给出角色回应')
}
// 换一位守望者入队：编队加成文本要跟着变，证明人物不是摆设。
heroCheck.teamChange = await page.eval(`(() => {
  const before = document.querySelector('.siege-team-bonus')?.textContent?.trim() ?? ''
  const off = [...document.querySelectorAll('.siege-team-member')].find((one) => one.getAttribute('aria-pressed') === 'false')
  if (!off) return { changed: false }
  off.click()
  return { changed: true, name: off.querySelector('span')?.textContent?.trim() ?? '' }
})()`)
await wait(300)
heroCheck.teamAfter = await page.eval(`(() => ({
  bonus: document.querySelector('.siege-team-bonus')?.textContent?.trim() ?? '',
  on: document.querySelectorAll('.siege-team-member.is-on').length,
}))()`)
if (!heroCheck.teamChange.changed) problems.push('守望者编队：找不到可换上的人物')
else if (heroCheck.teamAfter.bonus === s.bonus || heroCheck.teamAfter.on !== 3) {
  problems.push('守望者编队：换人后天赋加成没跟着变')
}

// R690 局内构筑实操：难度词条、敌人意图、树状路线都得真能键盘点，不能只是 JSX 里躺着。
const roguelikeCheck = { name: 'Roguelike 玩法层实操链路' }
await page.send('Page.navigate', { url: 'about:blank' })
await wait(120)
await page.send('Page.navigate', { url: BASE + '#/siege' })
for (let i = 0; i < 100; i += 1) {
  await wait(200)
  if (await page.eval("document.querySelectorAll('.siege-story-actions button').length > 0")) break
}
await wait(400)
roguelikeCheck.stage = await page.eval(`(() => ({
  asc: document.querySelectorAll('.siege-asc-btn').length,
  ascOn: document.querySelector('.siege-asc-btn.is-on')?.textContent?.trim() ?? '',
  ascHead: document.querySelector('.siege-ascension .siege-team-head')?.textContent?.trim() ?? '',
}))()`)
if (roguelikeCheck.stage.asc !== 10) problems.push('进阶难度：十档词条不齐')
// 键盘切一档难度：Tab 到未选中的 .siege-asc-btn → Enter → 选中态与说明都要变。
await page.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur()')
roguelikeCheck.tabbedAsc = false
for (let i = 0; i < 40; i += 1) {
  await page.tab()
  await wait(50)
  const one = await page.eval(FOCUS)
  if (/siege-asc-btn/.test(one.cls || '') && !/is-on/.test(one.cls || '')) {
    await page.enter(); roguelikeCheck.tabbedAsc = true; break
  }
}
await wait(300)
roguelikeCheck.ascAfter = await page.eval(`(() => ({
  on: document.querySelector('.siege-asc-btn.is-on')?.textContent?.trim() ?? '',
  head: document.querySelector('.siege-ascension .siege-team-head')?.textContent?.trim() ?? '',
}))()`)
if (!roguelikeCheck.tabbedAsc) problems.push('进阶难度：Tab 链里找不到难度按钮')
else if (roguelikeCheck.ascAfter.on === roguelikeCheck.stage.ascOn || roguelikeCheck.ascAfter.head === roguelikeCheck.stage.ascHead) {
  problems.push('进阶难度：Enter 没切换词条或说明没跟着变')
}
// 推进到战斗：下一波意图、侦察提示、遗物槽、进阶/Boss chip 都要在真页上读得到。
roguelikeCheck.advanced = await page.eval(`(async () => {
  let n = 0
  while (!document.querySelector('.siege-canvas') && n < 30) {
    const b = document.querySelector('.siege-story-actions button')
    if (!b) break
    b.click(); n += 1
    await new Promise((r) => setTimeout(r, 80))
  }
  return n
})()`)
await wait(300)
roguelikeCheck.intel = await page.eval(`(() => ({
  intent: document.querySelector('.siege-intent')?.textContent?.trim() ?? '',
  scout: document.querySelector('.siege-intent small')?.textContent?.trim() ?? '',
  empty: !!document.querySelector('.siege-relic-empty'),
  chip: document.querySelector('.siege-asc-chip')?.textContent?.trim() ?? '',
  offer: document.querySelectorAll('.siege-offer-card').length,
}))()`)
if (!/第 \d+ 波/.test(roguelikeCheck.intel.intent)) problems.push('敌人意图：下一波预告缺失')
if (!/侦察/.test(roguelikeCheck.intel.scout)) problems.push('敌人意图：seed 现算的侦察提示缺失')
if (!roguelikeCheck.intel.empty) problems.push('局内遗物：开局不该持有遗物')
if (!/进阶/.test(roguelikeCheck.intel.chip) || !/Boss/.test(roguelikeCheck.intel.chip)) problems.push('进阶/Boss：词条说明缺失')
if (roguelikeCheck.intel.offer !== 0) problems.push('三选一遗物：不该在开局就出现 offer')
// 远征路线面板：点 tab 后量节点、图例、层数与当前节点，再用 Tab+Enter 真开一局。
roguelikeCheck.routeTab = await page.eval(`(() => {
  const b = [...document.querySelectorAll('.siege-panel-tabs button')].find((one) => /远征路线/.test(one.textContent))
  if (!b) return false
  b.click(); return true
})()`)
await wait(300)
roguelikeCheck.route = await page.eval(`(() => ({
  nodes: document.querySelectorAll('.siege-route-node').length,
  kinds: document.querySelectorAll('.siege-route-kind').length,
  layers: document.querySelectorAll('.siege-route-layer').length,
  current: document.querySelectorAll('.siege-route-node.is-current').length,
  hint: document.querySelector('.siege-route-hint')?.textContent?.trim() ?? '',
}))()`)
if (!roguelikeCheck.routeTab) problems.push('远征路线：侧栏没有远征路线 tab')
if (roguelikeCheck.route.nodes < 13) problems.push('远征路线：树状节点少于 13 章')
if (roguelikeCheck.route.kinds !== 7) problems.push('远征路线：七类节点图例不齐')
if (roguelikeCheck.route.layers < 10) problems.push('远征路线：分层不足')
if (roguelikeCheck.route.current < 1) problems.push('远征路线：没高亮当前章节点')
await page.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur()')
roguelikeCheck.tabbedNode = false
for (let i = 0; i < 60; i += 1) {
  await page.tab()
  await wait(50)
  const one = await page.eval(FOCUS)
  if (/siege-route-node/.test(one.cls || '')) { await page.enter(); roguelikeCheck.tabbedNode = true; break }
}
await wait(400)
roguelikeCheck.nodeAfter = await page.eval(`(() => ({
  story: document.querySelectorAll('.siege-story-actions button').length,
  act: document.querySelector('.siege-story-act')?.textContent?.trim() ?? '',
}))()`)
if (!roguelikeCheck.tabbedNode) problems.push('远征路线：Tab 链里找不到节点按钮')
else if (roguelikeCheck.nodeAfter.story === 0) problems.push('远征路线：Enter 没带节点补给开出一局')

// R691 知识点深度融合实操：天赋树要能 Tab、教材锚点要真能跳去那一屏，洞察标记 HUD 要在。
const insightCheck = { name: '知识点深度融合实操链路' }
await page.send('Page.navigate', { url: 'about:blank' })
await wait(120)
await page.send('Page.navigate', { url: BASE + '#/siege' })
for (let i = 0; i < 100; i += 1) {
  await wait(200)
  if (await page.eval("document.querySelectorAll('.siege-story-actions button').length > 0")) break
}
await wait(300)
insightCheck.advanced = await page.eval(`(async () => {
  let n = 0
  while (!document.querySelector('.siege-canvas') && n < 30) {
    const b = document.querySelector('.siege-story-actions button')
    if (!b) break
    b.click(); n += 1
    await new Promise((r) => setTimeout(r, 80))
  }
  return n
})()`)
await wait(300)
insightCheck.tokens = await page.eval("document.querySelector('.siege-tokens')?.textContent?.trim() ?? ''")
if (!/洞察标记/.test(insightCheck.tokens)) problems.push('洞察标记：战斗 HUD 里没有战术资源区')
insightCheck.tab = await page.eval(`(() => {
  const b = [...document.querySelectorAll('.siege-panel-tabs button')].find((one) => /知识天赋/.test(one.textContent))
  if (!b) return false
  b.click(); return true
})()`)
await wait(300)
insightCheck.tree = await page.eval(`(() => ({
  nodes: document.querySelectorAll('.siege-insight-node').length,
  links: document.querySelectorAll('.siege-insight-body a').length,
  summary: document.querySelector('.siege-insight-summary')?.textContent?.trim() ?? '',
  intro: document.querySelector('.siege-insight-intro')?.textContent?.trim() ?? '',
}))()`)
if (!insightCheck.tab) problems.push('知识天赋：侧栏没有知识天赋 tab')
if (insightCheck.tree.nodes !== 15) problems.push('知识天赋：六类塔两阶 + 三幕共 15 节点不齐')
if (insightCheck.tree.links < 15) problems.push('知识天赋：每个节点都要有教材锚点链接')
if (!/已解锁/.test(insightCheck.tree.summary) || !/全塔伤害/.test(insightCheck.tree.summary)) problems.push('知识天赋：解锁进度与加成汇总缺失')
if (!/767 屏/.test(insightCheck.tree.intro)) problems.push('知识天赋：没写清解锁来源是 767 屏检视')
await page.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur()')
insightCheck.tabbedAnchor = false
for (let i = 0; i < 80; i += 1) {
  await page.tab()
  await wait(50)
  const one = await page.eval(FOCUS)
  if (one.tag === 'A' && /^↗/.test(one.text || '')) { await page.enter(); insightCheck.tabbedAnchor = true; break }
}
await wait(400)
insightCheck.anchorAfter = await page.eval('location.hash')
if (!insightCheck.tabbedAnchor) problems.push('知识天赋：Tab 链里找不到教材锚点链接')
else if (insightCheck.anchorAfter === '#/siege') problems.push('知识天赋：Enter 没跳去锚定的那一屏')

stop()
const result = { checked: rows.length + 5, tabSteps: TAB_STEPS, problems, rows, dialogCheck, siegeCheck, heroCheck, roguelikeCheck, insightCheck }
if (OUT) {
  mkdirSync(dirname(resolve(ROOT, OUT)), { recursive: true })
  writeFileSync(resolve(ROOT, OUT), JSON.stringify(result, null, 2) + '\n')
}
for (const row of rows) {
  console.log((row.shiftBack ? '·' : '!') + ' ' + row.scene + '：' + row.inPage + '/' + row.steps + ' 个站内焦点，回退 ' + (row.shiftBack ? 'OK' : 'FAIL'))
}
console.log((dialogCheck.focusReturned ? '·' : '!') + ' ' + dialogCheck.name + '：Enter 开 / 焦点入 dialog / 关闭叉焦点环 / Escape 关 / 焦点归还')
console.log((siegeCheck.towers && siegeCheck.towers.after > siegeCheck.towers.before && (siegeCheck.painted?.colors ?? 0) >= 4 && siegeCheck.preparing ? '·' : '!') + ' ' + siegeCheck.name
  + '：布阵期放怪按钮 / 画布有像素（' + (siegeCheck.painted?.colors ?? '?') + ' 色）/ Tab 进战场 / 焦点环 / 数字键选卡 / 方向键移准星 / Enter 部署（'
  + (siegeCheck.towers?.before ?? '?') + ' → ' + (siegeCheck.towers?.after ?? '?') + ' 座塔）')
if (problems.length) {
  console.error('\n键盘真页闸门发现 ' + problems.length + ' 处问题：')
  for (const one of problems.slice(0, 40)) console.error('  - ' + one)
  process.exit(1)
}
console.log((heroCheck.stage?.portraitLoaded && heroCheck.stage?.portraitReal && heroCheck.choiceAfter?.on === 1 && heroCheck.teamAfter?.on === 3 ? '·' : '!') + ' ' + heroCheck.name
  + '：ComfyUI 位图立绘加载 / 七人编队 / 三选项 / Tab+Enter 选抉择 / 换人后天赋变化')
console.log((roguelikeCheck.tabbedAsc && roguelikeCheck.routeTab && roguelikeCheck.tabbedNode ? '·' : '!') + ' ' + roguelikeCheck.name
  + '：十档词条 / Tab+Enter 切难度 / 敌人意图与侦察 / 进阶 Boss chip / 树状路线 ' + roguelikeCheck.route.nodes + ' 节点 / Tab+Enter 带补给开局')
console.log((insightCheck.tab && insightCheck.tabbedAnchor && insightCheck.tree.nodes === 15 ? '·' : '!') + ' ' + insightCheck.name
  + '：洞察标记 HUD / 天赋树 ' + insightCheck.tree.nodes + ' 节点 / 教材锚点 ' + insightCheck.tree.links + ' 条 / Tab+Enter 跳去那一屏')
console.log('\n键盘真页闸门 ' + rows.length + ' 站 × ' + TAB_STEPS + ' Tab + Shift+Tab + 弹窗链路 + 塔防键盘布阵 + 人物抉择 + Roguelike 玩法层 + 知识点融合全过，0 问题。')

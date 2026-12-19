import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * 手机与平板真页闸门：一屏能不能看见实验台。
 *
 * 判据（都在真页上量，不看 CSS 猜）：
 *  1. 页面本身不许横向溢出（scrollWidth ≤ innerWidth + 1）——药丸横条自己可以滑，但它不能把整页撑宽；
 *  2. 换包横条在窄屏上必须是一排（高度 ≤ 60），竖着堆六行会把实验台挤到屏幕外；
 *  3. 画布顶边要落在首屏内（top < 视口高度），否则打开页面只能看见标题和滑块；
 *  4. 换知识点之后视线要回到题目：长包平铺 148 个点，点完还停在半截书单里就等于没换；
 *  5. 每个路由都得真的渲染出内容（body 有高度、ready 选择器命中），白屏不能算通过。
 *
 * 覆盖：内容包清单现读 public/content/index.json（七包），路由清单见 PAGES；
 * 两者都由 tests/spot-mobile-scenes.test.ts 对着 router.ts 与包清单钉住，加页漏测会红。
 *
 * 用法：node scripts/spot-mobile.mjs [--base http://localhost:5174/] [--out docs/criteria/R684-手机真页.json]
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9346
const argOf = (name) => {
  const at = process.argv.indexOf('--' + name)
  return at >= 0 ? process.argv[at + 1] : ''
}
const BASE = (argOf('base') || 'http://localhost:5174/').replace(/\/?$/, '/')
const OUT = argOf('out') || ''
const PACKS = JSON.parse(readFileSync(resolve(ROOT, 'public/content/index.json'), 'utf8')).packs.map((one) => one.id)
const VIEWS = [
  { name: '手机 390×844', width: 390, height: 844 },
  { name: '平板 768×1024', width: 768, height: 1024 },
]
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
  ...PACKS.map((id) => ({ name: '包 ' + id, url: BASE + '#/pack?id=' + id, pack: true, ready: '.readout' })),
  ...PAGES.map((one) => ({ name: one.name, url: BASE + one.hash, pack: false, ready: one.ready })),
]
const STRIP_MAX = 60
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
}

const PROBE = `(() => {
  const canvas = document.querySelector('.course-chart canvas')
  const strip = document.querySelector('.pack-strip')
  const readoutBoxes = [...document.querySelectorAll('.readouts .readout')].map((el) => el.getBoundingClientRect())
  return {
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth,
    stripHeight: strip ? Math.round(strip.getBoundingClientRect().height) : 0,
    stripScrolls: strip ? strip.scrollWidth > strip.clientWidth + 1 : false,
    canvasTop: canvas ? Math.round(canvas.getBoundingClientRect().top) : null,
    canvasWidth: canvas ? Math.round(canvas.getBoundingClientRect().width) : null,
    readouts: readoutBoxes.length,
    readoutsOver: readoutBoxes.filter((one) => one.right > innerWidth + 1).length,
    bodyHeight: Math.round(document.body.getBoundingClientRect().height),
    treeVisible: (() => {
      const tree = document.querySelector('.course-tree')
      if (!tree) return false
      return getComputedStyle(tree).display !== 'none'
    })(),
  }
})()`

const edge = spawn(
  EDGE,
  [
    '--headless=new',
    '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + process.env.TEMP + '/edge-spot-mobile',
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
  console.error('spot-mobile：Edge 没起来（' + EDGE + '）')
  process.exit(1)
}

const page = await Cdp.open(target.webSocketDebuggerUrl)
await page.send('Page.enable')
await page.send('Runtime.enable')
await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })

const rows = []
const problems = []
for (const view of VIEWS) {
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: view.width,
    height: view.height,
    deviceScaleFactor: 2,
    mobile: view.width < 600,
  })
  for (const scene of SCENES) {
    await page.send('Page.navigate', { url: 'about:blank' })
    await wait(120)
    await page.send('Page.navigate', { url: scene.url })
    let ready = false
    for (let i = 0; i < 60 && !ready; i += 1) {
      await wait(200)
      ready = await page.eval('document.querySelectorAll(' + JSON.stringify(scene.ready) + ').length > 0')
    }
    await wait(350)
    const data = await page.eval(PROBE)
    const row = { view: view.name, scene: scene.name, ready, ...data }
    rows.push(row)
    if (!ready) problems.push(row.view + ' / ' + row.scene + '：页面没加载出来（' + scene.ready + ' 一直没出现）')
    if (data.bodyHeight < 200) problems.push(row.view + ' / ' + row.scene + '：页面几乎是空的（' + data.bodyHeight + 'px）')
    if (data.scrollWidth > data.innerWidth + 1) {
      problems.push(row.view + ' / ' + row.scene + '：页面横向溢出 ' + data.scrollWidth + ' > ' + data.innerWidth)
    }
    if (data.readoutsOver > 0) problems.push(row.view + ' / ' + row.scene + '：' + data.readoutsOver + ' 张读数卡超出屏幕')
    if (scene.pack && data.stripHeight > STRIP_MAX) {
      problems.push(row.view + ' / ' + row.scene + '：换包横条高 ' + data.stripHeight + 'px（上限 ' + STRIP_MAX + '）')
    }
    // 课程视图是读物页（13 章正文），首屏见不到画布是设计如此；实验包才是「打开就要看见图」。
    if (scene.pack && data.canvasTop !== null && data.canvasTop > view.height) {
      problems.push(row.view + ' / ' + row.scene + '：画布顶边在 ' + data.canvasTop + 'px，首屏（' + view.height + '）里看不到图')
    }
    if (scene.pack && data.treeVisible) {
      problems.push(row.view + ' / ' + row.scene + '：窄屏上书目列表没折起来')
    }
  }
}

// 折叠按钮不是装饰：真点一下，列表要出来，页面也不能因此横向溢出。
const toggleChecks = []
const jumps = []
for (const view of VIEWS.filter((one) => one.width <= 900)) {
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: view.width,
    height: view.height,
    deviceScaleFactor: 2,
    mobile: view.width < 600,
  })
  await page.send('Page.navigate', { url: 'about:blank' })
  await wait(120)
  await page.send('Page.navigate', { url: BASE + '#/pack?id=comm' })
  let ready = false
  for (let i = 0; i < 60 && !ready; i += 1) {
    await wait(200)
    ready = await page.eval("document.querySelectorAll('.readout').length > 0")
  }
  await wait(300)
  const clicked = await page.eval("(() => { const one = document.querySelector('.course-tree-toggle'); if (!one) return false; one.click(); return true })()")
  await wait(250)
  const after = await page.eval(`(() => {
    const tree = document.querySelector('.course-tree')
    return {
      opened: tree ? getComputedStyle(tree).display !== 'none' : false,
      items: document.querySelectorAll('.course-item').length,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
    }
  })()`)
  toggleChecks.push({ view: view.name, clicked, ...after })
  if (!clicked) problems.push(view.name + '：找不到折叠按钮')
  else if (!after.opened) problems.push(view.name + '：点了折叠按钮，书目列表没出来')
  else if (after.scrollWidth > after.innerWidth + 1) {
    problems.push(view.name + '：展开书目后横向溢出 ' + after.scrollWidth + ' > ' + after.innerWidth)
  }

  // 换知识点之后视线要回到题目：先滚到页底，再点书单最后一个点。
  await page.eval("window.scrollTo(0, document.body.scrollHeight)")
  await wait(200)
  const picked = await page.eval("(() => { const items = [...document.querySelectorAll('.course-item')]; const last = items[items.length - 1]; if (!last) return 0; last.click(); return items.length })()")
  await wait(600)
  const back = await page.eval("(() => { const stage = document.querySelector('.course-main'); const tree = document.querySelector('.course-tree'); const active = document.querySelector('.course-item.active .course-title'); const question = document.querySelector('.course-question'); return { stageTop: stage ? Math.round(stage.getBoundingClientRect().top) : null, treeHidden: tree ? getComputedStyle(tree).display === 'none' : false, title: active ? active.textContent.trim() : '', question: question ? question.textContent.trim().slice(0, 24) : '', scrollY: Math.round(window.scrollY) } })()")
  jumps.push({ view: view.name, picked, ...back })
  // 题目只要落在屏幕上三分之一就算回到了视线里：文档到底时滚不到最上面，这是版面的限制。
  const jumpMax = Math.round(view.height * 0.3)
  if (!picked) problems.push(view.name + '：书单里找不到知识点')
  else if (back.stageTop === null) problems.push(view.name + '：换点后找不到实验台')
  else if (back.stageTop < -2 || back.stageTop > jumpMax) {
    problems.push(view.name + '：换点后题目在 ' + back.stageTop + 'px 处（上限 ' + jumpMax + '），视线没回到题目（scrollY ' + back.scrollY + '）')
  } else if (!back.treeHidden) problems.push(view.name + '：换点后书目没折起，挡住题目')
  else if (!back.title) problems.push(view.name + '：换点后书单没高亮到刚点的那个点')
}

stop()
const summary = {
  base: BASE,
  views: VIEWS.map((one) => one.width + '×' + one.height),
  scenes: SCENES.map((one) => one.name),
  stripMax: STRIP_MAX,
  checked: rows.length,
  toggles: toggleChecks,
  jumps,
  problems,
}
console.log('spot-mobile：' + BASE + '，' + VIEWS.length + ' 个视口 × ' + SCENES.length + ' 个页面 = ' + rows.length + ' 次')
for (const row of rows) {
  console.log(
    '  ' +
      row.view +
      ' / ' +
      row.scene +
      '：溢出 ' +
      (row.scrollWidth - row.innerWidth) +
      'px，横条 ' +
      (row.stripHeight || '-') +
      'px，画布顶 ' +
      (row.canvasTop === null ? '-' : row.canvasTop + 'px') +
      '，读数 ' +
      row.readouts +
      ' 张',
  )
}
for (const one of toggleChecks) {
  console.log('  ' + one.view + ' / 折叠按钮：点开后书目 ' + (one.opened ? '可见' : '仍然收着') + '，知识点 ' + one.items + ' 条')
}
for (const one of jumps) {
  console.log('  ' + one.view + ' / 换点：从页底点第 ' + one.picked + ' 个点后，题目在 ' + (one.stageTop === null ? '-' : one.stageTop + 'px') + ' 处，书目' + (one.treeHidden ? '已折起' : '还开着') + '，当前「' + one.title + '」')
}
if (OUT) {
  const file = resolve(OUT)
  mkdirSync(dirname(file), { recursive: true })
  const prev = (() => {
    try {
      return JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      return null
    }
  })()
  writeFileSync(file, JSON.stringify({ ...summary, rows, previous: prev ? prev.checked : null }, null, 2) + '\n')
  console.log('spot-mobile：证据写到 ' + OUT)
}
if (problems.length > 0) {
  console.log('spot-mobile：' + problems.length + ' 处问题')
  for (const one of problems) console.log('  ✗ ' + one)
  process.exit(1)
}
console.log('spot-mobile：' + rows.length + ' 次全部通过（横向不溢出、横条 ' + STRIP_MAX + 'px 以内、首屏见得到图）')
process.exit(0)

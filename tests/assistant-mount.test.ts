import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

/** 首页与七个路由页——`src/App.tsx` 里每个分支都必须包一层 `PageShell`。 */
const ROUTES = ['qam', 'conv', 'ofdm', 'mission', 'course', 'solve', 'limits']

test('七个路由页各自包着 PageShell，助教才可能每页都在', () => {
  const source = read('src/App.tsx')
  for (const route of ROUTES) {
    const at = source.indexOf(`if (route === '${route}')`)
    assert.ok(at > -1, `App.tsx 里找不到 ${route} 这个分支`)
    const chunk = source.slice(at, at + 240)
    assert.match(chunk, /<PageShell>/, `${route} 这个分支没有包 PageShell`)
  }
})

test('首页也走 PageShell', () => {
  const source = read('src/App.tsx')
  const home = source.indexOf('<div className="home">')
  assert.ok(home > -1)
  const before = source.slice(Math.max(0, home - 120), home)
  assert.match(before, /<PageShell>/, '首页没有被 PageShell 包起来')
})

test('课程页不再自己挂一份，避免同页出现两个助教', () => {
  const page = read('src/labs/CoursePage.tsx')
  assert.doesNotMatch(page, /AssistantDock/, '课程页还在引用 AssistantDock，会和 PageShell 里的那份重复')
})

test('助教只在 App.tsx 的 PageShell 里挂一次', () => {
  const app = read('src/App.tsx')
  const mounts = app.match(/<AssistantDock \/>/g) ?? []
  assert.equal(mounts.length, 1, `App.tsx 里 AssistantDock 出现了 ${mounts.length} 次`)
  assert.match(app, /function PageShell\(/, 'App.tsx 里没有 PageShell 定义')
})

test('对话是多轮的：accepts history and reads the last point', async () => {
  const { answerFor } = await import('../src/course/assistantTalk.ts')

  const first = answerFor('眼图为什么会闭上')
  assert.equal(first.kind, 'hit')
  const turns = [
    { who: 'me' as const, text: '眼图为什么会闭上' },
    { who: 'ai' as const, text: first.text, pointId: first.pointId },
  ]

  const again = answerFor('再说细一点', turns)
  assert.equal(again.kind, 'detail')
  assert.equal(again.pointId, first.pointId, '追问落到了另一屏上')
  assert.match(again.text, /要你回答的是/)

  const blank = answerFor('再说细一点', [])
  assert.equal(blank.kind, 'miss', '没有上文时不该硬接')
})


test('R717 课程视图切章时地址栏的 no 跟着走（刷新/复制链接不会回到旧章）', () => {
  const page = read('src/labs/CoursePage.tsx')
  const pick = page.slice(page.indexOf('const pick = useCallback('), page.indexOf('const chooseTier = useCallback('))
  assert.ok(pick.includes('writeTierToHash(next, "a")'), 'pick 里切完章没写回地址栏')
  assert.ok(pick.includes('setNo(next)'), 'pick 应仍更新当前章')
})

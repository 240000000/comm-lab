/**
 * 路由解析的单测。
 *
 * parseHash 是纯函数（只吃字符串、不读 window），所以能直接在这里测。
 * 放这三条还有一个用处：证明 npm test 真的在跑 tests/ 下的用例，
 * 而不是像上一轮那样 tests 0 / pass 0 空跑。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { packHash, parseHash, parsePackQuery } from '../src/router.ts'

test('空 hash 回首页', () => {
  assert.equal(parseHash(''), 'home')
})

test('#/qam 回 qam', () => {
  assert.equal(parseHash('#/qam'), 'qam')
})

test('#/conv 回 conv', () => {
  assert.equal(parseHash('#/conv'), 'conv')
})

test('带尾部斜杠也认得出 #/conv/', () => {
  assert.equal(parseHash('#/conv/'), 'conv')
})

test('#/nope 这种没写的路径也回首页', () => {
  assert.equal(parseHash('#/nope'), 'home')
})

test('#/mission 回 mission', () => {
  assert.equal(parseHash('#/mission'), 'mission')
})

test('#/mission/ 带斜杠也认得出', () => {
  assert.equal(parseHash('#/mission/'), 'mission')
})

test('带查询串的三条实验台路径仍认得出（任务模式回填用）', () => {
  assert.equal(parseHash('#/qam?order=16&snr=12&bits=1000'), 'qam')
  assert.equal(parseHash('#/conv?ebn0=2&bits=12&noise=1'), 'conv')
  assert.equal(parseHash('#/ofdm?cp=16&delay=9&symbols=200'), 'ofdm')
})

test('查询串里出现斜杠也不会把路径判错', () => {
  assert.equal(parseHash('#/qam?order=16&note=a/b'), 'qam')
})

test('#/limits 回 limits（R136 已知限制页）', () => {
  assert.equal(parseHash('#/limits'), 'limits')
})

test('#/limits?part=course 带定位参数仍回 limits', () => {
  assert.equal(parseHash('#/limits?part=course'), 'limits')
})

test('内容包地址里的滑块参数解析成数字', () => {
  const query = parsePackQuery('#/pack?id=signals&kp=sig-rc&k=0.5&tau=2')
  assert.equal(query.id, 'signals')
  assert.equal(query.point, 'sig-rc')
  assert.deepEqual(query.params, { k: 0.5, tau: 2 })
})

test('非数字的参数被忽略，手敲错地址不炸', () => {
  const query = parsePackQuery('#/pack?id=signals&kp=sig-rc&k=abc&tau=')
  assert.deepEqual(query.params, {})
})

test('packHash 与 parsePackQuery 往返一致', () => {
  const hash = packHash('signals', 'sig-rc', { k: 0.5, tau: 2 })
  const query = parsePackQuery(hash)
  assert.equal(query.id, 'signals')
  assert.equal(query.point, 'sig-rc')
  assert.deepEqual(query.params, { k: 0.5, tau: 2 })
})

test('packHash 不带知识点时不写空 kp', () => {
  assert.equal(packHash('signals'), '#/pack?id=signals')
})

test('地址里的 alt 是第几种讲法，不混进滑块参数', () => {
  const query = parsePackQuery('#/pack?id=comm&kp=comm-iq&alt=2&g=6')
  assert.equal(query.alt, 2)
  assert.deepEqual(query.params, { g: 6 })
})

test('alt 只收正整数：0、小数、手敲错字都回主视图', () => {
  assert.equal(parsePackQuery('#/pack?id=comm&kp=comm-iq&alt=0').alt, 0)
  assert.equal(parsePackQuery('#/pack?id=comm&kp=comm-iq&alt=1.5').alt, 0)
  assert.equal(parsePackQuery('#/pack?id=comm&kp=comm-iq&alt=abc').alt, 0)
})

test('packHash 带 alt 往返，0 不写进地址', () => {
  const hash = packHash('comm', 'comm-iq', {}, 2)
  assert.equal(parsePackQuery(hash).alt, 2)
  assert.equal(packHash('comm', 'comm-iq', {}, 0), '#/pack?id=comm&kp=comm-iq')
})

test("日历页有独立路由", () => {
  assert.equal(parseHash("#/calendar"), "calendar");
});

test('反例索引有独立路由', () => {
  assert.equal(parseHash('#/counterexamples'), 'counterexamples')
  assert.equal(parseHash('#/counterexamples/'), 'counterexamples')
})

test('评语与回应页有独立路由', () => {
  assert.equal(parseHash('#/review'), 'review')
  assert.equal(parseHash('#/review/'), 'review')
})

test('#/report 回 report，带查询串也认得出', () => {
  assert.equal(parseHash('#/report'), 'report')
  assert.equal(parseHash('#/report?from=path'), 'report')
})

test('#/project 回 project，?id=comm 能解析出课包', () => {
  assert.equal(parseHash('#/project'), 'project')
  assert.equal(parseHash('#/project?id=signals'), 'project')
  assert.equal(parsePackQuery('#/project?id=signals').id, 'signals')
})


test('R716 跨页入口用 point= 也能定位到那一屏，且不把它当成滑块参数', () => {
  const q = parsePackQuery('#/pack?id=signals&point=sig-sampling')
  assert.equal(q.id, 'signals')
  assert.equal(q.point, 'sig-sampling')
  assert.deepEqual(q.params, {}, 'point 不能混进滑块参数')
  // 两种写法同时出现时 kp 优先
  assert.equal(parsePackQuery('#/pack?id=signals&kp=sig-rc&point=sig-sampling').point, 'sig-rc')
  // 课堂模式共用同一套解析
  assert.equal(parsePackQuery('#/lesson?id=comm&point=comm-shannon').point, 'comm-shannon')
})


test('R716 搜索页在地址里的 q 变化时同步输入框', () => {
  const src = readFileSync(new URL('../src/labs/SearchPage.tsx', import.meta.url), 'utf8')
  assert.match(src, /addEventListener\('hashchange', sync\)/)
  assert.match(src, /setText\(queryOf\(window\.location\.hash\)\)/)
})

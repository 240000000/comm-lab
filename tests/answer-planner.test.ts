import assert from 'node:assert/strict'
import test from 'node:test'
import { PLANNER_SYSTEM_PROMPT, parsePlannerDecision } from '../src/answer/planner.ts'

test('模型规划：认得出「要改的参数」，只取白名单里的字段', () => {
  const decision = parsePlannerDecision('{"say":"把噪声调大一点","snrDb":12}')
  assert.equal(decision?.kind, 'act')
  if (decision?.kind !== 'act') throw new Error('应当是 act')
  assert.equal(decision.snrDb, 12)
  assert.equal(decision.order, undefined)
  assert.equal(decision.action, undefined)
  assert.equal(decision.say, '把噪声调大一点')
})

test('模型规划：越界的值夹回滑块两端，并按 0.5 的步长对齐', () => {
  const high = parsePlannerDecision('{"say":"","snrDb":99}')
  assert.equal(high?.kind, 'act')
  if (high?.kind !== 'act') throw new Error('应当是 act')
  assert.equal(high.snrDb, 20)

  const low = parsePlannerDecision('{"say":"","snrDb":-3}')
  assert.equal(low?.kind, 'act')
  if (low?.kind !== 'act') throw new Error('应当是 act')
  assert.equal(low.snrDb, 0)

  const half = parsePlannerDecision('{"say":"","snrDb":11.3}')
  assert.equal(half?.kind, 'act')
  if (half?.kind !== 'act') throw new Error('应当是 act')
  assert.equal(half.snrDb, 11.5)
})

test('模型规划：阶数只认 2/4/16/64，别的当没说', () => {
  const good = parsePlannerDecision('{"say":"换成 64QAM","order":64}')
  assert.equal(good?.kind, 'act')
  if (good?.kind !== 'act') throw new Error('应当是 act')
  assert.equal(good.order, 64)

  const bad = parsePlannerDecision('{"say":"换成 8QAM","order":8}')
  assert.equal(bad?.kind, 'say')
})

test('模型规划：rerun / reset 能出来，别的字符串当没说', () => {
  const rerun = parsePlannerDecision('{"say":"换一组种子","action":"rerun"}')
  assert.equal(rerun?.kind, 'act')
  if (rerun?.kind !== 'act') throw new Error('应当是 act')
  assert.equal(rerun.action, 'rerun')

  const unknown = parsePlannerDecision('{"say":"删库","action":"rm -rf"}')
  assert.equal(unknown?.kind, 'say')
})

test('模型规划：多给的键一律忽略，不会带进决定', () => {
  const decision = parsePlannerDecision('{"say":"换 16QAM","order":16,"eval":"恶意参数","path":"/etc"}')
  assert.equal(decision?.kind, 'act')
  if (decision?.kind !== 'act') throw new Error('应当是 act')
  assert.deepEqual(Object.keys(decision).sort(), ['kind', 'order', 'say'])
})

test('模型规划：没有可执行动作用 say 回一句人话', () => {
  const decision = parsePlannerDecision('{"say":"这句我听不懂，请说换成 16QAM 或噪声调大"}')
  assert.deepEqual(decision, { kind: 'say', say: '这句我听不懂，请说换成 16QAM 或噪声调大' })
})

test('模型规划：裸 JSON、代码块、前后夹客套话都要能抠出来', () => {
  assert.equal(parsePlannerDecision('```json\n{"say":"重跑","action":"rerun"}\n```')?.kind, 'act')
  assert.equal(
    parsePlannerDecision('好的，我理解成：{"say":"噪声调小","snrDb":4} 这样就够了')?.kind,
    'act',
  )
})

test('模型规划：不是对象或认不出就返回 null', () => {
  assert.equal(parsePlannerDecision(''), null)
  assert.equal(parsePlannerDecision('这次模型什么都没说'), null)
  assert.equal(parsePlannerDecision('[1,2,3]'), null)
  assert.equal(parsePlannerDecision('{"snrDb":"很大"}'), null)
})

test('模型规划：系统提示里写明只有四个键', () => {
  for (const key of ['say', 'order', 'snrDb', 'action']) {
    assert.ok(PLANNER_SYSTEM_PROMPT.includes(key), `提示里应当有 ${key}`)
  }
  assert.ok(PLANNER_SYSTEM_PROMPT.includes('不要返回这四个键以外的字段'))
})

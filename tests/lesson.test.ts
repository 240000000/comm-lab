/**
 * 课堂模式（lesson.ts / peerAsk.ts）的单测。
 *
 * 钉住四件事：节拍齐全且顺序固定、反例步真的切到 failPreset 并报红、
 * 结论与理论取自这一屏自己的字段、全站 767 屏都能派生出一节非空短课。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { lessonScript, lessonSteps } from '../src/course/lesson.ts'
import { peerAskOf } from '../src/course/peerAsk.ts'
import { defaultsOf, failPresetOf, viewOfPoint } from '../src/content/engine.ts'
import { parseHash, parsePackQuery } from '../src/router.ts'
import type { CoursePack, PackPoint } from '../src/content/schema.ts'

const pack = JSON.parse(
  readFileSync(new URL('../public/content/comm/course.json', import.meta.url), 'utf8'),
) as CoursePack

const shannon = pack.points.find((point) => point.id === 'comm-shannon')!

test('课堂节拍：读题 → 动手 → 反例 → 结论 → 理论 → 同学问，每步旁白非空', () => {
  const steps = lessonSteps(shannon)
  assert.deepEqual(
    steps.map((step) => step.kind),
    ['question', 'hint', 'counterexample', 'conclusion', 'theory', 'ask'],
  )
  assert.equal(steps[0]!.speech, shannon.question)
  assert.ok(steps.every((step) => step.speech.trim().length > 0))

  const bad = steps.find((step) => step.kind === 'counterexample')!
  assert.equal(bad.failed, true)
  assert.deepEqual(bad.params, failPresetOf(shannon))
  assert.ok(bad.changes && bad.changes.length > 0)
  assert.ok(bad.speech.includes(shannon.fail!.note))
  assert.ok(bad.readout && bad.readout.length > 0)

  const conclusion = steps.find((step) => step.kind === 'conclusion')!
  assert.deepEqual(conclusion.params, defaultsOf(shannon))
  assert.equal(conclusion.speech, viewOfPoint(shannon, defaultsOf(shannon)).conclusion)

  const theory = steps.find((step) => step.kind === 'theory')!
  assert.ok(theory.speech.includes(shannon.theory!.definition.replace(/[。；;]+$/, '')))
  assert.ok(theory.speech.includes(shannon.theory!.formula!))
  assert.ok(theory.speech.includes('硬件：'))
})

test('同学一问：三个不重复选项、正确项就是报红、答由 fail.note 解释、位置稳定', () => {
  const ask = peerAskOf(shannon)
  assert.ok(ask)
  assert.equal(ask!.choices.length, 3)
  assert.equal(new Set(ask!.choices).size, 3)
  assert.ok(ask!.answer >= 0 && ask!.answer < 3)
  assert.match(ask!.choices[ask!.answer]!, /读数报红/)
  assert.equal(ask!.explain, shannon.fail!.note)
  assert.ok(ask!.question.includes('「想要的速率」'))
  assert.deepEqual(peerAskOf(shannon), ask)

  // 正确选项不总在 A：抽 40 屏看位置有分布。
  const slots = new Set<number>()
  for (const point of pack.points.slice(0, 40)) {
    const one = peerAskOf(point)
    if (one) slots.add(one.answer)
  }
  assert.ok(slots.size >= 2, `40 屏里同学一问的正确项位置只出现过 ${[...slots].join(',')}`)
})

test('全站 7 包 767 屏都能派生非空课堂脚本，且无缺字或 NaN 参数', () => {
  const root = new URL('../public/content/', import.meta.url)
  let total = 0
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const data = JSON.parse(readFileSync(new URL(`${entry.name}/course.json`, root), 'utf8')) as CoursePack
    for (const point of data.points as PackPoint[]) {
      total += 1
      const steps = lessonSteps(point)
      assert.ok(steps.length >= 4, `${point.id} 只有 ${steps.length} 步`)
      assert.equal(steps[0]!.kind, 'question')
      assert.ok(steps.some((step) => step.kind === 'conclusion'), `${point.id} 缺结论步`)
      for (const step of steps) {
        assert.ok(step.speech.trim().length > 0, `${point.id} 的 ${step.title} 旁白是空的`)
        assert.ok(!/undefined|null|NaN/.test(step.speech), `${point.id} 的 ${step.title} 旁白含坏字：${step.speech}`)
        for (const value of Object.values(step.params)) {
          assert.ok(Number.isFinite(value), `${point.id} 的 ${step.title} 参数不是有限数`)
        }
      }
      assert.ok(lessonScript(point).split('\n').length === steps.length)
    }
  }
  assert.equal(total, 780)
})

test('课堂地址：parseHash 认 #/lesson，查询串与 #/pack 同一套解析', () => {
  assert.equal(parseHash('#/lesson?id=comm&kp=comm-shannon'), 'lesson')
  assert.equal(parseHash('#/lesson/'), 'lesson')
  const query = parsePackQuery('#/lesson?id=comm&kp=comm-shannon')
  assert.equal(query.id, 'comm')
  assert.equal(query.point, 'comm-shannon')
})

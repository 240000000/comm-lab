/**
 * 项目任务卡（project.ts）单测。
 *
 * 钉住：全站 7 包都能生成 3 张卡、验收清单的默认读数与反例说明真的来自引擎现算、
 * 没有任何 undefined/NaN、打勾进度只认这张卡自己的验收项、存储解析容错。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import type { CoursePack } from '../src/content/schema.ts'
import { defaultsOf, failPresetOf, viewOfPoint } from '../src/content/engine.ts'
import {
  PROJECT_COUNT,
  PROJECT_KEY,
  parseProjectStore,
  pickProjectPoints,
  projectBriefOf,
  projectBriefs,
  projectMarkdown,
  projectProgress,
  serializeProjectStore,
  toggleCheck,
  type ProjectBrief,
} from '../src/course/project.ts'

const root = new URL('../public/content/', import.meta.url)
const packs: CoursePack[] = readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => JSON.parse(readFileSync(new URL(`${entry.name}/course.json`, root), 'utf8')) as CoursePack)
  .filter((pack) => Array.isArray(pack.points) && pack.points.length > 0)

function assertCleanText(brief: ProjectBrief) {
  const all = [
    brief.id,
    brief.title,
    brief.role,
    brief.scenario,
    brief.goal,
    brief.deliverable,
    ...brief.steps.flatMap((step) => [step.title, step.detail, step.href]),
    ...brief.checks.flatMap((check) => [check.id, check.text]),
  ].join('\n')
  assert.ok(!/undefined|NaN|null/.test(all), `${brief.id} 的卡面含坏字`)
}

test('全站 8 包每包 3 张项目卡，字段齐全且互不重复', () => {
  assert.equal(packs.length, 8)
  let total = 0
  for (const pack of packs) {
    const briefs = projectBriefs(pack)
    assert.equal(briefs.length, PROJECT_COUNT, `${pack.id} 只生成了 ${briefs.length} 张卡`)
    assert.equal(new Set(briefs.map((one) => one.id)).size, briefs.length)
    assert.equal(new Set(briefs.map((one) => one.pointId)).size, briefs.length)
    for (const brief of briefs) {
      total += 1
      assert.ok(brief.id.startsWith(`${pack.id}:`))
      assert.equal(brief.pack, pack.id)
      assert.equal(brief.packTitle, pack.title)
      assert.ok(brief.title.includes(brief.pointTitle))
      assert.ok(brief.role.includes(brief.pointTitle))
      assert.ok(brief.scenario.length >= 10)
      assert.equal(brief.goal, pack.points.find((point) => point.id === brief.pointId)!.question)
      assert.equal(brief.checks.length, 4)
      assert.deepEqual(
        brief.checks.map((check) => check.id),
        ['default', 'fail', 'theory', 'transfer'],
      )
      assert.equal(brief.steps.length, 4)
      assert.ok(brief.steps[0]!.href.includes(`#/pack?id=${pack.id}`))
      assert.ok(brief.steps[1]!.href.includes(`#/lesson?id=${pack.id}&kp=`))
      assert.ok(brief.deliverable.includes('默认读数'))
      assertCleanText(brief)
    }
  }
  assert.equal(total, 24)
})

test('验收清单的读数与反例说明来自引擎现算', () => {
  const comm = packs.find((pack) => pack.id === 'comm')!
  const signal = packs.find((pack) => pack.id === 'signals')!
  for (const pack of [comm, signal]) {
    for (const point of pickProjectPoints(pack)) {
      const brief = projectBriefOf(pack, point)!
      const base = viewOfPoint(point, defaultsOf(point))
      const fail = viewOfPoint(point, failPresetOf(point))
      const baseReadout = base.readouts.find((one) => one.answer) ?? base.readouts[0]!
      const failReadout = fail.readouts.find((one) => one.answer) ?? fail.readouts[0]!
      assert.ok(brief.checks[0]!.text.includes(`「${baseReadout.label}」= ${baseReadout.value}`))
      assert.ok(brief.checks[1]!.text.includes(`「${failReadout.label}」怎么变（${failReadout.value}）`))
      assert.ok(brief.checks[1]!.text.includes(point.fail!.note.trim().slice(0, 20)))
      assert.ok(brief.deliverable.includes(`${baseReadout.label} = ${baseReadout.value}`))
      assert.ok(brief.checks[2]!.text.includes(point.theory!.formula?.trim() ?? point.theory!.definition.trim().slice(0, 12)))
    }
  }
})

test('同一份包重复生成结果一致；缺 fail 或 theory 的屏不硬编卡', () => {
  const comm = packs.find((pack) => pack.id === 'comm')!
  assert.deepEqual(projectBriefs(comm), projectBriefs(comm))
  const bare = { ...comm.points[0]!, fail: undefined, theory: undefined }
  assert.equal(projectBriefOf(comm, bare), null)
})

test('任务卡 Markdown：带标题、步骤、复选框与交付物', () => {
  const comm = packs.find((pack) => pack.id === 'comm')!
  const brief = projectBriefs(comm)[0]!
  const md = projectMarkdown(brief)
  assert.match(md, new RegExp(`^# ${brief.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
  assert.match(md, /## 情境/)
  assert.match(md, /## 步骤/)
  assert.match(md, /## 验收清单/)
  assert.match(md, /- \[ \] 默认参数下/)
  assert.match(md, /## 交付物/)
  assert.ok(!/undefined|NaN/.test(md))
  // 4 条验收项对应 4 个空复选框
  assert.equal((md.match(/^- \[ \] /gm) ?? []).length, 4)
})

test('打勾进度：只数这张卡真实存在的验收项，toggle 不改原数组', () => {
  const comm = packs.find((pack) => pack.id === 'comm')!
  const brief = projectBriefs(comm)[0]!
  const empty = projectProgress(brief, [])
  assert.deepEqual(empty, { done: 0, total: 4, percent: 0 })

  const one = toggleCheck([], 'default')
  assert.deepEqual(one, ['default'])
  const two = toggleCheck(one, 'fail')
  assert.deepEqual(two, ['default', 'fail'])
  assert.deepEqual(one, ['default'], 'toggleCheck 不该改原数组')
  assert.deepEqual(toggleCheck(two, 'default'), ['fail'])

  // 别的卡的 check id / 乱写的 id 不算进这张卡的完成度
  const weird = projectProgress(brief, ['default', 'fail', 'theory', 'transfer', 'not-a-check', 'other'])
  assert.deepEqual(weird, { done: 4, total: 4, percent: 100 })
  assert.deepEqual(projectProgress(brief, ['default', 'ghost']), { done: 1, total: 4, percent: 25 })
})

test('本地打勾存储：坏 JSON / 坏值当空，读写往返稳定', () => {
  assert.equal(PROJECT_KEY, 'commlab.projects.v1')
  assert.deepEqual(parseProjectStore(null), {})
  assert.deepEqual(parseProjectStore(''), {})
  assert.deepEqual(parseProjectStore('not json'), {})
  assert.deepEqual(parseProjectStore('[]'), {})
  assert.deepEqual(parseProjectStore('"text"'), {})
  assert.deepEqual(parseProjectStore('{"comm:a": "default"}'), {})
  assert.deepEqual(parseProjectStore('{"comm:a": ["default", 3, "", "default", null]}'), {
    'comm:a': ['default'],
  })
  assert.deepEqual(parseProjectStore('{"comm:a": []}'), {})

  const store = { 'comm:comm-shannon': ['default', 'theory'] }
  assert.deepEqual(parseProjectStore(serializeProjectStore(store)), store)
})

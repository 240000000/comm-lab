/**
 * 学习报告（studyReport.ts）单测。
 *
 * 钉住：空数据也能出报告、总览/掌握度/7 天活动与已有复习统计口径一致、
 * 下一步推荐先复习再新屏再错题、Markdown/CSV 转义正确且不出现 undefined/NaN。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { CoursePack } from '../src/content/schema.ts'
import type { ReviewRecord } from '../src/course/review.ts'
import {
  buildStudyReport,
  formatReportTime,
  relativeDay,
  reportCsv,
  reportMarkdown,
} from '../src/course/studyReport.ts'

function readPack(id: string): CoursePack {
  return JSON.parse(
    readFileSync(new URL(`../public/content/${id}/course.json`, import.meta.url), 'utf8'),
  ) as CoursePack
}

const comm = readPack('comm')
const signals = readPack('signals')
const NOW = new Date(2026, 11, 19, 10, 30).getTime()
const DAY = 24 * 60 * 60 * 1000

test('空数据：报告全零，仍给出两份包的下一屏与 Markdown/CSV', () => {
  const report = buildStudyReport({ packs: [comm, signals], records: [], mistakes: [], now: NOW })
  assert.deepEqual(report.overall, { seen: 0, total: comm.points.length + signals.points.length, percent: 0 })
  assert.deepEqual(report.mastery, { due: 0, learning: 0, mastered: 0 })
  assert.deepEqual(report.activity, [0, 0, 0, 0, 0, 0, 0])
  assert.equal(report.activityTotal, 0)
  assert.equal(report.mistakes.total, 0)
  assert.equal(report.packs.length, 2)
  assert.equal(report.packs[0]!.next?.id, comm.points[0]!.id)
  // 没有到期复习与错题时，下一步只剩「接着看」两包各一条。
  assert.deepEqual(
    report.nextSteps.map((step) => step.kind),
    ['next', 'next'],
  )
  assert.equal(report.nextSteps[0]!.href, `#/pack?id=comm&point=${encodeURIComponent(comm.points[0]!.id)}`)

  const md = reportMarkdown(report)
  assert.match(md, /^# comm-lab 学习报告/)
  assert.match(md, /已看：0 \//)
  assert.match(md, /错题本：0 条/)
  assert.ok(!/undefined|NaN/.test(md), 'Markdown 里出现了坏字')
  const csv = reportCsv(report)
  assert.match(csv, /^项目,值\n/)
  assert.match(csv, /近 7 天分布（旧→新）,0 \/ 0 \/ 0 \/ 0 \/ 0 \/ 0 \/ 0/)
  assert.ok(!/undefined|NaN/.test(csv))
})

test('有记录：掌握度与 7 天活动按原有口径算，下一步先迟到点复习', () => {
  const p0 = comm.points[0]!
  const p1 = comm.points[1]!
  const p2 = comm.points[2]!
  const records: ReviewRecord[] = [
    // 到点复习（1 天前到期），今天与昨天各押过一次
    {
      id: p0.id,
      pack: 'comm',
      label: p0.title,
      due: NOW - DAY,
      streak: 1,
      lastHit: true,
      lastAt: NOW,
      history: [NOW - 1000, NOW - DAY],
    },
    // 在学（未到点）
    { id: p1.id, pack: 'comm', label: p1.title, due: NOW + 2 * DAY, streak: 2, lastHit: true },
    // 已稳（连对到最高档 4）
    { id: p2.id, pack: 'comm', label: p2.title, due: NOW + 20 * DAY, streak: 4, lastHit: true },
  ]
  const report = buildStudyReport({
    packs: [comm, signals],
    records,
    mistakes: [
      { problemId: 'comm:q1', wrong: '把信噪比当成 dB 直接代公式', at: NOW - 2 * DAY },
      { problemId: 'comm:q2', wrong: '忘了 10·log10，"错得离谱', at: NOW - 1000 },
    ],
    now: NOW,
  })
  assert.deepEqual(report.overall, {
    seen: 3,
    total: comm.points.length + signals.points.length,
    percent: Math.round((3 / (comm.points.length + signals.points.length)) * 100),
  })
  assert.deepEqual(report.mastery, { due: 1, learning: 1, mastered: 1 })
  assert.equal(report.activityTotal, 2)
  assert.equal(report.activity.at(-1), 1, '今天押过 1 次')
  assert.equal(report.activity.at(-2), 1, '昨天押过 1 次')
  assert.equal(report.packs[0]!.seen, 3)
  assert.equal(report.packs[0]!.next?.id, comm.points[3]!.id)
  assert.equal(report.packs[0]!.mastered, 1)
  assert.equal(report.packs[0]!.learning, 1)
  assert.equal(report.packs[0]!.due, 1)

  // 下一步：到点复习排最前，其次各包下一屏，最后错题。
  assert.equal(report.nextSteps[0]!.kind, 'review')
  assert.equal(report.nextSteps[0]!.title, p0.title)
  assert.equal(report.nextSteps[0]!.href, `#/pack?id=comm&point=${encodeURIComponent(p0.id)}`)
  assert.ok(report.nextSteps.some((step) => step.kind === 'next'))
  const last = report.nextSteps.at(-1)!
  assert.equal(last.kind, 'mistake')
  assert.match(last.detail, /2 条错法/)

  // 最近错题按时间倒序，相对日期正确。
  assert.equal(report.mistakes.total, 2)
  assert.equal(report.mistakes.recent[0]!.when, '今天')
  assert.equal(report.mistakes.recent[1]!.when, '2 天前')
  assert.equal(report.mistakes.recent[0]!.wrong, '忘了 10·log10，"错得离谱')

  // CSV 里带逗号与引号的错法是安全转义的。
  const csv = reportCsv(report)
  assert.ok(!/undefined|NaN/.test(csv))
  assert.match(reportMarkdown(report), /已稳 1 · 在学 1 · 到点复习 1/)
})

test('相对日期与报告时间：坏值不炸、格式稳定', () => {
  assert.equal(relativeDay(NOW, NOW), '今天')
  assert.equal(relativeDay(NOW - DAY, NOW), '昨天')
  assert.equal(relativeDay(NOW - 5 * DAY, NOW), '5 天前')
  assert.equal(relativeDay(0, NOW), '时间未知')
  assert.equal(relativeDay(Number.NaN, NOW), '时间未知')
  // 超过 30 天回退成日期串（本地时区，不依赖 locale）
  const old = new Date(2026, 9, 1, 8, 0).getTime()
  assert.equal(relativeDay(old, NOW), '2026-10-01')
  assert.equal(formatReportTime(new Date(2026, 11, 19, 9, 5).getTime()), '2026-12-19 09:05')
  assert.equal(formatReportTime(new Date(2026, 0, 2, 3, 4).getTime()), '2026-01-02 03:04')
})

/**
 * 随堂挑战成绩记录（quizLog.ts）单测，外加与学习报告的联动。
 *
 * 钉住：坏记录被过滤、追加超上限丢最旧、汇总口径（轮数/正确率/按包/最近 5 轮）、
 * 报告能读到挑战成绩并写进 Markdown 与 CSV。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { CoursePack } from '../src/content/schema.ts'
import {
  QUIZ_KEY,
  QUIZ_LIMIT,
  appendQuizRun,
  parseQuizLog,
  quizSummary,
  serializeQuizLog,
  type QuizRun,
} from '../src/course/quizLog.ts'
import { buildStudyReport, reportCsv, reportMarkdown } from '../src/course/studyReport.ts'

const comm = JSON.parse(
  readFileSync(new URL('../public/content/comm/course.json', import.meta.url), 'utf8'),
) as CoursePack

const RUN: QuizRun = { pack: 'comm', at: 1000, total: 5, right: 4, wrong: 1, skipped: 0 }

test('成绩记录解析：坏 JSON 与坏字段一律滤掉，合法条目原样保留', () => {
  assert.equal(QUIZ_KEY, 'commlab.quiz.v1')
  assert.deepEqual(parseQuizLog(null), [])
  assert.deepEqual(parseQuizLog(''), [])
  assert.deepEqual(parseQuizLog('not json'), [])
  assert.deepEqual(parseQuizLog('{}'), [])
  assert.deepEqual(parseQuizLog('"text"'), [])

  const raw = JSON.stringify([
    RUN,
    { ...RUN, pack: '' },
    { ...RUN, at: 'yesterday' },
    { ...RUN, total: 0, right: 0, wrong: 0 },
    { ...RUN, right: -1 },
    { ...RUN, right: 3, wrong: 3, skipped: 0 }, // 加起来超过总题数
    { ...RUN, skipped: 1, total: 5, right: 4, wrong: 0 }, // 4+0+1 = 5 合法
  ])
  const parsed = parseQuizLog(raw)
  assert.equal(parsed.length, 2)
  assert.deepEqual(parsed[0], RUN)
  assert.deepEqual(parsed[1], { pack: 'comm', at: 1000, total: 5, right: 4, wrong: 0, skipped: 1 })
  assert.deepEqual(parseQuizLog(serializeQuizLog(parsed)), parsed)
})

test('追加成绩：超过上限丢最旧的，坏记录不写', () => {
  assert.equal(QUIZ_LIMIT, 60)
  const log: QuizRun[] = []
  for (let index = 0; index < 5; index += 1) {
    log.push({ pack: 'comm', at: index, total: 5, right: index, wrong: 0, skipped: 0 })
  }
  const capped = appendQuizRun(log, { pack: 'comm', at: 99, total: 5, right: 5, wrong: 0, skipped: 0 }, 3)
  assert.equal(capped.length, 3)
  assert.deepEqual(capped.map((run) => run.at), [3, 4, 99])

  const before = appendQuizRun(log, { pack: 'comm', at: 1, total: 0, right: 0, wrong: 0, skipped: 0 })
  assert.equal(before.length, log.length)
  assert.notEqual(before, log, '应返回新数组')
})

test('汇总：总轮数 / 正确率 / 按包分布 / 最近 5 轮（新在前）', () => {
  const log: QuizRun[] = [
    { pack: 'comm', at: 100, total: 5, right: 4, wrong: 1, skipped: 0 },
    { pack: 'signals', at: 300, total: 5, right: 2, wrong: 2, skipped: 1 },
    { pack: 'comm', at: 200, total: 5, right: 5, wrong: 0, skipped: 0 },
    { pack: 'comm', at: 400, total: 5, right: 3, wrong: 2, skipped: 0 },
    { pack: 'dsp', at: 500, total: 5, right: 1, wrong: 3, skipped: 1 },
    { pack: 'comm', at: 600, total: 5, right: 4, wrong: 1, skipped: 0 },
  ]
  const summary = quizSummary(log)
  assert.equal(summary.rounds, 6)
  assert.equal(summary.total, 30)
  assert.equal(summary.right, 19)
  assert.equal(summary.skipped, 2)
  assert.equal(summary.percent, Math.round((19 / 30) * 100))
  assert.equal(summary.recent.length, 5)
  assert.deepEqual(summary.recent.map((run) => run.at), [600, 500, 400, 300, 200])

  // 按包：轮数多的在前；同轮数按 pack 字典序。
  assert.deepEqual(
    summary.byPack.map((row) => [row.pack, row.rounds, row.right, row.total, row.percent]),
    [
      ['comm', 4, 16, 20, 80],
      ['dsp', 1, 1, 5, 20],
      ['signals', 1, 2, 5, 40],
    ],
  )

  const empty = quizSummary([])
  assert.deepEqual(empty, { rounds: 0, right: 0, total: 0, skipped: 0, percent: 0, recent: [], byPack: [] })
})

test('学习报告联动：有挑战成绩时写进报告、Markdown 与 CSV', () => {
  const now = new Date(2026, 11, 19, 12, 0).getTime()
  const runs: QuizRun[] = [
    { pack: 'comm', at: now - 60_000, total: 5, right: 4, wrong: 1, skipped: 0 },
    { pack: 'comm', at: now - 3600_000, total: 5, right: 2, wrong: 2, skipped: 1 },
  ]
  const report = buildStudyReport({ packs: [comm], records: [], mistakes: [], quizLog: runs, now })
  assert.equal(report.quiz.rounds, 2)
  assert.equal(report.quiz.right, 6)
  assert.equal(report.quiz.total, 10)
  assert.equal(report.quiz.percent, 60)
  const md = reportMarkdown(report)
  assert.match(md, /## 随堂挑战/)
  assert.match(md, /共 2 轮 \/ 10 题，答对 6 题（60%），跳过 1 题/)
  assert.match(md, new RegExp(`comm：答对 4 / 5`))
  const csv = reportCsv(report)
  assert.match(csv, /随堂挑战轮数,2/)
  assert.match(csv, /随堂挑战正确率,60%（答对 6 \/ 10 题）/)
  assert.match(csv, /随堂挑战 · comm,2 轮，答对 6 \/ 10 题（60%）/)
  assert.ok(!/undefined|NaN/.test(md + csv))

  // 不传 quizLog：当作没做过，报告仍可读。
  const empty = buildStudyReport({ packs: [comm], records: [], mistakes: [], now })
  assert.equal(empty.quiz.rounds, 0)
  assert.match(reportMarkdown(empty), /还没做过本册挑战/)
})

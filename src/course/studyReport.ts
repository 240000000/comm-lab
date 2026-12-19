/**
 * 学习报告：把本机已有的学习痕迹拼成一张可复盘的「学习报告」。
 *
 * 借鉴 OpenMAIC 的「测验 → 报告 → 复盘」闭环，但数据全部来自本机：
 * 复习记录（reviews）、错题本（mistakes）、内容包清单与学习路径。
 * 这里只做纯计算与格式化，不碰 localStorage / DOM，页面与测试共用同一份逻辑。
 */
import type { CoursePack } from '../content/schema.ts'
import type { MistakeEntry } from '../answer/mistakeBook.ts'
import { overallOf, pathOf } from '../content/path.ts'
import {
  masteryOf,
  packProgress,
  recentActivity,
  reviewLabel,
  startOfLocalDay,
  type ReviewRecord,
} from './review.ts'
import { resultCsv } from './resultExport.ts'
import { quizSummary, type QuizRun, type QuizSummary } from './quizLog.ts'

export type ReportPackRow = {
  pack: string
  title: string
  course: string
  seen: number
  total: number
  /** 0–100 的整数百分比。 */
  percent: number
  next: { id: string; title: string } | null
  mastered: number
  learning: number
  due: number
}

export type ReportNextKind = 'review' | 'next' | 'mistake'

export type ReportNext = {
  kind: ReportNextKind
  title: string
  detail: string
  href: string
}

export type ReportMistake = {
  problemId: string
  wrong: string
  at: number
  /** 相对生成时间的自然语言日期（今天 / 昨天 / N 天前）。 */
  when: string
}

export type StudyReport = {
  /** 生成时间戳（毫秒）。 */
  at: number
  overall: { seen: number; total: number; percent: number }
  mastery: { due: number; learning: number; mastered: number }
  /** 近 7 天每天押过的次数，下标 0 是最早一天、末位是今天。 */
  activity: number[]
  activityTotal: number
  packs: ReportPackRow[]
  /** 下一步推荐：先到点复习，再看各包下一屏，最后是错题重做。 */
  nextSteps: ReportNext[]
  mistakes: { total: number; recent: ReportMistake[] }
  /** 随堂挑战汇总：轮数、正确率与最近几轮。 */
  quiz: QuizSummary
}

function percentOf(done: number, total: number): number {
  return total > 0 ? Math.round((done / total) * 100) : 0
}

/** 自然语言日期：今天 / 昨天 / N 天前；未来或坏值回退到日期串。 */
export function relativeDay(at: number, now: number): string {
  if (!Number.isFinite(at) || at <= 0) return '时间未知'
  const days = Math.round((startOfLocalDay(now) - startOfLocalDay(at)) / (24 * 60 * 60 * 1000))
  if (days <= 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 30) return `${days} 天前`
  const date = new Date(at)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** 本地时间 `YYYY-MM-DD HH:mm`：报告抬头用，不依赖 locale。 */
export function formatReportTime(now: number): string {
  const date = new Date(now)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function pointHash(pack: string, point: string): string {
  return `#/pack?id=${encodeURIComponent(pack)}&point=${encodeURIComponent(point)}`
}

export function buildStudyReport(input: {
  packs: CoursePack[]
  records: ReviewRecord[]
  mistakes: MistakeEntry[]
  /** 随堂挑战成绩记录（`commlab.quiz.v1`）；不传就当没做过。 */
  quizLog?: QuizRun[]
  now: number
}): StudyReport {
  const { packs, records, mistakes, now } = input
  const quiz = quizSummary(input.quizLog ?? [])
  const paths = pathOf(packs, records)
  const overall = overallOf(paths)
  const mastery = masteryOf(records, now)
  const progressByPack = new Map(packProgress(records, now).map((row) => [row.pack, row]))
  const activity = recentActivity(records, now, 7)
  const activityTotal = activity.reduce((sum, count) => sum + count, 0)

  const rows: ReportPackRow[] = paths.map((path) => {
    const progress = progressByPack.get(path.pack)
    return {
      pack: path.pack,
      title: path.title,
      course: path.course,
      seen: path.seen,
      total: path.total,
      percent: percentOf(path.seen, path.total),
      next: path.next,
      mastered: progress?.mastered ?? 0,
      learning: progress?.learning ?? 0,
      due: progress?.due ?? 0,
    }
  })

  // 到点复习：按到期先后取前 3 条，和复习页同一口径。
  const dueSorted = records
    .filter((record) => record.due <= now && record.pack)
    .sort((left, right) => left.due - right.due)
  const reviewSteps: ReportNext[] = dueSorted.slice(0, 3).map((record) => ({
    kind: 'review',
    title: record.label ?? record.id,
    detail: `到点复习（${reviewLabel(record.due, now)}，连对 ${record.streak} 次）`,
    href: record.pack ? pointHash(record.pack, record.id) : '#/review',
  }))

  // 还没看过的下一屏：按包清单顺序，每包最多一条。
  const nextSteps: ReportNext[] = rows
    .filter((row) => row.next)
    .slice(0, 3)
    .map((row) => ({
      kind: 'next',
      title: `${row.title} · ${row.next!.title}`,
      detail: `已看 ${row.seen} / ${row.total} 屏（${row.percent}%），接着看这一屏`,
      href: pointHash(row.pack, row.next!.id),
    }))

  const recentMistakes: ReportMistake[] = [...mistakes]
    .sort((left, right) => right.at - left.at)
    .slice(0, 5)
    .map((entry) => ({
      problemId: entry.problemId,
      wrong: entry.wrong,
      at: entry.at,
      when: relativeDay(entry.at, now),
    }))

  const mistakeSteps: ReportNext[] =
    mistakes.length > 0
      ? [
          {
            kind: 'mistake',
            title: '重做错题本里的题',
            detail: `本机记了 ${mistakes.length} 条错法，最近一条：${recentMistakes[0]?.wrong ?? ''}`,
            href: '#/solve',
          },
        ]
      : []

  return {
    at: now,
    overall: { seen: overall.seen, total: overall.total, percent: percentOf(overall.seen, overall.total) },
    mastery,
    activity,
    activityTotal,
    packs: rows,
    nextSteps: [...reviewSteps, ...nextSteps, ...mistakeSteps].slice(0, 6),
    mistakes: { total: mistakes.length, recent: recentMistakes },
    quiz,
  }
}

/** 报告的 Markdown 文本：可复制、可下载成 .md，留给学生贴进笔记或交给老师。 */
export function reportMarkdown(report: StudyReport): string {
  const lines: string[] = []
  lines.push('# comm-lab 学习报告')
  lines.push('')
  lines.push(`生成时间：${formatReportTime(report.at)}（本机数据，不上传）`)
  lines.push('')
  lines.push('## 总览')
  lines.push('')
  lines.push(`- 已看：${report.overall.seen} / ${report.overall.total} 屏（${report.overall.percent}%）`)
  lines.push(
    `- 掌握度：已稳 ${report.mastery.mastered} · 在学 ${report.mastery.learning} · 到点复习 ${report.mastery.due}`,
  )
  lines.push(`- 近 7 天押题：${report.activityTotal} 次（${report.activity.join(' / ')}，从旧到新）`)
  lines.push(`- 错题本：${report.mistakes.total} 条`)
  lines.push('')
  lines.push('## 随堂挑战')
  lines.push('')
  if (report.quiz.rounds === 0) {
    lines.push('- 还没做过本册挑战：在任一课包末尾点「开始挑战」。')
  } else {
    lines.push(
      `- 共 ${report.quiz.rounds} 轮 / ${report.quiz.total} 题，答对 ${report.quiz.right} 题（${report.quiz.percent}%），跳过 ${report.quiz.skipped} 题`,
    )
    for (const run of report.quiz.recent.slice(0, 3)) {
      lines.push(`- ${formatReportTime(run.at)} · ${run.pack}：答对 ${run.right} / ${run.total}`)
    }
  }
  lines.push('')
  lines.push('## 每份课程包')
  lines.push('')
  lines.push('| 课程包 | 已看 | 进度 | 已稳 | 在学 | 到点 | 下一屏 |')
  lines.push('|---|---|---|---|---|---|---|')
  for (const row of report.packs) {
    lines.push(
      `| ${row.title} | ${row.seen}/${row.total} | ${row.percent}% | ${row.mastered} | ${row.learning} | ${row.due} | ${row.next ? row.next.title : '已看完'} |`,
    )
  }
  lines.push('')
  lines.push('## 下一步')
  lines.push('')
  if (report.nextSteps.length === 0) {
    lines.push('- 暂时没有待办：去任意一份课包看第一屏。')
  } else {
    report.nextSteps.forEach((step, index) => {
      const tag = step.kind === 'review' ? '复习' : step.kind === 'next' ? '接着看' : '错题'
      lines.push(`${index + 1}. [${tag}] ${step.title} —— ${step.detail}`)
    })
  }
  lines.push('')
  lines.push('## 最近错题')
  lines.push('')
  if (report.mistakes.recent.length === 0) {
    lines.push('- 错题本还是空的。')
  } else {
    for (const entry of report.mistakes.recent) {
      lines.push(`- ${entry.wrong}（${entry.when}，${entry.problemId}）`)
    }
  }
  lines.push('')
  return lines.join('\n')
}

/** 报告的 CSV 文本：两列「项目,值」，与实验台导出同一套转义规则。 */
export function reportCsv(report: StudyReport): string {
  const rows: Array<{ label: string; value: string }> = [
    { label: '生成时间', value: formatReportTime(report.at) },
    { label: '已看屏数', value: `${report.overall.seen} / ${report.overall.total}（${report.overall.percent}%）` },
    { label: '已稳', value: String(report.mastery.mastered) },
    { label: '在学', value: String(report.mastery.learning) },
    { label: '到点复习', value: String(report.mastery.due) },
    { label: '近 7 天押题', value: String(report.activityTotal) },
    { label: '近 7 天分布（旧→新）', value: report.activity.join(' / ') },
    { label: '错题本', value: String(report.mistakes.total) },
    { label: '随堂挑战轮数', value: String(report.quiz.rounds) },
    { label: '随堂挑战正确率', value: `${report.quiz.percent}%（答对 ${report.quiz.right} / ${report.quiz.total} 题）` },
  ]
  for (const row of report.quiz.byPack) {
    rows.push({
      label: `随堂挑战 · ${row.pack}`,
      value: `${row.rounds} 轮，答对 ${row.right} / ${row.total} 题（${row.percent}%）`,
    })
  }
  for (const row of report.packs) {
    rows.push({
      label: `课程包 · ${row.title}`,
      value: `已看 ${row.seen}/${row.total}（${row.percent}%），已稳 ${row.mastered}、在学 ${row.learning}、到点 ${row.due}${row.next ? `，下一屏：${row.next.title}` : '，已看完'}`,
    })
  }
  report.nextSteps.forEach((step, index) => {
    rows.push({ label: `下一步 ${index + 1}`, value: `${step.title} —— ${step.detail}` })
  })
  return resultCsv(rows)
}

/**
 * 随堂挑战成绩记录：把每轮「本册挑战」的答对数记在本机，供学习报告汇总。
 *
 * 借鉴 OpenMAIC 的「测完出报告」：挑战本来就有，但成绩只在当页看一次；
 * 现在每轮结束写一条到 `commlab.quiz.v1`（最多 60 条），报告页读它算正确率。
 * 只存课包、时间与对/错/跳过计数，不存题目文本，不上传。
 */
export const QUIZ_KEY = 'commlab.quiz.v1'
export const QUIZ_LIMIT = 60

export type QuizRun = {
  /** 课包 id。 */
  pack: string
  /** 交卷时间戳（毫秒）。 */
  at: number
  total: number
  right: number
  wrong: number
  skipped: number
}

export type QuizPackSummary = {
  pack: string
  rounds: number
  right: number
  total: number
  percent: number
}

export type QuizSummary = {
  rounds: number
  right: number
  total: number
  skipped: number
  /** 0–100 的整数正确率；没有记录时为 0。 */
  percent: number
  /** 最近 5 轮，新在前。 */
  recent: QuizRun[]
  /** 按课包汇总，轮数多的在前。 */
  byPack: QuizPackSummary[]
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function isQuizRun(value: unknown): value is QuizRun {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  if (typeof row.pack !== 'string' || row.pack === '') return false
  if (typeof row.at !== 'number' || !Number.isFinite(row.at) || row.at < 0) return false
  if (!isCount(row.total) || !isCount(row.right) || !isCount(row.wrong) || !isCount(row.skipped)) return false
  if (row.total === 0) return false
  // 对、错、跳过三者加起来不能超过总题数（允许导入的旧数据少记项，但不允许超）。
  return row.right + row.wrong + row.skipped <= row.total
}

/** 读成绩记录：坏 JSON、坏字段一律当没记过。 */
export function parseQuizLog(raw: string | null): QuizRun[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isQuizRun)
  } catch {
    return []
  }
}

export function serializeQuizLog(log: QuizRun[]): string {
  return JSON.stringify(log)
}

/** 追加一轮成绩；超过上限丢最旧的。 */
export function appendQuizRun(log: QuizRun[], run: QuizRun, limit = QUIZ_LIMIT): QuizRun[] {
  if (!isQuizRun(run)) return [...log]
  const next = [...log, run]
  return next.length > limit ? next.slice(next.length - limit) : next
}

function percentOf(right: number, total: number): number {
  return total > 0 ? Math.round((right / total) * 100) : 0
}

/** 汇总：总轮数、总题数、答对数、正确率、最近 5 轮与按包分布。 */
export function quizSummary(log: QuizRun[]): QuizSummary {
  const runs = log.filter(isQuizRun)
  const right = runs.reduce((sum, run) => sum + run.right, 0)
  const total = runs.reduce((sum, run) => sum + run.total, 0)
  const skipped = runs.reduce((sum, run) => sum + run.skipped, 0)

  const byPackMap = new Map<string, { rounds: number; right: number; total: number }>()
  for (const run of runs) {
    const row = byPackMap.get(run.pack) ?? { rounds: 0, right: 0, total: 0 }
    row.rounds += 1
    row.right += run.right
    row.total += run.total
    byPackMap.set(run.pack, row)
  }
  const byPack: QuizPackSummary[] = [...byPackMap.entries()]
    .map(([pack, row]) => ({ pack, ...row, percent: percentOf(row.right, row.total) }))
    .sort((left, right) => right.rounds - left.rounds || left.pack.localeCompare(right.pack))

  const recent = [...runs].sort((left, right) => right.at - left.at).slice(0, 5)

  return { rounds: runs.length, right, total, skipped, percent: percentOf(right, total), recent, byPack }
}

/**
 * 间隔重复：记下每个知识点下一次该复习的时间。
 *
 * 这里只有纯函数与一个最小的存储接口：不碰 DOM，测试里喂假对象即可。
 * 规则故意做得简单（不引入 SM-2 的一堆参数）：
 *   - 押对一次，间隔往后走一档：10 分钟 → 1 天 → 3 天 → 7 天 → 30 天；
 *   - 押错一次，回到 10 分钟，连对次数清零；
 *   - 只为「动过手」的知识点建记录，没练过的不进队列。
 */

/** 浏览器 localStorage 的最小接口，测试里用假对象替。 */
export type ReviewStore = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export type ReviewRecord = {
  /** 知识点 id（全站唯一，如 `circ-rc`）。 */
  id: string
  /** 这个点属于哪份课程包；老记录没有这个字段，打开该包时补。 */
  pack?: string
  /** 知识点标题；老记录没有，补归属时一起补，队列里就不用再加载整包。 */
  label?: string
  /** 下一次该复习的时间戳（毫秒）。 */
  due: number
  /** 连对次数，决定下一次的间隔。 */
  streak: number
  /** 最近一次是否押对，用来在界面上说「上次押错了」。 */
  lastHit: boolean
  /** 最近一次押的时间戳；老记录没有，planOf 当作「不是今天」。 */
  lastAt?: number
  /** 押过的历史时间戳（最近 60 次），给学习报告画近 7 天的条。老记录没有这栏。 */
  history?: number[]
  /**
   * 最近一次看的是第几种讲法：0 或没有这栏 = 主视图，
   * n = `alternates[n-1]`。让复习板能说「上回你看的是第二种讲法」。
   */
  alt?: number
  /**
   * 这一屏上一共有几种讲法（0 或没有这栏 = 不知道或没有别的讲法）。
   * 记下来是为了换包复习时也能算「下次换第几种」，不用为了一个建议去加载别的包。
   */
  altCount?: number
}

export const REVIEW_KEY = 'commlab.reviews.v1'

const MIN = 60 * 1000
const DAY = 24 * 60 * MIN

/** 0 档是「刚押错，过 10 分钟再来」，之后每押对一次走一档。 */
export const REVIEW_INTERVALS = [10 * MIN, DAY, 3 * DAY, 7 * DAY, 30 * DAY] as const

function isReviewRecord(value: unknown): value is ReviewRecord {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === 'string' &&
    (record.pack === undefined || typeof record.pack === 'string') &&
    (record.label === undefined || typeof record.label === 'string') &&
    typeof record.due === 'number' &&
    Number.isFinite(record.due) &&
    typeof record.streak === 'number' &&
    Number.isInteger(record.streak) &&
    record.streak >= 0 &&
    record.streak < REVIEW_INTERVALS.length &&
    typeof record.lastHit === 'boolean' &&
    (record.lastAt === undefined ||
      (typeof record.lastAt === 'number' && Number.isFinite(record.lastAt))) &&
    (record.history === undefined ||
      (Array.isArray(record.history) &&
        record.history.every((value) => typeof value === 'number' && Number.isFinite(value)))) &&
    (record.alt === undefined ||
      (typeof record.alt === 'number' && Number.isInteger(record.alt) && record.alt >= 0)) &&
    (record.altCount === undefined ||
      (typeof record.altCount === 'number' &&
        Number.isInteger(record.altCount) &&
        record.altCount >= 0))
  )
}

/** 读记录；坏 JSON、坏字段一律当没记过，不让学习进度把页面炸掉。 */
export function readReviews(store: ReviewStore | null): ReviewRecord[] {
  if (!store) return []
  let raw: string | null = null
  try {
    raw = store.getItem(REVIEW_KEY)
  } catch {
    return []
  }
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isReviewRecord)
  } catch {
    return []
  }
}

/** 上次看到哪一屏：只记一屏，打开包时给个「接着看」的入口。 */
export interface ProgressRecord {
  pack: string
  id: string
  title: string
  at: number
  /** 当时拨过的滑块（只记与默认值不同的），接着看时一并复原。 */
  params?: Record<string, number>
  /** 当时看的是第几种讲法：0/缺省=主视图，n=alternates[n-1]。 */
  alt?: number
}

export const PROGRESS_KEY = 'commlab.progress.v1'

function isProgressRecord(value: unknown): value is ProgressRecord {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Partial<ProgressRecord>
  return (
    typeof record.pack === 'string' &&
    record.pack.length > 0 &&
    typeof record.id === 'string' &&
    record.id.length > 0 &&
    typeof record.title === 'string' &&
    record.title.length > 0 &&
    typeof record.at === 'number' &&
    Number.isFinite(record.at) &&
    record.at >= 0 &&
    (record.params === undefined || isParams(record.params)) &&
    (record.alt === undefined ||
      (typeof record.alt === 'number' && Number.isInteger(record.alt) && record.alt >= 0))
  )
}

function isParams(value: unknown): value is Record<string, number> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  return Object.values(value as Record<string, unknown>).every(
    (item) => typeof item === 'number' && Number.isFinite(item),
  )
}

/** 读「上次看到哪一屏」；坏 JSON、坏字段一律当没记过。 */
export function readProgress(store: ReviewStore | null): ProgressRecord | null {
  if (!store) return null
  let raw: string | null = null
  try {
    raw = store.getItem(PROGRESS_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return isProgressRecord(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function writeProgress(store: ReviewStore | null, record: ProgressRecord): void {
  if (!store) return
  try {
    store.setItem(PROGRESS_KEY, JSON.stringify(record))
  } catch {
    // 隐私模式 / 配额满：记不住就算了，不挡学习。
  }
}

export function writeReviews(store: ReviewStore | null, records: ReviewRecord[]): void {
  if (!store) return
  try {
    store.setItem(REVIEW_KEY, JSON.stringify(records))
  } catch {
    // 隐私模式 / 配额满：记不住就算了，不挡学习。
  }
}

/** 押完一次后，这个知识点下一次什么时候再来。 */
export function nextReview(
  record: ReviewRecord | undefined,
  hit: boolean,
  now: number,
  id = record?.id ?? '',
  pack = record?.pack,
  label = record?.label,
  alt = record?.alt,
  altCount = record?.altCount,
): ReviewRecord {
  const streak = hit ? Math.min((record?.streak ?? 0) + 1, REVIEW_INTERVALS.length - 1) : 0
  const history = [...(record?.history ?? []), now].slice(-60)
  const next: ReviewRecord = {
    id,
    due: now + REVIEW_INTERVALS[streak],
    streak,
    lastHit: hit,
    lastAt: now,
    history,
  }
  if (pack) next.pack = pack
  if (label) next.label = label
  if (alt !== undefined) next.alt = alt
  if (altCount !== undefined) next.altCount = altCount
  return next
}

/**
 * 三屏列表要算「下次换第几种」时，先知道这一屏共几种讲法。
 * 记录里存过就用记录（跨包也行）；老记录只有当前包的屏现查得到，
 * 别的包就当「不知道」，不为一枚角标去加载整包。
 */
export function planAltCount(
  record: Pick<ReviewRecord, 'id' | 'pack' | 'altCount'>,
  currentPack: string,
  alternatesOf: (id: string) => number,
): number {
  if (record.altCount !== undefined) return Math.max(0, record.altCount)
  if (record.pack !== currentPack) return 0
  return Math.max(0, alternatesOf(record.id))
}

/** 老记录没有 pack：打开某个包时，把属于这个包的点补上归属。 */
export function assignPack(
  records: ReviewRecord[],
  pack: string,
  titles: Map<string, string>,
): ReviewRecord[] {
  let changed = false
  const next = records.map((record) => {
    if (!titles.has(record.id)) return record
    if (record.pack !== undefined && record.label !== undefined) return record
    const filled: ReviewRecord = { ...record, pack: record.pack ?? pack }
    const label = titles.get(record.id)
    if (label && !filled.label) filled.label = label
    changed = true
    return filled
  })
  return changed ? next : records
}

export type ReviewGroup = { pack: string; records: ReviewRecord[] }

/** 队列的两种排法：按最早到期，或按连对次数（最不熟的先看）。 */
export type ReviewSort = 'due' | 'streak'

/** 全站到点的记录按课程分组：组内先排，组间也按同一口径排。 */
export function dueByPack(
  records: ReviewRecord[],
  now: number,
  sort: ReviewSort = 'due',
): ReviewGroup[] {
  const groups = new Map<string, ReviewRecord[]>()
  for (const record of dueReviews(records, now)) {
    if (!record.pack) continue
    const list = groups.get(record.pack)
    if (list) list.push(record)
    else groups.set(record.pack, [record])
  }
  const rank = (one: ReviewRecord) => (sort === 'streak' ? one.streak : one.due)
  return [...groups.entries()]
    .map(([pack, list]) => ({ pack, records: [...list].sort((a, b) => rank(a) - rank(b)) }))
    .sort((a, b) => rank(a.records[0]) - rank(b.records[0]))
}

/** 掌握度：连对到最长档（30 天）算「稳」，其余算「在学」，到点的单独计数。 */
export type MasteryCount = { due: number; learning: number; mastered: number }

export function masteryOf(records: ReviewRecord[], now: number): MasteryCount {
  const goal = REVIEW_INTERVALS.length - 1
  let due = 0
  let learning = 0
  let mastered = 0
  for (const record of records) {
    if (record.streak >= goal) mastered += 1
    else if (record.due <= now) due += 1
    else learning += 1
  }
  return { due, learning, mastered }
}

/** 同一天（本地时区）：今天已经押过的屏不再进「今天先做这几屏」。 */
function sameLocalDay(one: number, two: number): boolean {
  if (!Number.isFinite(one) || one <= 0) return false
  const a = new Date(one)
  const b = new Date(two)
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/** 今天先做哪几屏：到点的按到期先后，不够时补「还没到点但连对最少」的；今天做过的先跳过。 */
/**
 * 为什么这屏被排进「今天先做这几屏」：到点了、上次押错、补最不熟、保持手感。
 * 只是把排序的依据翻成人话，不改排序。
 */
/**
 * 这一屏有第二种讲法，却一直只看主视图。
 * 队列据此把「到点了但从没换过讲法」的屏先推出来——不改变哪些屏该复习，只改先后。
 */
export function altStale(record: ReviewRecord): boolean {
  return (record.altCount ?? 0) > 1 && (record.alt ?? 0) === 0
}

export function planReason(record: ReviewRecord, now: number): string {
  if (record.due <= now) return altStale(record) ? '到点了，换个讲法看' : '到点了'
  if (missedLastTime(record)) return '上次押错，重来'
  if (record.streak < REVIEW_INTERVALS.length - 1) return '补最不熟的'
  return '保持手感'
}

export function planOf(
  records: ReviewRecord[],
  now: number,
  limit = 3,
  skipIds: string[] = [],
): ReviewRecord[] {
  const placed = records.filter(
    (record) =>
      record.pack && !sameLocalDay(record.lastAt ?? 0, now) && !skipIds.includes(record.id),
  )
  const due = placed
    .filter((record) => record.due <= now)
    .sort(
      (a, b) =>
        Number(altStale(b)) - Number(altStale(a)) || a.due - b.due || a.streak - b.streak,
    )
  const upcoming = placed
    .filter((record) => record.due > now)
    .sort((a, b) => a.streak - b.streak || a.due - b.due)
  return [...due, ...upcoming].slice(0, Math.max(1, limit))
}

/** 把一条记录并进队列：同一个 id 更新，不同 id 追加。 */
/**
 * 上一次押错了没有。计划与队列据此打「上次押错」的标记：
 * 连对清零的记录天然排在前面，标记只是把原因说清楚。
 */
export function missedLastTime(record: ReviewRecord): boolean {
  return record.lastHit === false
}

export function upsertReview(records: ReviewRecord[], record: ReviewRecord): ReviewRecord[] {
  const rest = records.filter((item) => item.id !== record.id)
  return [...rest, record]
}

/** 到点该复习的记录，最早到期的在前。 */
export function dueReviews(records: ReviewRecord[], now: number): ReviewRecord[] {
  return records.filter((record) => record.due <= now).sort((a, b) => a.due - b.due)
}

/** 距离到点还有多久，给人看的一句话。 */
export function reviewLabel(due: number, now: number): string {
  const left = due - now
  if (left <= 0) return '现在'
  if (left < 60 * MIN) return `${Math.max(1, Math.round(left / MIN))} 分钟后`
  if (left < DAY) return `${Math.max(1, Math.round(left / (60 * MIN)))} 小时后`
  if (left < 2 * DAY) return '明天'
  return `${Math.round(left / DAY)} 天后`
}

/** 导出成一段可以存文件、也可以贴进聊天窗口的 JSON。 */
export function exportReviews(records: ReviewRecord[], now: number, skips: SkipBatch[] = []): string {
  return JSON.stringify({ version: 1, exported: now, records, skips }, null, 2)
}

/**
 * 从同一份导出里捞「今天换过几把」。导出不是今天的不收——那批是人家昨天的节奏，
 * 带过来只会让今天的计划乱跳。
 */
export function importSkips(text: string, now: number): SkipBatch[] | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!data || typeof data !== 'object') return null
  const bag = data as { exported?: unknown; skips?: unknown }
  if (!Array.isArray(bag.skips)) return null
  if (!sameLocalDay(typeof bag.exported === 'number' ? bag.exported : 0, now)) return null
  const batches: SkipBatch[] = []
  for (const batch of bag.skips) {
    if (!Array.isArray(batch) || batch.length === 0) return null
    const ids: string[] = []
    for (const id of batch) {
      if (typeof id !== 'string' || !id) return null
      ids.push(id)
    }
    batches.push(ids)
  }
  return batches.slice(-20)
}

/** 解析导入的文件；坏数据返回 null —— 宁可不动现有进度，也不要把队列弄乱。 */
export function parseReviews(text: string): ReviewRecord[] | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  const rows = Array.isArray(data) ? data : (data as { records?: unknown }).records
  if (!Array.isArray(rows)) return null
  const valid = rows.filter((row): row is ReviewRecord => isReviewRecord(row))
  return valid.length > 0 ? valid : null
}

/** 合并两份进度：同一个点留「练得更多」的那份，平手留到期更早的；缺的归属字段互相补。 */
export function mergeReviews(current: ReviewRecord[], incoming: ReviewRecord[]): ReviewRecord[] {
  const byId = new Map(current.map((record) => [record.id, record]))
  for (const next of incoming) {
    const old = byId.get(next.id)
    if (!old) {
      byId.set(next.id, next)
      continue
    }
    const better = next.streak > old.streak || (next.streak === old.streak && next.due < old.due) ? next : old
    byId.set(next.id, {
      ...better,
      pack: next.pack ?? old.pack,
      label: next.label ?? old.label,
      history: mergeHistory(old.history, next.history),
    })
  }
  return [...byId.values()].sort((a, b) => a.due - b.due)
}

function mergeHistory(a?: number[], b?: number[]): number[] | undefined {
  const all = [...(a ?? []), ...(b ?? [])].filter((value) => Number.isFinite(value))
  if (all.length === 0) return undefined
  return [...new Set(all)].sort((x, y) => x - y).slice(-60)
}

export function startOfLocalDay(ms: number): number {
  const date = new Date(ms)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

/** 近 days 天每天押了几次：下标 0 是最早的一天，末位是今天。 */
export function recentActivity(records: ReviewRecord[], now: number, days = 7): number[] {
  const size = Math.max(1, days)
  const counts = new Array<number>(size).fill(0)
  const today = startOfLocalDay(now)
  for (const record of records) {
    for (const at of record.history ?? []) {
      if (!Number.isFinite(at)) continue
      const daysAgo = Math.round((today - startOfLocalDay(at)) / (24 * 60 * MIN))
      if (daysAgo >= 0 && daysAgo < size) counts[size - 1 - daysAgo] += 1
    }
  }
  return counts
}

/**
 * 一段时间里押过多少次，其中多少次是换着讲法看的。
 * 只数落在 [start, end) 里的按压记录；主视图不算「换讲法」。
 */
export function altPresses(
  records: ReviewRecord[],
  start: number,
  end: number,
): { total: number; alternate: number } {
  let total = 0
  let alternate = 0
  for (const record of records) {
    for (const at of record.history ?? []) {
      if (!Number.isFinite(at) || at < start || at >= end) continue
      total += 1
      if ((record.alt ?? 0) > 0) alternate += 1
    }
  }
  return { total, alternate }
}

/** 按包把一段时间里的按压与换讲法分开数出来，换讲法多的排前面。 */
export function altByPack(
  records: ReviewRecord[],
  start: number,
  end: number,
): Array<{ pack: string; total: number; alternate: number }> {
  const rows = new Map<string, { pack: string; total: number; alternate: number }>()
  for (const record of records) {
    const pack = record.pack ?? ''
    for (const at of record.history ?? []) {
      if (!Number.isFinite(at) || at < start || at >= end) continue
      const row = rows.get(pack) ?? { pack, total: 0, alternate: 0 }
      row.total += 1
      if ((record.alt ?? 0) > 0) row.alternate += 1
      rows.set(pack, row)
    }
  }
  return [...rows.values()].sort(
    (a, b) => b.alternate - a.alternate || b.total - a.total || a.pack.localeCompare(b.pack),
  )
}

/**
 * 下次该换第几种讲法：0 是主视图，n 是第 n 种；一圈走完回主视图。
 * 屏只有一种讲法时永远是 0；老记录没写讲法按主视图算。
 */
export function nextAlt(alt: number | undefined, alternateCount: number): number {
  if (!(alternateCount > 0)) return 0
  const current = Math.max(0, Math.min(alternateCount, Math.floor(alt ?? 0)))
  return current >= alternateCount ? 0 : current + 1
}

/** 某一天押过哪些屏：按次数降序，同次数按 id。 */
export type DayPress = { id: string; pack?: string; label?: string; count: number; alt?: number }

export function pressedOn(records: ReviewRecord[], start: number, end: number): DayPress[] {
  const rows: DayPress[] = []
  for (const record of records) {
    let count = 0
    for (const at of record.history ?? []) {
      if (Number.isFinite(at) && at >= start && at < end) count += 1
    }
    if (count === 0) continue
    rows.push({ id: record.id, pack: record.pack, label: record.label, count, alt: record.alt })
  }
  return rows.sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
}

/** 合并之前先算一遍账：会新增几条、更新几条、原样保留几条。 */
export type MergeSummary = { added: number; updated: number; kept: number }

export function summarizeMerge(
  current: ReviewRecord[],
  incoming: ReviewRecord[],
): MergeSummary {
  const byId = new Map(current.map((record) => [record.id, record]))
  let added = 0
  let updated = 0
  let kept = 0
  for (const next of incoming) {
    const old = byId.get(next.id)
    if (!old) {
      added += 1
      continue
    }
    const better = next.streak > old.streak || (next.streak === old.streak && next.due < old.due) ? next : old
    if (better === next) updated += 1
    else kept += 1
  }
  return { added, updated, kept }
}

/** 导入前逐条预览：每条是新增、更新还是保留，连对从几变几。 */
export type MergePreviewAction = 'add' | 'update' | 'keep'

export type MergePreviewRow = {
  id: string
  label?: string
  pack?: string
  before: number | null
  after: number | null
  action: MergePreviewAction
}

export function previewMerge(current: ReviewRecord[], incoming: ReviewRecord[]): MergePreviewRow[] {
  const byId = new Map(current.map((record) => [record.id, record]))
  const rows: MergePreviewRow[] = []
  for (const next of incoming) {
    const old = byId.get(next.id)
    if (!old) {
      rows.push({
        id: next.id,
        label: next.label,
        pack: next.pack,
        before: null,
        after: next.streak,
        action: 'add',
      })
      continue
    }
    const better = next.streak > old.streak || (next.streak === old.streak && next.due < old.due) ? next : old
    rows.push({
      id: next.id,
      label: next.label ?? old.label,
      pack: next.pack ?? old.pack,
      before: old.streak,
      after: better.streak,
      action: better === next ? 'update' : 'keep',
    })
  }
  return rows
}

/** 每个包练到什么程度：稳、在学、到点各几屏。 */
export type PackProgress = {
  pack: string
  mastered: number
  learning: number
  due: number
  total: number
}

export function packProgress(records: ReviewRecord[], now: number): PackProgress[] {
  const goal = REVIEW_INTERVALS.length - 1
  const map = new Map<string, PackProgress>()
  for (const record of records) {
    const pack = record.pack
    if (!pack) continue
    const row = map.get(pack) ?? { pack, mastered: 0, learning: 0, due: 0, total: 0 }
    row.total += 1
    if (record.streak >= goal) row.mastered += 1
    else if (record.due <= now) row.due += 1
    else row.learning += 1
    map.set(pack, row)
  }
  return [...map.values()].sort((a, b) => b.total - a.total)
}

/** 「换一把」的跳过分批：压栈、回退、展平去重。只活在内存里，不落 localStorage。 */
export type SkipBatch = string[]

export function pushSkip(stack: SkipBatch[], ids: string[]): SkipBatch[] {
  const fresh = [...new Set(ids.filter((id) => id))]
  return fresh.length === 0 ? stack : [...stack, fresh]
}

export function popSkip(stack: SkipBatch[]): SkipBatch[] {
  return stack.length === 0 ? stack : stack.slice(0, -1)
}

export function skippedFrom(stack: SkipBatch[]): string[] {
  return [...new Set(stack.flat())]
}

/** 只留最早批：换得太多时回到第一次跳过的那三屏。 */
export const SKIPS_KEY = 'commlab.skips.v1'

function dayKey(now: number): string {
  const date = new Date(now)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * 读「今天换过的批次」；只有一天有效，跨天返回空。
 *
 * 这里特意不合并历史：这是「今天的计划」的临时状态，昨天换过几把与今天无关。
 * 坏数据一律当空，不让一条写坏的记录锁死按钮。
 */
export function readSkips(storage: ReviewStore | null, now: number): SkipBatch[] {
  const raw = storage?.getItem(SKIPS_KEY) ?? null
  if (raw === null) return []
  try {
    const parsed = JSON.parse(raw) as { day?: unknown; batches?: unknown }
    if (parsed.day !== dayKey(now) || !Array.isArray(parsed.batches)) return []
    return parsed.batches.filter((batch): batch is SkipBatch =>
      Array.isArray(batch) && batch.every((id) => typeof id === 'string'),
    )
  } catch {
    return []
  }
}

/** 写回仓库；配额满或隐私模式禁用就静默放弃（按钮照样能用，只是刷新后忘掉）。 */
export function writeSkips(storage: ReviewStore | null, now: number, stack: SkipBatch[]): void {
  try {
    storage?.setItem(SKIPS_KEY, JSON.stringify({ day: dayKey(now), batches: stack }))
  } catch {
    // 存不下就算了。
  }
}

export function firstSkipOnly(stack: SkipBatch[]): SkipBatch[] {
  return stack.length <= 1 ? stack : [stack[0]]
}

export type SettleAsk = { record: ReviewRecord; days: number; covered: number; when: number }

/**
 * 押错过的屏，给一句「过一阵再说」：按最近一段连错的次数顺延 1–3 天。
 *
 * 顺延日的 9 点再回来；连错越多隔得越久，但封顶三天——再久就拖成放弃了。
 * 只看「最近一次是不是押错」，押对了这屏就不需要这句话。
 */
export function settleOf(record: ReviewRecord, now: number): SettleAsk | null {
  const history = record.history
  if (!history || history.length === 0 || record.lastHit !== false) return null
  const today = startOfLocalDay(now)
  if (startOfLocalDay(history[history.length - 1]) !== today) return null
  let covered = 1
  for (let i = history.length - 2; i >= 0; i -= 1) {
    if (startOfLocalDay(history[i]) === startOfLocalDay(history[i + 1]) - DAY) covered += 1
    else break
  }
  const days = Math.min(3, covered)
  const when = today + days * DAY + 9 * 60 * MIN
  return { record, days, covered, when }
}


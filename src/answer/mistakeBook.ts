/**
 * 错题本：把「我踩过的错法」记在本机浏览器里。
 *
 * 只存题号、错法原文和时间；不存图片、不上传、不需要账号。
 * 同一题的同一条错法只记一次，最多保留 MISTAKE_LIMIT 条，超出丢最旧的。
 */

export const MISTAKE_KEY = 'commlab.mistakes.v1'
export const MISTAKE_LIMIT = 40

export type MistakeEntry = {
  problemId: string
  wrong: string
  at: number
}

export type MistakeStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

function defaultStorage(): MistakeStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}

function parseEntries(raw: string | null): MistakeEntry[] {
  if (!raw) return []
  try {
    const data: unknown = JSON.parse(raw)
    if (!Array.isArray(data)) return []
    return data.filter((one): one is MistakeEntry => {
      if (!one || typeof one !== 'object') return false
      const entry = one as Record<string, unknown>
      return (
        typeof entry.problemId === 'string' &&
        entry.problemId !== '' &&
        typeof entry.wrong === 'string' &&
        entry.wrong !== '' &&
        typeof entry.at === 'number' &&
        Number.isFinite(entry.at)
      )
    })
  } catch {
    return []
  }
}

/** 读错题本；读不出来或没有本机存储时返回空数组，不抛错。 */
export function readMistakes(storage: MistakeStorage | undefined = defaultStorage()): MistakeEntry[] {
  if (!storage) return []
  try {
    return parseEntries(storage.getItem(MISTAKE_KEY))
  } catch {
    return []
  }
}

/** 记一条错法（同一题同一句只记一次），返回记完后的整本。 */
export function recordMistake(
  problemId: string,
  wrong: string,
  storage: MistakeStorage | undefined = defaultStorage(),
  now: number = Date.now(),
): MistakeEntry[] {
  if (!storage) return []
  const current = readMistakes(storage)
  if (current.some((one) => one.problemId === problemId && one.wrong === wrong)) return current
  const next = [...current, { problemId, wrong, at: now }].slice(-MISTAKE_LIMIT)
  try {
    storage.setItem(MISTAKE_KEY, JSON.stringify(next))
  } catch {
    return current
  }
  return next
}

/**
 * 把一批错法合进本机错题本（导入学习状态时用）：
 * 同一题同一句去重，按时间排，超过上限丢最旧的。
 */
export function mergeMistakes(
  entries: MistakeEntry[],
  storage: MistakeStorage | undefined = defaultStorage(),
): MistakeEntry[] {
  if (!storage) return []
  const current = readMistakes(storage)
  const seen = new Set(current.map((one) => `${one.problemId}\u0000${one.wrong}`))
  const merged = [...current]
  for (const one of entries) {
    if (!one || typeof one.problemId !== 'string' || one.problemId === '') continue
    if (typeof one.wrong !== 'string' || one.wrong === '') continue
    const key = `${one.problemId}\u0000${one.wrong}`
    if (seen.has(key)) continue
    seen.add(key)
    merged.push({
      problemId: one.problemId,
      wrong: one.wrong,
      at: typeof one.at === 'number' && Number.isFinite(one.at) ? one.at : Date.now(),
    })
  }
  const next = merged.sort((a, b) => a.at - b.at).slice(-MISTAKE_LIMIT)
  try {
    storage.setItem(MISTAKE_KEY, JSON.stringify(next))
  } catch {
    return current
  }
  return next
}

/** 清空错题本；只清本机，不影响其它进度。 */
export function forgetMistakes(storage: MistakeStorage | undefined = defaultStorage()): void {
  if (!storage) return
  try {
    storage.removeItem(MISTAKE_KEY)
  } catch {
    // 存储不可写时保持静默：清空失败不阻塞页面。
  }
}

/** 这一条是否已经记过。 */
export function hasMistake(list: MistakeEntry[], problemId: string, wrong: string): boolean {
  return list.some((one) => one.problemId === problemId && one.wrong === wrong)
}

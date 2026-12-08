/**
 * 学习状态的导出与导入：复习记录、上次看到哪一屏、错题本，合成一个 JSON 文件。
 *
 * 不带账号、不上传；换机器时把这个文件带过去，导入后从原来的位置接着走。
 * 版本号与交换格式分开：这份文件只描述「这台机器上存了什么」，不是内容包。
 */
import {
  mergeReviews,
  readProgress,
  readReviews,
  writeProgress,
  writeReviews,
  type ProgressRecord,
  type ReviewRecord,
  type ReviewStore,
} from '../course/review.ts'
import {
  mergeMistakes,
  readMistakes,
  type MistakeEntry,
  type MistakeStorage,
} from './mistakeBook.ts'

export const STATE_VERSION = 1

export type StudyState = {
  version: 1
  exported: string
  reviews: ReviewRecord[]
  progress: ProgressRecord | null
  mistakes: MistakeEntry[]
}

type StateStorage = ReviewStore & MistakeStorage

function defaultStorage(): StateStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : (window.localStorage as StateStorage)
  } catch {
    return undefined
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isProgress(value: unknown): value is ProgressRecord {
  if (!isRecord(value)) return false
  return (
    typeof value.pack === 'string' &&
    value.pack !== '' &&
    typeof value.id === 'string' &&
    value.id !== '' &&
    typeof value.title === 'string' &&
    typeof value.at === 'number' &&
    Number.isFinite(value.at)
  )
}

/** 把这台机器上的复习记录、进度、错题本打成一个对象。 */
export function packState(
  storage: StateStorage | undefined = defaultStorage(),
  now: number = Date.now(),
): StudyState {
  const store = storage ?? null
  return {
    version: STATE_VERSION,
    exported: new Date(now).toISOString(),
    reviews: readReviews(store),
    progress: readProgress(store),
    mistakes: readMistakes(storage),
  }
}

/** 写成可直接存盘的文本（两格缩进，人也能读）。 */
export function stateText(state: StudyState): string {
  return JSON.stringify(state, null, 2)
}

/** 读回导出的文件；版本不对、字段不全或不是 JSON 都返回 null，不抛错。 */
export function parseState(text: string): StudyState | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(data) || data.version !== STATE_VERSION) return null
  if (!Array.isArray(data.reviews) || !Array.isArray(data.mistakes)) return null
  const progress = data.progress
  if (progress !== null && !isProgress(progress)) return null
  return {
    version: STATE_VERSION,
    exported: typeof data.exported === 'string' ? data.exported : '',
    reviews: data.reviews as ReviewRecord[],
    progress: progress === null ? null : progress,
    mistakes: data.mistakes as MistakeEntry[],
  }
}

/**
 * 把导入的状态合进本机：复习记录按 id 合并（取更新的），进度取时间更晚的那条，
 * 错题本去重后按时间保留最近的四十条。返回合并后的整份状态。
 */
export function applyState(
  state: StudyState,
  storage: StateStorage | undefined = defaultStorage(),
  now: number = Date.now(),
): StudyState {
  if (!storage) return state
  const store = storage
  const reviews = mergeReviews(readReviews(store), state.reviews)
  writeReviews(store, reviews)
  if (state.progress) {
    const local = readProgress(store)
    if (!local || state.progress.at > local.at) writeProgress(store, state.progress)
  }
  mergeMistakes(state.mistakes, storage)
  return packState(storage, now)
}

/**
 * 学习路径：把「复习记录」当成「看过哪些屏」，算出每份包看到第几屏、下一屏是哪一屏。
 *
 * 只做纯计算——不碰 localStorage，也不自己加载内容：调用方把包和记录拿进来。
 * 这样同一份逻辑既能在首页/包页用，也能在测试里直接验。
 */
import type { ReviewRecord } from '../course/review'
import type { CoursePack } from './schema'

export type PackPath = {
  pack: string
  title: string
  course: string
  /** 这个包看过几屏。 */
  seen: number
  /** 这个包一共几屏。 */
  total: number
  /** 下一屏；整包都看过时为 null。 */
  next: { id: string; title: string } | null
}

/**
 * 每份包被看过哪些屏。
 *
 * 记录里的 `pack` 是后来才加的字段：老记录没有它，就按点 id 在包里反查。
 * 一个点理论上只属于一个包，反查不会把同一屏算进两个包。
 */
export function seenByPack(
  packs: CoursePack[],
  records: ReviewRecord[],
): Map<string, Set<string>> {
  const seen = new Map<string, Set<string>>()
  for (const pack of packs) seen.set(pack.id, new Set())
  for (const record of records) {
    const hit = record.pack
      ? packs.find((pack) => pack.id === record.pack)
      : packs.find((pack) => pack.points.some((point) => point.id === record.id))
    if (hit) seen.get(hit.id)?.add(record.id)
  }
  return seen
}

/** 每份包一条路径：看到哪、还差几屏、下一屏去哪。顺序跟清单一致，不做「最近学的最前」。 */
export function pathOf(packs: CoursePack[], records: ReviewRecord[]): PackPath[] {
  const seen = seenByPack(packs, records)
  return packs.map((pack) => {
    const visited = seen.get(pack.id) ?? new Set<string>()
    const unseen = pack.points.find((point) => !visited.has(point.id)) ?? null
    return {
      pack: pack.id,
      title: pack.title,
      course: pack.course ?? '',
      seen: pack.points.filter((point) => visited.has(point.id)).length,
      total: pack.points.length,
      next: unseen ? { id: unseen.id, title: unseen.title } : null,
    }
  })
}

/** 全站总进度：所有包的已看屏数加起来，不按包数平均。 */
export function overallOf(paths: PackPath[]): { seen: number; total: number } {
  return paths.reduce(
    (sum, one) => ({ seen: sum.seen + one.seen, total: sum.total + one.total }),
    { seen: 0, total: 0 },
  )
}

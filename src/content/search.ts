import type { CoursePack, PackPoint } from './schema.ts'

/** 一个包在搜索索引里的样子：只留搜得到的字段。 */
export interface IndexedPack {
  packId: string
  packTitle: string
  course: string
  points: PackPoint[]
}

export interface SearchHit {
  packId: string
  packTitle: string
  course: string
  pointId: string
  title: string
  question: string
  origin?: string
}

const norm = (text: string): string => text.trim().toLowerCase()

export function indexPack(pack: CoursePack): IndexedPack {
  return {
    packId: pack.id,
    packTitle: pack.title,
    course: pack.course ?? pack.title,
    points: pack.points,
  }
}

/**
 * 全站搜屏：标题优先，其次题干/出处/包名/课程名。
 * 排序：标题完全一致 > 标题前缀 > 标题包含 > 其他字段包含；同分按标题。
 */
export function searchPoints(index: IndexedPack[], query: string, limit = 40): SearchHit[] {
  const q = norm(query)
  if (q.length === 0) return []
  const scored: Array<{ hit: SearchHit; score: number }> = []
  for (const pack of index) {
    for (const point of pack.points) {
      const title = norm(point.title)
      const others = [point.question, point.origin?.chapter ?? '', pack.packTitle, pack.course].map(norm)
      let score = 0
      if (title === q) score = 100
      else if (title.startsWith(q)) score = 80
      else if (title.includes(q)) score = 60
      else if (others.some((field) => field.includes(q))) score = 40
      if (score === 0) continue
      scored.push({
        hit: {
          packId: pack.packId,
          packTitle: pack.packTitle,
          course: pack.course,
          pointId: point.id,
          title: point.title,
          question: point.question,
          origin: point.origin?.chapter,
        },
        score,
      })
    }
  }
  return scored
    .sort((a, b) => b.score - a.score || a.hit.title.localeCompare(b.hit.title, 'zh'))
    .slice(0, limit)
    .map((row) => row.hit)
}


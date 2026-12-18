/**
 * 课程视图顶部那条通往内容包实验室的入口卡。
 *
 * 「几份教材 · 几个实验点」不写死：进页面时读一次清单自己算。
 * 清单读不到就退回一句不带数字的说明——宁可少一个数字，不编一个数字。
 */
import { useEffect, useState } from 'react'
import { listLocalPacks } from '../content/localPacks'
import { loadManifest, mergePackEntries, totalPoints } from '../content/packs'

type Totals = { packs: number; points: number }

export function PackEntryCard() {
  const [totals, setTotals] = useState<Totals | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    Promise.all([loadManifest(), listLocalPacks().catch(() => [])])
      .then(([entries, local]) => {
        if (alive) {
          const merged = mergePackEntries(entries, local)
          setTotals({ packs: merged.length, points: totalPoints(merged) })
        }
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [])

  const count = totals
    ? `${totals.packs} 份教材 · ${totals.points} 个实验点`
    : failed
      ? '教材里的实验点'
      : '正在数教材和实验点…'

  return (
    <a className="pack-entry" href="#/pack">
      <span className="pack-entry-kicker">内容包实验室 · 另开的课</span>
      <strong className="pack-entry-count">{count}</strong>
      <span className="pack-entry-lede">
        每个点一屏：拖标记线、并排对照、自动扫参、点比特、矩阵探针，拖到该失效的地方会当场判错。
      </span>
      <span className="pack-entry-go">进去看看 →</span>
    </a>
  )
}

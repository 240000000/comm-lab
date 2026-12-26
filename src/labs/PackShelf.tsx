/**
 * 首页的「换一门课」：八本教材排成一行，点哪本进哪本的内容包实验室；点数各不相同。
 *
 * 为什么放在首页而不是课程视图：评委打开在线地址先看到的是这一屏，
 * 这一屏只说「13 章通信原理」的话，作品看起来就只解决作者自己的一个问题。
 *
 * 数字一律现算，不写死：读不到清单就只说「暂时没读出来」，不编点数。
 */
import { useEffect, useState } from 'react'
import { listLocalPacks } from '../content/localPacks'
import { loadManifest, mergePackEntries, packRows, type PackRow } from '../content/packs'

export function PackShelf() {
  const [rows, setRows] = useState<PackRow[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    Promise.all([loadManifest(), listLocalPacks().catch(() => [])])
      .then(([entries, local]) => {
        if (alive) setRows(packRows(mergePackEntries(entries, local)))
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [])

  const total = rows ? rows.reduce((sum, row) => sum + row.points, 0) : 0
  const note = rows
    ? `${rows.length} 本教材 · ${total} 个知识点`
    : failed
      ? '内容包暂时没读出来'
      : '正在数教材与知识点…'

  return (
    <section className="pack-shelf" aria-label="换一门课">
      <div className="pack-shelf-head">
        <h2>换一门课</h2>
        <span className="pack-shelf-note">{note}</span>
        <a className="pack-shelf-more" href="#/pack">
          全部内容包 →
        </a>
        <a className="pack-shelf-more pack-shelf-path" href="#/path">
          学习路径 →
        </a>
        <a className="pack-shelf-more pack-shelf-path" href="#/counterexamples">
          反例索引 →
        </a>
      </div>
      {rows ? (
        <ul className="pack-chips">
          {rows.map((row) => (
            <li key={row.id} className={row.id === 'comm' ? 'pack-slot is-main' : 'pack-slot'}>
              <a className="pack-chip" href={row.href}>
                <span className="pack-chip-course">{row.course}</span>
                <span className="pack-chip-book">{row.textbook}</span>
                <span className="pack-chip-points">{row.points} 个点</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

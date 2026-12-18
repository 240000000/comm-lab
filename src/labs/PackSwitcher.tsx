import { useEffect, useRef, useState } from 'react'
import { listLocalPacks } from '../content/localPacks'
import { loadManifest, mergePackEntries, packRows, type PackRow } from '../content/packs'

function enterCourse(row: PackRow): void {
  window.location.hash = row.id === 'comm' ? '#/course' : `#/pack?id=${encodeURIComponent(row.id)}`
}

export function PackSwitcher() {
  const [rows, setRows] = useState<PackRow[] | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let alive = true
    Promise.all([loadManifest(), listLocalPacks().catch(() => [])])
      .then(([entries, local]) => {
        if (alive) setRows(packRows(mergePackEntries(entries, local)))
      })
      .catch(() => {
        if (alive) setRows([])
      })
    return () => {
      alive = false
    }
  }, [])

  const scroll = (direction: -1 | 1) => {
    const track = trackRef.current
    if (!track) return
    track.scrollBy({ left: direction * Math.max(220, track.clientWidth * 0.8), behavior: 'smooth' })
  }

  return (
    <section className="pack-switcher" aria-label="换一门课">
      <div className="pack-switcher-head">
        <b>换一门课</b>
        <span>{rows ? `${rows.length} 本教材 · 主课程之外还有 ${Math.max(0, rows.length - 1)} 门课` : '正在读教材清单…'}</span>
      </div>
      <div className="pack-switcher-body">
        <button type="button" className="pack-switcher-arrow" aria-label="前一组课程" onClick={() => scroll(-1)}>
          ‹
        </button>
        <div className="pack-switcher-track" ref={trackRef}>
          {rows?.map((row) => (
            <button
              key={row.id}
              type="button"
              className={`pack-switcher-card${row.id === 'comm' ? ' is-active' : ''}`}
              onClick={() => enterCourse(row)}
            >
              <span className="pack-switcher-course">{row.course}</span>
              <span className="pack-switcher-book">{row.textbook}</span>
              <span className="pack-switcher-points">{row.points} 个点 · 进入 →</span>
            </button>
          ))}
        </div>
        <button type="button" className="pack-switcher-arrow" aria-label="后一组课程" onClick={() => scroll(1)}>
          ›
        </button>
      </div>
    </section>
  )
}

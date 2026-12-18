/**
 * 一学期怎么用：把 16 周排课表搬进站内，每格都能直接跳到对应屏。
 * 进度不算新账：复用「复习记录」——练过一屏才算走过一屏。
 */
import { useEffect, useState } from 'react'
import { loadAllPacks } from '../content/packs'
import { seenByPack } from '../content/path'
import { SEMESTER_MILESTONES, SEMESTER_WEEKS, screensOf, weekLabel } from '../content/semester'
import { readReviews } from '../course/review'
import type { CoursePack } from '../content/schema'

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; packs: CoursePack[]; failed: number }
  | { kind: 'failed' }

export function CalendarPage() {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let alive = true
    loadAllPacks()
      .then(({ packs, failed }) => {
        if (!alive) return
        setState(packs.length === 0 ? { kind: 'failed' } : { kind: 'ready', packs, failed: failed.length })
      })
      .catch(() => {
        if (alive) setState({ kind: 'failed' })
      })
    return () => {
      alive = false
    }
  }, [reload])

  if (state.kind === 'loading') {
    return (
      <main className="lab course calendar-page">
        <p className="lede">正在读排课表…</p>
      </main>
    )
  }
  if (state.kind === 'failed') {
    return (
      <main className="lab course calendar-page">
        <p className="lede">排课表暂时没读出来。内容包还能直接打开。</p>
        <button type="button" className="course-btn" onClick={() => setReload((n) => n + 1)}>
          重试
        </button>
      </main>
    )
  }

  const { packs } = state
  const seen = seenByPack(packs, readReviews(window.localStorage))
  const packTitle = (packId: string) => packs.find((pack) => pack.id === packId)?.title ?? packId
  const pointTitle = (pack: string, id: string) => {
    const hit = packs.find((one) => one.id === pack)?.points.find((point) => point.id === id)
    return hit?.title ?? id
  }
  const allScreens = screensOf(SEMESTER_WEEKS)

  return (
    <main className="lab course calendar-page">
      <h1>一学期怎么用</h1>
      <p className="lede">
        通信原理按 48 学时、16 周排。这张表示可以直接抄进教学进度：哪一周讲什么、配哪一屏、学生课后交什么。
        每屏都建议「讲 15 分钟、学生拉 10 分钟滑块、对读数 10 分钟、收尾 10 分钟」。
      </p>
      {state.failed > 0 ? (
        <p className="load-warning">
          有 {state.failed} 个课包暂时没读出来，表里可能少几屏。
          <button type="button" className="course-btn ghost" onClick={() => setReload((n) => n + 1)}>
            重试
          </button>
        </p>
      ) : null}

      <ol className="semester-list">
        {SEMESTER_WEEKS.map((week) => (
          <li key={`${week.from}-${week.to}`} className="semester-week">
            <span className="week-label">{weekLabel(week)}</span>
            <span className="week-topic">
              {week.topic}
              <details className="week-ask">
                <summary>课上先问</summary>
                <p>{week.ask}</p>
              </details>
            </span>
            <span className="week-screens">
              {week.screens.length === 0 ? (
                <em>全站复盘</em>
              ) : (
                week.screens.map((screen) => {
                  const done = seen.get(screen.pack)?.has(screen.id) ?? false
                  return (
                    <a
                      key={`${screen.pack}/${screen.id}`}
                      className={done ? 'week-screen is-seen' : 'week-screen'}
                      href={`#/pack?id=${encodeURIComponent(screen.pack)}&point=${encodeURIComponent(screen.id)}`}
                      title={`${packTitle(screen.pack)} · ${pointTitle(screen.pack, screen.id)}`}
                    >
                      {pointTitle(screen.pack, screen.id)}
                      {done ? <span className="week-seen"> 已练</span> : null}
                    </a>
                  )
                })
              )}
            </span>
            <span className="week-homework">{week.homework}</span>
          </li>
        ))}
      </ol>

      <h2>三条里程碑</h2>
      <ul className="semester-milestones">
        {SEMESTER_MILESTONES.map((milestone) => (
          <li key={milestone.week}>
            <strong>第 {milestone.week} 周</strong>：{milestone.text}
          </li>
        ))}
      </ul>

      <p className="semester-note">
        这 {allScreens.length} 屏是本学期的主线；学期之外还有数字信号处理、电路与数字图像处理三门，换课不用重新学操作。
      </p>
    </main>
  )
}

/**
 * 学习路径页：把「看过哪些屏」摊开成一张进度表，每份包给一个「接着学」入口。
 *
 * 不写死任何点数：包从 index.json 读，进度从本机复习记录读；
 * 没有任何记录时，每份包的下一屏都是第一屏。
 */
import { useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { loadAllPacks } from '../content/packs'
import { overallOf, pathOf } from '../content/path'
import { counterSummary } from '../content/counterexamples'
import { readReviews } from '../course/review'
import { forgetMistakes, readMistakes } from '../answer/mistakeBook'
import { applyState, packState, parseState, stateText } from '../answer/stateFile'
import type { CoursePack } from '../content/schema'

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; packs: CoursePack[]; failed: number }
  | { kind: 'failed' }

export function PathPage() {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [mistakes, setMistakes] = useState(() => readMistakes())
  const [stateNote, setStateNote] = useState('')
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
      <main className="lab course path-page">
        <p className="lede">正在读进度…</p>
      </main>
    )
  }
  if (state.kind === 'failed') {
    return (
      <main className="lab course path-page">
        <p className="lede">进度暂时没读出来。内容包还能直接打开。</p>
        <button type="button" className="course-btn" onClick={() => setReload((n) => n + 1)}>
          重试
        </button>
      </main>
    )
  }

  const paths = pathOf(state.packs, readReviews(window.localStorage))
  const overall = overallOf(paths)
  const percent = overall.total > 0 ? Math.round((overall.seen / overall.total) * 100) : 0
  const counterByPack = new Map(counterSummary(state.packs).map((one) => [one.pack, one]))
  const latest = mistakes.length > 0 ? mistakes[mistakes.length - 1] : null

  const onExport = () => {
    const text = stateText(packState())
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `commlab-state-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setStateNote('已导出：复习记录、上次看到哪一屏、错题本都在这个文件里。')
  }

  const onImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const parsed = parseState(await file.text())
    if (!parsed) {
      setStateNote('这个文件读不出来：需要本页「导出学习状态」生成的 JSON。')
      return
    }
    const merged = applyState(parsed)
    setMistakes(merged.mistakes)
    setStateNote(`已导入：复习记录 ${merged.reviews.length} 条、错题 ${merged.mistakes.length} 条。`)
  }

  return (
    <main className="lab course path-page">
      <p className="lede">
        <a href="#/">← 首页</a> · 学习路径 · <a href="#/report">学习报告 →</a>
      </p>
      <h1>从上次停下的那一屏继续</h1>
      <p className="lede">
        本机已看 {overall.seen} / {overall.total} 屏（{percent}%）。进度只存在这台机器的
        浏览器里，不上传、不需要账号；复习记录和错题本能导出成一个 JSON 文件，换机器时导入就能接着走。
      </p>
      {state.failed > 0 ? (
        <p className="load-warning">
          有 {state.failed} 个课包暂时没读出来，路径可能少几屏。
          <button type="button" className="course-btn ghost" onClick={() => setReload((n) => n + 1)}>
            重试
          </button>
        </p>
      ) : null}
      <div className="path-overall" aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </div>
      <div className="path-state">
        <button type="button" onClick={onExport}>
          导出学习状态
        </button>
        <label className="path-state-import">
          导入学习状态
          <input type="file" accept="application/json,.json" onChange={onImport} />
        </label>
        {stateNote ? <span className="path-state-note">{stateNote}</span> : null}
      </div>
      {latest ? (
        <p className="path-resume">
          先回这一屏：你踩过「{latest.wrong}」——<a href="#/solve">回答题卡重做这一题</a>。
        </p>
      ) : null}
      {mistakes.length > 0 ? (
        <div className="path-mistakes">
          <p className="path-mistakes-head">
            错题本 {mistakes.length} 条
            <button
              type="button"
              onClick={() => {
                forgetMistakes()
                setMistakes([])
              }}
            >
              清空
            </button>
          </p>
          <ul>
            {mistakes
              .slice(-3)
              .reverse()
              .map((one) => (
                <li key={`${one.problemId}:${one.wrong}`}>{one.wrong}</li>
              ))}
          </ul>
          <p className="path-mistakes-note">
            只存在这台机器的浏览器里；在答题卡「常见错法」里点「我踩过这条」就会记下。
          </p>
        </div>
      ) : null}
      <ul className="path-list">
        {paths.map((one) => {
          const done = one.total > 0 && one.seen >= one.total
          const share = one.total > 0 ? Math.round((one.seen / one.total) * 100) : 0
          const counter = counterByPack.get(one.pack)
          const href = one.next
            ? `#/pack?id=${encodeURIComponent(one.pack)}&point=${encodeURIComponent(one.next.id)}`
            : `#/pack?id=${encodeURIComponent(one.pack)}`
          return (
            <li key={one.pack} className="path-row">
              <div className="path-row-head">
                <span className="path-course">{one.course}</span>
                <a className="path-title" href={`#/pack?id=${encodeURIComponent(one.pack)}`}>
                  {one.title}
                </a>
                <span className="path-count">
                  {one.seen} / {one.total} 屏
                </span>
              </div>
              <div className="path-bar" aria-hidden="true">
                <span style={{ width: `${share}%` }} />
              </div>
              {counter ? (
                <p className="path-counter">
                  反例体检：{counter.red} 屏读数会红
                  {counter.curveOnly > 0 ? ` · ${counter.curveOnly} 屏只推曲线` : ''}
                  {counter.noReadout > 0 ? ` · ${counter.noReadout} 屏没有读数` : ''}
                </p>
              ) : null}
              {done ? (
                <p className="path-next">整包看完了，可以换一门课，或回到任务模式做一组混合题。</p>
              ) : (
                <p className="path-next">
                  下一屏：
                  <a className="path-link" href={href}>
                    {one.next?.title ?? '第一屏'}
                  </a>
                  <a className="path-link path-resume" href={href}>
                    接着学 →
                  </a>
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </main>
  )
}

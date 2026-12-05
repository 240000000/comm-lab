/**
 * 内容包页面：把所有课程都当成「一份 JSON + 一套通用引擎」来跑。
 *
 * 页面上没有一行课内公式——滑块来自 `params`，曲线来自 `figure`，
 * 读数来自 `readouts`，红不红来自 `fail.when`。所以加一门课只是往
 * `public/content/` 里多放一个目录，再在清单里登记一行。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CourseSeries } from '../core/course'
import { CourseChart } from './CourseChart'
import {
  defaultsOf,
  failPresetOf,
  paramsOf,
  viewOfPoint,
} from '../content/engine'
import { groupPacks, loadManifest, loadPack, matchPoints } from '../content/packs'
import type { CoursePack, PackManifestEntry, PackPoint } from '../content/schema'
import { packHash, parsePackQuery } from '../router'

type Status =
  | { kind: 'loading' }
  | { kind: 'ready'; pack: CoursePack; entries: PackManifestEntry[] }
  | { kind: 'failed'; message: string }

type Tuning = { point: string; params: Record<string, number> }

const SERIES_COLORS = ['#2563eb', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0891b2']

function seriesOfView(view: ReturnType<typeof viewOfPoint>): CourseSeries[] {
  return view.series
}

export function PackPage() {
  const query = parsePackQuery(window.location.hash)
  const [status, setStatus] = useState<Status>({ kind: 'loading' })
  const [pointId, setPointId] = useState(query.point)
  const [tuning, setTuning] = useState<Tuning | null>(null)
  const stageRef = useRef<HTMLElement | null>(null)
  // 地址栏参数只并进默认值一次；之后再拖动不再覆盖用户当前这屏。
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const entries = await loadManifest()
        const entry =
          entries.find((one) => one.id === query.id) ?? entries[0]
        if (!entry) throw new Error('内容包清单是空的：public/content/index.json 里没有登记任何包')
        const pack = await loadPack(entry)
        if (!alive) return
        setStatus({ kind: 'ready', pack, entries })
      } catch (error) {
        if (!alive) return
        setStatus({ kind: 'failed', message: error instanceof Error ? error.message : String(error) })
      }
    })()
    return () => {
      alive = false
    }
  }, [query.id])

  // 窄屏上书目和知识点列表会把实验台挤到屏幕外，先折起来。
  const [treeOpen, setTreeOpen] = useState(false)

  // 一本课一百多个点时，靠肉眼在左栏翻太费劲：就地按标题 / 编号筛。
  const [filter, setFilter] = useState('')

  // 换包、换知识点之后浏览器不会自己动滚动位置：长包（148 个点）会停在半截。
  // 折起来的书单会先把版面上移，所以等一帧再滚，否则会滚过题目。
  const backToStage = () => {
    setTreeOpen(false)
    requestAnimationFrame(() => {
      stageRef.current?.scrollIntoView({ block: 'start' })
    })
  }

  const point: PackPoint | null = useMemo(() => {
    if (status.kind !== 'ready') return null
    const found = status.pack.points.find((one) => one.id === pointId)
    return found ?? status.pack.points[0] ?? null
  }, [status, pointId])

  // 地址里带的参数（分享链接 / 刷新）只当首屏默认值：不必 setState 去「灌」，
  // 渲染期合并一次即可；用户一拖滑块，tuning 就接管，这几行不再起作用。
  const seeded = point ? { ...defaultsOf(point), ...query.params } : {}
  const params = point
    ? (tuning && tuning.point === point.id ? tuning.params : seeded)
    : {}
  const view = point ? viewOfPoint(point, params) : null
  const splitCols = new Set(view?.matrix?.blocks?.cols ?? [])
  const splitRows = new Set(view?.matrix?.blocks?.rows ?? [])

  if (status.kind === 'loading') {
    return (
      <main className="lab course">
        <p className="lede">正在读内容包…</p>
      </main>
    )
  }

  if (status.kind === 'failed') {
    return (
      <main className="lab course">
        <a className="back" href="#/">
          ← 返回首页
        </a>
        <header className="lab-head">
          <p className="eyebrow">内容包读不出来</p>
          <h1>这份 JSON 没通过自检</h1>
          <p className="lede">{status.message}</p>
        </header>
      </main>
    )
  }

  const pack = status.pack
  const shown = point
  const groups = groupPacks(status.entries)
  const failed = view?.failed ?? false

  // 地址栏只写跟默认值不一样的参数：分享出去的链接短，刷新也能复原。
  const changedParams = (target: PackPoint, values: Record<string, number>) => {
    const defaults = defaultsOf(target)
    const out: Record<string, number> = {}
    for (const [key, value] of Object.entries(values)) {
      if (value !== defaults[key]) out[key] = value
    }
    return out
  }
  const syncAddress = (nextPoint: string, values: Record<string, number>) => {
    const target = pack.points.find((one) => one.id === nextPoint)
    window.history.replaceState(null, '', packHash(pack.id, nextPoint, target ? changedParams(target, values) : {}))
  }
  // 换点走同一条路：改地址、换选中、把视线带回题目。搜索框回车与点链接共用。
  const openPoint = (id: string) => {
    setPointId(id)
    syncAddress(id, {})
    backToStage()
  }
  // 复制当前这屏的链接（含滑块参数）；剪贴板不可用（http 或旧浏览器）时退回提示框。
  const copyLink = async () => {
    const url = window.location.href
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('复制这个链接', url)
    }
  }
  const matched = matchPoints(pack.points, filter)

  return (
    <main className="lab course">
      <a className="back" href="#/">
        ← 返回首页
      </a>
      <header className="lab-head">
        <p className="eyebrow">
          {pack.major ? `${pack.major} · ` : ''}
          {pack.course}
          {pack.textbook ? ` · ${pack.textbook}` : ''}
        </p>
        <h1>{pack.title}</h1>
        <p className="lede">
          {pack.points.length} 个知识点，全部写在 JSON 里
          {pack.subtitle ? ` · ${pack.subtitle}` : ''}
        </p>
      </header>

      <nav className="pack-strip" aria-label="换一份教材">
        {status.entries.map((one) => (
          <a
            key={one.id}
            className={'pack-pill' + (one.id === pack.id ? ' active' : '')}
            href={'#/pack?id=' + one.id}
            onClick={(event) => {
              event.preventDefault()
              backToStage()
              window.location.hash = '#/pack?id=' + one.id
            }}
          >
            <span className="pack-pill-course">{one.course}</span>
            <span className="pack-pill-book">{one.textbook ?? one.title}</span>
            <span className="pack-pill-count">{one.points}</span>
          </a>
        ))}
      </nav>

      <button
        type="button"
        className="course-tree-toggle"
        aria-expanded={treeOpen}
        onClick={() => setTreeOpen((one) => !one)}
      >
        {treeOpen ? '收起书目与知识点' : `换教材 / 换知识点（${pack.points.length} 个点）`}
      </button>
      <div className={'course-tree-wrap' + (treeOpen ? ' open' : '')}>
      <nav className="course-tree" aria-label="课程与知识点">
        {groups.map((group) => (
          <div key={group.major}>
            <p className="course-major">{group.major}</p>
            {group.courses.map((course) => (
              <div key={`${group.major}-${course.course}`}>
                <p className="course-title">{course.course}</p>
                {course.packs.map((one) => (
                  <a
                    key={one.id}
                    className={`course-pack${one.id === pack.id ? ' active' : ''}`}
                    href={`#/pack?id=${one.id}`}
                    onClick={(event) => {
                      event.preventDefault()
                      window.location.hash = `#/pack?id=${one.id}`
                    }}
                  >
                    {one.title}
                    {one.textbook ? <span className="course-textbook">{one.textbook}</span> : null}
                  </a>
                ))}
              </div>
            ))}
          </div>
        ))}
        <div className="course-filter">
          <input
            className="course-filter-input"
            type="search"
            value={filter}
            aria-label="在这一本的知识点里搜"
            placeholder={`在 ${pack.points.length} 个知识点里搜`}
            onChange={(event) => setFilter(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              const first = matched[0]
              if (!first) return
              event.preventDefault()
              openPoint(first.id)
            }}
          />
          <p className="course-filter-count">
            {filter.trim() ? `${matched.length} / ${pack.points.length}` : `${pack.points.length} 个知识点`}
          </p>
        </div>
        {matched.length === 0 ? (
          <p className="course-note">标题里没有「{filter.trim()}」。换个词，或者清空搜索看全部 {pack.points.length} 个。</p>
        ) : null}
        <p className="course-title">{pack.course} · 这一本里的知识点</p>
        {matched.map((item) => (
          <a
            key={item.id}
            className={`course-item${item.id === shown?.id ? ' active' : ''}`}
            href={`#/pack?id=${pack.id}&kp=${item.id}`}
            onClick={(event) => {
              event.preventDefault()
              openPoint(item.id)
            }}
          >
            <span className="course-no">{item.no}</span>
            <span className="course-title">{item.title}</span>
          </a>
        ))}
      </nav>
      </div>

      {shown && view ? (
        <section className="course-main pane-enter" ref={stageRef}>
          <p className="course-question">{shown.question}</p>

          <div className="course-presets">
            <button
              type="button"
              className={`course-preset${!failed ? ' is-active' : ''}`}
              onClick={() => {
                const next = defaultsOf(shown)
                setTuning({ point: shown.id, params: next })
                syncAddress(shown.id, next)
              }}
            >
              回到默认
            </button>
            <button
              type="button"
              className={`course-preset${failed ? ' is-active' : ''}`}
              onClick={() => {
                const next = failPresetOf(shown)
                setTuning({ point: shown.id, params: next })
                syncAddress(shown.id, next)
              }}
            >
              让它失效
            </button>
            <button type="button" className="course-preset" onClick={() => void copyLink()}>
              {copied ? '已复制' : '复制本屏链接'}
            </button>
          </div>

          <div className="course-params">
            {paramsOf(shown).map((param) => (
              <label className="control" key={param.key}>
                <span className="control-label">
                  {param.label}
                  <b>
                    {params[param.key] ?? param.default}
                    {param.unit ? ` ${param.unit}` : ''}
                  </b>
                </span>
                <input
                  type="range"
                  min={param.min}
                  max={param.max}
                  step={param.step}
                  value={params[param.key] ?? param.default}
                  onChange={(event) => {
                    const value = Number(event.target.value)
                    const next = {
                      ...(tuning && tuning.point === shown.id ? tuning.params : defaultsOf(shown)),
                      [param.key]: value,
                    }
                    setTuning({ point: shown.id, params: next })
                    syncAddress(shown.id, next)
                  }}
                />
              </label>
            ))}
          </div>

          <div
            className={
              view.matrix && seriesOfView(view).length > 0 ? 'course-chart course-figure-stack' : 'course-chart'
            }
          >
            {seriesOfView(view).length > 0 ? (
              <CourseChart
                series={seriesOfView(view)}
                xLabel={shown.figure.xLabel}
                yLabel={shown.figure.yLabel}
                logX={shown.figure.logX}
                logY={shown.figure.logY}
                bars={shown.figure.bars}
                xTicks={shown.figure.xTicks}
                labels={view.labels}
                series2={view.series2}
        yLabel2={view.yLabel2}
        markerX={view.markerX}
                label={`${shown.title}：${shown.figure.yLabel} 随 ${shown.figure.xLabel} 变化${
                  seriesOfView(view).length > 0
                    ? `，曲线为 ${seriesOfView(view).map((one) => one.name).join('、')}`
                    : ''
                }${failed ? '；当前处于「让它失效」档，读数已标红' : ''}`}
              />
            ) : null}
            {view.matrix ? (
              <table className="course-matrix" aria-label={`${shown.title} 的表格`}>
                <thead>
                  <tr>
                    <th scope="col">{view.matrix.yLabel ?? ''}</th>
                    {view.matrix.xLabels.map((label, col) => (
                      <th scope="col" key={label} className={splitCols.has(col) ? 'split-l' : undefined}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.matrix.yLabels.map((rowLabel, row) => (
                    <tr key={rowLabel}>
                      <th scope="row" className={splitRows.has(row) ? 'split-t' : undefined}>
                        {rowLabel}
                      </th>
                      {view.matrix!.xLabels.map((colLabel, col) => {
                        const value = view.matrix!.cells[row * view.matrix!.xLabels.length + col]
                        return (
                          <td
                            key={colLabel}
                            className={
                              [splitCols.has(col) ? 'split-l' : '', splitRows.has(row) ? 'split-t' : '']
                                .filter(Boolean)
                                .join(' ') || undefined
                            }
                          >
                            {Number.isFinite(value) ? value.toFixed(view.matrix!.digits ?? 0) : '—'}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>

          <div className="readouts course-readouts">
            {view.readouts.map((readout, index) => (
              <div
                key={`${readout.label}-${index}`}
                className={`readout${readout.warn ? ' warn' : ''}${readout.answer ? ' answer' : ''}`}
                style={{ borderLeftColor: SERIES_COLORS[index % SERIES_COLORS.length] }}
              >
                <div className="readout-head">{readout.label}</div>
                <p className="readout-value">{readout.value}</p>
                {readout.hint ? <p className="readout-note">{readout.hint}</p> : null}
              </div>
            ))}
          </div>

          <section className={`course-conclusion${view.failed ? ' failed' : ''}`}>
            <p>{view.conclusion}</p>
            {view.failed && shown.fail ? <p className="course-evidence">{shown.fail.note}</p> : null}
          </section>

          <div className="course-actions">
            <a className="course-btn" href="#/course">
              换一门课看老内容
            </a>
            <a className="course-btn ghost" href="#/">
              回首页
            </a>
          </div>
        </section>
      ) : null}
    </main>
  )
}

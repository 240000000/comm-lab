/**
 * 学习报告页（`#/report`）：把本机的复习记录、错题本与学习路径拼成一张可复盘的报告。
 *
 * 借鉴 OpenMAIC 的「测完有报告、报告指下一步」，但数据只在浏览器本地读：
 * 进度来自 `commlab.reviews.v1`，错题来自 `commlab.mistakes.v1`，不传任何服务。
 * 报告可下载成 Markdown / CSV，或复制全文贴进笔记。
 */
import { useEffect, useMemo, useState } from 'react'
import { loadAllPacks } from '../content/packs'
import { readReviews } from '../course/review'
import { readMistakes } from '../answer/mistakeBook'
import { QUIZ_KEY, parseQuizLog } from '../course/quizLog'
import { buildStudyReport, formatReportTime, reportCsv, reportMarkdown } from '../course/studyReport'
import { REPORT_POSTER_WIDTH, reportPosterHeight, reportPosterSvg } from '../course/reportPoster'
import type { CoursePack } from '../content/schema'

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; packs: CoursePack[]; failed: number }
  | { kind: 'failed' }

function download(name: string, text: string, type: string) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

const DAY_LABELS = ['6 天前', '5 天前', '4 天前', '3 天前', '2 天前', '昨天', '今天']

export function ReportPage() {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [now, setNow] = useState(() => Date.now())
  const [note, setNote] = useState('')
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

  const report = useMemo(() => {
    if (state.kind !== 'ready') return null
    let quizLog: ReturnType<typeof parseQuizLog> = []
    try {
      quizLog = parseQuizLog(window.localStorage.getItem(QUIZ_KEY))
    } catch {
      quizLog = []
    }
    return buildStudyReport({
      packs: state.packs,
      records: readReviews(window.localStorage),
      mistakes: readMistakes(),
      quizLog,
      now,
    })
  }, [state, now])

  if (state.kind === 'loading') {
    return (
      <main className="lab course report-page">
        <p className="lede">正在汇总学习记录…</p>
      </main>
    )
  }

  if (state.kind === 'failed' || !report) {
    return (
      <main className="lab course report-page">
        <p className="lede">学习报告暂时生成不了：内容包清单没读出来。</p>
        <button type="button" className="course-btn" onClick={() => setReload((n) => n + 1)}>
          重试
        </button>
      </main>
    )
  }

  const markdown = reportMarkdown(report)
  const csv = reportCsv(report)
  const maxActivity = Math.max(1, ...report.activity)
  const dayStamp = new Date(report.at).toISOString().slice(0, 10)

  const downloadPosterSvg = () => {
    download(`comm-lab-学习报告-${dayStamp}.svg`, reportPosterSvg(report), 'image/svg+xml;charset=utf-8')
    setNote('已下载 SVG 版学习报告图卡。')
  }

  const downloadPosterPng = () => {
    const svg = reportPosterSvg(report)
    const width = REPORT_POSTER_WIDTH
    const height = reportPosterHeight(report)
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      try {
        const scale = 2
        const canvas = document.createElement('canvas')
        canvas.width = width * scale
        canvas.height = height * scale
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('no canvas')
        ctx.scale(scale, scale)
        ctx.drawImage(img, 0, 0)
        canvas.toBlob((out) => {
          URL.revokeObjectURL(url)
          if (!out) {
            setNote('浏览器没给出 PNG 数据；可改用「下载 SVG 图卡」。')
            return
          }
          const link = document.createElement('a')
          link.href = URL.createObjectURL(out)
          link.download = `comm-lab-学习报告-${dayStamp}.png`
          link.click()
          URL.revokeObjectURL(link.href)
          setNote('已下载 PNG 版学习报告图卡（2 倍分辨率）。')
        }, 'image/png')
      } catch {
        URL.revokeObjectURL(url)
        setNote('这个浏览器不支持把 SVG 转成 PNG；请用「下载 SVG 图卡」。')
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      setNote('图卡渲染失败；请用「下载 SVG 图卡」。')
    }
    img.src = url
  }

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown)
      setNote('已把报告全文复制到剪贴板，可以直接贴进笔记。')
    } catch {
      setNote('这个浏览器没给剪贴板权限；先点「下载 Markdown」也一样能拿走全文。')
    }
  }

  return (
    <main className="lab course report-page">
      <p className="lede">
        <a href="#/">← 首页</a> · 学习报告
      </p>
      <h1>学习报告</h1>
      <p className="lede report-lede">
        读的是这台机器里的复习记录、错题本与学习路径，生成于 {formatReportTime(report.at)}；不上传、不需要账号。
      </p>
      {state.kind === 'ready' && state.failed > 0 ? (
        <p className="load-warning">
          有 {state.failed} 个课包暂时没读出来，报告里的进度可能少几屏。
          <button type="button" className="course-btn ghost" onClick={() => setReload((n) => n + 1)}>
            重试
          </button>
        </p>
      ) : null}
      <div className="report-actions">
        <button
          type="button"
          onClick={() => {
            const day = new Date(report.at).toISOString().slice(0, 10)
            download(`comm-lab-学习报告-${day}.md`, markdown, 'text/markdown;charset=utf-8')
            setNote('已下载 Markdown 版学习报告。')
          }}
        >
          下载 Markdown
        </button>
        <button
          type="button"
          onClick={() => {
            const day = new Date(report.at).toISOString().slice(0, 10)
            download(`comm-lab-学习报告-${day}.csv`, `\ufeff${csv}`, 'text/csv;charset=utf-8')
            setNote('已下载 CSV 版学习报告（带 UTF-8 BOM，Excel 直接认中文）。')
          }}
        >
          下载 CSV
        </button>
        <button type="button" onClick={downloadPosterPng}>
          下载 PNG 图卡
        </button>
        <button type="button" onClick={downloadPosterSvg}>
          下载 SVG 图卡
        </button>
        <button type="button" onClick={() => void onCopy()}>
          复制全文
        </button>
        <button
          type="button"
          onClick={() => {
            setNow(Date.now())
            setNote('已按当前时间重新汇总。')
          }}
        >
          刷新数据
        </button>
      </div>
      {note ? (
        <p className="report-note" role="status">
          {note}
        </p>
      ) : null}

      {report.overall.seen === 0 && report.mistakes.total === 0 ? (
        <p className="report-empty">
          还没有学习记录：先去<a href="#/path">学习路径</a>挑一份课包，或在<a href="#/pack?id=comm">通信原理</a>
          里拖一屏、押一次，再回这里就能看到报告。
        </p>
      ) : null}

      <section className="report-cards" aria-label="总览">
        <article className="report-card">
          <span className="report-card-label">全站进度</span>
          <strong className="report-card-value">
            {report.overall.seen} / {report.overall.total}
          </strong>
          <span className="report-card-note">已看 {report.overall.percent}% 的屏</span>
        </article>
        <article className="report-card">
          <span className="report-card-label">掌握度</span>
          <strong className="report-card-value">
            已稳 {report.mastery.mastered} · 在学 {report.mastery.learning}
          </strong>
          <span className="report-card-note">到点该复习 {report.mastery.due} 屏</span>
        </article>
        <article className="report-card">
          <span className="report-card-label">近 7 天押题</span>
          <strong className="report-card-value">{report.activityTotal} 次</strong>
          <span className="report-card-note">复习队列里按过的次数</span>
        </article>
        <article className="report-card">
          <span className="report-card-label">错题本</span>
          <strong className="report-card-value">{report.mistakes.total} 条</strong>
          <span className="report-card-note">踩过的错法都记在本机</span>
        </article>
        <article className="report-card">
          <span className="report-card-label">随堂挑战</span>
          <strong className="report-card-value">
            {report.quiz.rounds > 0 ? `${report.quiz.percent}%` : '还没做'}
          </strong>
          <span className="report-card-note">
            {report.quiz.rounds > 0
              ? `${report.quiz.rounds} 轮，答对 ${report.quiz.right} / ${report.quiz.total} 题`
              : '在课包末尾点「开始挑战」'}
          </span>
        </article>
      </section>

      <section className="report-section" aria-label="近 7 天押题">
        <h2>近 7 天押题</h2>
        <ol className="report-days">
          {report.activity.map((count, index) => (
            <li key={index} className="report-day">
              <span className="report-day-count">{count}</span>
              <span className="report-day-bar" aria-hidden="true">
                <span style={{ height: `${Math.round((count / maxActivity) * 100)}%` }} />
              </span>
              <span className="report-day-label">{DAY_LABELS[index] ?? `第 ${index + 1} 天`}</span>
            </li>
          ))}
        </ol>
        <p className="report-section-note">
          从旧到新：{report.activity.join(' / ')}（今天在最右）。没有记录的日子是 0。
        </p>
      </section>

      <section className="report-section" aria-label="下一步">
        <h2>下一步</h2>
        {report.nextSteps.length === 0 ? (
          <p className="report-section-note">暂时没有待办：去任意一份课包看第一屏，或者到学习路径挑一门课。</p>
        ) : (
          <ol className="report-next">
            {report.nextSteps.map((step) => (
              <li key={`${step.kind}:${step.title}`} className="report-next-item">
                <span className={`report-next-tag is-${step.kind}`}>
                  {step.kind === 'review' ? '复习' : step.kind === 'next' ? '接着看' : '错题'}
                </span>
                <div className="report-next-body">
                  <a href={step.href}>{step.title}</a>
                  <p>{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="report-section" aria-label="随堂挑战">
        <h2>随堂挑战</h2>
        {report.quiz.rounds === 0 ? (
          <p className="report-section-note">
            还没做过本册挑战：在任一课包末尾点「开始挑战」，交卷后成绩会自动记到这里。
          </p>
        ) : (
          <>
            <p className="report-section-note">
              共 {report.quiz.rounds} 轮 / {report.quiz.total} 题，答对 {report.quiz.right} 题（{report.quiz.percent}%），
              跳过 {report.quiz.skipped} 题。
            </p>
            <ul className="report-mistakes">
              {report.quiz.recent.map((run) => (
                <li key={`${run.pack}:${run.at}`}>
                  <span className="report-mistake-when">{formatReportTime(run.at)}</span>
                  <span>
                    {state.packs.find((one) => one.id === run.pack)?.title ?? run.pack}：答对 {run.right} /{' '}
                    {run.total} 题{run.skipped > 0 ? `（跳过 ${run.skipped}）` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="report-section-note">
          成绩只记在本题浏览器里（最多 60 轮），每次交卷自动追加；想清零可在
          <a href="#/pack?id=comm">课包页</a>重做挑战覆盖不了历史，需在浏览器存储里删除
          <code>commlab.quiz.v1</code>。
        </p>
      </section>

      <section className="report-section" aria-label="每份课程包">
        <h2>每份课程包</h2>
        <ul className="report-packs">
          {report.packs.map((row) => (
            <li key={row.pack} className="report-pack">
              <div className="report-pack-head">
                <span className="path-course">{row.course}</span>
                <a className="path-title" href={`#/pack?id=${encodeURIComponent(row.pack)}`}>
                  {row.title}
                </a>
                <span className="path-count">
                  {row.seen} / {row.total} 屏
                </span>
              </div>
              <div className="path-bar" aria-hidden="true">
                <span style={{ width: `${row.percent}%` }} />
              </div>
              <p className="report-pack-meta">
                已稳 {row.mastered} · 在学 {row.learning} · 到点 {row.due}
                {row.next ? (
                  <>
                    {' · '}
                    <a
                      href={`#/pack?id=${encodeURIComponent(row.pack)}&point=${encodeURIComponent(row.next.id)}`}
                    >
                      下一屏：{row.next.title}
                    </a>
                  </>
                ) : (
                  ' · 整包看完了'
                )}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="report-section" aria-label="最近错题">
        <h2>最近错题</h2>
        {report.mistakes.recent.length === 0 ? (
          <p className="report-section-note">错题本还是空的；在答题卡「常见错法」里点「我踩过这条」就会记下。</p>
        ) : (
          <ul className="report-mistakes">
            {report.mistakes.recent.map((entry) => (
              <li key={`${entry.problemId}:${entry.wrong}`}>
                <span className="report-mistake-when">{entry.when}</span>
                <span>{entry.wrong}</span>
                <span className="report-mistake-id">{entry.problemId}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="report-section-note">
          报告只汇总本机记录：<a href="#/path">学习路径</a> · <a href="#/review">复习队列</a> ·{' '}
          <a href="#/calendar">学习日历</a> · <a href="#/pack?id=comm">内容包</a>
        </p>
      </section>
    </main>
  )
}

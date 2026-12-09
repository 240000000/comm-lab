import { useEffect, useState } from 'react'
import { REVIEW_SECTIONS, statsOf, type ReviewStats } from '../content/review'
import { loadManifest } from '../content/packs'

/**
 * 评语与回应：把 `docs/评语对照.md` 的三句评语搬进站内，评委不必翻仓库。
 * 每节都按「原句 / 已经能核对 / 还没做到」三段写，否定句只出现在「还没做到」里。
 */
export function ReviewPage() {
  const [stats, setStats] = useState<ReviewStats | null>(null)

  useEffect(() => {
    let alive = true
    loadManifest()
      .then((entries) => alive && setStats(statsOf(entries)))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  return (
    <main className="lab limits">
      <header className="limits-head">
        <div>
          <h1>评语与回应</h1>
          <p className="limits-lede">
            预指导的三句评语，逐句写清对应什么、在哪能看到、哪些还没做到。数字由各页面现算，这一页不抄摘要。
            {stats ? (
              <span className="review-stats">
                现算：{stats.packs} 本教材 · {stats.courses} 门课 · {stats.points} 个实验台
              </span>
            ) : null}
          </p>
        </div>
        <a className="limits-back" href="#/">
          返回首页
        </a>
      </header>

      <ol className="limits-list">
        {REVIEW_SECTIONS.map((section, index) => (
          <li className="limits-item" id={`review-${section.id}`} key={section.id}>
            <h2 className="limits-title">评语{['一', '二', '三'][index] ?? index + 1}</h2>
            <p className="limits-lede">「{section.claim}」</p>
            <div className="limits-cols">
              <section className="limits-col">
                <h3>已经能核对</h3>
                <ul>
                  {section.now.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </section>
              <section className="limits-col limits-col-next">
                <h3>还没做到</h3>
                <ul>
                  {section.next.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </section>
            </div>
          </li>
        ))}
      </ol>

      <p className="limits-foot">
        长版本与逐条落点在仓库的 <code>docs/评语对照.md</code>，接入耗时在 <code>docs/接入计时.md</code>。
        想先看它在动：<a href="tour/product-tour.mp4">半分钟导览</a>（拖坏一个前提、问助教一句、搜一屏，都在这一支里）。
        <a href="#/limits">已知限制</a>
        <a href="#/course">课程视图</a>
        <a href="#/counterexamples">反例索引</a>
      </p>
    </main>
  )
}

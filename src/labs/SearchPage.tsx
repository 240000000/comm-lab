import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'

import { loadAllPacks } from '../content/packs.ts'
import { indexPack, searchPoints, type IndexedPack } from '../content/search.ts'

function queryOf(hash: string): string {
  const query = hash.split('?')[1] ?? ''
  return new URLSearchParams(query).get('q') ?? ''
}

export function SearchPage() {
  const [text, setText] = useState(() => queryOf(window.location.hash))
  const [index, setIndex] = useState<IndexedPack[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [failedCount, setFailedCount] = useState(0)
  const [reload, setReload] = useState(0)

  // R716：搜索页不随 hash 重挂；从术语浮层「搜全站屏幕 →」进来（#/search?q=）或按前进/后退时，
  // 输入框要跟着地址里的 q 走，不能还停在挂载时那一版。
  useEffect(() => {
    const sync = () => setText(queryOf(window.location.hash))
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  useEffect(() => {
    let alive = true
    loadAllPacks()
      .then(({ packs, failed: missing }) => {
        if (!alive) return
        setFailed(packs.length === 0)
        setFailedCount(missing.length)
        setIndex(packs.map(indexPack))
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [reload])

  const hits = useMemo(() => (index ? searchPoints(index, text) : []), [index, text])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const query = text.trim()
    window.location.hash = query ? `#/search?q=${encodeURIComponent(query)}` : '#/search'
  }

  return (
    <main className="lab search-page">
      <header className="search-head">
        <h1>搜一屏</h1>
        <p className="search-lede">
          输入一个词：屏名、题干里的说法、章名都行。搜的是八个课程包的全部实验台，结果直接跳到那一屏。
        </p>
      </header>
      <form className="search-form" role="search" onSubmit={submit}>
        <input
          className="search-input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="比如：眼图、香农、量化、第三章"
          aria-label="搜索全站实验台"
        />
        <button className="search-submit" type="submit">
          搜索
        </button>
      </form>
      {failed && (
        <p className="search-note">
          索引没加载出来。
          <button type="button" className="course-btn ghost" onClick={() => setReload((n) => n + 1)}>
            重试
          </button>
        </p>
      )}
      {failedCount > 0 && index ? (
        <p className="load-warning">
          有 {failedCount} 个课包暂时没读出来，结果可能少几屏。
          <button type="button" className="course-btn ghost" onClick={() => setReload((n) => n + 1)}>
            重试
          </button>
        </p>
      ) : null}
      {!failed && index === null && <p className="search-note">正在载入全站索引…</p>}
      {!failed && index !== null && text.trim() === '' && (
        <p className="search-note">输入一个词开始；不确定搜什么，可以试「眼图」「量化」「第三章」。</p>
      )}
      {!failed && index !== null && text.trim() !== '' && hits.length === 0 && (
        <div className="search-empty">
          <p>没有找到「{text.trim()}」。可以这样走：</p>
          <ol>
            <li>换个说法再搜：章名、符号、英文缩写（「眼图」「QAM」「第三章」都行）。</li>
            <li>
              回 <a href="#/course">课程视图</a> 按章节翻，或去 <a href="#/pack">内容包</a> 换一门课。
            </li>
            <li>
              想加一门课：照 <code>docs/交换格式.md</code> 写一页 JSON，用 <code>npm run content:import</code> 导入；
              不打算装环境，就把这一屏的题面复制给通用助手。
            </li>
          </ol>
        </div>
      )}
      {hits.length > 0 && (
        <>
          <p className="search-count">{hits.length} 屏命中</p>
          <ol className="search-list">
            {hits.map((hit) => (
              <li key={`${hit.packId}/${hit.pointId}`} className="search-item">
                <a
                  className="search-title"
                  href={`#/pack?id=${encodeURIComponent(hit.packId)}&kp=${encodeURIComponent(hit.pointId)}`}
                >
                  {hit.title}
                </a>
                <p className="search-meta">
                  {hit.packTitle}
                  {hit.origin ? ` · ${hit.origin}` : ''}
                </p>
                <p className="search-question">{hit.question}</p>
              </li>
            ))}
          </ol>
        </>
      )}
    </main>
  )
}

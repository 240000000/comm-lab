/**
 * 十三章闯关页：13 章选关 → 每章 6 题混合闯关（数值命中 / 判断 / 配对）→ 连击计分 → 通关结算。
 *
 * 题目、答案、干扰项全部来自 `src/course/arcade.ts` 对内容包的现算；页面只管摆状态与收集点击，
 * 不算一个游戏数值。成绩写进本机 `commlab.game.v1`（与学习报告同一套本地口径，不上传）。
 * 地址形如 `#/arcade`（可带 `?ch=ch08` 直接进一章），hash 变化由宿主重挂本页。
 */
import { useEffect, useMemo, useState } from 'react'
import { loadAllPacks } from '../content/packs.ts'
import {
  GAME_KEY,
  gameChapters,
  gameRound,
  gameSummary,
  judgeAnswer,
  scoreRound,
  serializeGameLog,
  parseGameLog,
  appendGameRun,
  type GameChapter,
  type GameRound,
} from '../course/arcade.ts'

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; chapters: GameChapter[]; log: ReturnType<typeof parseGameLog> }
  | { kind: 'failed'; message: string }

const CH_KEY = 'commlab.game.chapter.v1'

function readChapter(): string | null {
  try {
    const at = window.location.hash.indexOf('?')
    const value = new URLSearchParams(at === -1 ? '' : window.location.hash.slice(at + 1)).get('ch')
    // R716：只认 ch01–ch13（旧正则放行 ch99，会带着不存在的章号进页面）。
    return value && /^ch(0[1-9]|1[0-3])$/.test(value) ? value : null
  } catch {
    return null
  }
}

export function ArcadePage() {
  const initialChapter = useMemo(() => readChapter(), [])
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [active, setActive] = useState<string | null>(initialChapter)
  const [round, setRound] = useState<GameRound | null>(null)
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [results, setResults] = useState<boolean[]>([])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const { packs, failed } = await loadAllPacks()
        if (packs.length === 0) throw new Error('内容包一个都读不出来，闯关题无从现算')
        let log: ReturnType<typeof parseGameLog> = []
        try {
          log = parseGameLog(window.localStorage.getItem(GAME_KEY))
        } catch {
          log = []
        }
        if (alive) setState({ kind: 'ready', chapters: gameChapters(packs), log })
        // R716：`#/arcade?ch=ch08`（灯塔防线结算页「做本章闯关题」就是这条链接）以前只把章号存进
        // active，回合仍停在选关地图；现在读完包若章号有效就直接开局这一章。
        if (alive && initialChapter) {
          const chapters = gameChapters(packs)
          if (chapters.some((one) => one.topicId === initialChapter)) {
            setRound(gameRound(chapters, initialChapter))
            setActive(initialChapter)
            setIndex(0)
            setPicked(null)
            setResults([])
          }
        }
        void failed
      } catch (error) {
        if (alive) setState({ kind: 'failed', message: error instanceof Error ? error.message : String(error) })
      }
    })()
    return () => {
      alive = false
    }
  }, [initialChapter])

  const summary = useMemo(
    () => (state.kind === 'ready' ? gameSummary(state.log) : gameSummary([])),
    [state],
  )

  const enter = (topicId: string) => {
    if (state.kind !== 'ready') return
    const next = gameRound(state.chapters, topicId)
    setRound(next)
    setActive(topicId)
    setIndex(0)
    setPicked(null)
    setResults([])
    try {
      window.localStorage.setItem(CH_KEY, topicId)
    } catch {
      // 存不了不影响这一轮
    }
  }

  const leave = () => {
    setActive(null)
    setRound(null)
    setPicked(null)
    try {
      window.localStorage.removeItem(CH_KEY)
    } catch {
      // 同上
    }
    // R717：回选关地图时把地址栏里的 ?ch= 也去掉；否则刷新又会直接跳回刚才那一章。
    try {
      window.history.replaceState(null, '', '#/arcade')
    } catch {
      // 历史 API 不可用时只丢地址同步，不影响当前画面
    }
  }

  const choose = (choice: number) => {
    if (!round || picked !== null) return
    const question = round.questions[index]
    if (!question) return
    setPicked(choice)
    setResults((list) => [...list, judgeAnswer(question, choice)])
  }

  const next = () => {
    if (!round) return
    if (index < round.questions.length - 1) {
      setIndex((value) => value + 1)
      setPicked(null)
      return
    }
    // 最后一题交卷：把这一轮成绩写进本机，选关地图据此显示通关章与星数。
    if (state.kind === 'ready') {
      const score = scoreRound(results)
      try {
        const nextLog = appendGameRun(state.log, {
          chapter: round.topicId,
          at: Date.now(),
          correct: score.correct,
          total: score.total,
          score: score.score,
          stars: score.stars,
        })
        window.localStorage.setItem(GAME_KEY, serializeGameLog(nextLog))
        setState({ kind: 'ready', chapters: state.chapters, log: nextLog })
      } catch {
        // 存储不可用时不拦结算页
      }
    }
    setIndex((value) => value + 1)
    setPicked(null)
  }

  if (state.kind === 'loading') {
    return (
      <main className="lab course arcade-page">
        <p className="lede" role="status">正在从七本内容包现算闯关题…</p>
      </main>
    )
  }

  if (state.kind === 'failed') {
    return (
      <main className="lab course arcade-page">
        <p className="lede" role="alert">闯关题暂时生成不了：{state.message}。</p>
        <a className="course-btn" href="#/">回首页</a>
      </main>
    )
  }

  if (!round || !active) {
    const totalPoints = state.chapters.reduce((sum, one) => sum + one.pointCount, 0)
    const books = new Set(state.chapters.flatMap((one) => one.bookIds)).size
    const done = summary.chapters.filter((one) => one.cleared).length
    return (
      <main className="lab course arcade-page">
        <header className="arcade-head">
          <p className="eyebrow">十三章闯关 · 七本书合流</p>
          <h1>把七本书，按十三章闯一遍</h1>
          <p className="lede">
            词表把 {books} 本书的 {totalPoints} 屏归到 13 章；每章 6 道题（数值命中 / 结论判断 / 理论配对）
            全部从内容包现算，答完能直接去那一屏自己拖。已通关 {done} / 13 章，共玩 {summary.rounds} 轮。
          </p>
          <a className="course-btn" href="#/">回首页</a>
        </header>
        <ol className="arcade-map" aria-label="十三章选关">
          {state.chapters.map((chapter, at) => {
            const record = summary.chapters.find((one) => one.chapter === chapter.topicId)
            return (
              <li key={chapter.topicId} className={`arcade-chapter${record?.cleared ? ' is-cleared' : ''}`}>
                <button type="button" className="arcade-chapter-btn" onClick={() => enter(chapter.topicId)}>
                  <span className="arcade-chapter-no">第 {at + 1} 章</span>
                  <span className="arcade-chapter-title">{chapter.title}</span>
                  <span className="arcade-chapter-meta">
                    {chapter.pointCount} 屏 · {chapter.bookIds.length} 本书 · 6 题
                  </span>
                  <span className="arcade-chapter-stars" aria-label={`最好成绩 ${record?.bestStars ?? 0} 星`}>
                    {'★'.repeat(record?.bestStars ?? 0)}{'☆'.repeat(3 - (record?.bestStars ?? 0))}
                  </span>
                  <span className="card-enter">进入 →</span>
                </button>
              </li>
            )
          })}
        </ol>
        <p className="arcade-foot-note">
          归类是词面匹配（不引模型、不联网）：一个概念词都没命中的屏归到绪论。题目与答案由
          <code> npm test </code> 里的覆盖闸门逐章核对，加书加屏不用改代码。
        </p>
      </main>
    )
  }

  const question = round.questions[index]
  const score = scoreRound(results)
  const finished = index >= round.questions.length

  if (finished) {
    return (
      <main className="lab course arcade-page">
        <header className="arcade-head">
          <p className="eyebrow">闯关结算 · {round.topicId}</p>
          <h1>{round.title}</h1>
          <p className="lede">
            答对 {score.correct} / {score.total}，得分 {score.score}，最长连击 {score.maxCombo}；
            {score.cleared ? '通关！' : '差一点，再来一轮。'}
          </p>
        </header>
        <section className="arcade-result" aria-label="本轮成绩">
          <p className="arcade-result-stars" aria-label={`${score.stars} 星`}>
            {'★'.repeat(score.stars)}{'☆'.repeat(3 - score.stars)}
          </p>
          <ol className="arcade-result-list">
            {round.questions.map((one, at) => (
              <li key={`${one.pointId}-${at}`} className={results[at] ? 'is-right' : 'is-wrong'}>
                <span className="arcade-result-mark">{results[at] ? '对' : '错'}</span>
                <span className="arcade-result-kind">{one.kind === 'hit' ? '命中' : one.kind === 'judge' ? '判断' : '配对'}</span>
                <a href={one.href}>{one.options[one.answer]}</a>
                <span className="arcade-result-hint">{one.hint}</span>
              </li>
            ))}
          </ol>
          <div className="arcade-result-actions">
            <button type="button" className="course-btn" onClick={() => enter(round.topicId)}>再来一轮</button>
            <button type="button" className="course-btn" onClick={leave}>回选关</button>
            <a className="course-btn" href="#/report">看学习报告</a>
          </div>
        </section>
      </main>
    )
  }

  if (!question) {
    return (
      <main className="lab course arcade-page">
        <p className="lede">这一章暂时凑不出题，回选关换一章。</p>
        <button type="button" className="course-btn" onClick={leave}>回选关</button>
      </main>
    )
  }

  return (
    <main className="lab course arcade-page">
      <header className="arcade-head arcade-head-round">
        <p className="eyebrow">第 {state.chapters.findIndex((one) => one.topicId === round.topicId) + 1} 章 · {round.topicId}</p>
        <h1>{round.title}</h1>
        <p className="arcade-progress">
          第 {index + 1} / {round.questions.length} 题 · 得分 {score.score} · 连击 {score.maxCombo > 0 && results.length > 0 && results[results.length - 1] ? '（连对中）' : ''}
          <span className="arcade-progress-score">命中 {score.correct}/{results.length}</span>
        </p>
        <button type="button" className="arcade-quit" onClick={leave}>回选关</button>
      </header>
      <section className="arcade-question" aria-live="polite">
        <span className="arcade-kind">
          {question.kind === 'hit' ? '数值命中' : question.kind === 'judge' ? '结论判断' : '理论配对'}
        </span>
        <h2>{question.prompt}</h2>
        <div className="arcade-options" role="group" aria-label="选项">
          {question.options.map((option, at) => {
            const chosen = picked !== null && at === picked
            const correct = picked !== null && at === question.answer
            const cls = picked === null ? '' : correct ? ' is-right' : chosen ? ' is-wrong' : ' is-dim'
            return (
              <button
                type="button"
                key={`${at}-${option}`}
                className={`arcade-option${cls}`}
                disabled={picked !== null}
                onClick={() => choose(at)}
              >
                <span className="arcade-option-no">{String.fromCharCode(65 + at)}</span>
                {option}
              </button>
            )
          })}
        </div>
        {picked !== null ? (
          <div className="arcade-feedback">
            <p className={results[index] ? 'is-right' : 'is-wrong'}>
              {results[index] ? '命中！' : '没中，正确答案已标绿。'} {question.hint}
            </p>
            <div className="arcade-feedback-actions">
              <a className="course-btn" href={question.href}>去这一屏自己拖 →</a>
              <button type="button" className="course-btn" onClick={next}>
                {index === round.questions.length - 1 ? '看成绩' : '下一题'}
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </main>
  )
}

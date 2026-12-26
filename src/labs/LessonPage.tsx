/**
 * 课堂模式页：按 `lessonSteps` 派生的节拍把一屏讲完（读题 → 动手 → 反例 → 结论 → 理论 → 同学一问）。
 *
 * 不接任何模型：脚本来自内容包字段，读数由 `viewOfPoint` 现算，语音默认走云端 D2 音色
 * （见 `assistantSpeech.ts`，断网/失败回退浏览器自带 `speechSynthesis`；都没有就静音，按钮旁会照实写）。地址形如
 * `#/lesson?id=comm&kp=comm-shannon`，与 `#/pack` 用同一套查询串解析。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { CourseChart } from './CourseChart'
import { lessonSteps, lessonScript, type LessonStep } from '../course/lesson.ts'
import { probeSpeechSupport, speakText, speechSupported } from '../course/assistantSpeech.ts'
import { viewOfPoint } from '../content/engine.ts'
import { mergePackEntries, loadManifest, loadPack } from '../content/packs.ts'
import { LOCAL_PACK_PATH, getLocalPack, listLocalPacks } from '../content/localPacks.ts'
import { packHash, parsePackQuery } from '../router.ts'
import type { CoursePack, PackPoint } from '../content/schema.ts'

type Loaded = { pack: CoursePack; point: PackPoint }

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; data: Loaded }
  | { kind: 'failed'; message: string }

export function LessonPage() {
  const query = useMemo(() => parsePackQuery(window.location.hash), [])
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [index, setIndex] = useState(0)
  const [autoSpeak, setAutoSpeak] = useState(false)
  // 先按浏览器合成探一次，再等 tts-config.json：配了云函数音色也算能开口。
  const [canSpeak, setCanSpeak] = useState(() => speechSupported())
  const [picked, setPicked] = useState<number | null>(null)
  const cancelRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    let alive = true
    void probeSpeechSupport().then((ready) => {
      if (alive) setCanSpeak(ready)
    })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const [local, manifest] = await Promise.all([listLocalPacks(), loadManifest()])
        const entries = mergePackEntries(manifest, local)
        const entry = entries.find((one) => one.id === query.id) ?? entries[0]
        if (!entry) throw new Error('内容包清单是空的：public/content/index.json 里没有登记任何包')
        const pack = entry.path === LOCAL_PACK_PATH ? await getLocalPack(entry.id) : await loadPack(entry)
        if (!pack) throw new Error(`本机存的课包「${entry.title}」读不出来，可能被浏览器的存储清理掉了`)
        const point = pack.points.find((one) => one.id === query.point) ?? pack.points[0]
        if (!point) throw new Error('这份内容包里没有可讲的屏')
        if (alive) setState({ kind: 'ready', data: { pack, point } })
      } catch (error) {
        if (alive) setState({ kind: 'failed', message: error instanceof Error ? error.message : String(error) })
      }
    })()
    return () => {
      alive = false
    }
    // query 由地址栏一次性解析；换屏时宿主会按 hash 重挂本页。
  }, [query])

  const point = state.kind === 'ready' ? state.data.point : null
  const steps = useMemo<LessonStep[]>(() => (point ? lessonSteps(point) : []), [point])
  const step = steps[Math.min(index, Math.max(0, steps.length - 1))] ?? null
  const view = useMemo(() => (point && step ? viewOfPoint(point, step.params) : null), [point, step])

  useEffect(() => {
    cancelRef.current?.()
    cancelRef.current = null
    if (!step || !autoSpeak || !canSpeak) return
    cancelRef.current = speakText(step.speech)
    return () => {
      cancelRef.current?.()
      cancelRef.current = null
    }
  }, [step, autoSpeak, canSpeak])

  const goTo = (next: number) => {
    setPicked(null)
    setIndex(next)
  }

  const speakNow = () => {
    if (!step) return
    cancelRef.current?.()
    cancelRef.current = speakText(step.speech)
  }

  if (state.kind === 'loading') {
    return (
      <main className="lab lesson-page">
        <p className="lesson-note" role="status">
          正在打开课堂…
        </p>
      </main>
    )
  }
  if (state.kind === 'failed') {
    return (
      <main className="lab lesson-page">
        <p className="lesson-note bad" role="alert">
          {state.message}
        </p>
        <a className="course-btn" href="#/">
          ← 回首页
        </a>
      </main>
    )
  }

  const { pack, point: shown } = state.data
  if (!step || !view) return null
  const backHash = packHash(pack.id, shown.id)
  const nextPoint = pack.points[(pack.points.findIndex((one) => one.id === shown.id) + 1) % pack.points.length]
  const isAsk = step.kind === 'ask' && Boolean(step.ask)
  const answered = isAsk && picked !== null

  const gotoPoint = (id: string) => {
    window.location.hash = `#/lesson?id=${encodeURIComponent(pack.id)}&kp=${encodeURIComponent(id)}`
  }

  return (
    <main className="lab lesson-page">
      <header className="lesson-head">
        <p className="eyebrow">课堂模式 · {pack.course}</p>
        <h1>{shown.title}</h1>
        <p className="lede">
          一屏一讲：读题 → 动手 → 反例 → 结论 → 理论 → 同学一问。脚本全部来自这一屏的内容包字段，
          读数由引擎现算，不需要联网、不调模型。
        </p>
        <div className="lesson-top-actions">
          <a className="course-preset" href={backHash || `#/pack?id=${encodeURIComponent(pack.id)}`}>
            回到这一屏动手
          </a>
          <a className="course-preset" href={`#/pack?id=${encodeURIComponent(pack.id)}`}>
            这门课的全部屏
          </a>
          <a className="course-preset" href="#/">
            ← 首页
          </a>
        </div>
      </header>

      <ol className="lesson-steps" aria-label="课堂步骤">
        {steps.map((one, at) => (
          <li key={`${one.kind}-${at}`}>
            <button
              type="button"
              className={`lesson-step-btn${at === index ? ' is-active' : ''}${one.kind === 'counterexample' ? ' is-fail' : ''}`}
              aria-current={at === index ? 'step' : undefined}
              onClick={() => goTo(at)}
            >
              <span className="lesson-step-no">{at + 1}</span>
              {one.title}
            </button>
          </li>
        ))}
      </ol>

      <div className="lesson-body">
        <section className="lesson-card" aria-live="polite">
          <p className="lesson-step-tag">
            第 {index + 1} / {steps.length} 步 · {step.title}
            {step.failed ? <span className="lesson-fail-tag">反例：判据触发</span> : null}
          </p>
          <p className="lesson-speech">{step.speech}</p>

          {step.changes && step.changes.length > 0 ? (
            <p className="lesson-changes">
              {step.changes.map((one) => (
                <span key={one.key} className="lesson-change">
                  {one.label}：{one.from} → {one.to}
                </span>
              ))}
            </p>
          ) : null}

          {step.readout ? <p className="lesson-focus">盯住这条：{step.readout}</p> : null}

          {isAsk && step.ask ? (
            <div className="lesson-ask" role="group" aria-label="同学一问">
              {step.ask.choices.map((choice, at) => {
                const stateClass = !answered
                  ? ''
                  : at === step.ask!.answer
                    ? ' is-right'
                    : at === picked
                      ? ' is-wrong'
                      : ''
                return (
                  <button
                    key={choice}
                    type="button"
                    className={`lesson-choice${stateClass}`}
                    disabled={answered}
                    onClick={() => setPicked(at)}
                  >
                    {String.fromCharCode(65 + at)}. {choice}
                  </button>
                )
              })}
              {answered ? (
                <p className={`lesson-answer ${picked === step.ask.answer ? 'right' : 'wrong'}`} role="status">
                  {picked === step.ask.answer ? '答对了。' : '不对。'}
                  {step.ask.explain}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="lesson-nav">
            <button
              type="button"
              className="course-preset"
              onClick={() => goTo(Math.max(0, index - 1))}
              disabled={index === 0}
            >
              ← 上一步
            </button>
            {index < steps.length - 1 ? (
              <button type="button" className="course-preset primary" onClick={() => goTo(index + 1)}>
                下一步 →
              </button>
            ) : null}
            {canSpeak ? (
              <button type="button" className="course-preset" onClick={speakNow}>
                朗读这一步
              </button>
            ) : (
              <span className="lesson-note">这台设备没有语音合成接口，只显示文字。</span>
            )}
            <label className="lesson-auto">
              <input type="checkbox" checked={autoSpeak} onChange={(event) => setAutoSpeak(event.target.checked)} />
              自动朗读
            </label>
          </div>
        </section>

        <aside className="lesson-side" aria-label="这一屏此刻的读数与图">
          <section className="lesson-readouts" aria-label={`当前读数（${step.title}）`}>
            {view.readouts.map((readout, at) => {
              const focus = step.readout === `${readout.label} = ${readout.value}`
              return (
                <p
                  key={`${readout.label}-${at}`}
                  className={`lesson-readout${readout.warn ? ' warn' : ''}${focus ? ' is-focus' : ''}`}
                >
                  <span>{readout.label}</span>
                  <strong>{readout.value}</strong>
                </p>
              )
            })}
          </section>

          {shown.figure ? (
            <div className={`lesson-chart${step.failed ? ' is-failed' : ''}`}>
              <CourseChart
                series={view.series}
                xLabel={shown.figure.xLabel}
                yLabel={shown.figure.yLabel}
                logX={shown.figure.logX ?? undefined}
                logY={shown.figure.logY ?? undefined}
                bars={shown.figure.bars}
                xTicks={shown.figure.xTicks}
                labels={view.labels}
                series2={view.series2}
                yLabel2={view.yLabel2}
                markerX={view.markerX}
                markerLabel={view.markerLabel}
                label={`${shown.title} 课堂演示图：${shown.figure.yLabel} 随 ${shown.figure.xLabel} 变化`}
              />
            </div>
          ) : null}

          <div className="lesson-params" aria-label="这一步的参数">
            {shown.params.map((param) => {
              const value = step.params[param.key] ?? param.default
              const changed = step.changes?.find((one) => one.key === param.key)
              return (
                <span key={param.key} className={`lesson-param${changed ? ' is-changed' : ''}`}>
                  {param.label} = {value}
                  {param.unit ?? ''}
                </span>
              )
            })}
          </div>

          {nextPoint && nextPoint.id !== shown.id ? (
            <button type="button" className="course-preset" onClick={() => gotoPoint(nextPoint.id)}>
              下一屏课堂：{nextPoint.title} →
            </button>
          ) : null}
        </aside>
      </div>

      <details className="lesson-script">
        <summary>这一屏的讲稿（可复制）</summary>
        <pre>{lessonScript(shown)}</pre>
      </details>
    </main>
  )
}

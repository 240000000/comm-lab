import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

import { answerFor, type TalkTurn } from '../course/assistantTalk.ts'
import { explainFor, explainLine, explainScreen, screenExplainLine, shouldExplain } from '../course/assistantExplain.ts'
import { getScreenContext } from '../course/screen.ts'
import { answerLines } from '../answer/answerLines.ts'
import { defaultProvider } from '../answer/provider.ts'
import { KNOWLEDGE_TOTAL, knowledgeById } from '../course/knowledge.ts'
import { probeSpeechSupport, speakText, speechSupported } from '../course/assistantSpeech.ts'
import { AssistantAvatar, type AssistantState } from './AssistantAvatar.tsx'
import {
  clampSpot,
  DOCK_SPOT_KEY,
  defaultSpot,
  KEY_STEP,
  nudgeSpot,
  parseSpot,
  startsDrag,
  stringifySpot,
  type DockBox,
  type DockSpot,
} from './dockPlacement.ts'

type Line = { who: 'me' | 'ai'; text: string; href?: string; pointId?: string }

const OPENING: Line[] = [
  {
    who: 'ai',
    text: '我是这门课里的助教。13 章的知识点我都能指着位置告诉你；答不上来我会直说，不编。',
  },
]

const OPEN_BOX: DockBox = { width: 320, height: 420 }
const SHUT_BOX: DockBox = { width: 64, height: 64 }

/** 拖过半屏宽的四分之一才算拖，否则当点击：手指在触屏上总会抖几个像素。 */
const DRAG_SLOP = 4

function viewport(): { width: number; height: number } {
  return { width: window.innerWidth, height: window.innerHeight }
}

/**
 * 全站助教小窗：收起来是一个可拖的小头像，点开是 320×420 的问答窗。
 *
 * 三件事在这一层做掉：
 * 1. 挂载位置——`App.tsx` 在路由分叉**之前**渲染它，所以每个页面都有；
 * 2. 拖拽——pointer 事件 + 每次移动都过一遍 `clampSpot`，位置存 localStorage；
 * 3. 多轮——`answerFor(q, turns)` 带上历史，追问「再说细一点」「下一题」才接得住。
 */
export function AssistantDock() {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<AssistantState>('idle')
  const [lines, setLines] = useState<Line[]>(OPENING)
  const [draft, setDraft] = useState('')
  // 位置只存「用户拖到过的地方」；渲染时再夹一遍，开合与窗口缩放就不必写回 state。
  const [spotState, setSpotState] = useState<DockSpot | null>(() =>
    parseSpot(window.localStorage.getItem(DOCK_SPOT_KEY)),
  )
  const [view, setView] = useState(() => viewport())
  // 声音默认开着；关掉只影响之后说的，已经在念的会立刻停。
  const [voiceOn, setVoiceOn] = useState(true)
  // 有没有嗓：先按浏览器合成探一次，再等 tts-config.json 回来——配了云函数音色也算有。
  const [voiceReady, setVoiceReady] = useState(() => speechSupported())
  // 引擎开不了口时把原因写在标题下面，省得用户以为是开关坏了。
  const [voiceHint, setVoiceHint] = useState<string | null>(null)
  const [mouth, setMouth] = useState(0)
  // 识图是一次网络请求，按钮要显式忙起来，免得连点堆一屏重复回话。
  const [imageBusy, setImageBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const stopSpeak = useRef<() => void>(() => {})
  const dragMoved = useRef(false)
  const linesRef = useRef<Line[]>(OPENING)
  useEffect(() => {
    linesRef.current = lines
  }, [lines])
  useEffect(() => () => stopSpeak.current(), [])

  // tts-config.json 是异步读的：配了云函数音色之后，没装中文嗓的浏览器也能开口。
  useEffect(() => {
    let alive = true
    void probeSpeechSupport().then((ready) => {
      if (alive) setVoiceReady(ready)
    })
    return () => {
      alive = false
    }
  }, [])

  // 键盘用户也得能把它关掉：展开时按 Esc 收起，和点那个 × 一样。
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      stopSpeak.current()
      setMouth(0)
      setState('idle')
      setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // 桌宠点一下就把这个小窗叫出来，顺手进入倾听态。
  useEffect(() => {
    const onOpen = () => {
      setOpen(true)
      setState('listening')
    }
    window.addEventListener('comm-lab:open-assistant', onOpen)
    return () => window.removeEventListener('comm-lab:open-assistant', onOpen)
  }, [])

  const box = open ? OPEN_BOX : SHUT_BOX

  // 真正画在屏幕上的位置：没拖过就是右下角；拖过就按当前盒子与窗口再夹一次。
  const spot = clampSpot(spotState ?? defaultSpot(box, view), box, view)

  useEffect(() => {
    const onResize = () => setView(viewport())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const persistSpot = useCallback((next: DockSpot) => {
    try {
      window.localStorage.setItem(DOCK_SPOT_KEY, stringifySpot(next))
    } catch {
      /* 隐私模式下 localStorage 会抛：位置不记住而已，不影响问答。 */
    }
  }, [])

  const beginDrag = (event: ReactPointerEvent) => {
    const target = event.target as HTMLElement
    if (!startsDrag(target, event.currentTarget)) return
    const start = { x: event.clientX, y: event.clientY }
    const origin = spot
    let latest = origin
    let moved = false
    dragMoved.current = false
    const handle = event.currentTarget as HTMLElement
    handle.setPointerCapture(event.pointerId)

    const onMove = (move: PointerEvent) => {
      const dx = move.clientX - start.x
      const dy = move.clientY - start.y
      if (!moved && Math.hypot(dx, dy) < DRAG_SLOP) return
      moved = true
      latest = clampSpot({ left: origin.left + dx, top: origin.top + dy }, box, view)
      setSpotState(latest)
    }
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onUp)
      handle.removeEventListener('pointercancel', onUp)
      const settled = clampSpot(latest, box, view)
      setSpotState(settled)
      persistSpot(settled)
      dragMoved.current = moved
      if (!moved && !open) {
        setOpen(true)
        setState('listening')
      }
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
    handle.addEventListener('pointercancel', onUp)
  }

  const talkSeq = useRef(0)

  const speak = (text: string, done: () => void) => {
    if (voiceOn && voiceReady) {
      setVoiceHint(null)
      stopSpeak.current = speakText(text, {
        onStart: () => {
          setState('speaking')
          window.dispatchEvent(new CustomEvent('comm-lab:assistant-speaking'))
        },
        onWord: (value) => setMouth(value),
        onEnd: () => {
          setMouth(0)
          done()
        },
        // 引擎两秒多还没开口：这台浏览器大概没装中文嗓，把原因写在标题下面，
        // 别让用户以为是开关坏了。
        onUnavailable: () => setVoiceHint('这台浏览器没出声：可能没装中文嗓'),
        // 写清楚现在是哪副嗓子，方便自己对一下「声音和形象配不配」。
        onVoice: (label) => setVoiceHint(`声音：${label}`),
      })
      return
    }
    window.setTimeout(() => {
      setMouth(0)
      done()
    }, 900)
  }

  const ask = (raw: string) => {
    const q = raw.trim()
    if (!q) return
    talkSeq.current += 1
    const seq = talkSeq.current
    const history: TalkTurn[] = linesRef.current.map((line) => ({
      who: line.who,
      text: line.text,
      pointId: line.pointId,
    }))
    setLines((prev) => [...prev, { who: 'me', text: q }])
    setDraft('')
    setState('thinking')
    const answer = answerFor(q, history)
    // 本地检索是同步的；留一帧让「思考」看得出来，别一闪而过。
    window.setTimeout(() => {
      const pointId = 'pointId' in answer ? answer.pointId : undefined
      const href = 'href' in answer ? answer.href : undefined
      setLines((prev) => [...prev, { who: 'ai', text: answer.text, href, pointId }])
      if (answer.kind === 'chat') {
        setState('idle')
        return
      }
      if (answer.kind === 'miss') {
        setState('idle')
        return
      }
      // 第二层：本地检索命中的这一屏就是上下文，向模型要一段讲解。
      // 端点没配 / 超时 / 回执不是话，都只是没有第二层，本地答案照旧。
      // 导航（换一屏）与考点不代答：讲解插在中间会把「下一屏是哪」挤掉。
      if (!shouldExplain(answer.kind)) {
        speak(answer.text, () => setState('idle'))
        return
      }
      if (pointId) {
        const point = knowledgeById(pointId)
        if (point) {
          void explainFor(point, q, undefined, getScreenContext()).then((reply) => {
            if (reply.status !== 'ok' || seq !== talkSeq.current) return
            setLines((prev) => [...prev, { who: 'ai', text: explainLine(point, reply.text), pointId }])
          })
        }
      } else {
        const here = getScreenContext()
        if (here) {
          void explainScreen(q, undefined, here).then((reply) => {
            if (reply.status !== 'ok' || seq !== talkSeq.current) return
            setLines((prev) => [...prev, { who: 'ai', text: screenExplainLine(reply.text) }])
          })
        }
      }
      speak(answer.text, () => setState('idle'))
    }, 380)
  }

  // 图走答题那条模型通道：同一份 provider、同一套回执结构，差别只在题面是图。
  // 默认不联网的承诺不变——端点没配就退回一句话，不编内容。
  const askImage = (file: File | null | undefined) => {
    if (!file || imageBusy) return
    if (!file.type.startsWith('image/')) return
    const q = draft.trim() || '这张图在讲什么？用两三句话说清横纵轴和关键形状。'
    talkSeq.current += 1
    const seq = talkSeq.current
    setLines((prev) => [...prev, { who: 'me', text: `（图）${q}` }])
    setDraft('')
    setImageBusy(true)
    setState('thinking')
    void defaultProvider({ image: file, text: q, topicId: 0 })
      .then((reply) => {
        if (seq !== talkSeq.current) return
        setLines((prev) => [...prev, ...answerLines(reply).map((text) => ({ who: 'ai' as const, text }))])
        setImageBusy(false)
        setState('idle')
      })
      .catch(() => {
        if (seq !== talkSeq.current) return
        setLines((prev) => [...prev, { who: 'ai', text: '识图没走通：这次请求没发出去。' }])
        setImageBusy(false)
        setState('idle')
      })
  }

  const style = spot ? { left: spot.left, top: spot.top } : undefined

  if (!open) {
    return (
      <button
        type="button"
        className="assistant-dock-toggle"
        aria-label="打开助教小窗（可以拖着放）"
        style={style}
        onPointerDown={beginDrag}
        onClick={() => {
          // 拖完手一松也会发一次 click：拖过就别当点击，否则窗刚放下就弹开。
          if (dragMoved.current) {
            dragMoved.current = false
            return
          }
          setOpen(true)
          setState('listening')
        }}
      >
        <AssistantAvatar state={state} size={48} compact />
      </button>
    )
  }

  return (
    <aside
      className="assistant-dock"
      aria-label="助教小窗"
      style={style}
      onPointerDown={beginDrag}
    >
      <header
        className="assistant-dock-head assistant-dock-grip"
        tabIndex={0}
        role="button"
        aria-label="标题栏：方向键挪位置，Esc 收起"
        onKeyDown={(event) => {
          const dx = event.key === 'ArrowLeft' ? -KEY_STEP : event.key === 'ArrowRight' ? KEY_STEP : 0
          const dy = event.key === 'ArrowUp' ? -KEY_STEP : event.key === 'ArrowDown' ? KEY_STEP : 0
          if (!dx && !dy) return
          event.preventDefault()
          const next = nudgeSpot(spot, box, view, dx, dy)
          setSpotState(next)
          persistSpot(next)
        }}
      >
        <AssistantAvatar state={state} size={40} compact mouth={mouth} />
        <div>
          <strong>通信原理助教</strong>
          <span className="assistant-dock-sub">
            {voiceHint ??
              (state === 'offline'
                ? `离线：只答 ${KNOWLEDGE_TOTAL} 个知识点`
                : '本地检索 · 拖着头能挪地方')}
          </span>
        </div>
        <button
          type="button"
          className={`assistant-voice${voiceOn ? ' is-on' : ''}`}
          aria-pressed={voiceOn}
          title={voiceReady ? '开关助教的声音（云端音色；断网回退浏览器本地合成）' : '这台设备没有语音合成，只能看字'}
          onClick={() => {
            const next = !voiceOn
            setVoiceOn(next)
            if (!next) {
              stopSpeak.current()
              setMouth(0)
              setState('idle')
              setVoiceHint(null)
              return
            }
            setVoiceHint(null)
            if (!voiceReady) {
              setVoiceHint('这台设备没有语音合成，只能看字')
              return
            }
            // 点开就立刻试一句：既确认嗓子能用，也顺手满足浏览器
            // 「必须先有一次用户手势才允许出声」的限制。
            stopSpeak.current = speakText('声音开着。听不见的话，多半是这台浏览器没装中文嗓。', {
              onStart: () => {
                setState('speaking')
                window.dispatchEvent(new CustomEvent('comm-lab:assistant-speaking'))
              },
              onWord: (value) => setMouth(value),
              onEnd: () => {
                setMouth(0)
                setState('idle')
              },
              onUnavailable: () => setVoiceHint('这台浏览器没出声：可能没装中文嗓'),
              onVoice: (label) => setVoiceHint(`声音：${label}`),
            })
          }}
        >
          {voiceOn ? '声音 开' : '声音 关'}
        </button>
        <button
          type="button"
          className="assistant-dock-close"
          aria-label="收起助教小窗"
          onClick={() => {
            setOpen(false)
            setState('idle')
          }}
        >
          ×
        </button>
      </header>

      <div
        className="assistant-dock-log"
        aria-live="polite"
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes('Files')) event.preventDefault()
        }}
        onDrop={(event) => {
          const file = event.dataTransfer.files?.[0]
          if (!file || !file.type.startsWith('image/')) return
          event.preventDefault()
          askImage(file)
        }}
      >
        {lines.map((line, index) => (
          <p key={index} className={`assistant-line is-${line.who}`}>
            {line.text}
            {line.href ? (
              <a className="assistant-jump" href={line.href}>
                打开这一屏 →
              </a>
            ) : null}
          </p>
        ))}
      </div>

      <form
        className="assistant-dock-form"
        onSubmit={(event) => {
          event.preventDefault()
          ask(draft)
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            askImage(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        <button
          type="button"
          className="assistant-shot"
          title="发一张图给助教（也可以直接粘贴截图）"
          aria-label="发一张图给助教"
          disabled={imageBusy}
          onClick={() => fileRef.current?.click()}
        >
          {imageBusy ? '看图中' : '图'}
        </button>
        <input
          type="text"
          value={draft}
          placeholder="比如：眼图为什么会闭上"
          aria-label="问助教一句话"
          onPaste={(event) => {
            const file = Array.from(event.clipboardData.files).find((item) => item.type.startsWith('image/'))
            if (!file) return
            event.preventDefault()
            askImage(file)
          }}
          onChange={(event) => {
            setDraft(event.target.value)
            setState('listening')
          }}
        />
        <button type="submit">问</button>
      </form>
    </aside>
  )
}

import { useEffect, useRef, useState } from 'react'

import { answerFor } from '../course/assistant.ts'
import { KNOWLEDGE_TOTAL } from '../course/knowledge.ts'
import { speakText, speechSupported } from '../course/assistantSpeech.ts'
import { AssistantAvatar, type AssistantState } from './AssistantAvatar.tsx'

type Line = { who: 'me' | 'ai'; text: string; href?: string }

const OPENING: Line[] = [
  { who: 'ai', text: '我是这门课里的助教。13 章的知识点我都能指着位置告诉你；答不上来我会直说。' },
]

/** 课程视图右下角的小窗：收起来只是个头像，点开是一个 320×420 的问答窗。 */
export function AssistantDock() {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<AssistantState>('idle')
  const [lines, setLines] = useState<Line[]>(OPENING)
  const [draft, setDraft] = useState('')
  // 声音默认开着；关掉只影响之后说的，已经在念的会立刻停。
  const [voiceOn, setVoiceOn] = useState(true)
  const [mouth, setMouth] = useState(0)
  const stopSpeak = useRef<() => void>(() => {})
  useEffect(() => () => stopSpeak.current(), [])

  const ask = (raw: string) => {
    const q = raw.trim()
    if (!q) return
    setLines((prev) => [...prev, { who: 'me', text: q }])
    setDraft('')
    setState('thinking')
    const answer = answerFor(q)
    // 本地检索是同步的；留一帧让「思考」看得出来，别一闪而过。
    window.setTimeout(() => {
      if (answer.kind === 'hit') {
        setLines((prev) => [...prev, { who: 'ai', text: answer.text, href: answer.href }])
        setState('speaking')
        if (voiceOn && speechSupported()) {
          // 有声：口型跟着 boundary 事件走，念完才回 idle。
          stopSpeak.current = speakText(answer.text, {
            onStart: () => setState('speaking'),
            onWord: (open) => setMouth(open),
            onEnd: () => {
              setMouth(0)
              setState('idle')
            },
          })
        } else {
          // 没声（或用户关了声音）：只做一段口型，1.2 秒后收。
          window.setTimeout(() => setState('idle'), 1200)
        }
      } else {
        setLines((prev) => [...prev, { who: 'ai', text: answer.text }])
        setState('offline')
      }
    }, 380)
  }

  if (!open) {
    return (
      <button
        type="button"
        className="assistant-dock-toggle"
        aria-label="打开助教小窗"
        onClick={() => {
          setOpen(true)
          setState('listening')
        }}
      >
        <AssistantAvatar state={state} size={48} compact />
      </button>
    )
  }

  return (
    <aside className="assistant-dock" aria-label="助教小窗">
      <header className="assistant-dock-head">
        <AssistantAvatar state={state} size={40} compact mouth={mouth} />
        <div>
          <strong>通信原理助教</strong>
          <span className="assistant-dock-sub">
            {state === 'offline' ? `离线：只答 ${KNOWLEDGE_TOTAL} 个知识点` : '本地检索 · 不联网也能答'}
          </span>
        </div>
        <button
          type="button"
          className={`assistant-voice${voiceOn ? ' is-on' : ''}`}
          aria-pressed={voiceOn}
          title={speechSupported() ? '开关助教的声音（浏览器本地合成，不联网）' : '这台设备没有语音合成，只能看字'}
          onClick={() => {
            const next = !voiceOn
            setVoiceOn(next)
            if (!next) {
              stopSpeak.current()
              setMouth(0)
              setState('idle')
            }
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

      <div className="assistant-dock-log" aria-live="polite">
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
          type="text"
          value={draft}
          placeholder="比如：眼图为什么会闭上"
          aria-label="问助教一句话"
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

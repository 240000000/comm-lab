import { useState } from 'react'

import { answerFor } from '../course/assistant.ts'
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
        window.setTimeout(() => setState('idle'), 1200)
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
        <AssistantAvatar state={state} size={40} compact />
        <div>
          <strong>通信原理助教</strong>
          <span className="assistant-dock-sub">
            {state === 'offline' ? '离线：只答 38 个知识点' : '本地检索 · 不联网也能答'}
          </span>
        </div>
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

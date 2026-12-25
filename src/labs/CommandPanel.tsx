/**
 * 指令面板。
 *
 * 两道闸：先用 src/core/commands.ts 的本地正则认；认不出、并且配置了模型端点时，
 * 才把这一句交给 src/answer/planner.ts 让模型规划一次。模型只能回
 * say / order / snrDb / action 四个字段，值域由 planner 夹紧，页面只执行这几种动作。
 *
 * 「换阶数」和页面上的选择器走同一个 setOrder，两条路不会各说各话；
 * 模型回得不对、端点没配、请求超时，都只回一句人话，不改任何参数。
 */
import { useState } from 'react'
import { parseCommand } from '../core/commands'
import { askPlanner } from '../answer/planner'

type Props = {
  order: number
  snrDb: number
  onSnrChange: (value: number) => void
  onOrderChange: (value: number) => void
  onRerun: () => void
  onReset: () => void
}

export function CommandPanel({ order, snrDb, onSnrChange, onOrderChange, onRerun, onReset }: Props) {
  const [input, setInput] = useState('')
  const [reply, setReply] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const send = async () => {
    const text = input.trim()
    if (!text || busy) return

    const result = parseCommand(text, { snrDb, order })
    setInput('')

    if (result.action !== 'reject') {
      setReply(result.reply)
      if (result.action === 'snr-up' || result.action === 'snr-down') {
        if (typeof result.snrDb === 'number') onSnrChange(result.snrDb)
      } else if (result.action === 'order') {
        if (typeof result.order === 'number') onOrderChange(result.order)
      } else if (result.action === 'rerun') {
        onRerun()
      } else if (result.action === 'reset') {
        onReset()
      }
      return
    }

    // R718：边界回话（越界档位、缺目标、空输入）已经有明确答复，直接显示，不联网；只有本地真没听懂才问模型。
    if (!result.askModel) {
      setReply(result.reply)
      return
    }

    setBusy(true)
    setReply('本地规则没认出这句，正在问模型……')
    const planned = await askPlanner(text, { order, snrDb })
    setBusy(false)

    if (planned.status === 'offline') {
      setReply(`${result.reply}（没配模型端点，只认本地那五条）`)
      return
    }
    if (planned.status === 'error') {
      setReply(`模型这条路没走通：${planned.message}。本地能认的仍是那五条。`)
      return
    }
    if (planned.status === 'unparsed') {
      setReply(planned.message)
      return
    }

    const decision = planned.decision
    if (decision.kind === 'say') {
      setReply(`模型：${decision.say}`)
      return
    }

    if (typeof decision.snrDb === 'number') onSnrChange(decision.snrDb)
    if (typeof decision.order === 'number') onOrderChange(decision.order)
    if (decision.action === 'rerun') onRerun()
    if (decision.action === 'reset') onReset()
    setReply(`模型规划：${decision.say}（只执行白名单里的动作）`)
  }

  return (
    <div className="command-panel">
      <span className="control-label">
        指令
        <strong>先本地规则；没听懂才问模型，模型只能改白名单里的参数</strong>
      </span>
      <div className="command-row">
        <input
          type="text"
          value={input}
          placeholder="试试：换成 64QAM / 噪声调大 / 重跑 / 重置"
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void send()
          }}
          aria-label="指令输入"
        />
        <button type="button" onClick={() => void send()} disabled={busy}>
          {busy ? '问模型中…' : '执行'}
        </button>
      </div>
      {reply && <p className="command-reply">{reply}</p>}
      <p className="control-hint">
        现在认五条：换阶数（BPSK / QPSK / 16QAM / 64QAM）、噪声调大、噪声调小、重跑、重置。
        换阶数和上面的选择器是同一个开关。这五条认不出时，配了模型端点才会问模型；
        模型只回四个字段（要说什么、阶数、信噪比、重跑还是重置），越界的值直接作废。
      </p>
    </div>
  )
}

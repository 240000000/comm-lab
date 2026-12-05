/**
 * 指令面板的「模型规划」层。
 *
 * 分工是刻意的：本地正则认出的话，永远走 src/core/commands.ts，不联网；
 * 只有正则认不出时，才把这一句交给模型，让它返回一个很小的结构化 JSON。
 * 回执只允许四个键（say / order / snrDb / action），值域由本文件夹紧；
 * 页面拿着这个决定去调已有的 setState，不执行任何「白名单外的动作」。
 *
 * 模型不回、回的不是 JSON、回了白名单外的值，都退回一句人话，不假装执行。
 */
import { QAM_ORDERS, orderLabel } from '../core/qam.ts'
import { SNR_MAX, SNR_MIN } from '../core/commands.ts'
import { askText, extractJson } from './provider.ts'

export type PlannerAction = 'rerun' | 'reset'

export type PlannerDecision =
  | { kind: 'act'; say: string; snrDb?: number; order?: number; action?: PlannerAction }
  | { kind: 'say'; say: string }

export type PlannerReply =
  | { status: 'ok'; decision: PlannerDecision }
  | { status: 'offline' }
  | { status: 'error'; message: string }
  | { status: 'unparsed'; message: string }

export const PLANNER_SYSTEM_PROMPT = [
  '你是通信原理实验台「星座实验（QAM）」的指令规划器。',
  '用户会用一句中文说他在这页想干什么。你只返回一个 JSON 对象，不要解释、不要 Markdown。',
  '可用字段只有四个：',
  '- say：必填，一句中文，复述你理解到的动作，不超过四十字。',
  '- order：可选，星座阶数，只能是 2、4、16 或 64。',
  '- snrDb：可选，信噪比 dB，0 到 20 之间。',
  '- action：可选，只能是 "rerun"（换一组随机种子重跑）或 "reset"（回到默认参数）。',
  '如果这句话不是要改这几个参数，只返回 {"say": "……"}，在 say 里说清没听懂哪一段。',
  '不要编造参数，不要返回这四个键以外的字段。',
].join('\n')

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const asText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const asNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

/** 把模型回执解析成决定；认不出返回 null（调用方据此显示「没规划出来」）。 */
export function parsePlannerDecision(raw: string): PlannerDecision | null {
  const payload = extractJson(raw)
  if (!isRecord(payload)) return null

  const say = asText(payload.say)
  const rawSnr = asNumber(payload.snrDb)
  const snrDb =
    rawSnr === undefined
      ? undefined
      : Math.min(SNR_MAX, Math.max(SNR_MIN, Math.round(rawSnr * 2) / 2))
  const rawOrder = asNumber(payload.order)
  const order = rawOrder !== undefined && (QAM_ORDERS as readonly number[]).includes(rawOrder)
    ? rawOrder
    : undefined
  const action =
    payload.action === 'rerun' || payload.action === 'reset' ? payload.action : undefined

  const actionable = snrDb !== undefined || order !== undefined || action !== undefined
  if (!actionable) {
    return say ? { kind: 'say', say } : null
  }

  const summary =
    say ||
    [
      order !== undefined ? `换成 ${orderLabel(order)}` : '',
      snrDb !== undefined ? `信噪比 ${snrDb} dB` : '',
      action === 'rerun' ? '重跑' : action === 'reset' ? '重置' : '',
    ]
      .filter(Boolean)
      .join('，')

  const decision: Extract<PlannerDecision, { kind: 'act' }> = { kind: 'act', say: summary }
  if (snrDb !== undefined) decision.snrDb = snrDb
  if (order !== undefined) decision.order = order
  if (action !== undefined) decision.action = action
  return decision
}

/** 问一次模型。没有配置端点时返回 offline，不产生任何请求。 */
export async function askPlanner(
  input: string,
  state: { order: number; snrDb: number },
): Promise<PlannerReply> {
  const prompt = [
    `当前页面：星座实验（QAM）。阶数 ${orderLabel(state.order)}，信噪比 ${state.snrDb} dB。`,
    `用户说：「${input}」`,
  ].join('\n')

  const reply = await askText(prompt, PLANNER_SYSTEM_PROMPT)
  if (reply.status === 'offline') return { status: 'offline' }
  if (reply.status === 'error') return { status: 'error', message: reply.message }

  const decision = parsePlannerDecision(reply.content)
  if (!decision) {
    return { status: 'unparsed', message: '模型回执不是可执行的动作，这次没有改任何参数' }
  }
  return { status: 'ok', decision }
}

import { askText } from '../answer/provider.ts'
import type { KnowledgePoint } from './knowledge.ts'
import type { ScreenContext } from './screen.ts'

/**
 * 助教的第二层：本地检索命中之后，把这一屏的知识点当上下文，向模型要一段讲解。
 *
 * 和答题模式的取舍一样——先给确定的东西（这一屏、可跳转），再给生成的解释；
 * 端点没配、超时、回执不是 JSON 都不算错，只是没有第二层，本地答案照旧。
 */

export const EXPLAIN_SYSTEM_PROMPT = [
  '你是「通信原理交互实验室」里的助教，只讲本站知识点覆盖的内容。',
  '回话用两到四句中文，先说结论，再说成立条件；必要时写清用到的关系式。',
  '不要编造题目里没给的数字，不要推荐外部资料，不要复述页面上已经写着的原话。',
  '只输出这段讲解本身，不要加标题、编号或 Markdown 代码块。',
].join('\n')

function trimTo(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`
}

export type ExplainReply = { status: 'ok'; text: string } | { status: 'offline' } | { status: 'error' }

export function buildExplainPrompt(
  point: KnowledgePoint,
  question: string,
  screen: ScreenContext | null = null,
): string {
  const lines = [
    `知识点（第 ${point.no} 章）：${point.title}`,
    `这一屏的疑问句：${point.question}`,
    ...(point.definition ? [`定义：${trimTo(point.definition, 120)}`] : []),
  ]
  const summary = screen?.conclusion?.trim() || point.summary?.trim() || ''
  if (summary) lines.push(`本站这一节的结论：${trimTo(summary, 180)}`)
  if (point.failNote) lines.push(`这一档失效的地方：${point.failNote}`)
  if (screen) {
    const params = screen.params.filter((param) => param.value).slice(0, 4)
    if (params.length > 0) {
      lines.push(`用户此刻的滑块：${params.map((param) => `${param.label}=${param.value}`).join('；')}`)
    }
    const readouts = screen.readouts.filter((row) => row.value).slice(0, 3)
    if (readouts.length > 0) {
      lines.push(`这一屏的读数：${readouts.map((row) => `${row.label} = ${row.value}`).join('；')}`)
    }
    const figure = screen.figure
    if (figure) {
      const series = figure.series.map((name) => name.trim()).filter(Boolean).slice(0, 3)
      const axes = [
        figure.xLabel ? `横轴 ${figure.xLabel}` : '',
        figure.yLabel ? `纵轴 ${figure.yLabel}` : '',
      ].filter(Boolean)
      if (axes.length > 0 || series.length > 0) {
        const parts = [...axes]
        if (series.length > 0) parts.push(`画的是 ${series.join('、')}`)
        lines.push(`这一屏的图：${parts.join('；')}`)
      }
    }
  }
  lines.push(`用户问：${question}`)
  lines.push('请按上面的要求讲这一段。')
  return lines.join('\n')
}

export type AskExplain = (prompt: string, system: string) => Promise<
  { status: 'ok'; content: string } | { status: 'offline' } | { status: 'error'; message: string }
>

export async function explainFor(
  point: KnowledgePoint,
  question: string,
  ask: AskExplain = (prompt, system) => askText(prompt, system, { format: 'text' }),
  screen: ScreenContext | null = null,
): Promise<ExplainReply> {
  let reply: Awaited<ReturnType<AskExplain>>
  try {
    reply = await ask(buildExplainPrompt(point, question, screen), EXPLAIN_SYSTEM_PROMPT)
  } catch {
    return { status: 'error' }
  }
  if (reply.status !== 'ok') return { status: reply.status === 'offline' ? 'offline' : 'error' }
  const text = reply.content.trim()
  if (!text) return { status: 'error' }
  return { status: 'ok', text }
}

export function explainLine(point: KnowledgePoint, text: string): string {
  return `讲解（依据：《${point.title}》）：${text}`
}
/**
 * 实验台没有知识点条目时的第二层：这一屏就是上下文，问什么讲什么。
 * 页面没登记（比如首页）就当作没有这一层，不调用模型。
 */
export function buildScreenPrompt(screen: ScreenContext, question: string): string {
  const lines = [`用户在「${screen.title}」这一页提问。`]
  const params = screen.params.filter((param) => param.value).slice(0, 4)
  if (params.length > 0) {
    lines.push(`眼前的滑块：${params.map((param) => `${param.label}=${param.value}`).join('；')}`)
  }
  const readouts = screen.readouts.filter((row) => row.value).slice(0, 3)
  if (readouts.length > 0) {
    lines.push(`眼前的读数：${readouts.map((row) => `${row.label} = ${row.value}`).join('；')}`)
  }
  lines.push(`用户问：${question}`)
  lines.push('请按上面的要求讲这一屏。')
  return lines.join('\n')
}

export async function explainScreen(
  question: string,
  ask: AskExplain = (prompt, system) => askText(prompt, system, { format: 'text' }),
  screen: ScreenContext | null = null,
): Promise<ExplainReply> {
  if (screen === null) return { status: 'offline' }
  let reply: Awaited<ReturnType<AskExplain>>
  try {
    reply = await ask(buildScreenPrompt(screen, question), EXPLAIN_SYSTEM_PROMPT)
  } catch {
    return { status: 'error' }
  }
  if (reply.status !== 'ok') return { status: reply.status === 'offline' ? 'offline' : 'error' }
  const text = reply.content.trim()
  if (!text) return { status: 'error' }
  return { status: 'ok', text }
}

export function screenExplainLine(text: string): string {
  return `讲解（这一屏）：${text}`
}

/**
 * 哪几种本地回答值得再要一段模型讲解。
 * 只答内容题：导航（换一屏）与考点（先让学生自己想）不该被讲解提前代答，
 * 闲聊与没命中也没有可依据的条目。
 */
const EXPLAINABLE_KINDS: readonly string[] = ['hit', 'detail']

export function shouldExplain(kind: string): boolean {
  return EXPLAINABLE_KINDS.includes(kind)
}

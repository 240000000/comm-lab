import { searchKnowledge } from '../course/knowledgeSearch.ts'

/**
 * 答题前的「先查本站」：把命中的那条知识点整理成可以粘进提示词的资料。
 *
 * 检索层（knowledgeSearch）的判据是「第一名明显强才作答」，返回的是单条命中，
 * 所以这里不做 top-k 拼接：只把这条知识点的疑问句、结论与「这一档为什么失效」
 * 压成三行交给模型，并要求它在推导里写明依据。没有命中就返回空串——
 * 宁可让模型只看图，也不要塞一段没头没尾的「参考资料」。
 *
 * 这段文字是纯函数产物，能离线单测；发不发出去由调用方决定。
 */
export type KnowledgeCitation = {
  /** 地址栏 `kp=` 的值，形如 `6-isi` */
  id: string
  no: number
  title: string
  /** 命中的词，界面上写「因为你的问题里有『眼图』」 */
  words: string[]
}

export type KnowledgeContext = {
  text: string
  citation: KnowledgeCitation | null
}

/** 提示词里资料段的字数上限：太长会把题面挤到后面，模型反而漏看。 */
export const MAX_KNOWLEDGE_CHARS = 700

export function buildKnowledgeContext(query: string): KnowledgeContext {
  const trimmed = query.trim()
  if (!trimmed) return { text: '', citation: null }

  const hit = searchKnowledge(trimmed)
  if (!hit) return { text: '', citation: null }

  const { point } = hit
  const words = hit.words.slice(0, 6)
  const lines = [
    `本站知识点命中：第 ${point.no} 章《${point.title}》${words.length > 0 ? `（命中词：${words.join('、')}）` : ''}。`,
    `这条的疑问句：${point.question}`,
    `这一节的结论：${point.summary}`,
    `这一档失效的地方：${point.failNote}`,
    '与本题相关就优先采用这里的定义与失效条件，并在 steps 里写一句「依据：<标题>」；无关不要硬套。',
  ]
  const text = lines.join('\n')

  return {
    text: text.length > MAX_KNOWLEDGE_CHARS ? `${text.slice(0, MAX_KNOWLEDGE_CHARS - 1)}…` : text,
    citation: { id: point.id, no: point.no, title: point.title, words },
  }
}

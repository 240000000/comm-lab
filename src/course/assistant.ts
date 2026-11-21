import { KNOWLEDGE_POINTS, KNOWLEDGE_TOTAL } from './knowledge.ts'
import { hitReason, searchKnowledge } from './knowledgeSearch.ts'

/**
 * 数字人这一层的「嘴」：把问题变成一句话。
 * 命中知识点就回一句带编号的话，并把「打开这一屏」的地址一并给出；
 * 没命中就老实说没找到，不编答案——外头要接模型，是下一层的事。
 */
export type AssistantAnswer =
  | { kind: 'hit'; text: string; href: string; pointId: string }
  | { kind: 'miss'; text: string }

export const ASSISTANT_MISS =
  `这个我没在 ${KNOWLEDGE_TOTAL} 个知识点里找到对得上的。往下翻「功能模块」，或者直接去课程视图一屏一屏看。`

export function answerFor(query: string): AssistantAnswer {
  const q = query.trim()
  if (!q) return { kind: 'miss', text: '你想问哪一章的事？' }
  const hit = searchKnowledge(q, KNOWLEDGE_POINTS)
  if (!hit) return { kind: 'miss', text: ASSISTANT_MISS }
  const { point } = hit
  return {
    kind: 'hit',
    pointId: point.id,
    text: `${point.title}（第 ${point.no} 章）：${hitReason(hit)}`,
    href: `#/course?no=${point.no}&kp=${point.id}`,
  }
}

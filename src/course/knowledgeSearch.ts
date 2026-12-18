import { KNOWLEDGE_POINTS, type KnowledgePoint } from './knowledge.ts'
import { SYNONYM_GROUPS } from './synonyms.ts'

/**
 * 数字人「先查自己」的那一层。
 *
 * 课程的每条知识点都带着一句疑问句和一句「这一档为什么失效」，
 * 用户问的那句话，多半就是某条知识点的疑问句换了个说法。所以先在这
 * 按词面匹配，命中就直接给答案 + 一个能点进去的入口；命不中才
 * 交给外头的答题接口，接口也不通就老实说只能答知识点里的问。
 *
 * 匹配用二元组（bigram）：中文按两字切，英文数字按词切。不用分词库，
 * 也不用 BM25 —— 4 KB 的纯函数比引一个依赖稳。
 * 换个说法也不一定漏：问句里出现同义词表（synonyms.ts）里的任一词，
 * 同组其它词的二元组会一并补进查询（比如 BER → 误码率、CP → 循环前缀）。
 */

export type KnowledgeField = 'title' | 'question' | 'failNote'

export type KnowledgeHit = {
  point: KnowledgePoint
  score: number
  /** 命中的是哪个字段，界面上要写「因为你的问题里有『眼图』」。 */
  field: KnowledgeField
  /** 真正命中的词，原样回给用户看。 */
  words: string[]
}

const FIELD_WEIGHT: Record<KnowledgeField, number> = {
  title: 3,
  question: 2,
  failNote: 1,
}

/** 只在「第一名明显比第二名强」时才作答：分差不够就当没命中。 */
const MIN_SCORE = 3
const AMBIGUOUS_RATIO = 1.25

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^\p{Script=Han}a-z0-9]+/gu, '')
}

function grams(text: string): string[] {
  const flat = normalize(text)
  const out: string[] = []
  let han = ''
  let latin = ''
  const flushHan = () => {
    if (han.length > 1) for (let i = 0; i + 1 < han.length; i += 1) out.push(han.slice(i, i + 2))
    han = ''
  }
  const flushLatin = () => {
    // 拉丁/数字整段当一个词，单字符（比如「a」）不要。
    if (latin.length > 1) out.push(latin)
    latin = ''
  }
  for (const ch of flat) {
    if (/\p{Script=Han}/u.test(ch)) {
      flushLatin()
      han += ch
    } else {
      flushHan()
      latin += ch
    }
  }
  flushHan()
  flushLatin()
  return [...new Set(out)]
}

/** 口语里的虚词二元组：不参与打分，否则「为什么」三个字就能把分数顶上去。 */
const STOP = new Set([
  '为什', '什么', '么会', '怎么', '么样', '多少', '哪些', '么时', '时候',
  '可以', '能不', '不能', '是否', '不是', '这个', '那个', '一下', '请问', '帮我',
])

function overlap(queryGrams: string[], text: string): string[] {
  const flat = normalize(text)
  return queryGrams.filter((gram) => flat.includes(gram))
}

/** 问句里是否提到某个词：中文按包含，英文/缩写按整词（免得 am 命中 same）。 */
function mentions(flatQuery: string, rawQuery: string, term: string): boolean {
  const flat = normalize(term)
  if (!flat) return false
  if (/^[a-z0-9]+$/.test(flat)) {
    return rawQuery.toLowerCase().split(/[^a-z0-9]+/).includes(flat)
  }
  return flatQuery.includes(flat)
}

/** 查询词表（测试也直接看它）：原始二元组 + 命中同义词组后补进来的组内其它词。 */
export function expandQueryGrams(query: string): string[] {
  const flat = normalize(query)
  const out = new Set(grams(query))
  for (const group of SYNONYM_GROUPS) {
    if (!group.some((term) => mentions(flat, query, term))) continue
    for (const term of group) {
      for (const gram of grams(term)) out.add(gram)
    }
  }
  return [...out]
}

/**
 * 在知识点里找最像的那一条。找不到、或者有两个一样像的，都返回 null：
 * 宁可让上层去调接口，也不要瞎指一条。
 */
export function searchKnowledge(
  query: string,
  points: readonly KnowledgePoint[] = KNOWLEDGE_POINTS,
): KnowledgeHit | null {
  const queryGrams = expandQueryGrams(query).filter((gram) => !STOP.has(gram))
  if (queryGrams.length === 0) return null

  const scored = points.map((point) => {
    const fields: KnowledgeField[] = ['title', 'question', 'failNote']
    let best: { score: number; field: KnowledgeField; words: string[] } = {
      score: 0,
      field: 'title',
      words: [],
    }
    for (const field of fields) {
      const words = overlap(queryGrams, point[field])
      const score = words.length * FIELD_WEIGHT[field]
      if (score > best.score) best = { score, field, words }
    }
    return { point, ...best }
  })

  scored.sort((a, b) => b.score - a.score)
  const top = scored[0]
  if (!top || top.score < MIN_SCORE) return null
  const second = scored[1]
  if (second && second.score > 0 && top.score < second.score * AMBIGUOUS_RATIO) return null

  return { point: top.point, score: top.score, field: top.field, words: top.words }
}

/** 命中时给用户看的一句话，不带结论，只交代「我是从哪儿认出来的」。 */
export function hitReason(hit: KnowledgeHit): string {
  const where = hit.field === 'title' ? '标题' : hit.field === 'question' ? '问题' : '反例'
  const words = hit.words.slice(0, 3).join('、')
  return `这条知识点的${where}里有「${words}」`
}

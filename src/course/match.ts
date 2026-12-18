/**
 * 章名 → 主题标识的匹配（纯函数，没有任何副作用）。
 *
 * 用途：拿到一行目录页上的章名（教材原字、可能带「第三章」前缀、可能夹空格和标点），
 * 判断它说的是本项目 13 章仿真里的哪一章。匹配不上就老老实实返回 null，
 * 不许「差不多就当它命中」——猜错一章比不认更糟。
 *
 * 打分规则：命中的关键词越长分越高（长词更具体）；整条章名与某个关键词完全一样
 * 额外加 1000 分，优先级最高。同一个主题命中多个写法时取自己最分高的那条，
 * 跨主题比较时若分数与词长都一样，取关键词表里靠前的那个（保证同一输入永远同一结果）。
 */

export type MatchResult = {
  /** 命中的主题标识，等于 course.ts 里那一章的 `no`。 */
  topicId: string
  /** 命中的分数：关键词长度，整条完全相同再加 1000；模糊命中是字面重合度 × 1000。 */
  score: number
  /** 近似匹配：章名不是关键词原样，而是差一两个字（错字、漏字）；界面要如实标「近似」。 */
  approximate?: boolean
  /**
   * 命中的关键词原文（最多三个），用来解释「凭哪几个词认成这一章」。
   *
   * 只放能指认这一章的词；同一主题命中多个词时取自己最分高的那几条。
   * 匹配不上的章名没有 hits——这里不编造理由。
   */
  hits: string[]
}

/** 关键词表：一条写法对应一个主题，同一主题可以有多种写法。 */
type Keyword = {
  word: string
  topicId: string
}

/** 整条章名与关键词完全一致时的加分，比任何长度都高。 */
const EXACT_BONUS = 1000

/**
 * 关键词表。
 *
 * 第一组是《通信原理》13 章的原名；后面几组是《信号与系统》《信息论与编码》
 * 里能真正映射到现有仿真的章名写法，以及教材里常见的同义叫法。
 * 词只加「能指认这一章」的，不加「很多章都沾边」的——泛词会让无关章名误命中。
 */
const KEYWORDS: Keyword[] = [
  // 第 1 章 绪论
  { word: '绪论', topicId: '1' },
  { word: '引论', topicId: '1' },
  { word: '绪言', topicId: '1' },
  { word: '概述', topicId: '1' },

  // 第 2 章 确知信号
  { word: '确知信号', topicId: '2' },
  { word: '确定性信号', topicId: '2' },
  { word: '信号分析', topicId: '2' },

  // 第 3 章 随机过程
  { word: '随机过程', topicId: '3' },
  { word: '随机信号', topicId: '3' },
  { word: '平稳随机', topicId: '3' },
  { word: '窄带随机', topicId: '3' },
  { word: '白噪声', topicId: '3' },

  // 第 4 章 信道
  { word: '信道模型', topicId: '4' },
  { word: '信道容量', topicId: '4' },
  { word: '恒参信道', topicId: '4' },
  { word: '随参信道', topicId: '4' },
  { word: '信道', topicId: '4' },
  { word: '通道', topicId: '4' },

  // 第 5 章 模拟调制系统
  { word: '模拟调制系统', topicId: '5' },
  { word: '模拟调制', topicId: '5' },
  { word: '角度调制', topicId: '5' },
  { word: '幅度调制', topicId: '5' },
  { word: '双边带', topicId: '5' },
  { word: '单边带', topicId: '5' },
  { word: '残留边带', topicId: '5' },
  { word: '调幅', topicId: '5' },
  { word: '调频', topicId: '5' },

  // 第 6 章 数字基带传输系统
  { word: '数字基带传输系统', topicId: '6' },
  { word: '数字基带传输', topicId: '6' },
  { word: '基带传输', topicId: '6' },
  { word: '线路码型', topicId: '6' },
  { word: '码间串扰', topicId: '6' },
  { word: '升余弦', topicId: '6' },
  { word: '眼图', topicId: '6' },
  { word: '基带', topicId: '6' },

  // 第 7 章 数字带通传输系统
  { word: '数字带通传输系统', topicId: '7' },
  { word: '数字带通传输', topicId: '7' },
  { word: '带通传输', topicId: '7' },
  { word: '频带传输', topicId: '7' },
  { word: '2dpsk', topicId: '7' },
  { word: '2psk', topicId: '7' },
  { word: '2fsk', topicId: '7' },
  { word: '2ask', topicId: '7' },
  { word: '键控', topicId: '7' },

  // 第 8 章 新型数字带通调制技术
  { word: '新型数字带通调制技术', topicId: '8' },
  { word: '新型数字带通调制', topicId: '8' },
  { word: '数字带通调制', topicId: '8' },
  { word: '正交幅度调制', topicId: '8' },
  { word: '正交频分复用', topicId: '8' },
  { word: '最小频移键控', topicId: '8' },
  { word: 'ofdm', topicId: '8' },
  { word: 'qam', topicId: '8' },
  { word: 'msk', topicId: '8' },

  // 第 9 章 数字信号的最佳接收
  { word: '数字信号的最佳接收', topicId: '9' },
  { word: '最佳接收机', topicId: '9' },
  { word: '最佳接收', topicId: '9' },
  { word: '匹配滤波器', topicId: '9' },
  { word: '匹配滤波', topicId: '9' },
  { word: '最大似然', topicId: '9' },

  // 第 10 章 信源编码
  { word: '信源编码', topicId: '10' },
  { word: '脉冲编码调制', topicId: '10' },
  { word: '抽样定理', topicId: '10' },
  { word: '增量调制', topicId: '10' },
  { word: '量化', topicId: '10' },
  { word: 'pcm', topicId: '10' },
  { word: 'a律', topicId: '10' },

  // 第 11 章 差错控制编码
  { word: '差错控制编码', topicId: '11' },
  { word: '差错控制', topicId: '11' },
  { word: '纠错编码', topicId: '11' },
  { word: '信道编码', topicId: '11' },
  { word: '线性分组码', topicId: '11' },
  { word: '汉明码', topicId: '11' },
  { word: '卷积码', topicId: '11' },
  { word: '循环码', topicId: '11' },
  { word: '检错', topicId: '11' },

  // 第 12 章 正交编码与伪随机序列
  { word: '正交编码与伪随机序列', topicId: '12' },
  { word: '伪随机序列', topicId: '12' },
  { word: '正交编码', topicId: '12' },
  { word: 'm序列', topicId: '12' },
  { word: '伪随机', topicId: '12' },
  { word: '沃尔什', topicId: '12' },
  { word: '巴克码', topicId: '12' },
  { word: '扩频', topicId: '12' },

  // 第 13 章 同步原理
  { word: '同步原理', topicId: '13' },
  { word: '载波同步', topicId: '13' },
  { word: '位同步', topicId: '13' },
  { word: '群同步', topicId: '13' },
  { word: '帧同步', topicId: '13' },
  { word: '网同步', topicId: '13' },
  { word: '同步', topicId: '13' },
]

/** 去掉「第X章 / 第X节 / 第X部分」前缀，再去掉空白与标点，只留能比对的字。 */
function normalize(rawTitle: string): string {
  return rawTitle
    .trim()
    .toLowerCase()
    .replace(/^第[一二三四五六七八九十百零〇\d]+(章|节|部分)/, '')
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

/** 关键词与输入都在归一化后的形态上比较，所以关键词表里存小写。`label` 留着原字，好往界面上写。 */
type NormalizedKeyword = {
  word: string
  label: string
  topicId: string
}

const NORMALIZED_KEYWORDS: NormalizedKeyword[] = KEYWORDS.map(({ word, topicId }) => ({
  word: normalize(word),
  label: word,
  topicId,
}))

function scoreOf(text: string, word: string): number {
  if (word.length < 2) return 0
  if (text === word) return EXACT_BONUS + word.length
  return text.includes(word) ? word.length : 0
}

/**
 * 拿一行章名去匹配主题。
 *
 * @returns 命中时返回主题标识与分数；匹配不上返回 null（不硬凑）。
 */
export function matchChapter(rawTitle: string): MatchResult | null {
  const text = normalize(rawTitle)
  if (!text) return null

  let best: { topicId: string; score: number; length: number } | null = null
  // 每个主题各自攒一份命中证据：分数与词长都记下来，最后按同一把尺子排序。
  const evidence = new Map<string, { label: string; score: number; length: number }[]>()
  for (const { word, label, topicId } of NORMALIZED_KEYWORDS) {
    const score = scoreOf(text, word)
    if (score === 0) continue
    const list = evidence.get(topicId) ?? []
    list.push({ label, score, length: word.length })
    evidence.set(topicId, list)
    // 分数一样时取更长的词；词长也一样就保留先出现的（表序即优先级）。
    if (!best || score > best.score || (score === best.score && word.length > best.length)) {
      best = { topicId, score, length: word.length }
    }
  }

  if (!best) return approximateMatch(text)
  const hits = (evidence.get(best.topicId) ?? [])
    .sort((left, right) => right.score - left.score || right.length - left.length)
    .slice(0, 3)
    .map((item) => item.label)
  return { topicId: best.topicId, score: best.score, hits }
}

/** 模糊命中只比长度 ≥4 的关键词，短词（信道、基带）太容易撞。 */
const FUZZY_MIN_LENGTH = 4
/** 字集合的 Dice 系数门槛：0.75 相当于 8 个字的章名错一两个字。 */
const FUZZY_DICE = 0.75
/** 第一名要比第二名高出这么多，否则宁可不认。 */
const FUZZY_MARGIN = 0.1

/** 两个字串的字集合 Dice：2|A∩B|/(|A|+|B|)，不看顺序，只数共同的字。 */
function charDice(left: string, right: string): number {
  const a = new Set(left)
  const b = new Set(right)
  let common = 0
  for (const char of a) if (b.has(char)) common += 1
  return (2 * common) / (a.size + b.size)
}

/**
 * 近似匹配：关键词一个字都对不上时，试一次「错字/漏字」兜底。
 *
 * 只认字集合重合度高、且明显甩开第二名的情形（例如「数字基带传榆系统」→ 第 6 章）；
 * 重合度不够或两个主题咬得紧就返回 null——猜错一章比不认更糟。
 */
function approximateMatch(text: string): MatchResult | null {
  const bestByTopic = new Map<string, { dice: number; label: string }>()
  for (const { word, label, topicId } of NORMALIZED_KEYWORDS) {
    if (word.length < FUZZY_MIN_LENGTH) continue
    const dice = charDice(text, word)
    const prev = bestByTopic.get(topicId)
    if (!prev || dice > prev.dice) bestByTopic.set(topicId, { dice, label })
  }
  const ranked = [...bestByTopic.entries()]
    .map(([topicId, value]) => ({ topicId, ...value }))
    .sort((left, right) => right.dice - left.dice)
  const first = ranked[0]
  if (!first || first.dice < FUZZY_DICE) return null
  const second = ranked[1]
  if (second && first.dice - second.dice < FUZZY_MARGIN) return null
  // 近似命中要说「近似」：分数用 0–1000 的整数，不混进精确命中的 1000+ 档。
  return { topicId: first.topicId, score: Math.round(first.dice * 1000), hits: [first.label], approximate: true }
}

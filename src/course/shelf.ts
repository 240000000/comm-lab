/**
 * 书架：课程视图这一屏背后「现在用的是哪本书」。
 *
 * 一本书 = 标题 + 一列章。每章记四样：目录上的章号、原字标题、认到的主题、
 * 认出来时凭的哪几个词。这四样足够把「为什么这章能玩、那章不能玩」摊开讲清楚，
 * 也多一个字都不留。R93 起目录会存进浏览器的 IndexedDB（见 shelfDb.ts），
 * 这里仍然只是数据与纯函数：不碰 DOM、不碰 `localStorage`、不读文件。
 */

import { chapterByNo } from '../core/course.ts'
import { MIN_MARGIN, MIN_SCORE } from '../answer/locate.ts'
import { MIN_BODY_HITS, bodyHitsLine, scoreBody, scoreTopic, type BodyScore } from './concepts.ts'
import { presetsForChapter, type CoursePresetId } from './presets.ts'
import type { OutlinedBook, OutlineEntry } from './pdfOutline.ts'
import { assignTopics, groupSections } from './sections.ts'
import { BOOK_COMMUNICATION } from './syllabus.ts'

/** 一章的正文摘要：这一轮判定功能覆盖，看的就是它。 */
export type ChapterBody = {
  /** 最多 3000 字；整章不落盘，够算词频就行。 */
  text: string
  /** 正文从哪来——文字层还是 OCR，界面照实写，不把 OCR 说成文字层。 */
  source: 'text-layer' | 'ocr'
  /** 证据的页码：数字版写页码范围 p.79–84，扫描版写第 N 页 OCR。 */
  pages: string
}

/** 书架上的一章：目录上长什么样，以及它认到了哪一章。 */
export type ShelfChapter = {
  /** 目录上的章号，读不出来是 null。 */
  no: number | null
  /** 目录上的原字标题。 */
  rawTitle: string
  /** 认到的主题标识（= course.ts 里那一章的 no），认不到是 null。 */
  topicId: string | null
  /** 认出来时凭的关键词，最多三个；认不到就是空数组。 */
  hits: string[]
  /** 章名是近似认出来的（错字、漏字差一两个字）。 */
  approximate?: boolean
  /** 这一章是靠哪几条节名认出来的（R90）；章名认的章没有这个字段。 */
  sectionHits?: string[]
  /** 这一章在 PDF 里的起始页；导入时从书签读，读不出来是 null。 */
  page?: number | null
  /** R126：这一章的正文摘要，没读过正文的书没有这一项。 */
  body?: ChapterBody
}

/** 书架上的一本书。 */
export type ShelfBook = {
  id: string
  title: string
  chapters: ShelfChapter[]
}

/** 默认那本书的 id：内置书不许删，切换时也靠它认回默认。 */
export const DEFAULT_BOOK_ID = BOOK_COMMUNICATION.id

/** 默认那本书在界面上怎么写。教材原名只有一个「通信原理」，版本号是给人看的。 */
export const DEFAULT_SHELF_TITLE = '通信原理（第 7 版）'

/** 认不到主题的章，标题后面跟这一句。 */
export const MISSING_MATCH = '未识别到对应模型'

/** 没覆盖的章统一一句话说清，不写「即将支持」这类空头支票。 */
export const UNCOVERED_NOTE =
  '本书这部分暂未覆盖，识别不出来的章不提供只能看的假仿真。'

/** 账单：这本书一共几章、几章能玩、剩下几章不能。 */
export type ShelfBill = {
  total: number
  playable: number
  uncovered: number
}

/** 默认书架：内置那本《通信原理》，13 章都是手写的，所以没有命中证据。 */
export function defaultShelfBook(): ShelfBook {
  return {
    id: BOOK_COMMUNICATION.id,
    title: DEFAULT_SHELF_TITLE,
    chapters: BOOK_COMMUNICATION.chapters.map((chapter) => ({
      no: chapter.no,
      rawTitle: chapter.rawTitle,
      topicId: chapter.topicId,
      hits: [],
    })),
  }
}

/** 把刚解析出来的目录包成书架上的一本。 */
export function bookFromOutline(title: string, outline: OutlinedBook, id: string): ShelfBook {
  return {
    id,
    title,
    chapters: outline.chapters.map((chapter) => ({
      no: chapter.no,
      rawTitle: chapter.rawTitle,
      topicId: chapter.topicId,
      hits: chapter.hits,
      ...(chapter.approximate ? { approximate: true } : {}),
      page: chapter.page,
    })),
  }
}

/**
 * R90 的新路：从三级目录条目包成书架上的一本。
 *
 * 归属规则全在 sections.ts 里（节名投票 ≥2 条才算、否则退章名），这里只做搬运，
 * 所以「凭什么认这一章」和「怎么裁决抢主题」两件事在测试里能分开钉。
 */
export function bookFromSections(title: string, entries: OutlineEntry[], id: string): ShelfBook {
  const pages = chapterPages(entries)
  return {
    id,
    title,
    chapters: assignTopics(groupSections(entries)).map((chapter) => ({
      no: chapter.no,
      rawTitle: chapter.rawTitle,
      topicId: chapter.topicId,
      hits: chapter.hits,
      ...(chapter.approximate ? { approximate: true } : {}),
      sectionHits: chapter.sectionHits,
      page:
        pages.get(chapter.no === null ? `title:${chapter.rawTitle}` : `no:${chapter.no}`) ?? null,
    })),
  }
}

/** 章级条目的页码表：有章号按章号，没章号按原字标题。 */
function chapterPages(entries: OutlineEntry[]): Map<string, number> {
  const pages = new Map<string, number>()
  for (const entry of entries) {
    if ((entry.depth ?? 0) !== 0) continue
    if (typeof entry.page !== 'number' || entry.page < 1) continue
    const key =
      entry.chapterNo === null || entry.chapterNo === undefined
        ? `title:${entry.rawTitle}`
        : `no:${entry.chapterNo}`
    if (!pages.has(key)) pages.set(key, entry.page)
  }
  return pages
}

/** 这一章对应的是不是真有一屏能玩（主题存在且 course.ts 里确实有那一章）。 */
export function isPlayable(chapter: ShelfChapter): boolean {
  if (!chapter.topicId) return false
  return chapterByNo(Number(chapter.topicId)) !== undefined
}

/** 数账单。总数、能玩的、剩下的——三个数加起来必须等于总数。 */
export function billOf(book: ShelfBook): ShelfBill {
  const playable = book.chapters.filter(isPlayable).length
  return {
    total: book.chapters.length,
    playable,
    uncovered: book.chapters.length - playable,
  }
}

/**
 * 一章的匹配证据，直接可以印在账单上。
 *
 * 认到的写「→ 章节名，命中「词」「词」」，节名认的写「→ 章节名，节名命中「5.4.3 小信噪比…」」——
 * 后者才是这一轮想要的：评审查得到底是哪一节把它认出来的。
 * 认不到的只写一句「未识别到对应模型」，不猜「大概是第几章」，猜错比不认更糟。
 */
export function evidenceOf(chapter: ShelfChapter): string {
  if (!isPlayable(chapter)) return MISSING_MATCH
  const topic = chapterByNo(Number(chapter.topicId))!
  const sectionWords = (chapter.sectionHits ?? []).map((word) => `「${word}」`).join('')
  if (sectionWords) return `→ ${topic.title}，节名命中${sectionWords}`
  const words = chapter.hits.map((word) => `「${word}」`).join('')
  if (chapter.approximate) return `→ ${topic.title}，章名近似匹配${words}`
  return words ? `→ ${topic.title}，命中${words}` : `→ ${topic.title}`
}

/** 书架里加一本；同 id 的旧书换掉（重新导入同一份文件不该出现两条）。 */
export function addBook(shelf: ShelfBook[], book: ShelfBook): ShelfBook[] {
  const rest = shelf.filter((item) => item.id !== book.id)
  return [...rest, book]
}

/** 从书架里移除一本；默认那本不许删，书架上至少留一本。 */
export function removeBook(shelf: ShelfBook[], id: string): ShelfBook[] {
  if (id === BOOK_COMMUNICATION.id) return shelf
  const rest = shelf.filter((item) => item.id !== id)
  return rest.length > 0 ? rest : shelf
}

/** 按 id 取书；id 不在书架上就退回第一本，保证界面上永远有一本可用。 */
export function bookById(shelf: ShelfBook[], id: string | null): ShelfBook {
  const found = id ? shelf.find((item) => item.id === id) : undefined
  return found ?? shelf[0]
}

/** 页码夹紧：任何来源的页码都落到 1..pageCount。 */
export function clampPage(page: number, pageCount: number): number {
  const total = Math.max(1, Math.floor(Number.isFinite(pageCount) ? pageCount : 1))
  if (!Number.isFinite(page)) return 1
  return Math.min(total, Math.max(1, Math.round(page)))
}

/** 章到页：这一章在 PDF 里的起始页；没有记录就给 1（真正的夹紧在 PdfPane 里按 numPages 做）。 */
export function chapterPage(book: ShelfBook, no: number | null): number {
  if (no === null) return 1
  const chapter = book.chapters.find((item) => item.topicId === String(no) || item.no === no)
  const page = chapter?.page
  return typeof page === 'number' && page >= 1 ? Math.round(page) : 1
}

/** 给新导入的书一个不撞车的 id。 */
export function nextBookId(shelf: ShelfBook[]): string {
  let index = 1
  while (shelf.some((item) => item.id === `imported-${index}`)) index += 1
  return `imported-${index}`
}

/**
 * 扩展模式那张功能模块表的行轴：13 条功能，固定不变。
 *
 * 行轴固定、不跟着书走，是因为这张表想回答的问题不是「这本书有什么」，而是
 * 「这个作品覆盖了通信原理的哪些功能、这本书又对上了哪些」。书换成一本只认得出
 * 两章的外文书，行数还是 13 行，变的只是状态列——覆盖的少了，一眼就能看出来。
 *
 * `no` 就是课程视图那一章的章号：点一行就去那一章，取了书也照样能点。
 */
export type ModuleFunction = {
  /** 对应课程视图的章号（1–13）。 */
  no: number
  /** 这一行对应本章的哪个档位：a 是默认档，b 是对照档。 */
  preset: CoursePresetId
  /** 功能名，一行一条。 */
  name: string
  /** 档名（默认档 / 几乎必然 / 64QAM …）。 */
  label: string
}

/** 13 条功能名，行轴用；档位从 `COURSE_PRESETS` 取，两边不会写岔。 */
const MODULE_NAMES: Record<number, string> = {
  1: '信息量与熵',
  2: '确知信号的能量谱与功率谱',
  3: '各态历经与统计平均',
  4: '信道容量与香农公式',
  5: '模拟调制的噪声性能',
  6: '眼图与码间串扰',
  7: '2ASK·2FSK·2PSK 的误码率',
  8: 'QAM 与 OFDM 的谱效率',
  9: '最佳接收与匹配滤波',
  10: '抽样、量化与 PCM',
  11: '汉明码的纠错能力',
  12: 'm 序列与正交编码',
  13: '锁相环的锁定',
}

/** 26 行 = 13 章 × 两档。顺序按章号走，同章里 a 在前、b 在后。 */
export const MODULE_FUNCTIONS: ModuleFunction[] = Object.entries(MODULE_NAMES).flatMap(([key, name]) =>
  presetsForChapter(Number(key)).map((tier) => ({
    no: Number(key),
    preset: tier.id,
    name,
    label: tier.label,
  })),
)

/** 本书没有识别到这一条功能时，状态格里给的那句话。 */
export const MISSING_FUNCTION = '本书未涉及'

/** 未涉及的那一行还能点，鼠标停上去说清楚点进去看到的是什么。 */
export const MISSING_FUNCTION_HINT = '本书未识别到这一章，仍可进入默认示例'

/** 这一行是靠什么认下来的：正文、标题兜底，还是根本没认出来。 */
export type CoverageBasis = 'body' | 'title' | 'none'

/** 功能模块表的一行：一条功能 + 本书里承担它的那一章（没有就是 null）。 */
export type CoverageRow = {
  /** 功能对应的课程视图章号。 */
  no: number
  /** 这一行是本章的哪一档。 */
  preset: CoursePresetId
  /** 功能名。 */
  name: string
  /** 档名。 */
  label: string
  /** 本书里接住这条功能的章；没接住就是 null。 */
  chapter: ShelfChapter | null
  /** 凭什么是它：正文命中 / 仅标题兜底 / 本书未涉及。 */
  basis: CoverageBasis
  /** 正文命中时留底，界面拿它写「『香农』12 次」。 */
  body: BodyScore | null
  /** 依据全文（含来源与页码），进单元格的 title，也印在状态下面一行。 */
  title: string
}

/** 13 条功能里本书覆盖了几条、剩下几条，以及书里还有几章认不出来。 */
export type Coverage = {
  /** 覆盖的功能条数（正文命中 + 仅标题兜底）。 */
  covered: number
  /** 其中真正读过正文、正文命中接住的条数。 */
  fromBody: number
  /** 其中只靠章名接住、正文没认到的条数。 */
  fromTitle: number
  /** 未涉及的功能条数。 */
  missing: number
  /** 本书里认不出模型的章数（这些章不占功能行，但要在表底交代一句）。 */
  unknown: number
  rows: CoverageRow[]
}

/** 正文依据：命中词 + 来源 + 页码，一句能印在界面上、也能查证的话。 */
export function bodyEvidence(chapter: ShelfChapter, body: BodyScore): string {
  const from = chapter.body
  const source = from?.source === 'ocr' ? 'OCR 文字' : '文字层'
  const pages = from?.pages ?? ''
  const tail = pages ? `（${source}，${pages}）` : `（${source}）`
  const words = bodyHitsLine(body.hits)
  if (!words) return `正文命中本功能${tail}`
  return `正文命中${words}${tail}`
}

/**
 * 把一本书的章摊到 26 个档位（13 章 × 两档）上。
 *
 * R126 起判定顺序换成「先读正文、再看章名」：正文的 Top1 分数过 `MIN_SCORE`、
 * 且领先第二名过 `MIN_MARGIN` 才算数（常数复用 `src/answer/locate.ts`，本轮没调）；
 * 正文不够才退回章名/节名，并且明写「仅按标题，未读正文」——兜底可以，但不许装成读过。
 * 反例守卫：与通信无关的书没有一章正文的词频能过这两条线，覆盖数就是 0。
 */
/** 正文打分的主题标识是 `ch04` 这种写法，功能清单里只有 04 这个数。 */
function topicNo(topicId: string | number): number {
  if (typeof topicId === 'number') return topicId
  const digits = topicId.replace(/\D/g, '')
  return digits ? Number(digits) : -1
}

export function coverageOf(book: ShelfBook | null): Coverage {
  // 没导入书时面板照样是 26 行（行轴是功能，不是书），全部落成灰点。
  // R135：面板改成常显 26 行的清单后，未导入书的空态也要有一份完整的行数据，
  // 否则组件里到处 `coverage?.` 会散成一地可选链。
  if (!book) {
    const empty: CoverageRow[] = MODULE_FUNCTIONS.map((item) => ({
      no: item.no,
      preset: item.preset,
      name: item.name,
      label: item.label,
      chapter: null,
      basis: 'none',
      body: null,
      title: MISSING_FUNCTION_HINT,
    }))
    return {
      covered: 0,
      fromBody: 0,
      fromTitle: 0,
      missing: empty.length,
      unknown: 0,
      rows: empty,
    }
  }

  const read = book.chapters
    .map((chapter) => ({ chapter, body: chapter.body ? scoreBody(chapter.body.text) : null }))
    .filter((item) => item.body !== null)

  const rows: CoverageRow[] = MODULE_FUNCTIONS.map((item) => {
    const hit =
      read.find(
        (entry) =>
          entry.body !== null &&
          topicNo(entry.body.topicId) === item.no &&
          entry.body.score >= MIN_SCORE &&
          entry.body.margin >= MIN_MARGIN &&
          entry.body.total >= MIN_BODY_HITS,
      ) ?? null
    // 扫描版没有整页文字层可用，只有章首页那一段 OCR；单靠词频容易让「绪论」抢走
    // 每一章（信道/带宽/噪声这些词每章都提）。所以扫描版另走一条：章号已经由
    // 「第 N 页 · N.1」这类标题锁定，正文只要够 MIN_SCORE 分就认，不再要求领先。
    const hinted =
      read.find(
        (entry) =>
          entry.chapter.body?.source === 'ocr' &&
          entry.chapter.topicId === String(item.no) &&
          scoreTopic(entry.chapter.body.text, `ch${String(item.no).padStart(2, '0')}`).total >=
            MIN_BODY_HITS,
      ) ?? null
    if (!hit && hinted && hinted.chapter.body) {
      const scored = scoreTopic(hinted.chapter.body.text, `ch${String(item.no).padStart(2, '0')}`)
      const body: BodyScore = {
        topicId: `ch${String(item.no).padStart(2, '0')}`,
        score: scored.score,
        runnerUp: 0,
        margin: scored.score,
        total: scored.total,
        hits: scored.hits.slice(0, 5),
      }
      return {
        no: item.no,
        preset: item.preset,
        name: item.name,
        label: item.label,
        chapter: hinted.chapter,
        basis: 'body',
        body,
        title: bodyEvidence(hinted.chapter, body),
      }
    }
    if (hit && hit.body) {
      return {
        no: item.no,
        preset: item.preset,
        name: item.name,
        label: item.label,
        chapter: hit.chapter,
        basis: 'body',
        body: hit.body,
        title: bodyEvidence(hit.chapter, hit.body),
      }
    }
    // 兜底也要有凭据：只有「章名/节名里真出现了这一章的概念词」才算按标题认下。
    // 早先只看 topicId（= 章号），任何一本 13 章的书都会被认成全覆盖——与通信无关的
    // 预算教材也能刷出 13/13，正是这轮要堵的反例。
    const trusted = book.id === DEFAULT_BOOK_ID
    const chapter =
      book.chapters.find(
        (entry) =>
          entry.topicId === String(item.no) &&
          isPlayable(entry) &&
          (trusted || (entry.hits?.length ?? 0) > 0 || (entry.sectionHits?.length ?? 0) > 0),
      ) ?? null
    if (chapter) {
      // R127：正文读过但取样太薄（命中总次数不到 10）时，话要说准——不是「没认到」，
      // 是「取样不足」，别把抽样不够说成书上没讲。
      const thin = chapter.body !== undefined && (scoreBody(chapter.body.text)?.total ?? 0) < MIN_BODY_HITS
      const lead = thin
        ? '正文取样不足，仅按标题：'
        : chapter.body !== undefined
          ? '正文没认到本功能，按标题兜底：'
          : '仅按标题，未读正文：'
      return {
        no: item.no,
        preset: item.preset,
        name: item.name,
        label: item.label,
        chapter,
        basis: 'title',
        body: null,
        title: `${lead}${evidenceOf(chapter)}`,
      }
    }
    return {
      no: item.no,
      preset: item.preset,
      name: item.name,
      label: item.label,
      chapter: null,
      basis: 'none',
      body: null,
      title: MISSING_FUNCTION_HINT,
    }
  })
  const fromBody = rows.filter((row) => row.basis === 'body').length
  const fromTitle = rows.filter((row) => row.basis === 'title').length
  return {
    covered: fromBody + fromTitle,
    fromBody,
    fromTitle,
    missing: rows.length - fromBody - fromTitle,
    unknown: book.chapters.filter((chapter) => !isPlayable(chapter)).length,
    rows,
  }
}

/**
 * 稳定书号：文件名 + 字节数 + 前 4 KB 的 SHA-256 前 8 字节。
 * 同一个文件不管导入几次都落到同一个 id，OCR 缓存与正文结果才能命中。
 */
export async function stableBookId(fileName: string, bytes: Uint8Array): Promise<string> {
  const head = bytes.subarray(0, 4096)
  const prefix = new TextEncoder().encode(`${fileName}\u0000${bytes.byteLength}\u0000`)
  const merged = new Uint8Array(prefix.length + head.length)
  merged.set(prefix, 0)
  merged.set(head, prefix.length)
  const digest = await crypto.subtle.digest('SHA-256', merged)
  return Array.from(new Uint8Array(digest).slice(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** 书架占用一览：面板上的容量提示与批量清理按钮按它显示。 */
export type ShelfFootprint = {
  /** 书架上一共几本（含内置那本）。 */
  total: number
  /** 导入进来的书（不含内置那本）。 */
  imported: number
  /** 本机还存着原文件的书数。 */
  originals: number
  /** 原文件一共多少字节。 */
  originalBytes: number
}

export function shelfFootprint(books: ShelfBook[], pdfBytes: Record<string, number>): ShelfFootprint {
  let originals = 0
  let originalBytes = 0
  for (const book of books) {
    if (book.id === DEFAULT_BOOK_ID) continue
    const bytes = pdfBytes[book.id]
    if (typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0) {
      originals += 1
      originalBytes += bytes
    }
  }
  return {
    total: books.length,
    imported: books.filter((book) => book.id !== DEFAULT_BOOK_ID).length,
    originals,
    originalBytes,
  }
}

/** 体积告警线：原文件合计超过 500 MB 就提醒清理（浏览器配额常见几百 MB 到几 GB）。 */
export const SHELF_BYTES_WARN = 500 * 1024 * 1024

/** 容量提示：没超线返回 null，界面上就不多一句话。 */
export function shelfSpaceHint(footprint: ShelfFootprint): string | null {
  if (footprint.originalBytes < SHELF_BYTES_WARN) return null
  return `原文件合计已超 ${Math.round(footprint.originalBytes / (1024 * 1024))} MB，浏览器配额可能吃紧，建议清掉不用的原件`
}

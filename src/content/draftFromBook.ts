/**
 * R727：导入课本之后，按章给这本书起一份「可拖的交互草稿」。
 *
 * 背景：导入一本 PDF 原来只做「目录 → 章节 → 匹配内置《通信原理》13 章实验」，
 * 认不出的章如实写「未覆盖」，不会凭空变出新实验。这没错，但用户拿到一本新教材时，
 * 除了「未覆盖」三个字什么也拖不了。这一层把「目录」再往前推一步：
 * 每一章生成一屏合法的 PackPoint，写进本机内容包，换课页立刻能打开、能拖滑块。
 *
 * 边界写死在文案里：公式、曲线、结论、理论要点与反例都带 TODO，是**草稿**，
 * 不是假装读懂了教材。真正的公式要作者（或内容包流水线）填；引擎一行不改。
 */
import type { CoursePack, PackPoint } from './schema.ts'
import type { ShelfBook, ShelfChapter } from '../course/shelf.ts'

/** 草稿包统一前缀，免得与仓库里的包或交换进来的包撞 id。 */
export const DRAFT_PACK_PREFIX = 'draft-'
/** 文案里反复出现的标记，UI 与测试都认它。 */
export const DRAFT_MARK = '草稿'
export const TODO_MARK = 'TODO'

/** 书架 id → 合法的包 id（小写字母、数字、连字符）。 */
export function draftPackId(bookId: string): string {
  const clean = (bookId ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${DRAFT_PACK_PREFIX}${clean || 'imported'}`
}

/** 章标题：目录里的原字标题优先，读不出来就退回章号，不编造章名。 */
export function chapterTitleOf(chapter: ShelfChapter): string {
  const text = (chapter.rawTitle ?? '').trim()
  if (text) return text
  return chapter.no === null ? '未命名章' : `第 ${chapter.no} 章`
}

/** 一章一屏：字段全部合法，但内容全是占位，TODO 明写在哪儿等作者填。 */
export function draftPointOf(
  chapter: ShelfChapter,
  no: number,
  packId: string,
  bookTitle: string,
): PackPoint {
  const title = chapterTitleOf(chapter)
  const short = title.length > 24 ? `${title.slice(0, 24)}…` : title
  return {
    id: `${packId}-ch${no}`,
    no,
    title: `${short}（${DRAFT_MARK}）`,
    question: `「${short}」这一章要用哪条公式讲清楚？（${DRAFT_MARK}：公式与反例待作者补）？`,
    origin: { book: bookTitle, chapter: title },
    params: [{ key: 'k', label: '占位系数 k', min: 1, max: 10, step: 1, unit: '', default: 2 }],
    figure: {
      xLabel: '输入 x',
      yLabel: '输出 y',
      from: '0',
      to: '10',
      count: 121,
      curves: [
        { label: 'y = kx（占位）', expr: 'k*x' },
        { label: 'y = x', expr: 'x', dashed: true },
      ],
    },
    readouts: [
      {
        label: 'x=1 处的 y',
        expr: 'k',
        digits: 2,
        answer: true,
        hint: `${DRAFT_MARK}占位读数：k 是这一屏唯一能拖的量`,
      },
      { label: '与 y=x 的差', expr: 'k-1', digits: 2 },
    ],
    conclusion: `${TODO_MARK}：把这一章的真实公式、曲线与结论填进来；当前 y=kx 只是让${DRAFT_MARK}能拖起来的占位。`,
    theory: {
      definition: `${TODO_MARK}：这一章的核心概念还没写（${DRAFT_MARK}）。`,
      formula: `${TODO_MARK}：待填公式`,
      magnitude: `${TODO_MARK}：待填量级`,
    },
    handsOn: ['拖 k 看占位曲线怎么动', '把 k 拨到 1，看反例档'],
    fail: {
      params: { k: 1 },
      when: 'k<=1',
      note: `${TODO_MARK}：待填反例；当前只是把占位系数拨到 1 让两条线重合。`,
    },
  }
}

/** 一本书 → 一份本机内容包草稿；没有章就不生成（宁可没有，也不给空壳）。 */
export function draftPackFromBook(book: ShelfBook): CoursePack | null {
  if (!book || book.chapters.length === 0) return null
  const id = draftPackId(book.id)
  const count = book.chapters.length
  return {
    schema: 1,
    id,
    major: '导入教材',
    course: book.title,
    textbook: book.title,
    title: `${book.title} · 按章生成的交互${DRAFT_MARK}`,
    subtitle: `${count} 章 → ${count} 屏，可拖；公式与反例待填`,
    source: `由「${book.title}」的目录按章生成，不改动原书`,
    points: book.chapters.map((chapter, index) => draftPointOf(chapter, index + 1, id, book.title)),
  }
}

/** R732：一次送进模型的课本书正文上限（按字数算，不是字节）。 */
export const LLM_BOOK_TEXT_LIMIT = 60_000

export interface BookSectionForModel {
  title: string
  text: string
}

export interface BookSectionsForModel {
  sections: BookSectionForModel[]
  chars: number
  totalChapters: number
  truncated: boolean
}

/** R733：把有正文字层的章抽成「标题 + 正文」小节；空白章与没抽出正文的章跳过。 */
export function bookSectionsForModel(
  book: Pick<ShelfBook, 'chapters'>,
  limit: number = LLM_BOOK_TEXT_LIMIT,
): BookSectionsForModel | null {
  const sections: BookSectionForModel[] = []
  let chars = 0
  let totalChapters = 0
  let truncated = false
  for (const chapter of book.chapters) {
    const body = chapter.body?.text.trim()
    if (!body) continue
    totalChapters += 1
    const title = chapterTitleOf(chapter)
    const head = `【${title}】\n`
    const room = limit - chars - head.length
    if (room <= 0) {
      truncated = true
      continue
    }
    const piece = body.length > room ? body.slice(0, room) : body
    if (piece.length < body.length) truncated = true
    sections.push({ title, text: piece })
    chars += head.length + piece.length
  }
  if (sections.length === 0) return null
  return { sections, chars, totalChapters, truncated }
}

export interface BookTextForModel {
  text: string
  chapters: string[]
  chars: number
  totalChapters: number
  truncated: boolean
}

export function bookTextForModel(
  book: Pick<ShelfBook, 'chapters'>,
  limit: number = LLM_BOOK_TEXT_LIMIT,
): BookTextForModel | null {
  const got = bookSectionsForModel(book, limit)
  if (!got) return null
  const text = got.sections.map((section) => `【${section.title}】\n${section.text}`).join('\n\n')
  return {
    text,
    chapters: got.sections.map((section) => section.title),
    chars: text.length,
    totalChapters: got.totalChapters,
    truncated: got.truncated,
  }
}

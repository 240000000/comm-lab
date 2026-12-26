import type { ShelfBook } from '../course/shelf'
import type { ChapterScan } from '../course/chapterOcr'

/** R735：导入扫描版课本时，先在本机 OCR 各章开头几页，再交给模型生成可交互屏。 */
export type OcrBookProgress = (note: string) => void

export interface OcrBookDeps {
  readCache: (bookId: string) => Promise<ChapterScan[] | null>
  writeCache: (bookId: string, scans: ChapterScan[]) => Promise<void>
  recognize: (
    book: ShelfBook,
    blob: Blob,
    onProgress?: OcrBookProgress,
  ) => Promise<{ ok: true; scans: ChapterScan[] } | { ok: false; message: string }>
  attach: (book: ShelfBook, scans: ChapterScan[]) => { book: ShelfBook; short: number[] }
}

export type OcrBookResult = {
  ok: boolean
  book: ShelfBook
  message: string
  fromCache: boolean
  chapters: number
}

function hasTextLayer(book: ShelfBook): boolean {
  return book.chapters.some((chapter) => (chapter.body?.text ?? '').trim().length > 0)
}

/** 扫描版（没有文字层、但有章首页页码）才需要导入期 OCR。 */
export function bookNeedsOcr(book: ShelfBook): boolean {
  return (
    !hasTextLayer(book) &&
    book.chapters.some((chapter) => typeof chapter.page === 'number' && chapter.page >= 1)
  )
}

async function browserDeps(): Promise<OcrBookDeps> {
  const [{ scanCacheKey, parseScanCache }, { readOcrText, saveOcrText }, { attachOcrBodies }] =
    await Promise.all([
      import('../course/scanCache.ts'),
      import('../course/shelfDb.ts'),
      import('../course/chapterBody.ts'),
    ])
  return {
    readCache: async (bookId) => {
      const raw = await readOcrText(scanCacheKey(bookId)).catch(() => null)
      return parseScanCache(raw)
    },
    writeCache: async (bookId, scans) => {
      await saveOcrText(scanCacheKey(bookId), JSON.stringify(scans))
    },
    recognize: async (book, blob, report) => {
      const { recognizeChapterHeads } = await import('../course/chapterOcr.ts')
      return recognizeChapterHeads(book.id, blob, book.chapters, (progress) => {
        report?.(
          `扫描版没有文字层，正在本机 OCR 第 ${Math.min(progress.done + 1, progress.total)}/${progress.total} 章（第 ${progress.chapterNo} 章，原 PDF 不上传）…`,
        )
      })
    },
    attach: attachOcrBodies,
  }
}

/**
 * 对没有正文字层的课本跑本机 OCR（优先用扫过缓存），返回挂了 OCR 正文的书。
 * 不联网；认出的文字是否发模型由调用方（勾了「一键做成可交互屏」）决定。
 */
export async function ocrBookForModel(
  book: ShelfBook,
  blob: Blob,
  onProgress?: OcrBookProgress,
  injected?: Partial<OcrBookDeps>,
): Promise<OcrBookResult> {
  const deps: OcrBookDeps = { ...(await browserDeps()), ...injected }
  let scans: ChapterScan[] | null = null
  if (deps.readCache) {
    scans = await deps.readCache(book.id).catch(() => null)
  }
  let fromCache = Boolean(scans && scans.length > 0)
  if (!scans || scans.length === 0) {
    onProgress?.(`《${book.title}》没有正文字层，正在本机 OCR 各章开头几页（原 PDF 不上传）…`)
    let outcome: { ok: true; scans: ChapterScan[] } | { ok: false; message: string }
    try {
      outcome = await deps.recognize(book, blob, onProgress)
    } catch (error) {
      return {
        ok: false,
        book,
        message: `扫描版 OCR 没成：${error instanceof Error ? error.message : String(error)}`,
        fromCache: false,
        chapters: 0,
      }
    }
    if (!outcome.ok) {
      return {
        ok: false,
        book,
        message: `扫描版 OCR 没成：${outcome.message}`,
        fromCache: false,
        chapters: 0,
      }
    }
    scans = outcome.scans
    fromCache = false
    await deps.writeCache(book.id, scans).catch(() => {})
  }
  const attached = deps.attach(book, scans)
  const chapters = attached.book.chapters.filter(
    (chapter) => (chapter.body?.text ?? '').trim().length > 0,
  ).length
  if (chapters === 0) {
    return {
      ok: false,
      book: attached.book,
      message: `扫描版 OCR 没认出可用文字（${attached.short.length}/${book.chapters.length} 章过短），只按目录生成草稿`,
      fromCache,
      chapters: 0,
    }
  }
  const message = `扫描版 OCR 认出 ${chapters}/${book.chapters.length} 章文字${fromCache ? '（本机缓存）' : ''}，接着把认出的字分批交模型`
  onProgress?.(message)
  return { ok: true, book: attached.book, message, fromCache, chapters }
}

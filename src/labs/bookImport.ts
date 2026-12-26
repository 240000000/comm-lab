/**
 * 首页书架用的「选一个 PDF → 认出一本书」。
 *
 * 流程与课程视图里那段一致：只读书签树与前几页文字层，认出来的章交给 bookFromSections。
 * 解析层整套懒加载——pdfjs 与关键词表只有真的选了文件才进客户端。
 *
 * 失败只说人话，不谈实现：三种情况各有各的说法，不合并成「导入失败」。
 */
import { bookFromSections, type ShelfBook } from '../course/shelf.ts'
import { attachTextLayer } from '../course/chapterBody.ts'

export const MAX_PDF_BYTES = 250 * 1024 * 1024

export const NOT_PDF_MESSAGE = '这里只认 PDF，选一个 .pdf 文件试试。'
export const TOO_LARGE_MESSAGE = '这本超过 250 MB，请换一本'
export const NO_OUTLINE_MESSAGE =
  '这本没读出目录，也没有可用的文字层；请到课程视图右上角的「导入」跑一遍本机 OCR，或手动粘目录'
/** 书签条数不少却一条章级都没有：只按页码平铺的书签不是目录。 */
export const NO_CHAPTER_MESSAGE =
  '这本的书签只是页码，不是章名；请到课程视图右上角的「导入」跑一遍本机 OCR，或手动粘目录'
export const BROKEN_MESSAGE = '这本 PDF 打不开或已加密，换一本试试'

export type BookImportResult =
  | { ok: true; book: ShelfBook }
  | { ok: false; message: string }

export type BookImportState =
  | { status: 'idle' }
  | { status: 'parsing'; fileName: string }
  | { status: 'failed'; fileName: string; message: string }

/** 读一个文件；成功就还给调用方一本可以进书架的书，失败只还一句人话。 */
export async function readBookFile(file: File, id: string): Promise<BookImportResult> {
  if (!/\.pdf$/i.test(file.name)) return { ok: false, message: NOT_PDF_MESSAGE }
  if (file.size > MAX_PDF_BYTES) return { ok: false, message: TOO_LARGE_MESSAGE }

  const outline = await import('../course/pdfOutline.ts')
  try {
    const bytes = await file.arrayBuffer()
    // pdf.js 会把传进去的 ArrayBuffer 转移走（直接变 detached），所以书签用副本、
    // 文字层留原件——否则第二步 `new Uint8Array(bytes)` 会当场抛 detached ArrayBuffer。
    const entries = await outline.parsePdfOutline(bytes.slice(0))
    if (entries.length === 0) return { ok: false, message: NO_OUTLINE_MESSAGE }
    // 354 条「1」「2」「3」这样的页码书签不是目录：解析层已经把它退到文字层了，
    // 这里再钉一道，免得 groupSections 收不到章级条目、往书架里塞一本 0 章的书。
    if (!outline.hasChapterEntries(entries)) return { ok: false, message: NO_CHAPTER_MESSAGE }
    const title = file.name.replace(/\.pdf$/i, '')
    let book = bookFromSections(title, entries, id)
    if (book.chapters.length === 0) return { ok: false, message: NO_CHAPTER_MESSAGE }
    // R126：覆盖判据要看正文，所以这里顺手把文字层按章切片；读不到就退回只按标题，
    // 界面会写明「仅按标题，未读正文」——兜底可以说，但不能装成读过。
    try {
      const { readPdfText } = await import('../course/pdfText.ts')
      const { text, destroy } = await readPdfText(new Uint8Array(bytes))
      try {
        book = attachTextLayer(book, text.pages)
      } finally {
        await destroy()
      }
    } catch (error) {
      console.warn('[R126] 文字层没读成，这一本只能按标题认', error)
    }
    return { ok: true, book }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof outline.PdfOutlineError ? error.message : BROKEN_MESSAGE,
    }
  }
}

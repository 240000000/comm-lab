/**
 * 文字稿进书架：Markdown / SRT / VTT / TXT。
 *
 * 切章用的是命令行那条管线里的同一批纯函数（`src/content/ingest.ts`）——
 * 浏览器里能直接跑，因为那一层不碰 `node:fs`。切出来的章节标题再交给
 * `bookFromSections` 按关键词认课程主题，认不出来的章照旧能读，只是不挂知识点。
 */
import { bookFromSections, type ShelfBook } from '../course/shelf.ts'
import type { OutlineEntry } from '../course/pdfOutline.ts'
import { outlineFromMarkdown, outlineFromSrt, outlineFromVtt } from '../content/ingest.ts'

export const MAX_TEXT_BYTES = 12 * 1024 * 1024
export const TOO_LARGE_TEXT_MESSAGE = '这份文字稿超过 12 MB，先拆小一点再传'

function outlineOf(name: string, text: string) {
  const lower = name.toLowerCase()
  if (lower.endsWith('.srt')) return outlineFromSrt(text)
  if (lower.endsWith('.vtt')) return outlineFromVtt(text)
  return outlineFromMarkdown(text)
}

/** 认不出任何章节就返回 null，由调用方说人话；不要硬造一本空书。 */
export function bookFromText(name: string, text: string, id: string): ShelfBook | null {
  const outline = outlineOf(name, text)
  if (outline.chapters.length === 0) return null
  const entries: OutlineEntry[] = outline.chapters.map((chapter) => ({
    rawTitle: chapter.title,
    page: null,
    depth: 0,
  }))
  const title = name.replace(/\.[^.]+$/, '').trim() || '未命名的文字稿'
  return bookFromSections(title, entries, id)
}

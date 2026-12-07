/**
 * 知识点出处：从书稿导入时自动带上「哪本书、哪一章」，页面在标题下显示「出自 …」。
 *
 * 只做拼字与清洗，不碰文件；书/章名中间的空行与书名号在这里统一。
 */
import type { PackOrigin } from "./schema.ts";

function clean(text: string | undefined): string {
  return (text ?? "").trim();
}

/** 书上写的书名，去掉自带的《》，拼字时统一补一次。 */
function bareBook(book: string): string {
  return book.replace(/^《/, "").replace(/》$/, "").trim();
}

/** 把书/章/节/页拼成一个出处：空的丢掉，一个都没有就不带出处。 */
export function originFrom(
  book?: string,
  chapter?: string,
  section?: string,
  page?: string,
): PackOrigin | undefined {
  const origin: PackOrigin = {};
  const b = clean(book);
  if (b) origin.book = b;
  const c = clean(chapter);
  if (c) origin.chapter = c;
  const s = clean(section);
  if (s) origin.section = s;
  const p = clean(page);
  if (p) origin.page = p;
  return Object.keys(origin).length > 0 ? origin : undefined;
}

/** 显示用的出处：「《书》 · 第 1 章 · 第 12 页」；没有出处返回空串。 */
export function originLabel(origin?: PackOrigin | null): string {
  if (!origin) return "";
  const parts: string[] = [];
  const book = clean(origin.book);
  if (book) parts.push(`《${bareBook(book)}》`);
  const chapter = clean(origin.chapter);
  if (chapter) parts.push(chapter);
  const section = clean(origin.section);
  if (section) parts.push(section);
  const page = clean(origin.page);
  if (page) parts.push(`第 ${page} 页`);
  return parts.join(" · ");
}

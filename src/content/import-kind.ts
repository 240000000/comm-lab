// 一个入口要同时接住两样东西：一本书（要能读），一个课包（要能拖）。
// 分类只认扩展名，不读内容——读内容失败时的错应该落在具体的解析器上，
// 那里才知道是 PDF 坏了还是 JSON 少了一个键，说出来才有用。

export type ImportKind = 'pack' | 'book' | 'text' | 'media' | 'unknown'

export interface ImportPlan {
  kind: ImportKind
  /** 面板上给这类文件起的名字。 */
  label: string
  /** 选完文件之后会发生什么，一句话；不认识的文件也要说清支持哪些。 */
  hint: string
  /** 这个入口收不收它。 */
  accepted: boolean
}

const PACK_EXT = new Set(['json'])
const BOOK_EXT = new Set(['pdf', 'pptx'])
const TEXT_EXT = new Set(['md', 'markdown', 'srt', 'vtt', 'txt'])
const MEDIA_EXT = new Set(['mp3', 'mp4', 'm4a', 'wav', 'mov'])

export function extensionOf(name: string): string {
  const hit = /\.([a-z0-9]+)$/i.exec(name.trim())
  return hit ? hit[1].toLowerCase() : ''
}

export function classifyImport(name: string): ImportKind {
  const ext = extensionOf(name)
  if (PACK_EXT.has(ext)) return 'pack'
  if (BOOK_EXT.has(ext)) return 'book'
  if (TEXT_EXT.has(ext)) return 'text'
  if (MEDIA_EXT.has(ext)) return 'media'
  return 'unknown'
}

/** 面板上那句提示与 input 的 accept 都从这里取，免得两处各写一份、改一处漏一处。 */
export function importPlan(name: string): ImportPlan {
  switch (classifyImport(name)) {
    case 'pack':
      return {
        kind: 'pack',
        label: '课包',
        hint: '读 JSON、逐条校验，存进这台机器，之后在「换一门课」里就能打开',
        accepted: true,
      }
    case 'book':
      return {
        kind: 'book',
        label: '教材',
        hint: '识别目录，变成一本可读的书；认出章后还会按章生成一份能拖的交互草稿（公式与反例待填）。扫描件请在课程视图右上角「导入」里跑本机 OCR 或手动粘目录。PPTX 请先用 npm run content:ingest 转',
        accepted: true,
      }
    case 'text':
      return {
        kind: 'text',
        label: '文字稿',
        hint: '按标题切章节，变成一本可读的书；勾了书架上的「用模型一键做成可交互屏」且配了模型端点时，正文还会交给模型生成过五项体检的可拖屏（待人工复核）；有正文字层的课本 PDF 同样走这条',
        accepted: true,
      }
    case 'media':
      return {
        kind: 'media',
        label: '音视频',
        hint: '浏览器里不做转写：先转成 SRT / VTT 再拖进来，或者用 npm run content:ingest 读同名字幕',
        accepted: false,
      }
    default:
      return {
        kind: 'unknown',
        label: '不认识的文件',
        hint: '收 PDF、PPTX、MD、SRT、VTT、TXT，以及导出的课包 JSON',
        accepted: false,
      }
  }
}

/** 面板上写死的 accept 与提示都从这份清单生成。 */
export const IMPORT_ACCEPT = '.pdf,.md,.srt,.vtt,.txt,.json'

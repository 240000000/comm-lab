/**
 * 书架面板：一行一本，状态写清楚「目录存了没、原文件存了没」。
 *
 * 这一层只吃 props、不自己持状态：读盘、落盘、导入都在 shelfStore / shelfDb 里，
 * 面板负责的是把它看见的东西照实说——包括失败那一行原话。
 */
import { useEffect, useState, type ChangeEvent } from 'react'
import { IMPORT_ACCEPT } from '../content/import-kind'

import { DEFAULT_BOOK_ID, billOf, shelfFootprint, shelfSpaceHint, type ShelfBook } from '../course/shelf.ts'
import { formatBytes } from '../course/shelfDb.ts'
import { shelfStatusOf } from '../course/shelfStore.ts'
import { bookLocalPackIds, listLocalPacks } from '../content/localPacks'
import type { BookImportState } from './bookImport.ts'

type ShelfPanelProps = {
  books: ShelfBook[]
  activeId: string
  importState: BookImportState
  ready: boolean
  storedIds: string[]
  pdfBytes: Record<string, number>
  keepPdf: boolean
  savingName: string | null
  persistNote: string | null
  onPick: (id: string) => void
  onRemove: (id: string) => void
  onClearPdf: (id: string) => void
  onClearAllPdfs: () => void
  onRemoveImported: () => void
  onImport: (file: File) => void
  onToggleKeepPdf: (next: boolean) => void
  /** R730：一键全自动开关，默认关；勾上才把正文发到配置的模型端点。 */
  llmAuto: boolean
  llmNote: string | null
  /** R732：模型还在答，文件入口先禁用，免得一份没跑完又塞一份。 */
  llmBusy?: boolean
  onToggleLlmAuto: (next: boolean) => void
}

export function ShelfPanel({
  books,
  activeId,
  importState,
  ready,
  storedIds,
  pdfBytes,
  keepPdf,
  savingName,
  persistNote,
  onPick,
  onRemove,
  onClearPdf,
  onClearAllPdfs,
  onRemoveImported,
  onImport,
  onToggleKeepPdf,
  llmAuto,
  llmNote,
  llmBusy = false,
  onToggleLlmAuto,
}: ShelfPanelProps) {
  const footprint = shelfFootprint(books, pdfBytes)
  const spaceHint = shelfSpaceHint(footprint)
  // R136：示例教材走同一条导入链路——先取回随包发出去的 PDF，再当成用户选的文件交出去。
  // 这样「载入示例教材」不会绕过任何解析步骤，跑出来的覆盖报告与真书导入完全同源。
  const [sampleNote, setSampleNote] = useState<string | null>(null)
  // R735：把这本书的本机模型屏数量读出来，书架行不再一律显示「可玩 0」。
  const [modelScreens, setModelScreens] = useState<Record<string, number>>({})

  useEffect(() => {
    let live = true
    const byPackId = new Map(books.map((book) => [bookLocalPackIds(book.id)[1], book.id]))
    listLocalPacks()
      .then((entries) => {
        if (!live) return
        const next: Record<string, number> = {}
        for (const entry of entries) {
          const bookId = byPackId.get(entry.id)
          if (bookId && entry.points > 0) next[bookId] = entry.points
        }
        setModelScreens(next)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [books, llmNote, llmBusy])
  const loadSample = async () => {
    if (sampleNote === '正在取回示例教材…') return
    if (llmBusy) return
    setSampleNote('正在取回示例教材…')
    try {
      const url = `${import.meta.env.BASE_URL}sample-textbook.pdf`
      const response = await fetch(url)
      if (!response.ok) throw new Error(`${response.status}`)
      const blob = await response.blob()
      setSampleNote(null)
      onImport(new File([blob], '通信原理示例教材.pdf', { type: 'application/pdf' }))
    } catch (error) {
      setSampleNote(`示例教材取不回来：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const pickFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onImport(file)
  }

  return (
    <section className="shelf-panel" aria-label="书架">
      <header className="shelf-head">
        <h2 className="shelf-title">书架</h2>
        <label className="shelf-import">
          <input className="shelf-file" type="file" accept={IMPORT_ACCEPT} onChange={pickFile} disabled={llmBusy} />
          导入：一本书，或者一个课包
        </label>
        <button className="shelf-sample" type="button" onClick={loadSample} disabled={llmBusy}>
          载入示例教材
        </button>
        <a className="limits-hint" href="#/limits?part=import">
          已知限制 · 查看
        </a>
      </header>

      <label className="shelf-toggle">
        <input
          type="checkbox"
          checked={keepPdf}
          onChange={(event) => onToggleKeepPdf(event.target.checked)}
        />
        导入时同时保存原文件
      </label>

      <label className="shelf-keep">
        <input
          type="checkbox"
          checked={llmAuto}
          onChange={(event) => onToggleLlmAuto(event.target.checked)}
        />
        用模型把文字稿 / 课本正文一键做成可交互屏（需先配模型端点）
      </label>
      <p className="shelf-hint">
        勾上后导入 Markdown / TXT 文字稿、带正文的课本 PDF，或扫描版课本时，正文会发到 public/answer-config.json 配的端点（扫描版先在本机 OCR 各章开头几页，原 PDF 不上传；认出的章首文字才发给模型）。模型生成的屏要过五项体检，每屏标注「模型生成，待人工复核」，只存进这台机器的本机内容包。没配端点就明说离线，其余导入照旧不发正文。
      </p>

      <p className="shelf-hint">
        PDF / PPTX / 文字稿变成一本可读的书；别人导出的课包 JSON 逐条校验后存在本机，打开就能拖。
      </p>

      <ul className="shelf-list">
        {books.map((book) => {
          const bill = billOf(book)
          const model = modelScreens[book.id] ?? 0
          const active = book.id === activeId
          const status = shelfStatusOf(book.id, { ready, storedIds, pdfBytes })
          return (
            <li key={book.id} className={active ? 'shelf-row on' : 'shelf-row'}>
              <button
                type="button"
                className="shelf-pick"
                aria-current={active ? 'true' : undefined}
                aria-label={`进入《${book.title}》的课程视图`}
                onClick={() => onPick(book.id)}
              >
                <span className="shelf-book">{book.title}</span>
                <span className="shelf-counts">
                  {bill.total} 章 · 可玩 {bill.playable + model}
                  {model > 0 ? `（模型 ${model} 屏待复核）` : ''} · 未覆盖 {bill.uncovered}
                </span>
                <span className="shelf-status">{status}</span>
                <span className="shelf-enter">进入 →</span>
              </button>
              {model > 0 && (
                <a className="shelf-model-link" href={`#/pack?id=${encodeURIComponent(bookLocalPackIds(book.id)[1])}`}>
                  看模型屏 →
                </a>
              )}
              <span className="shelf-actions">
                {pdfBytes[book.id] ? (
                  <button
                    type="button"
                    className="shelf-clear"
                    aria-label={`清除《${book.title}》在本机存的原文件`}
                    onClick={() => onClearPdf(book.id)}
                  >
                    清除原件
                  </button>
                ) : null}
                {book.id === DEFAULT_BOOK_ID ? (
                  <span className="shelf-default">默认</span>
                ) : (
                  <button
                    type="button"
                    className="shelf-drop"
                    aria-label={`把《${book.title}》从书架移除，并删掉本机副本`}
                    onClick={() => onRemove(book.id)}
                  >
                    删除本机副本
                  </button>
                )}
              </span>
            </li>
          )
        })}
      </ul>

      {footprint.originals > 0 || footprint.imported > 0 ? (
        <div className="shelf-batch" aria-label="容量与批量清理">
          <span className="shelf-usage">
            本机书架 {footprint.total} 本（导入 {footprint.imported} 本）· 原文件 {footprint.originals} 份，共{' '}
            {formatBytes(footprint.originalBytes)}
          </span>
          {spaceHint ? (
            <span className="shelf-note bad" role="status">
              {spaceHint}
            </span>
          ) : null}
          {footprint.originals > 0 ? (
            <button type="button" className="shelf-drop" onClick={onClearAllPdfs}>
              清除全部原件
            </button>
          ) : null}
          {footprint.imported > 0 ? (
            <button type="button" className="shelf-drop" onClick={onRemoveImported}>
              清空导入的书
            </button>
          ) : null}
        </div>
      ) : null}

      {savingName ? (
        <p className="shelf-note" role="status">
          正在保存原文件…（{savingName}）
        </p>
      ) : null}
      {importState.status === 'parsing' ? (
        <p className="shelf-note" role="status">
          正在读《{importState.fileName}》的目录…
        </p>
      ) : null}
      {importState.status === 'failed' ? (
        <p className="shelf-note bad" role="alert">
          {importState.message}
        </p>
      ) : null}
      {persistNote ? (
        <p className="shelf-note bad" role="status">
          {persistNote}
        </p>
      ) : null}
      {llmNote ? (
        <p className="shelf-note" role="status">
          {llmNote}
        </p>
      ) : null}

      {sampleNote ? <p className="shelf-note">{sampleNote}</p> : null}
      <p className="shelf-memory">
        书架存在这台机器的浏览器里（IndexedDB）：目录随时读，原文件按上面的开关决定存不存；都不上传。
      </p>

      {/* 这句话原来是首页扩展面板下方那行注脚，进课程视图改成点书之后挪进书架底部，一个字没改。 */}
      <p className="shelf-promise">
        默认只读目录、不读正文；PDF 不上传，原文件只存在这台机器的浏览器里（扫描版勾选一键生成时会先在本机 OCR 各章开头几页）。勾了「用模型一键做成可交互屏」时，文字稿、课本的正文字层或 OCR 认出的章节文字才会发到你配置的模型端点。
      </p>
    </section>
  )
}

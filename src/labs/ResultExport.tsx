/**
 * 实验结果的导出按钮：参数与读数存 CSV，本页画布竖着拼成一张 PNG。
 * 导出全在本机完成（Blob + <a download>），不向任何服务发数据。
 */
import { useState } from 'react'
import { resultCsv, stackLayout, type ExportRow } from '../course/resultExport.ts'

/** 画布底色用图文卡片的深色，导出图在浅色查看器里也看得清。 */
const PNG_BG = '#0b1220'

function saveBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

async function composeChartPng(canvases: HTMLCanvasElement[]): Promise<Blob | null> {
  const layout = stackLayout(canvases.map((canvas) => ({ width: canvas.width, height: canvas.height })))
  const out = document.createElement('canvas')
  out.width = layout.width
  out.height = layout.height
  const ctx = out.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = PNG_BG
  ctx.fillRect(0, 0, out.width, out.height)
  canvases.forEach((canvas, index) => {
    const rect = layout.rects[index]!
    ctx.drawImage(canvas, rect.x, rect.y)
  })
  return new Promise((resolve) => out.toBlob((blob) => resolve(blob), 'image/png'))
}

export function ResultExport({
  baseName,
  rows,
  exportImage = true,
}: {
  baseName: string
  rows: ExportRow[]
  exportImage?: boolean
}) {
  const [note, setNote] = useState('')
  return (
    <div className="result-export" role="group" aria-label="导出实验结果">
      <button
        type="button"
        className="result-export-btn"
        onClick={() => {
          const blob = new Blob(['\uFEFF' + resultCsv(rows)], { type: 'text/csv;charset=utf-8' })
          saveBlob(`${baseName}.csv`, blob)
          setNote(`已导出表格：${baseName}.csv`)
        }}
      >
        导出表格 CSV
      </button>
      {exportImage ? (
        <button
          type="button"
          className="result-export-btn"
          onClick={() => {
            void (async () => {
              const canvases = Array.from(document.querySelectorAll<HTMLCanvasElement>('main.lab canvas')).filter(
                (canvas) => canvas.width > 0 && canvas.height > 0,
              )
              if (canvases.length === 0) {
                setNote('这一页没有可导出的图')
                return
              }
              const blob = await composeChartPng(canvases)
              if (!blob) {
                setNote('出图失败：浏览器没有给出图片数据')
                return
              }
              saveBlob(`${baseName}.png`, blob)
              setNote(`已导出图片：${baseName}.png`)
            })()
          }}
        >
          导出图片 PNG
        </button>
      ) : null}
      {note ? (
        <span className="result-export-note" role="status">
          {note}
        </span>
      ) : null}
    </div>
  )
}

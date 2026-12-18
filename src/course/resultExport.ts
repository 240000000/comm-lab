/**
 * 实验结果导出的纯函数：CSV 文本与多张画布的拼接排版。
 *
 * 这里不碰 DOM——页面组件只负责把 Blob 交给浏览器下载；格式与排版放在这里，
 * 才能在 `npm test` 里钉住（引号、逗号、换行、空表、多图居中）。
 */

export type ExportRow = { label: string; value: string };

/** CSV 单元：含逗号、引号或换行时按 RFC 4180 加引号并把引号翻倍。 */
function csvCell(text: string): string {
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** 两列表「项目,值」；UTF-8 BOM 由下载层另加，方便 Excel 直接认中文。 */
export function resultCsv(rows: ExportRow[]): string {
  const lines = ['项目,值', ...rows.map((row) => `${csvCell(row.label)},${csvCell(row.value)}`)];
  return `${lines.join('\n')}\n`;
}

export type CanvasSize = { width: number; height: number };
export type CanvasRect = { x: number; y: number; width: number; height: number };
export type StackLayout = { width: number; height: number; rects: CanvasRect[] };

/** 把几张画布竖着拼成一张图：等宽画布、水平居中、上下左右留白、图间留缝。 */
export function stackLayout(sizes: CanvasSize[], gap = 16, pad = 16): StackLayout {
  const widest = sizes.reduce((max, size) => Math.max(max, size.width), 0);
  const width = widest + pad * 2;
  let y = pad;
  const rects = sizes.map((size) => {
    const rect = { x: Math.floor((width - size.width) / 2), y, width: size.width, height: size.height };
    y += size.height + gap;
    return rect;
  });
  const height = sizes.length === 0 ? pad * 2 : y - gap + pad;
  return { width: sizes.length === 0 ? pad * 2 : width, height, rects };
}

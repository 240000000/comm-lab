/**
 * 学习报告图卡：把一份 StudyReport 排成一张可分享/可打印的 SVG。
 *
 * 纯字符串拼接，不碰 DOM——测试能直接断言文字、转义与尺寸；
 * 页面只负责把 SVG 下载成 .svg，或画到 canvas 再导出 .png。
 */
import type { StudyReport } from './studyReport.ts'
import { formatReportTime } from './studyReport.ts'

export const REPORT_POSTER_WIDTH = 900

const FONT = "'Microsoft YaHei','PingFang SC','Noto Sans SC',sans-serif"
const INK = '#1a1a1a'
const DIM = '#6b6b66'
const BRAND = '#0f766e'
const BRAND_TINT = '#e7f2f0'
const BORDER = '#e8e8e4'
const BG = '#fafaf9'
const SURFACE = '#ffffff'
const WARN = '#b45309'

/** XML 转义：标题、错题原文都可能带 & < > " '。 */
export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** 截到 limit 个字符，超出加省略号（按码点切，不切坏代理对）。 */
function clip(text: string, limit: number): string {
  const chars = [...text.trim().replace(/\s+/g, ' ')]
  return chars.length > limit ? `${chars.slice(0, limit - 1).join('')}…` : chars.join('')
}

const NEXT_LIMIT = 4

/** 图卡高度随「下一步」条数变：头部 380 + 每条 46 + 底边距 40。 */
export function reportPosterHeight(report: StudyReport): number {
  const count = Math.max(1, Math.min(NEXT_LIMIT, report.nextSteps.length))
  return 380 + count * 46 + 40
}

type Tile = { label: string; value: string; note: string }

function tilesOf(report: StudyReport): Tile[] {
  const quizValue = report.quiz.rounds > 0 ? `${report.quiz.percent}%` : '还没做'
  const quizNote =
    report.quiz.rounds > 0
      ? `${report.quiz.rounds} 轮，答对 ${report.quiz.right}/${report.quiz.total}`
      : '课包末尾点「开始挑战」'
  return [
    {
      label: '全站进度',
      value: `${report.overall.seen} / ${report.overall.total}`,
      note: `已看 ${report.overall.percent}% 的屏`,
    },
    {
      label: '掌握度',
      value: `已稳 ${report.mastery.mastered} · 在学 ${report.mastery.learning}`,
      note: `到点该复习 ${report.mastery.due} 屏`,
    },
    {
      label: '近 7 天押题',
      value: `${report.activityTotal} 次`,
      note: '复习队列里按过的次数',
    },
    {
      label: '随堂挑战',
      value: quizValue,
      note: quizNote,
    },
  ]
}

/** 一张 900 宽的报告图卡 SVG；内容全部来自 report，不读外部状态。 */
export function reportPosterSvg(report: StudyReport): string {
  const width = REPORT_POSTER_WIDTH
  const height = reportPosterHeight(report)
  const lines: string[] = []

  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FONT}">`,
  )
  lines.push(`<rect width="${width}" height="${height}" fill="${BG}"/>`)

  // 头部
  lines.push(`<text x="40" y="62" font-size="28" font-weight="600" fill="${INK}">comm-lab 学习报告</text>`)
  lines.push(
    `<text x="40" y="88" font-size="13" fill="${DIM}">生成于 ${escapeXml(formatReportTime(report.at))} · 本机数据，不上传</text>`,
  )

  // 四张总览卡
  const tiles = tilesOf(report)
  const tileW = (width - 72 - 12 * 3) / 4
  tiles.forEach((tile, index) => {
    const x = 36 + index * (tileW + 12)
    const y = 112
    lines.push(
      `<rect x="${x}" y="${y}" width="${tileW}" height="88" rx="12" fill="${SURFACE}" stroke="${BORDER}"/>`,
    )
    lines.push(`<text x="${x + 14}" y="${y + 24}" font-size="12" fill="${DIM}">${escapeXml(tile.label)}</text>`)
    lines.push(
      `<text x="${x + 14}" y="${y + 54}" font-size="20" font-weight="600" fill="${INK}">${escapeXml(tile.value)}</text>`,
    )
    lines.push(`<text x="${x + 14}" y="${y + 76}" font-size="12" fill="${DIM}">${escapeXml(tile.note)}</text>`)
  })

  // 近 7 天条
  const activityY = 228
  lines.push(`<text x="40" y="${activityY + 16}" font-size="15" font-weight="600" fill="${INK}">近 7 天押题</text>`)
  const maxCount = Math.max(1, ...report.activity)
  const baseY = activityY + 108
  const maxBar = 64
  const slot = (width - 80) / 7
  const dayNames = ['6 天前', '5 天前', '4 天前', '3 天前', '2 天前', '昨天', '今天']
  report.activity.forEach((count, index) => {
    const cx = 40 + slot * index + slot / 2
    const barH = Math.round((count / maxCount) * maxBar)
    const barW = 34
    lines.push(
      `<rect x="${Math.round(cx - barW / 2)}" y="${baseY - maxBar}" width="${barW}" height="${maxBar}" rx="6" fill="${BRAND_TINT}"/>`,
    )
    if (barH > 0) {
      lines.push(
        `<rect x="${Math.round(cx - barW / 2)}" y="${baseY - barH}" width="${barW}" height="${barH}" rx="6" fill="${BRAND}"/>`,
      )
    }
    lines.push(
      `<text x="${Math.round(cx)}" y="${baseY - maxBar - 8}" font-size="12" text-anchor="middle" fill="${INK}">${count}</text>`,
    )
    lines.push(
      `<text x="${Math.round(cx)}" y="${baseY + 18}" font-size="11" text-anchor="middle" fill="${DIM}">${dayNames[index] ?? `第 ${index + 1} 天`}</text>`,
    )
  })

  // 下一步
  const nextY = 372
  lines.push(`<text x="40" y="${nextY}" font-size="15" font-weight="600" fill="${INK}">下一步</text>`)
  if (report.nextSteps.length === 0) {
    lines.push(
      `<text x="40" y="${nextY + 30}" font-size="13" fill="${DIM}">暂时没有待办：去任意一份课包看第一屏。</text>`,
    )
  } else {
    report.nextSteps.slice(0, NEXT_LIMIT).forEach((step, index) => {
      const y = nextY + 26 + index * 46
      const tag = step.kind === 'review' ? '复习' : step.kind === 'next' ? '接着看' : '错题'
      const tagBg = step.kind === 'mistake' ? '#fdf3e7' : BRAND_TINT
      const tagInk = step.kind === 'mistake' ? WARN : '#0b5c56'
      lines.push(`<rect x="40" y="${y}" width="56" height="22" rx="11" fill="${tagBg}"/>`)
      lines.push(
        `<text x="68" y="${y + 16}" font-size="12" font-weight="600" text-anchor="middle" fill="${tagInk}">${tag}</text>`,
      )
      lines.push(
        `<text x="108" y="${y + 15}" font-size="14" font-weight="600" fill="${INK}">${escapeXml(clip(step.title, 42))}</text>`,
      )
      lines.push(
        `<text x="108" y="${y + 33}" font-size="12" fill="${DIM}">${escapeXml(clip(step.detail, 72))}</text>`,
      )
    })
  }

  // 页脚
  lines.push(
    `<text x="40" y="${height - 20}" font-size="12" fill="${DIM}">错题本 ${report.mistakes.total} 条 · comm-lab 纯前端学习报告</text>`,
  )
  lines.push('</svg>')
  return lines.join('\n')
}

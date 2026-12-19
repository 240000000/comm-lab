/**
 * 学习报告图卡（reportPoster.ts）单测。
 *
 * 钉住：SVG 尺寸与高度公式一致、关键数字全部上卡、特殊字符被 XML 转义（不会破图/注入）、
 * 空报告也有可读兜底、同一份报告生成结果稳定。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { CoursePack } from '../src/content/schema.ts'
import type { ReviewRecord } from '../src/course/review.ts'
import { buildStudyReport } from '../src/course/studyReport.ts'
import {
  REPORT_POSTER_WIDTH,
  escapeXml,
  reportPosterHeight,
  reportPosterSvg,
} from '../src/course/reportPoster.ts'

const comm = JSON.parse(
  readFileSync(new URL('../public/content/comm/course.json', import.meta.url), 'utf8'),
) as CoursePack
const NOW = new Date(2026, 11, 19, 13, 30).getTime()
const DAY = 24 * 60 * 60 * 1000

test('SVG 图卡：尺寸、四张总览卡与 7 天柱都对得上报告', () => {
  const p0 = comm.points[0]!
  const records: ReviewRecord[] = [
    {
      id: p0.id,
      pack: 'comm',
      label: p0.title,
      due: NOW - DAY,
      streak: 1,
      lastHit: true,
      lastAt: NOW,
      history: [NOW - 1000, NOW - DAY],
    },
  ]
  const report = buildStudyReport({
    packs: [comm],
    records,
    mistakes: [{ problemId: 'comm:q1', wrong: '忘了乘带宽', at: NOW - 2 * DAY }],
    quizLog: [{ pack: 'comm', at: NOW - 60_000, total: 5, right: 4, wrong: 1, skipped: 0 }],
    now: NOW,
  })
  const svg = reportPosterSvg(report)
  const height = reportPosterHeight(report)

  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'))
  assert.match(svg, new RegExp(`width="${REPORT_POSTER_WIDTH}" height="${height}"`))
  assert.match(svg, new RegExp(`viewBox="0 0 ${REPORT_POSTER_WIDTH} ${height}"`))
  assert.ok(svg.trimEnd().endsWith('</svg>'))

  // 四个总览卡标签与值
  assert.ok(svg.includes('全站进度'))
  assert.ok(svg.includes('掌握度'))
  assert.ok(svg.includes('近 7 天押题'))
  assert.ok(svg.includes('随堂挑战'))
  assert.ok(svg.includes(`1 / ${comm.points.length}`))
  // 这条复习记录 due 已到、streak 只有 1，口径是「到点」而不是「在学」
  assert.ok(svg.includes('已稳 0 · 在学 0'))
  assert.ok(svg.includes('到点该复习 1 屏'))
  assert.ok(svg.includes('80%'))
  assert.ok(svg.includes('1 轮，答对 4/5'))
  assert.ok(svg.includes('错题本 1 条'))
  // 日期与页脚
  assert.ok(svg.includes('2026-12-19 13:30'))
  // 7 天柱：7 个底槽 + 2 个有数据的柱；「复习」「接着看」用浅底标签，「错题」用橙底
  assert.equal((svg.match(/fill="#e7f2f0"/g) ?? []).length, 9)
  assert.equal((svg.match(/fill="#fdf3e7"/g) ?? []).length, 1)
  assert.ok((svg.match(/width="34" height="\d+" rx="6" fill="#e7f2f0"/g) ?? []).length === 7)
  assert.ok((svg.match(/width="34" height="\d+" rx="6" fill="#0f766e"/g) ?? []).length >= 2)
  assert.ok(svg.includes('今天'))
  // 下一步与标签
  assert.ok(svg.includes('复习'))
  assert.ok(svg.includes('接着看'))
  assert.ok(!/undefined|NaN/.test(svg))
})

test('XML 转义：标题/错题里的尖括号引号不会破图，也没有原始标签注入', () => {
  assert.equal(escapeXml(`a < b & c > d "e" 'f'`), 'a &lt; b &amp; c &gt; d &quot;e&quot; &apos;f&apos;')

  const nasty = `带宽 <&> "x" <script>alert(1)</script>`
  const report = buildStudyReport({
    packs: [comm],
    records: [
      {
        id: comm.points[0]!.id,
        pack: 'comm',
        label: nasty,
        due: NOW + DAY,
        streak: 1,
        lastHit: true,
      },
    ],
    mistakes: [{ problemId: 'comm:q1', wrong: nasty, at: NOW }],
    now: NOW,
  })
  const svg = reportPosterSvg(report)
  assert.ok(!svg.includes('<script>'), 'SVG 里出现了未转义的 <script>')
  assert.ok(svg.includes('&lt;script&gt;'))
  assert.ok(svg.includes('&amp;'))
  assert.ok(!/undefined|NaN/.test(svg))
})

test('图卡高度随下一步条数变（最多 4 条），空队列有兜底文案且结果稳定', () => {
  const empty = buildStudyReport({ packs: [comm], records: [], mistakes: [], now: NOW })
  const emptySvg = reportPosterSvg(empty)
  // 没有学习痕迹时仍会推荐「接着看第一屏」，不是没有待办
  assert.ok(emptySvg.includes('接着看'))
  assert.ok(emptySvg.includes('还没做'))
  // 真正清空下一步才出兜底文案
  assert.ok(reportPosterSvg({ ...empty, nextSteps: [] }).includes('暂时没有待办'))
  assert.equal(reportPosterHeight(empty), 380 + 1 * 46 + 40)

  // 构造 1 / 3 / 5 条下一步的报告，看高度封顶。
  const many = {
    ...empty,
    nextSteps: Array.from({ length: 5 }, (_, index) => ({
      kind: 'next' as const,
      title: `第 ${index + 1} 步`,
      detail: '细节',
      href: '#/pack',
    })),
  }
  assert.equal(reportPosterHeight(many), 380 + 4 * 46 + 40)
  assert.equal((reportPosterSvg(many).match(/第 \d 步/g) ?? []).length, 4)

  assert.equal(reportPosterSvg(empty), emptySvg, '同一份报告生成的 SVG 应逐字一致')
  // 长标题与细节被裁剪成单行加省略号，不撑破版面
  const long = {
    ...empty,
    nextSteps: [{ kind: 'review' as const, title: '标'.repeat(80), detail: '细'.repeat(200), href: '#/review' }],
  }
  const longSvg = reportPosterSvg(long)
  assert.ok(longSvg.includes('…'))
  assert.ok(!longSvg.includes('标'.repeat(50)))
})

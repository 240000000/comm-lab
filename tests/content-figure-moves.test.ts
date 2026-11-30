import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defaultsOf, viewOfPoint } from '../src/content/engine.ts'
import type { CoursePack, PackManifest, PackParam, PackPoint } from '../src/content/schema.ts'

const root = fileURLToPath(new URL('../public/content/', import.meta.url))
const readJson = <T>(rel: string): T => JSON.parse(readFileSync(root + rel, 'utf8')) as T

const manifest = readJson<PackManifest>('index.json')
const packs = manifest.packs.map((entry) => readJson<CoursePack>(entry.path))
const points = packs.flatMap((pack) => pack.points.map((point) => ({ pack: pack.id, point })))

const round = (value: number): number => Math.round(value * 1e6) / 1e6

/** 画布上真正被画出来的东西：曲线点、竖线、表格、柱状、参考线。读数不算。 */
function drawingOf(point: PackPoint, overrides: Record<string, number>): string {
  const view = viewOfPoint(point, overrides)
  return JSON.stringify({
    series: view.series.map((one) => ({ name: one.name, points: one.points.map(([x, y]) => [round(x), round(y)]) })),
    matrix: view.matrix ? view.matrix.cells.map(round) : null,
    markerX: view.markerX === undefined ? null : round(view.markerX),
    extra: Object.entries(view as unknown as Record<string, unknown>)
      .filter(([key]) => !['series', 'matrix', 'markerX', 'readouts', 'failed'].includes(key))
      .filter(([, value]) => typeof value !== 'function'),
  })
}

const ledgerPath = fileURLToPath(new URL('../docs/criteria/R331-图不动清单.json', import.meta.url))
type Ledger = { note: string; entries: Array<{ at: string; why: string }> }
const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8')) as Ledger

/** 一档一档往上拖的取样：只比两头会漏掉「只有中间才动」的滑块，扫真页的脚本走的就是整条阶梯。 */
function ladderOf(param: PackParam): number[] {
  const span = param.max - param.min
  if (!(span > 0)) return [param.min]
  const step = param.step > 0 ? param.step : span / 4
  const values: number[] = []
  for (let index = 0; index <= 4; index += 1) {
    const raw = param.min + (span * index) / 4
    const snapped = param.min + Math.round((raw - param.min) / step) * step
    values.push(Math.min(param.max, Math.max(param.min, snapped)))
  }
  values[0] = param.min
  values[4] = param.max
  return values.filter((one, index) => index === 0 || one !== values[index - 1])
}

test('内容包：每个滑块都要动得动图——图不动的点必须登记在案，修好了就得从清单里删掉', () => {
  const stuck: string[] = []
  let checked = 0
  for (const { pack, point } of points) {
    const base = defaultsOf(point)
    for (const param of point.params) {
      checked += 1
      const seen = new Set(ladderOf(param).map((value) => drawingOf(point, { ...base, [param.key]: value })))
      if (seen.size === 1) stuck.push(`${pack}/${point.id}#${param.key}`)
    }
  }

  const known = new Map(ledger.entries.map((one) => [one.at, one.why]))
  const fresh = stuck.filter((one) => !known.has(one))
  const stale = [...known.keys()].filter((one) => !stuck.includes(one))
  assert.deepEqual(
    fresh,
    [],
    `这些滑块从头拖到尾，画布一个像素都不变，先把它接进 figure 表达式或 markerX；实在只该动读数，就写进 docs/criteria/R331-图不动清单.json 并说明原因：${fresh.join('、')}`,
  )
  assert.deepEqual(stale, [], `这些已经能动了，从 docs/criteria/R331-图不动清单.json 里删掉：${stale.join('、')}`)
  assert.ok(checked > 300, `应当检查三百多个滑块，实际只有 ${checked} 个`)
})

test('内容包：算出来的 markerX 得真的交给画布，只改数据不改页面等于没接线', () => {
  const page = readFileSync(fileURLToPath(new URL('../src/labs/PackPage.tsx', import.meta.url)), 'utf8')
  const chart = readFileSync(fileURLToPath(new URL('../src/labs/CourseChart.tsx', import.meta.url)), 'utf8')
  assert.ok(page.includes('markerX={view.markerX}'), 'PackPage 的画布要接 markerX，否则内容包里写了竖线也不会出现')
  assert.ok(chart.includes('markerX !== undefined && Number.isFinite(markerX)'), 'CourseChart 要真的把 markerX 画成竖线')
})

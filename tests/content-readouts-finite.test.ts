import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defaultsOf, failPresetOf, viewOfPoint } from '../src/content/engine.ts'
import type { CoursePack, PackManifest, PackPoint } from '../src/content/schema.ts'

const root = fileURLToPath(new URL('../public/content/', import.meta.url))
const readJson = <T>(rel: string): T => JSON.parse(readFileSync(root + rel, 'utf8')) as T

const manifest = readJson<PackManifest>('index.json')
const packs = manifest.packs.map((entry) => readJson<CoursePack>(entry.path))
const points = packs.flatMap((pack) => pack.points.map((point) => ({ pack: pack.id, point })))

type Case = { label: string; overrides: Record<string, number> }

function casesOf(point: PackPoint): Case[] {
  const base = defaultsOf(point)
  const cases: Case[] = [{ label: '默认', overrides: base }]
  for (const param of point.params) {
    for (const value of [param.min, param.max]) {
      cases.push({ label: `${param.key}=${value}`, overrides: { ...base, [param.key]: value } })
    }
  }
  if (point.params.length > 1) {
    const low = { ...base }
    const high = { ...base }
    for (const param of point.params) {
      low[param.key] = param.min
      high[param.key] = param.max
    }
    cases.push({ label: '全部拉到最小', overrides: low })
    cases.push({ label: '全部拉到最大', overrides: high })
  }
  const fail = failPresetOf(point)
  if (Object.keys(fail).length > 0) cases.push({ label: '让它失效', overrides: fail })
  return cases
}

test('内容包：每个点、每个滑块的两头（含全拉到头）算出来的读数都得有数，不许是「—」', () => {
  const problems: string[] = []
  let views = 0
  for (const { pack, point } of points) {
    for (const one of casesOf(point)) {
      views += 1
      const where = `${pack}/${point.id}（${one.label}）`
      let view: ReturnType<typeof viewOfPoint>
      try {
        view = viewOfPoint(point, one.overrides)
      } catch (error) {
        problems.push(`${where} 抛错：${(error as Error).message}`)
        continue
      }
      for (const readout of view.readouts) {
        if (readout.value.trim() === '' || readout.value.includes('—')) {
          problems.push(`${where} 读数「${readout.label}」是 ${readout.value || '(空)'}`)
        }
      }
      for (const series of view.series) {
        for (const [x] of series.points) {
          if (!Number.isFinite(x)) {
            problems.push(`${where} 曲线「${series.name}」的横坐标是 ${x}`)
            break
          }
        }
      }
      if (view.matrix) {
        for (const cell of view.matrix.cells) {
          if (!Number.isFinite(cell)) {
            problems.push(`${where} 矩阵格子里是 ${cell}`)
            break
          }
        }
      }
      if (view.markerX !== undefined && !Number.isFinite(view.markerX)) {
        problems.push(`${where} 竖线位置是 ${view.markerX}`)
      }
    }
  }
  assert.ok(views > 800, `扫了多少屏：${views}`)
  assert.deepEqual(problems.slice(0, 12), [], `共 ${problems.length} 处（扫了 ${views} 屏）`)
})

test('内容包：断线只用横坐标有限、纵坐标非有限的办法，曲线不会整条消失', () => {
  const empty: string[] = []
  for (const { pack, point } of points) {
    const view = viewOfPoint(point)
    // 表格图（码表、状态表）本来就只画矩阵，没有曲线是对的。
    if (view.series.length === 0) {
      if (!view.matrix) empty.push(`${pack}/${point.id} 既没有曲线也没有表格`)
      continue
    }
    for (const series of view.series) {
      const finite = series.points.filter(([, y]) => Number.isFinite(y)).length
      if (finite === 0) empty.push(`${pack}/${point.id} 曲线「${series.name}」全是断点`)
    }
  }
  assert.deepEqual(empty.slice(0, 8), [])
})

test('内容包：分母过零时读数说「自激」，不只留一个破折号', () => {
  const target = points.find((one) => one.point.id === 'mit-fdbk')
  assert.ok(target, '找不到 mit6003/mit-fdbk')
  const low = { A: 5, B: -0.2 }
  const view = viewOfPoint(target.point, low)
  const gain = view.readouts.find((one) => one.label === '闭环增益')
  assert.ok(gain, '没有「闭环增益」这条读数')
  assert.equal(gain.value, '∞（自激：1+AB=0）')
  assert.equal(view.failed, true, '1+AB=0 应当判成失效')
})

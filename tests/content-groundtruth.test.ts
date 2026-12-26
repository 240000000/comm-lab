import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defaultsOf, failPresetOf, viewOfPoint } from '../src/content/engine.ts'
import type { CoursePack, PackManifest, PackPoint } from '../src/content/schema.ts'

// 反空壳断言（搬自 Game-Anything 的 groundTruth verify 思路）：
// 知识点的「答案/结论」必须由参数算出来，而不是写死的装饰。
// 1) 把参数换成 fail 预设 → 视图必须真的失效（failed=true）且画面与默认不同、有读数报警；
// 2) 每个滑块拉到上下限 → 至少有一头能牵动可见视图（拉到头也没反应 = 摆设）；
// 3) 结论里不许残留没填上的 {{占位符}}。
const root = fileURLToPath(new URL('../public/content/', import.meta.url))
const readJson = <T,>(rel: string): T => JSON.parse(readFileSync(root + rel, 'utf8')) as T
const manifest = readJson<PackManifest>('index.json')
const packs = manifest.packs.map((entry) => readJson<CoursePack>(entry.path))
const points = packs.flatMap((pack) => pack.points.map((point) => ({ pack: pack.id, point })))

const snapshot = (point: PackPoint, overrides: Record<string, number>) => JSON.stringify(viewOfPoint(point, overrides))

test('内容包：fail 预设必须真的让画面失效（failed + 画面变化 + 读数报警 + 结论无残留占位符）', () => {
  const problems: string[] = []
  for (const { pack, point } of points) {
    const where = `${pack}/${point.id}`
    const base = defaultsOf(point)
    const healthy = viewOfPoint(point, base)
    if (healthy.failed) problems.push(`${where} 默认视图就是 failed`)
    if (String(healthy.conclusion).includes('{{')) problems.push(`${where} 默认结论残留占位符`)
    const broken = viewOfPoint(point, failPresetOf(point))
    if (!broken.failed) problems.push(`${where} fail 预设没触发 failed`)
    if (JSON.stringify(broken) === JSON.stringify(healthy)) problems.push(`${where} fail 预设对视图毫无影响`)
    if (!broken.readouts.some((readout) => readout.warn)) problems.push(`${where} 失效了却没有任何读数报警`)
    if (String(broken.conclusion).includes('{{')) problems.push(`${where} 失效结论残留占位符`)
  }
  assert.equal(points.length, 780)
  assert.deepEqual(problems, [])
})

test('内容包：每个滑块都得能牵动可见视图（拉到头毫无反应的参数算摆设）', () => {
  const problems: string[] = []
  let checked = 0
  for (const { pack, point } of points) {
    const base = defaultsOf(point)
    for (const param of point.params) {
      checked += 1
      const key = param.key
      // 从某个基线出发：把这个滑块拉到两头，只要有一头视图变了就算“活着”
      const moves = (baseline: Record<string, number>) => {
        const fixed = snapshot(point, baseline)
        for (const value of [param.min, param.max]) {
          if (snapshot(point, { ...baseline, [key]: value }) !== fixed) return true
        }
        return false
      }
      let live = moves(base)
      if (!live) {
        // 条件生效（例如「翻第几片」要等「码长」拉到头才翻得动）：把别的某个参数钉在两头再试
        for (const other of point.params) {
          if (other.key === key) continue
          for (const value of [other.min, other.max]) {
            if (moves({ ...base, [other.key]: value })) { live = true; break }
          }
          if (live) break
        }
      }
      if (!live) problems.push(`${pack}/${point.id} 参数 ${key}（${param.label}）拉到头也不改视图`)
    }
  }
  assert.ok(checked > 1000)
  assert.deepEqual(problems, [])
})

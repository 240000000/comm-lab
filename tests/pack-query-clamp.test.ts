/**
 * R719：坏地址与复习闭环的三处补漏。
 *
 * - 地址栏手敲的数值按本屏参数规格夹取，读数与滑块不再对不上；
 * - 越界 alt 回主视图；
 * - 跨包跳转不吞历史，全跳过后还留着恢复入口。
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { clampAlt, clampQueryParams, snapParam } from '../src/content/interactions.ts'
import { defaultsOf } from '../src/content/engine.ts'
import type { CoursePack, PackPoint } from '../src/content/schema.ts'

const pack = JSON.parse(
  readFileSync(fileURLToPath(new URL('../public/content/signals/course.json', import.meta.url)), 'utf8'),
) as CoursePack
const page = readFileSync(fileURLToPath(new URL('../src/labs/PackPage.tsx', import.meta.url)), 'utf8')

function pointOf(id: string): PackPoint {
  const found = pack.points.find((one) => one.id === id)
  assert.ok(found, `signals 包里没有 ${id}`)
  return found
}

test('夹取只认本屏真有的参数键，未知键一律丢掉', () => {
  const point = pointOf('sig-sampling')
  const got = clampQueryParams(point, { fs: 9, junk: -3, alt: 2 })
  assert.deepEqual(Object.keys(got).sort(), ['fs'])
  for (const key of Object.keys(got)) {
    assert.ok(point.params.some((one) => one.key === key))
  }
})

test('越界的地址参数被卡在 [min,max]，并按 step 吸附', () => {
  const point = pointOf('sig-sampling')
  const fs = point.params.find((one) => one.key === 'fs')
  assert.ok(fs)
  assert.equal(clampQueryParams(point, { fs: 999999 }).fs, fs.max)
  assert.equal(clampQueryParams(point, { fs: -9999 }).fs, fs.min)
  assert.equal(clampQueryParams(point, { fs: fs.min + fs.step * 1.4 }).fs, snapParam(fs, fs.min + fs.step * 1.4))
  for (const [, value] of Object.entries(clampQueryParams(point, { fs: 1e12 }))) {
    assert.ok(value >= fs.min && value <= fs.max)
  }
})

test('非数值/非有限值不进读数', () => {
  const point = pointOf('sig-sampling')
  assert.deepEqual(clampQueryParams(point, { fs: Number.NaN }), {})
  assert.deepEqual(clampQueryParams(point, { fs: Number.POSITIVE_INFINITY }), {})
})

test('坏地址夹取后与默认值合并，仍是这一屏的合法参数集', () => {
  const point = pointOf('sig-sampling')
  const values = { ...defaultsOf(point), ...clampQueryParams(point, { fs: 999999, junk: -3 }) }
  for (const param of point.params) {
    assert.ok(values[param.key] >= param.min && values[param.key] <= param.max, `${param.key} 越界`)
  }
  assert.equal('junk' in values, false)
})

test('alt 越界回主视图，合法的讲法序号原样保留', () => {
  const point = pointOf('sig-sampling')
  const count = point.alternates?.length ?? 0
  assert.equal(clampAlt(point, 0), 0)
  assert.equal(clampAlt(point, -2), 0)
  assert.equal(clampAlt(point, count + 5), 0)
  assert.equal(clampAlt(point, 99), 0)
  if (count > 0) assert.equal(clampAlt(point, count), count)
})

test('页面把地址参数先夹取再合并，且把坏地址规范回真实地址', () => {
  assert.match(page, /clampQueryParams\(point, query\.params\)/)
  assert.match(page, /clampAlt\(point, altPick\.index\)/)
  assert.match(page, /window\.history\.replaceState\(null, '', canonical\)/)
})

test('跨包跳转新增历史而不是替换当前这屏', () => {
  assert.ok(!page.includes('window.location.replace(packHash('), '不该再用 location.replace 抹掉历史')
  assert.match(page, /window\.location\.assign\(packHash\(packId, id, values, alt\)\)/)
})

test('全跳过时仍留着换回来 / 回到最早那批的入口，且文案不冒充押过', () => {
  assert.match(page, /skipStack\.length > 0 \? \(/)
  assert.match(page, /这 \{skipStack\.length\} 把都换完了/)
  assert.match(page, /不是押过了/)
  const recovery = page.slice(page.indexOf('这 {skipStack.length} 把都换完了'))
  assert.match(recovery.slice(0, 900), /setSkipStack\(popSkip\)/)
  assert.match(recovery.slice(0, 900), /setSkipStack\(firstSkipOnly\)/)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CoursePack } from '../src/content/schema.ts'
import { indexPack, searchPoints } from '../src/content/search.ts'

const point = (id: string, title: string, question: string, chapter?: string) =>
  ({
    id,
    no: 1,
    title,
    question,
    params: [],
    figure: { kind: 'trace' },
    readouts: [],
    conclusion: '',
    origin: chapter ? { chapter } : undefined,
  }) as never

const packs = [
  {
    schema: 1,
    id: 'comm',
    course: '通信原理',
    title: '通信原理 · 从容量到误码率',
    points: [
      point('comm-shannon', '香农容量', '带宽和信噪比一起决定什么？'),
      point('comm-eye', '眼图', '噪声和抖动怎么把眼图合上？'),
    ],
  },
  {
    schema: 1,
    id: 'dsp',
    course: '数字信号处理',
    title: '数字信号处理 · 量化与线性相位 FIR',
    points: [point('dsp-quant', '量化台阶', '少几个比特会多出什么？', '第三章 量化')],
  },
] as unknown as CoursePack[]

const index = packs.map(indexPack)

test('标题完全一致排最前', () => {
  const hits = searchPoints(index, '眼图')
  assert.equal(hits[0]?.pointId, 'comm-eye')
})

test('查询大小写与首尾空白不敏感', () => {
  assert.equal(searchPoints(index, '  眼图  ')[0]?.pointId, 'comm-eye')
  assert.equal(searchPoints(index, 'DSP-QUANT').length, 0)
  assert.equal(searchPoints(index, '量化')[0]?.pointId, 'dsp-quant')
})

test('题干、课程名与章节也能命中', () => {
  assert.ok(searchPoints(index, '噪声').some((hit) => hit.pointId === 'comm-eye'))
  assert.ok(searchPoints(index, '通信原理').some((hit) => hit.packId === 'comm'))
  assert.ok(searchPoints(index, '第三章').some((hit) => hit.pointId === 'dsp-quant'))
})

test('空查询与无命中返回空数组', () => {
  assert.deepEqual(searchPoints(index, ''), [])
  assert.deepEqual(searchPoints(index, '   '), [])
  assert.deepEqual(searchPoints(index, '不存在的词'), [])
})

test('limit 生效且不重复', () => {
  const hits = searchPoints(index, '的', 1)
  assert.ok(hits.length <= 1)
  const all = searchPoints(index, '的')
  assert.equal(new Set(all.map((hit) => `${hit.packId}/${hit.pointId}`)).size, all.length)
})


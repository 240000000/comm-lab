import { test } from 'node:test'
import assert from 'node:assert/strict'
import { statsOf } from '../src/content/review.ts'

test('评语页的教材/课程/点数由清单现算', () => {
  const stats = statsOf([
    { course: '通信原理', title: 'A', points: 167 },
    { course: '通信原理', title: 'B', points: 5 },
    { title: 'C', points: 3 },
  ])
  assert.deepEqual(stats, { packs: 3, courses: 2, points: 175 })
})

test('没有课程名时用书名当课程名，不把包算丢', () => {
  const stats = statsOf([{ title: '只有书名', points: 1 }])
  assert.equal(stats.courses, 1)
  assert.equal(stats.points, 1)
})

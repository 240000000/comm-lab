/**
 * 学习状态的导出与导入：复习记录、上次看到哪一屏、错题本，一个 JSON 文件带走。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { applyState, packState, parseState, stateText, STATE_VERSION } from '../src/answer/stateFile.ts'
import { readMistakes, recordMistake } from '../src/answer/mistakeBook.ts'
import { readReviews, writeProgress, writeReviews } from '../src/course/review.ts'

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
    removeItem: (key: string) => {
      data.delete(key)
    },
  }
}

function sampleStorage() {
  const storage = memoryStorage()
  writeReviews(storage, [
    { id: 'qam-eye', pack: 'comm', label: '眼图', due: 5000, streak: 2, lastHit: true, lastAt: 4000 },
  ])
  writeProgress(storage, { pack: 'comm', id: 'qam-eye', title: '眼图', at: 4000 })
  recordMistake('capacity', '把 30 dB 当 30 倍', storage, 3000)
  return storage
}

test('导出再导入到空库，三类记录都对得上', () => {
  const source = sampleStorage()
  const state = packState(source, 6000)
  assert.equal(state.version, STATE_VERSION)
  const parsed = parseState(stateText(state))
  assert.ok(parsed, '自己导出的文件必须能读回')
  const target = memoryStorage()
  const merged = applyState(parsed, target, 7000)
  assert.equal(merged.reviews.length, 1)
  assert.equal(merged.reviews[0].id, 'qam-eye')
  assert.equal(merged.progress?.id, 'qam-eye')
  assert.equal(merged.mistakes.length, 1)
  assert.equal(readReviews(target)[0].streak, 2)
  assert.equal(readMistakes(target)[0].wrong, '把 30 dB 当 30 倍')
})

test('坏文件读不回来：不是 JSON、版本不对、字段缺失都返回 null', () => {
  assert.equal(parseState('{not json'), null)
  assert.equal(parseState(JSON.stringify({ version: 2, reviews: [], mistakes: [] })), null)
  assert.equal(parseState(JSON.stringify({ version: 1, reviews: [] })), null)
  assert.equal(
    parseState(JSON.stringify({ version: 1, reviews: [], mistakes: [], progress: { pack: '' } })),
    null,
  )
})

test('合并时复习记录去重、本机更晚的进度不被覆盖', () => {
  const target = memoryStorage()
  writeProgress(target, { pack: 'comm', id: 'later', title: '更晚的一屏', at: 9000 })
  const incoming = {
    version: 1 as const,
    exported: '',
    reviews: [
      { id: 'qam-eye', due: 5000, streak: 2, lastHit: true },
      { id: 'qam-eye', due: 5000, streak: 2, lastHit: true },
    ],
    progress: { pack: 'comm', id: 'older', title: '更早的一屏', at: 1000 },
    mistakes: [],
  }
  const merged = applyState(incoming, target, 10000)
  assert.equal(merged.reviews.length, 1, '同一条复习记录只应留一份')
  assert.equal(merged.progress?.id, 'later', '本机更晚的进度不能被旧文件盖掉')
})

test('错题本导入去重、并按时间排；超过上限只留最近的', () => {
  const target = memoryStorage()
  recordMistake('capacity', '已有的错法', target, 1)
  const incoming = Array.from({ length: 45 }, (_, index) => ({
    problemId: 'capacity',
    wrong: `导入的错法 ${index}`,
    at: 100 + index,
  }))
  incoming.unshift({ problemId: 'capacity', wrong: '已有的错法', at: 2 })
  const merged = applyState(
    { version: 1, exported: '', reviews: [], progress: null, mistakes: incoming },
    target,
    500,
  )
  assert.equal(merged.mistakes.length, 40, '超过上限应只留最近的四十条')
  assert.equal(merged.mistakes[merged.mistakes.length - 1].wrong, '导入的错法 44')
  assert.equal(
    merged.mistakes.filter((one) => one.wrong === '已有的错法').length,
    0,
    '最旧的一条会被上限挤掉，说明按时间保留的是最近的',
  )
})

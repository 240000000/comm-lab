/**
 * 错题本：只存本机、去重、封顶、坏数据不炸。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MISTAKE_KEY,
  MISTAKE_LIMIT,
  forgetMistakes,
  hasMistake,
  readMistakes,
  recordMistake,
} from '../src/answer/mistakeBook.ts'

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

test('记一条能读回，同一题同一条只记一次', () => {
  const storage = memoryStorage()
  const first = recordMistake('capacity', '把 30 dB 当 30 倍', storage, 1)
  assert.equal(first.length, 1)
  assert.equal(first[0].problemId, 'capacity')
  assert.equal(first[0].at, 1)
  const again = recordMistake('capacity', '把 30 dB 当 30 倍', storage, 2)
  assert.equal(again.length, 1, '重复记不应增加条数')
  const other = recordMistake('capacity', '把 dB/10 当倍数', storage, 3)
  assert.equal(other.length, 2, '同题不同错法应分别记')
  assert.ok(hasMistake(readMistakes(storage), 'capacity', '把 dB/10 当倍数'))
  assert.ok(!hasMistake(readMistakes(storage), 'capacity', '没记过的错法'))
})

test('超过上限只留最新的若干条', () => {
  const storage = memoryStorage()
  for (let index = 0; index < MISTAKE_LIMIT + 5; index += 1) {
    recordMistake('capacity', `错法 ${index}`, storage, index)
  }
  const list = readMistakes(storage)
  assert.equal(list.length, MISTAKE_LIMIT)
  assert.equal(list[0].wrong, '错法 5', '最旧的应被挤掉')
  assert.equal(list[list.length - 1].wrong, `错法 ${MISTAKE_LIMIT + 4}`)
})

test('坏数据与不可用存储都返回空数组，不抛错', () => {
  const storage = memoryStorage()
  storage.setItem(MISTAKE_KEY, '{not json')
  assert.deepEqual(readMistakes(storage), [])
  storage.setItem(MISTAKE_KEY, JSON.stringify([{ problemId: 'x' }, null, 'y']))
  assert.deepEqual(readMistakes(storage), [], '字段不全的条目应被丢掉')
  assert.deepEqual(readMistakes(undefined), [])
  assert.deepEqual(recordMistake('capacity', '错法', undefined), [])
})

test('清空只清错题本，不动别的键', () => {
  const storage = memoryStorage()
  storage.setItem('commlab.reviews.v1', '[]')
  recordMistake('capacity', '错法', storage, 1)
  forgetMistakes(storage)
  assert.deepEqual(readMistakes(storage), [])
  assert.equal(storage.getItem('commlab.reviews.v1'), '[]')
})

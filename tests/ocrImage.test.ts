import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { OcrWorker } from '../src/course/ocr.ts'
import { IMAGE_OCR_TIMEOUT_MS, recognizeImage } from '../src/course/ocrImage.ts'

const blob = new Blob(['x'])

function never<T>(): Promise<T> {
  return new Promise<T>(() => {})
}

test('默认上限 20 秒，短于整页 OCR 的 90 秒', () => {
  assert.equal(IMAGE_OCR_TIMEOUT_MS, 20_000)
})

test('worker 起不来时按上限报错，不把界面挂住', async () => {
  const started = Date.now()
  const outcome = await recognizeImage(blob, { timeoutMs: 30, createWorker: () => never() })
  assert.equal(outcome.ok, false)
  if (!outcome.ok) assert.match(outcome.message, /秒还没认完/)
  assert.ok(Date.now() - started < 2000, '必须在上限附近就退出，不能等 worker 自己好')
})

test('worker 起来了但 recognize 不返回，同样按上限报错', async () => {
  const worker: OcrWorker = { recognize: () => never(), terminate: async () => null }
  const outcome = await recognizeImage(blob, { timeoutMs: 30, worker })
  assert.equal(outcome.ok, false)
  if (!outcome.ok) assert.match(outcome.message, /秒还没认完/)
})

test('识别成功时按 normalize 规则收拾逐字空格', async () => {
  const worker: OcrWorker = {
    recognize: async () => ({ data: { text: '带 宽 为 3 kHz' } }),
    terminate: async () => null,
  }
  const outcome = await recognizeImage(blob, { worker })
  assert.equal(outcome.ok, true)
  if (outcome.ok) assert.equal(outcome.text, '带宽为 3 kHz')
})

test('认不出字时给能操作的提示', async () => {
  const worker: OcrWorker = { recognize: async () => ({ data: { text: '   ' } }), terminate: async () => null }
  const outcome = await recognizeImage(blob, { worker })
  assert.equal(outcome.ok, false)
  if (!outcome.ok) assert.match(outcome.message, /换一张更清楚的截图/)
})

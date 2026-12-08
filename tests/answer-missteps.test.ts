/**
 * 答题卡的「常见错法」：每一条都要说清错在哪，能落到实验台的章号必须真实存在。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { ANSWER_BANK } from '../src/answer/bank.ts'

test('常见错法：每道题都带，每条都写了错法和原因', () => {
  for (const problem of ANSWER_BANK) {
    assert.ok((problem.missteps?.length ?? 0) > 0, `${problem.id} 要带常见错法`)
    for (const item of problem.missteps ?? []) {
      assert.ok(item.wrong.trim().length >= 8, `${problem.id} 的错法要写成具体算式`)
      assert.ok(item.why.trim().length >= 8, `${problem.id} 的错法要说明为什么错`)
      if (item.preset) {
        assert.ok(item.preset.no >= 1 && item.preset.no <= 13, `${problem.id} 的章号要在 1–13`)
        assert.ok(Object.keys(item.preset.values).length > 0, `${problem.id} 的 preset 不能为空`)
      }
    }
  }
})

test('常见错法：容量题的两条错法都能复算到具体数字', () => {
  const capacity = ANSWER_BANK.find((problem) => problem.id === 'capacity')
  assert.ok(capacity?.missteps, '容量题要带常见错法')
  const wrong = capacity?.missteps?.map((item) => item.wrong).join(' ') ?? ''
  assert.match(wrong, /24\.8/)
  assert.match(wrong, /10\.0/)
})

test('常见错法：3 kHz 版与 2PSK 题的错法都能复算到具体数字', () => {
  const capacity3k = ANSWER_BANK.find((problem) => problem.id === 'capacity-3k')
  const wrong3k = capacity3k?.missteps?.map((item) => item.wrong).join(' ') ?? ''
  assert.match(wrong3k, /14\.9/)
  assert.match(wrong3k, /49\.8/)

  const psk = ANSWER_BANK.find((problem) => problem.id === 'psk-ebn0')
  const wrongPsk = psk?.missteps?.map((item) => item.wrong).join(' ') ?? ''
  assert.match(wrongPsk, /4\.0/)
  assert.match(wrongPsk, /9\.59/)
})

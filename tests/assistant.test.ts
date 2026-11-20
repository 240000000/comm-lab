import { test } from 'node:test'
import assert from 'node:assert/strict'

import { ASSISTANT_MISS, answerFor } from '../src/course/assistant.ts'

test('命中的回答要带知识点标题、章号与「打开这一屏」的地址', () => {
  const answer = answerFor('眼图为什么会闭上')
  assert.equal(answer.kind, 'hit')
  if (answer.kind !== 'hit') return
  assert.equal(answer.pointId, '6-eye')
  assert.match(answer.text, /眼图/)
  assert.match(answer.text, /第 6 章/)
  assert.equal(answer.href, '#/course?no=6&kp=6-eye')
})

test('另一条也走得通：匹配滤波器进第 9 章那一屏', () => {
  const answer = answerFor('匹配滤波器为什么不怕波形不一样')
  assert.equal(answer.kind, 'hit')
  if (answer.kind !== 'hit') return
  assert.equal(answer.pointId, '9-mf')
  assert.equal(answer.href, '#/course?no=9&kp=9-mf')
})

test('没命中就直说，不给地址、不编答案', () => {
  const answer = answerFor('今天中午吃什么')
  assert.equal(answer.kind, 'miss')
  if (answer.kind !== 'miss') return
  assert.equal(answer.text, ASSISTANT_MISS)
})

test('两条一样像的时候也承认不知道', () => {
  assert.equal(answerFor('增益').kind, 'miss')
})

test('空问题反问一句，不当成命中', () => {
  const answer = answerFor('   ')
  assert.equal(answer.kind, 'miss')
  if (answer.kind !== 'miss') return
  assert.match(answer.text, /哪一章/)
})

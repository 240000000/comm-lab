import { test } from 'node:test'
import assert from 'node:assert/strict'

import { ASSISTANT_MISS, answerFor, type TalkTurn } from '../src/course/assistantTalk.ts'
import { knowledgeById } from '../src/course/knowledge.ts'

/** 一句问答的简写：测试里只关心「谁说的、说的哪一屏」。 */
const turn = (who: 'me' | 'ai', text: string, pointId?: string): TalkTurn => ({ who, text, pointId })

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
  assert.equal(answer.kind, 'chat')
  assert.match(answer.text, /哪一章/)
})

test('多轮：先问一屏，再说「细一点」就接着那一屏讲，不重新检索', () => {
  const first = answerFor('眼图为什么会闭上')
  assert.equal(first.kind, 'hit')
  if (first.kind !== 'hit') return

  const history = [turn('me', '眼图为什么会闭上'), turn('ai', first.text, first.pointId)]
  const again = answerFor('再说细一点', history)
  assert.equal(again.kind, 'detail')
  if (again.kind !== 'detail') return
  // 关键：接的是上一屏，而不是「细」这个字检索出来的任何东西。
  assert.equal(again.pointId, '6-eye')
  assert.equal(again.href, '#/course?no=6&kp=6-eye')
  assert.match(again.text, /要你回答的是/)
})

test('多轮：没有上一屏时说「细一点」只能老实说不知道', () => {
  const answer = answerFor('再说细一点', [])
  assert.equal(answer.kind, 'miss')
})

test('多轮：「下一屏」从上一屏往后挪一格', () => {
  const first = answerFor('眼图为什么会闭上')
  assert.equal(first.kind, 'hit')
  if (first.kind !== 'hit') return

  const history = [turn('ai', first.text, first.pointId)]
  const next = answerFor('下一个', history)
  assert.equal(next.kind, 'next')
  if (next.kind !== 'next') return
  assert.notEqual(next.pointId, first.pointId)
  assert.match(next.href, /^#\/course\?no=\d+&kp=/)
})

test('多轮：「出一道题」问的还是上一屏，题目就是那一屏的题干', () => {
  const first = answerFor('眼图为什么会闭上')
  assert.equal(first.kind, 'hit')
  if (first.kind !== 'hit') return

  const history = [turn('ai', first.text, first.pointId)]
  const quiz = answerFor('出一道题', history)
  assert.equal(quiz.kind, 'quiz')
  if (quiz.kind !== 'quiz') return
  assert.equal(quiz.pointId, first.pointId)
  assert.match(quiz.text, /想好了再点/)
})

test('寒暄不走检索：打招呼不会答成某个知识点', () => {
  const answer = answerFor('你好')
  assert.equal(answer.kind, 'chat')
  assert.doesNotMatch(answer.text, /第 \d+ 章/)
})

test('「香农公式怎么用」要走进信道容量那一屏，不能被「公式」抢到链路预算', () => {
  const answer = answerFor('香农公式怎么用')
  assert.equal(answer.kind, 'hit')
  if (answer.kind !== 'hit') return
  assert.equal(answer.pointId, '1-capacity')
  assert.match(answer.text, /第 1 章/)
})

test('多轮：命中 → 追问 → 下一个，上下文一路接住', () => {
  const turns: { who: 'me' | 'ai'; text: string; pointId?: string }[] = []

  const first = answerFor('眼图为什么会闭上', turns)
  assert.equal(first.kind, 'hit')
  if (first.kind !== 'hit') return
  turns.push({ who: 'me', text: '眼图为什么会闭上' }, { who: 'ai', text: first.text, pointId: first.pointId })

  const detail = answerFor('再说细一点', turns)
  assert.equal(detail.kind, 'detail')
  if (detail.kind !== 'detail') return
  assert.equal(detail.pointId, first.pointId)
  turns.push({ who: 'me', text: '再说细一点' }, { who: 'ai', text: detail.text, pointId: detail.pointId })

  // 追问完再问「下一个」，还得从这一屏往后数，不能因为多了一轮就丢掉位置
  const next = answerFor('下一个', turns)
  assert.equal(next.kind, 'next')
  if (next.kind !== 'next') return
  assert.notEqual(next.pointId, first.pointId)
  assert.equal(next.pointId, '6-eq')
  assert.match(next.text, /第 6 章/)
})

test('本地命中也要带这一节的结论：不再只是「打开这一屏」的引子', () => {
  const hinted = answerFor('香农公式怎么用')
  assert.equal(hinted.kind, 'hit')
  if (hinted.kind !== 'hit') return
  const hintedPoint = knowledgeById('1-capacity')
  assert.ok(hintedPoint?.summary)
  assert.ok(hinted.text.endsWith(hintedPoint.summary), '命中回话的末尾应是这一节的结论')

  const searched = answerFor('匹配滤波器为什么不怕波形不一样')
  assert.equal(searched.kind, 'hit')
  if (searched.kind !== 'hit') return
  const searchedPoint = knowledgeById(searched.pointId)
  assert.ok(searchedPoint?.summary)
  assert.ok(searched.text.endsWith(searchedPoint.summary), '检索命中同样要带结论')
})

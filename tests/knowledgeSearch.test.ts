import { test } from 'node:test'
import assert from 'node:assert/strict'

import { hitReason, searchKnowledge } from '../src/course/knowledgeSearch.ts'

// 数字人先查自己的那一层：命中要给对，拿不准要认怂（返回 null 交给外头）。
test('问眼图：命中第 6 章眼图那条', () => {
  const hit = searchKnowledge('眼图为什么会闭上')
  assert.ok(hit, '应该命中')
  assert.equal(hit.point.id, '6-eye')
  assert.ok(hitReason(hit).includes('眼图'), hitReason(hit))
})

test('问环路增益：命中第 13 章振荡档', () => {
  const hit = searchKnowledge('环路增益开到多大就会发散')
  assert.ok(hit)
  assert.equal(hit.point.id, '13-gain')
})

test('问校验位：命中第 11 章纠一位的边界', () => {
  const hit = searchKnowledge('多传几个校验位能纠几位错')
  assert.ok(hit)
  assert.equal(hit.point.id, '11-single')
})

test('问匹配滤波器：命中第 9 章', () => {
  const hit = searchKnowledge('匹配滤波器为什么不怕波形不一样')
  assert.ok(hit)
  assert.equal(hit.point.id, '9-mf')
})

test('问混叠：命中第 10 章抽样率', () => {
  const hit = searchKnowledge('抽样率不够会混叠吗')
  assert.ok(hit)
  assert.equal(hit.point.id, '10-alias')
})

test('完全不相干的问题：不硬凑，返回 null', () => {
  assert.equal(searchKnowledge('今天中午吃什么'), null)
  assert.equal(searchKnowledge('帮我写一首关于秋天的诗'), null)
})

test('空问题与纯标点：返回 null', () => {
  assert.equal(searchKnowledge(''), null)
  assert.equal(searchKnowledge('  ？！。  '), null)
})

test('两条一样像的时候也返回 null（宁可去调接口，也不瞎指）', () => {
  // 「增益」在 7-gain 与 13-gain 两条标题里同样重，光这两个字判断不出问的是哪一章。
  assert.equal(searchKnowledge('增益'), null)
})

test('只说一个关键词、但只有一条标题吃得住：照答', () => {
  const hit = searchKnowledge('滚降')
  assert.ok(hit)
  assert.equal(hit.point.id, '8-rolloff')
})

test('只有一条能匹配时才回答', () => {
  const hit = searchKnowledge('自相关为什么只有两个值')
  assert.ok(hit)
  assert.equal(hit.point.id, '12-auto')
})

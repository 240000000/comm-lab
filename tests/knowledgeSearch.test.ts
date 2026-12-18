import { test } from 'node:test'
import assert from 'node:assert/strict'

import { expandQueryGrams, hitReason, searchKnowledge } from '../src/course/knowledgeSearch.ts'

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

test('同义词：缩写也能命中（CP→循环前缀、ISI→码间串扰）', () => {
  assert.equal(searchKnowledge('CP 开销')?.point.id, '8-cp')
  assert.equal(searchKnowledge('ISI 怎么来的')?.point.id, '6-isi')
})

test('同义词：中英与常用别称照常命中（FM 带宽、采样混叠、波特率）', () => {
  assert.equal(searchKnowledge('FM 带宽怎么算')?.point.id, '5-fmband')
  assert.equal(searchKnowledge('采样 混叠')?.point.id, '10-alias')
  assert.equal(searchKnowledge('波特率 和 码元速率')?.point.id, '1-baud')
})

test('同义词：英文缩写按整词匹配，不从别的单词里拆出来', () => {
  assert.ok(expandQueryGrams('AM 调制度').includes('调幅'))
  assert.ok(!expandQueryGrams('same 是什么').includes('调幅'))
})

test('同义词：新增的工程别称也能扩展（Shannon→香农、Viterbi→维特比、hamming→汉明）', () => {
  assert.ok(expandQueryGrams('shannon 定理').includes('香农'))
  assert.ok(expandQueryGrams('Viterbi 译码').includes('维特'))
  assert.ok(expandQueryGrams('hamming 码').includes('汉明'))
  assert.ok(expandQueryGrams('gray 码').includes('格雷'))
  assert.ok(expandQueryGrams('OFDM 子载波').includes('正交'))
})

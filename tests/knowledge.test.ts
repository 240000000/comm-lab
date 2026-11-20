import assert from 'node:assert/strict'
import test from 'node:test'

import { chapterByNo, computeKnowledgePoint } from '../src/core/course.ts'
import {
  KNOWLEDGE_POINTS,
  KNOWLEDGE_READY,
  KNOWLEDGE_TOTAL,
  knowledgeById,
  knowledgeForChapter,
  pointParams,
  readKnowledgeId,
} from '../src/course/knowledge.ts'

/** 注册表的 id 是地址栏参数，重复就是两条路由撞在一起，用户点哪个都一样。 */
test('知识点 id 不重复，且都是「章号-短名」形态', () => {
  const ids = KNOWLEDGE_POINTS.map((item) => item.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ids) assert.match(id, /^[0-9]+-[a-z]+$/)
})

/** 参数键必须真名：多写一个键不会报错，只会静默落回默认档（第 5、10、13 章都栽过）。 */
test('每条知识点的参数键都在该章参数表里', () => {
  for (const item of KNOWLEDGE_POINTS) {
    const chapter = chapterByNo(item.no)
    assert.ok(chapter, `第 ${item.no} 章不存在`)
    const keys = new Set([
      ...chapter.params.map((param) => param.key),
      // 知识点自带的滑块（symbolRate/echo/taps/response）不在章参数表里，也算真参数。
      ...(item.controls ?? []).map((param) => param.key),
    ])
    for (const key of Object.keys(item.params)) {
      assert.ok(keys.has(key), `${item.id} 的 params 里 ${key} 不是第 ${item.no} 章的真参数`)
    }
    for (const key of Object.keys(item.failParams)) {
      assert.ok(keys.has(key), `${item.id} 的 failParams 里 ${key} 不是第 ${item.no} 章的真参数`)
    }
  }
})

/** 反例档必须真的和默认档不同，否则「让它失效」按下去什么也不会发生。 */
test('每条知识点的反例档至少改一个键', () => {
  for (const item of KNOWLEDGE_POINTS) {
    const differing = Object.keys(item.failParams).filter(
      (key) => item.failParams[key] !== item.params[key],
    )
    assert.ok(differing.length > 0, `${item.id} 的 failParams 与 params 一模一样`)
  }
})

/** 四样齐备里的一句话就是这句：疑问句要有问号，反例要说清哪个读数怎么变。 */
test('每条知识点都有疑问句与反例说明', () => {
  for (const item of KNOWLEDGE_POINTS) {
    assert.ok(item.title.length > 0, `${item.id} 没有标题`)
    assert.match(item.question, /？$/, `${item.id} 的 question 不是疑问句`)
    assert.ok(item.failNote.length >= 8, `${item.id} 的 failNote 太短，说不清反例`)
  }
})

/**
 * 判据落在测试里：能点开的知识点必须「打开是站得住的、点失效是红的」。
 *
 * 这一条正是「只能看就是动画」那条质量线的机器版本——执行对话把 model 翻成
 * ready 之后，过不了这条就翻不回来。
 */
test('ready 的知识点：默认档不 failed，反例档 failed', () => {
  const ready = KNOWLEDGE_POINTS.filter((item) => item.status === 'ready')
  assert.ok(ready.length > 0)
  assert.equal(ready.length, KNOWLEDGE_READY)
  for (const item of ready) {
    const chapter = chapterByNo(item.no)
    assert.ok(chapter?.compute, `第 ${item.no} 章没有 compute`)
    const run = (params: Record<string, number>) =>
      item.model ? computeKnowledgePoint(item.model, params) : chapter.compute(params)
    const ok = run(pointParams(item.no, item))
    assert.equal(ok.failed, false, `${item.id} 打开就红了：${item.title}`)
    const bad = run({ ...chapter.defaults, ...item.failParams })
    assert.equal(bad.failed, true, `${item.id} 点「让它失效」没变红：${item.title}`)
  }
})

/** `model` 那几条是待办清单，不是能点的按钮：入口函数一律不返回它们。 */
test('model 的知识点不进任何入口', () => {
  // R152 起第 6 章那三条都补完了模型，这里允许 0 条；有 model 就一律不许进入口。
  const pending = KNOWLEDGE_POINTS.filter((item) => item.status === 'model')
  for (const item of pending) {
    assert.equal(knowledgeById(item.id), null)
    assert.ok(!knowledgeForChapter(item.no).some((row) => row.id === item.id))
  }
  assert.equal(KNOWLEDGE_TOTAL, KNOWLEDGE_POINTS.length)
})

test('knowledgeForChapter 只返回本章、且都能点开', () => {
  for (const no of [1, 6, 13]) {
    for (const item of knowledgeForChapter(no)) {
      assert.equal(item.no, no)
      assert.equal(item.status, 'ready')
    }
  }
  assert.deepEqual(knowledgeForChapter(99), [])
})

/** 老链接不能坏：`preset=b` 那种没有 kp，读出来必须是 null 而不是抛错。 */
test('readKnowledgeId 只认合法 id，其余一律 null', () => {
  assert.equal(readKnowledgeId('6-isi'), '6-isi')
  assert.equal(readKnowledgeId(' 6-eye '), '6-eye')
  assert.equal(readKnowledgeId('b'), null)
  assert.equal(readKnowledgeId('6-ISI'), null)
  assert.equal(readKnowledgeId(''), null)
  assert.equal(readKnowledgeId(null), null)
  assert.equal(knowledgeById('6-isi')?.title, '码间串扰')
})

/**
 * 桶容量是 2^k 不是 2^(n−k)：这两个数在 (7,4) 上正好是 16 与 8，
 * 概念一滑就把「每桶装几个」说成「有几个桶」，所以钉在读数里。
 */
test('第 11 章三条的读数与物理计数对得上', () => {
  const bucket = computeKnowledgePoint('ham-bucket', { level: 0, errors: 0 })
  assert.equal(bucket.readouts[0].value, '8')
  assert.equal(bucket.readouts[1].value, '16 个模式')
  assert.equal(bucket.failed, false)

  const dirty = computeKnowledgePoint('ham-bucket', { level: 0, errors: 2 })
  assert.equal(dirty.failed, true)
  assert.equal(dirty.readouts[3].value, '4 个')

  const miscorrect = computeKnowledgePoint('ham-miscorrect', { level: 0, errors: 2 })
  assert.equal(miscorrect.readouts[0].value, '21 / 21')
  assert.equal(miscorrect.readouts[1].value, '3 位')
  assert.match(miscorrect.conclusion, /比不纠（2 位）还远/)

  const silent = computeKnowledgePoint('ham-silent', { level: 0, errors: 3 })
  assert.equal(silent.readouts[0].value, '7 / 35')
  assert.equal(silent.failed, true)
})

/**
 * 0 号码字全是 +1：内积就退化成「另一个码字自己正负是否各半」。
 * 两个用户拿同一个码字时内积是自相关 N——这才是这条知识点能红的反例。
 */
test('第 12 章 Walsh 码：默认正交、同码必红', () => {
  const ok = computeKnowledgePoint('walsh-orth', { worder: 1, wcode: 1 })
  assert.equal(ok.failed, false)
  assert.equal(ok.readouts[0].value, '8 个码片')
  assert.equal(ok.readouts[1].value, '0')
  assert.equal(ok.readouts[2].value, '+1 有 4 个 · −1 有 4 个')
  assert.equal(ok.series.length, 2)
  assert.equal(ok.series[0].points.length, 16)

  const same = computeKnowledgePoint('walsh-orth', { worder: 1, wcode: 0 })
  assert.equal(same.failed, true)
  assert.equal(same.readouts[1].value, '8')
  assert.match(same.conclusion, /不同用户给不同码字/)

  const wide = computeKnowledgePoint('walsh-orth', { worder: 3, wcode: 5 })
  assert.equal(wide.failed, false)
  assert.equal(wide.readouts[0].value, '32 个码片')
  assert.equal(wide.readouts[2].value, '+1 有 16 个 · −1 有 16 个')
})

/**
 * 第 13 章三条：噪声把残余顶起来、判定带怎么算「锁住」、Costas 的 π 模糊。
 * 读数一律钉到数，避免「能变红但报的数不对」这种半绿半红。
 */
test('第 13 章：噪声残余、锁住判法、Costas 相位模糊', () => {
  const noise = computeKnowledgePoint('pll-noise', { k: 0.6, theta0: 2, sigma: 0.1 })
  assert.equal(noise.failed, false)
  assert.equal(noise.readouts[0].value, '0.088 弧度')
  assert.equal(noise.readouts[1].value, '0.109')
  assert.equal(noise.readouts[2].value, '0.81')
  assert.equal(noise.series[0].points.length, 601)

  const noisy = computeKnowledgePoint('pll-noise', { k: 0.6, theta0: 2, sigma: 0.6 })
  assert.equal(noisy.failed, true)
  assert.equal(noisy.readouts[0].value, '0.576 弧度')
  assert.equal(noisy.readouts[1].value, '0.655')
  assert.match(noisy.conclusion, /小角近似/)

  const locked = computeKnowledgePoint('pll-detect', { k: 0.6, theta0: 2, sigma: 0 })
  assert.equal(locked.failed, false)
  assert.equal(locked.readouts[0].value, '第 7 步')
  assert.equal(locked.readouts[1].value, '0 次')
  assert.equal(locked.readouts[3].value, '两种判法一致')

  const wobbly = computeKnowledgePoint('pll-detect', { k: 0.6, theta0: 2, sigma: 0.3 })
  assert.equal(wobbly.failed, true)
  assert.equal(wobbly.readouts[1].value, '2 次')
  assert.equal(wobbly.readouts[3].value, '两种判法打架')

  const costas = computeKnowledgePoint('costas-ambiguity', { k: 0.4, theta0: 1 })
  assert.equal(costas.failed, false)
  assert.equal(costas.readouts[1].value, '0.0°')
  assert.equal(costas.readouts[2].value, '同相（0°）')

  const flipped = computeKnowledgePoint('costas-ambiguity', { k: 0.4, theta0: 2 })
  assert.equal(flipped.failed, true)
  assert.equal(flipped.readouts[1].value, '180.0°')
  assert.equal(flipped.readouts[2].value, '整圈反相（180°）')
})

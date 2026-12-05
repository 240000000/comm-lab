import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  EXPLAIN_SYSTEM_PROMPT,
  buildExplainPrompt,
  explainFor,
  explainLine,
  shouldExplain,
} from '../src/course/assistantExplain.ts'
import type { KnowledgePoint } from '../src/course/knowledge.ts'
import { getScreenContext, setScreenContext } from '../src/course/screen.ts'

const POINT = {
  id: '1-capacity',
  no: 1,
  title: '香农公式',
  question: '一条带噪信道最多能塞多少比特？',
  summary: '带宽翻倍容量线性涨，信噪比翻倍只多一比特。',
  definition: '香农容量：C = B·log₂(1+S/N)，带宽与信噪比一起决定上限。',
  params: {},
  failParams: {},
  failNote: '把带宽当成能无限换速率，信噪比掉下去时容量会跟着掉。',
  status: 'ready',
} as KnowledgePoint

test('讲解的提示词带上这一屏的知识点与失效说明', () => {
  const prompt = buildExplainPrompt(POINT, '为什么信噪比翻倍只多一比特？')
  assert.match(prompt, /第 1 章/)
  assert.match(prompt, /香农公式/)
  assert.match(prompt, /一条带噪信道最多能塞多少比特/)
  assert.match(prompt, /把带宽当成能无限换速率/)
  assert.match(prompt, /为什么信噪比翻倍只多一比特/)
  assert.match(prompt, /本站这一节的结论：带宽翻倍容量线性涨/)
  assert.match(prompt, /定义：香农容量：C = B·log₂\(1\+S\/N\)/)
  assert.match(EXPLAIN_SYSTEM_PROMPT, /两到四句/)
  assert.match(EXPLAIN_SYSTEM_PROMPT, /不要编造/)
})

test('模型回话去掉首尾空白后原样返回', async () => {
  const reply = await explainFor(POINT, '为什么', async () => ({
    status: 'ok',
    content: '  容量随带宽线性长，随信噪比只按对数长。  ',
  }))
  assert.deepEqual(reply, { status: 'ok', text: '容量随带宽线性长，随信噪比只按对数长。' })
})

test('端点没配时返回 offline，不算错误', async () => {
  const reply = await explainFor(POINT, '为什么', async () => ({ status: 'offline' }))
  assert.deepEqual(reply, { status: 'offline' })
})

test('请求抛异常或回话为空都归为 error', async () => {
  const thrown = await explainFor(POINT, '为什么', async () => {
    throw new Error('boom')
  })
  assert.deepEqual(thrown, { status: 'error' })
  const empty = await explainFor(POINT, '为什么', async () => ({ status: 'ok', content: '   ' }))
  assert.deepEqual(empty, { status: 'error' })
})

test('第二层回话带出处，和本地答案分得开', () => {
  const line = explainLine(POINT, '带宽翻倍容量翻倍。')
  assert.match(line, /依据：《香农公式》/)
  assert.match(line, /带宽翻倍容量翻倍/)
})

test('带上这一屏的滑块与读数，模型才知道用户在问哪张图', () => {
  const prompt = buildExplainPrompt(POINT, '现在这张图为啥是弯的？', {
    no: 1,
    title: '香农公式',
    params: [{ label: '带宽', value: '3kHz' }],
    readouts: [{ label: '容量', value: '9.6 kbit/s' }],
    conclusion: '容量按带宽线性涨，按信噪比对数涨。',
    figure: {
      xLabel: '信噪比 / dB',
      yLabel: '容量 / kbit/s',
      series: ['容量', '当前工作点'],
    },
  })
  assert.match(prompt, /用户此刻的滑块：带宽=3kHz/)
  assert.match(prompt, /这一屏的读数：容量 = 9.6 kbit\/s/)
  assert.match(prompt, /本站这一节的结论：容量按带宽线性涨/)
  assert.match(prompt, /这一屏的图：横轴 信噪比 \/ dB；纵轴 容量 \/ kbit\/s；画的是 容量、当前工作点/)
  // 没登记这一屏时提示词保持原样，不多出空行。
  const plain = buildExplainPrompt(POINT, '为什么')
  assert.doesNotMatch(plain, /用户此刻的滑块/)
})

test('explainFor 把这一屏一起递进去', async () => {
  let seen = ''
  const reply = await explainFor(
    POINT,
    '为什么',
    async (prompt) => {
      seen = prompt
      return { status: 'ok', content: '按对数长。' }
    },
    {
      no: 1,
      title: '香农公式',
      params: [{ label: '信噪比', value: '12dB' }],
      readouts: [{ label: '容量', value: '30 kbit/s' }],
    },
  )
  assert.deepEqual(reply, { status: 'ok', text: '按对数长。' })
  assert.match(seen, /信噪比=12dB/)
  assert.match(seen, /30 kbit\/s/)
})

test('结论只带一段，太长就截断，不把整节文字塞进提示词', () => {
  const long = '容量'.repeat(120)
  const prompt = buildExplainPrompt(POINT, '为什么', {
    no: 1,
    title: '香农公式',
    params: [],
    readouts: [],
    conclusion: long,
  })
  const line = prompt.split('\n').find((row) => row.startsWith('本站这一节的结论：')) ?? ''
  assert.ok(line.length > 0, '结论行应该出现')
  assert.ok(line.length <= '本站这一节的结论：'.length + 181, `结论行太长：${line.length}`)
  assert.ok(line.endsWith('…'), '截断后应该有省略号')
})

test('这一屏的现场随页面登记，离开就清空', () => {
  assert.equal(getScreenContext(), null)
  setScreenContext({
    no: 6,
    title: '眼图',
    params: [{ label: '噪声', value: '0.12' }],
    readouts: [{ label: '眼高', value: '0.86' }],
  })
  assert.equal(getScreenContext()?.title, '眼图')
  setScreenContext(null)
  assert.equal(getScreenContext(), null)
})

test('导航与考点不追加讲解：只有内容题值得第二层', () => {
  assert.equal(shouldExplain('hit'), true)
  assert.equal(shouldExplain('detail'), true)
  assert.equal(shouldExplain('next'), false)
  assert.equal(shouldExplain('quiz'), false)
  assert.equal(shouldExplain('chat'), false)
  assert.equal(shouldExplain('miss'), false)
})

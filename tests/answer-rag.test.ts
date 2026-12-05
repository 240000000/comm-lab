import test from 'node:test'
import assert from 'node:assert/strict'
import { buildKnowledgeContext, MAX_KNOWLEDGE_CHARS } from '../src/answer/rag.ts'

test('没有题面就不检索：提示词里不加资料', () => {
  const ctx = buildKnowledgeContext('   ')
  assert.equal(ctx.text, '')
  assert.equal(ctx.citation, null)
})

test('命中的知识点带标题、疑问句、失效条件与「依据」要求', () => {
  const ctx = buildKnowledgeContext('眼图')
  assert.ok(ctx.citation, '「眼图」应当命中一条知识点')
  assert.equal(ctx.citation?.title, '眼图')
  assert.match(ctx.text, /依据：/)
  assert.match(ctx.text, /这一档失效的地方/)
  assert.match(ctx.text, /眼图/)
})

test('检索不到就不硬塞资料', () => {
  const ctx = buildKnowledgeContext('qwertyzzz')
  assert.equal(ctx.text, '')
  assert.equal(ctx.citation, null)
})

test('资料段有字数上限，且引用带可点的知识点 id', () => {
  const ctx = buildKnowledgeContext('信道容量')
  assert.ok(ctx.citation)
  assert.ok(ctx.text.length > 0 && ctx.text.length <= MAX_KNOWLEDGE_CHARS)
  assert.equal(ctx.citation.id, '4-capacity')
  assert.equal(ctx.citation.no, 4)
})

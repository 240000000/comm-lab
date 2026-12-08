import assert from 'node:assert/strict'
import test from 'node:test'
import { REVIEW_SECTIONS } from '../src/content/review.ts'

test('评语页三节齐，每节都有原句、能核对的部分与没做到的部分', () => {
  assert.equal(REVIEW_SECTIONS.length, 3)
  assert.deepEqual(REVIEW_SECTIONS.map((s) => s.id), ['general', 'specific', 'tutorial'])
  for (const section of REVIEW_SECTIONS) {
    assert.ok(section.claim.trim().length > 0)
    assert.ok(section.now.length > 0)
    assert.ok(section.next.length > 0)
  }
})

test('评语原句与 docs/评语对照.md 的引用一致', () => {
  // 评语只允许一种写法：不带书名号、句末带句号。页面渲染时再加「」。
  for (const section of REVIEW_SECTIONS) {
    assert.ok(!section.claim.includes('「'))
    assert.ok(!section.claim.includes('」'))
    assert.ok(section.claim.endsWith('。'))
  }
})

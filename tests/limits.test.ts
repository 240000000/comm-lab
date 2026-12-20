/**
 * 已知限制页的结构判据（R693）。
 *
 * 这页曾有整段「学习闭环」section 被复制两遍、`key={section.id}` 于是 React 报重复 key，
 * 页脚链接也成双出现。真页巡检抓到 console.error 才定位到，补这一层静态判据防它再回来。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/labs/LimitsPage.tsx', import.meta.url), 'utf8')

const sectionIds = [...source.matchAll(/\bid:\s*'([a-z-]+)'/g)].map((m) => m[1])

test('已知限制页：每个 section 的 id 唯一，渲染 key 用的就是它', () => {
  assert.ok(sectionIds.length >= 5, `section 数量不对：${sectionIds.length}`)
  assert.equal(new Set(sectionIds).size, sectionIds.length, `section id 重复：${sectionIds.join(',')}`)
  assert.match(source, /key=\{section\.id\}/)
})

test('已知限制页：页脚每个入口只出现一次（不许重复粘贴）', () => {
  const foot = source.match(/<p className="limits-foot">([\s\S]*?)<\/p>/)?.[1] ?? ''
  assert.ok(foot, '找不到页脚')
  const links = [...foot.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
  assert.equal(new Set(links).size, links.length, `页脚链接重复：${links.join(',')}`)
  for (const href of ['#/course', '#/solve', '#/report', '#/project']) {
    assert.equal(links.filter((one) => one === href).length, 1, `页脚 ${href} 应恰好一次`)
  }
})

test('已知限制页：每个 section 的 now/next 都有内容，没有空壳', () => {
  const blocks = source.split(/\n  \{\n    id: '/).slice(1)
  assert.equal(blocks.length, sectionIds.length)
  for (const block of blocks) {
    const id = block.slice(0, block.indexOf("'"))
    assert.ok(/now:\s*\[[\s\S]*?'/.test(block), `${id} 的 now 是空的`)
    assert.ok(/next:\s*\[[\s\S]*?'/.test(block), `${id} 的 next 是空的`)
  }
})

test('运行时巡检闸门：spot:runtime 已注册，判据覆盖重复 key、异常、空白画布', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.scripts['spot:runtime'], 'node scripts/spot-runtime.mjs')
  const script = readFileSync(new URL('../scripts/spot-runtime.mjs', import.meta.url), 'utf8')
  for (const marker of [
    'Runtime.consoleAPICalled', 'Runtime.exceptionThrown', 'Log.entryAdded',
    'Network.responseReceived', 'getImageData', 'blankCanvas',
    '页面几乎空白', '全透明 canvas', 'process.exit(1)',
  ]) assert.ok(script.includes(marker), `运行时巡检少了判据：${marker}`)
})

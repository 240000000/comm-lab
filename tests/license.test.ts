/**
 * 文档里说「许可见 LICENSE」，那就得真的有一个 LICENSE。
 *
 * R260 之前 README 这么写了好几个月，仓库根目录却没有这个文件——
 * `check-docs` 的 210 条断言全在核「数字对不对」，没有一条管「引用的文件在不在」。
 * 这条就是补那个洞：**散文里点名的文件名，必须能被 `existsSync` 认出来**。
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import test from 'node:test'

const ROOT = new URL('../', import.meta.url)
const README = readFileSync(new URL('README.md', ROOT), 'utf8')

test('仓库根目录有 LICENSE，而且不是个空壳', () => {
  const path = new URL('LICENSE', ROOT)
  assert.ok(existsSync(path), 'README 说许可见 LICENSE，但仓库里没有这个文件')
  assert.ok(statSync(path).size > 500, 'LICENSE 太短了，看着像占位')
  const text = readFileSync(path, 'utf8')
  assert.match(text, /MIT License/, '许可证正文不是 MIT')
  assert.match(text, /Permission is hereby granted/, '许可证缺授权段落')
  assert.match(text, /THE SOFTWARE IS PROVIDED "AS IS"/, '许可证缺免责声明')
})

test('README 那句许可说明指向的东西真的存在', () => {
  const match = README.match(/许可[^\n]*`([^`]+)`/)
  assert.ok(match, 'README 里找不到许可那一句')
  const target = match[1]
  if (/^[a-z]+:\/\//.test(target)) return
  assert.ok(existsSync(new URL(target, ROOT)), `README 提到的 ${target} 不存在`)
})

test('裸写包名的文件都在（防止再出现「说了没有」）', () => {
  // 只挑这一类：README 用反引号点名一个像文件的名字，且不含路径分隔符。
  const names = [...README.matchAll(/`([A-Za-z][\w.-]*\.(?:md|json|ts|tsx|css|html|mjs|yml))`/g)].map((m) => m[1])
  const missing = [...new Set(names)].filter((name) => {
    const candidates = [new URL(name, ROOT), new URL(`docs/${name}`, ROOT), new URL(`src/${name}`, ROOT)]
    return !candidates.some((url) => existsSync(url))
  })
  assert.deepEqual(missing, [], `README 提到这些文件名，但仓库里都找不到：${missing.join('、')}`)
})

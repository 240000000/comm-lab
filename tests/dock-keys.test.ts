/**
 * 键盘用户能不能用这两件事：**挪得动**、**关得掉**。
 *
 * 鼠标那条路 R256–R260 已经验过四轮了（按头像能拖、拖完记得住、跳转不被抢 click）；
 * 键盘这条路一直没人走，所以这里既测纯函数（一步挪多少、到边怎么夹），
 * 也测源码里那两个入口真的接上了（方向键在标题栏上、Esc 在窗口上）。
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { clampSpot, KEY_STEP, nudgeSpot } from '../src/labs/dockPlacement.ts'

const SOURCE = readFileSync(new URL('../src/labs/AssistantDock.tsx', import.meta.url), 'utf8')

const VIEW = { width: 1440, height: 900 }
const BOX = { width: 320, height: 420 }

test('键盘挪一格：左 24、右 24、上 24、下 24', () => {
  const start = { left: 400, top: 300 }
  assert.deepEqual(nudgeSpot(start, BOX, VIEW, -KEY_STEP, 0), { left: 376, top: 300 })
  assert.deepEqual(nudgeSpot(start, BOX, VIEW, KEY_STEP, 0), { left: 424, top: 300 })
  assert.deepEqual(nudgeSpot(start, BOX, VIEW, 0, -KEY_STEP), { left: 400, top: 276 })
  assert.deepEqual(nudgeSpot(start, BOX, VIEW, 0, KEY_STEP), { left: 400, top: 324 })
  assert.equal(KEY_STEP, 24)
})

test('键盘挪到边就停住，和鼠标拖用的是同一套夹取', () => {
  const topLeft = { left: 12, top: 12 }
  assert.deepEqual(nudgeSpot(topLeft, BOX, VIEW, -KEY_STEP, -KEY_STEP), topLeft)
  const bottomRight = { left: VIEW.width - BOX.width - 12, top: VIEW.height - BOX.height - 12 }
  assert.deepEqual(nudgeSpot(bottomRight, BOX, VIEW, KEY_STEP, KEY_STEP), bottomRight)
  // 中间态：夹取结果必须等于 clampSpot，不许出现「键盘一套、鼠标另一套」。
  const nearEdge = { left: VIEW.width - BOX.width - 20, top: VIEW.height - BOX.height - 20 }
  assert.deepEqual(nudgeSpot(nearEdge, BOX, VIEW, 200, 200), clampSpot({ left: nearEdge.left + 200, top: nearEdge.top + 200 }, BOX, VIEW))
})

test('Esc 真的接上了：展开时监听 keydown，收起并回到 idle', () => {
  assert.match(SOURCE, /event\.key !== 'Escape'/, '缺少 Escape 判断')
  assert.match(SOURCE, /window\.addEventListener\('keydown', onKey\)/, 'Esc 没有挂在窗口上（焦点不在小窗里也要能按）')
  assert.match(SOURCE, /setOpen\(false\)/, 'Esc 之后没有把小窗收起')
  // 收起时必须把语音停掉、口型归零，否则形象会停在说话的中途。
  const escBlock = SOURCE.slice(SOURCE.indexOf("event.key !== 'Escape'"), SOURCE.indexOf("window.addEventListener('keydown', onKey)"))
  assert.match(escBlock, /stopSpeak\.current\(\)/, 'Esc 时没有停语音')
  assert.match(escBlock, /setMouth\(0\)/, 'Esc 时没有把口型归零')
  assert.match(escBlock, /setState\('idle'\)/, 'Esc 时没有把形象状态置回 idle')
})

test('方向键接在标题栏上：可聚焦、有键处理、四个方向都认', () => {
  assert.match(SOURCE, /className="assistant-dock-head assistant-dock-grip"[\s\S]{0,200}tabIndex=\{0\}/, '标题栏不能聚焦')
  assert.match(SOURCE, /onKeyDown=\{/, '标题栏没有 onKeyDown')
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
    assert.ok(SOURCE.includes(`'${key}'`), `方向键 ${key} 没处理`)
  }
  assert.match(SOURCE, /nudgeSpot\(spot, box, view, dx, dy\)/, '方向键没有走 nudgeSpot（会和拖拽的边界行为分叉）')
  assert.match(SOURCE, /persistSpot\(next\)/, '键盘挪完没有记住位置（刷新会跳回原处）')
})

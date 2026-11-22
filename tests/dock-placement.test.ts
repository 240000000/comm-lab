import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  clampSpot,
  DOCK_MARGIN,
  defaultSpot,
  parseSpot,
  startsDrag,
  stringifySpot,
  type DockBox,
} from '../src/labs/dockPlacement.ts'

const PHONE: DockBox = { width: 64, height: 64 }
const PANEL: DockBox = { width: 320, height: 420 }
const DESKTOP = { width: 1440, height: 900 }
const SMALL = { width: 320, height: 480 }

function fakeNode(
  inside: unknown[] = [],
  closestMatch: unknown = null,
): { closest(sel: string): unknown; contains(node: unknown): boolean } {
  return {
    closest: () => closestMatch,
    contains: (node) => inside.includes(node) || node === undefined,
  }
}

test('按在抓手里的图标上也算拖（头像画在 canvas 里，用户按的就是它）', () => {
  const icon = fakeNode()
  const handle = fakeNode([icon], null)
  // 真页里 closest('button') 找到的就是抓手自己那个 <button>
  icon.closest = () => handle
  assert.equal(startsDrag(icon as never, handle as never), true)
})

test('按在面板里的链接上不拖窗，链接要能点开', () => {
  const link = fakeNode()
  const handle = fakeNode([link], null)
  link.closest = () => link
  assert.equal(startsDrag(link as never, handle as never), false)
})

test('按在输入框上不拖窗', () => {
  const input = fakeNode()
  const handle = fakeNode([input], null)
  input.closest = () => input
  assert.equal(startsDrag(input as never, handle as never), false)
})

test('默认落在右下角，离边 22px', () => {
  const spot = defaultSpot(PHONE, DESKTOP)
  assert.equal(spot.left, 1440 - 64 - 22)
  assert.equal(spot.top, 900 - 64 - 22)
})

test('拖出右边界会被夹回来，不会有一半在屏幕外', () => {
  const spot = clampSpot({ left: 5000, top: 200 }, PHONE, DESKTOP)
  assert.equal(spot.left, DESKTOP.width - PHONE.width - DOCK_MARGIN)
  assert.equal(spot.top, 200)
})

test('拖出左边界与上边界同样夹回来', () => {
  const spot = clampSpot({ left: -800, top: -40 }, PHONE, DESKTOP)
  assert.equal(spot.left, DOCK_MARGIN)
  assert.equal(spot.top, DOCK_MARGIN)
})

test('换成展开的 320×420 后，同一个位置要重新夹一遍', () => {
  const reopened = clampSpot({ left: 1300, top: 700 }, PANEL, DESKTOP)
  assert.equal(reopened.left, DESKTOP.width - PANEL.width - DOCK_MARGIN)
  assert.equal(reopened.top, DESKTOP.height - PANEL.height - DOCK_MARGIN)
})

test('窗口比面板还窄时横向退到左边，纵向按还能放下的位置收', () => {
  // 320 宽的窗口放不下 320 宽的面板：横向只能留 12；纵向 480 还放得下 420，就夹到 48。
  const spot = clampSpot({ left: 200, top: 300 }, PANEL, SMALL)
  assert.equal(spot.left, DOCK_MARGIN)
  assert.equal(spot.top, SMALL.height - PANEL.height - DOCK_MARGIN)
})

test('存起来再读回来是同一个位置（像素存整，拖出来的小数会被抹平）', () => {
  const spot = { left: 124, top: 45 }
  assert.deepEqual(parseSpot(stringifySpot(spot)), spot)
  assert.deepEqual(parseSpot(stringifySpot({ left: 123.6, top: 44.4 })), { left: 124, top: 44 })
})

test('localStorage 里的脏数据一律当没存过', () => {
  assert.equal(parseSpot(null), null)
  assert.equal(parseSpot(''), null)
  assert.equal(parseSpot('{oops'), null)
  assert.equal(parseSpot('{"left":"12","top":3}'), null)
  assert.equal(parseSpot('{"left":12}'), null)
})

test('按下压着的就是抓手本身：收起态那个 <button> 也能拖着走', () => {
  const handle = { closest: () => ({}) }
  assert.equal(startsDrag(handle, handle), true)
})

test('按在抓手里面的按钮上：算点按钮，不拖窗', () => {
  const handle = { closest: () => null }
  const inner = { closest: () => ({}) }
  assert.equal(startsDrag(inner, handle), false)
})

test('按在空白处：算拖窗', () => {
  const handle = { closest: () => null }
  const blank = { closest: () => null }
  assert.equal(startsDrag(blank, handle), true)
})

/**
 * 知识点深度融合层（insight.ts）单测：767 屏不再只是背景，而是天赋数值、遗物锚点与战术资源的来源。
 *
 * 钉住：天赋树分组与三幕同源、解锁条件由图鉴检视现算、加成由代表屏真实读数派生、
 * 每条遗物都锚到真实一屏、检定题按塔类产出对应战术标记。全部用真实内容包。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { CoursePack } from '../src/content/schema.ts'
import { codexOf } from '../src/course/codex.ts'
import { CHAPTER_LORE, TOWER_CLASSES } from '../src/course/lore.ts'
import { RELICS } from '../src/course/relics.ts'
import {
  emptyInsight, insightBonus, insightTree, quizTactic, relicAnchor, TOKEN_KINDS,
} from '../src/course/insight.ts'

const index = JSON.parse(
  readFileSync(new URL('../public/content/index.json', import.meta.url), 'utf8'),
) as { packs: Array<{ id: string; path: string }> }
const packs: CoursePack[] = index.packs.map((entry) =>
  JSON.parse(readFileSync(new URL(`../public/content/${entry.path}`, import.meta.url), 'utf8')) as CoursePack,
)
const codex = codexOf(packs)

const HOOKS = ['damage', 'towerDamage', 'range', 'counter', 'quizEnergy', 'startBandwidth', 'coreMax', 'waveEnergy']

test('天赋树：六类塔两阶 + 三幕共 15 节点，锚点都是 767 屏里真实的一屏', () => {
  const nodes = insightTree(codex)
  assert.equal(nodes.length, 15)
  assert.equal(new Set(nodes.map((one) => one.id)).size, 15)
  const ids = new Set(codex.map((one) => one.id))
  for (const node of nodes) {
    assert.ok(node.name.length >= 3 && node.desc.length >= 12, `${node.id} 说明太薄`)
    assert.ok(HOOKS.includes(node.hook), `${node.id} hook 非法`)
    assert.ok(node.value > 0, `${node.id} 没有生效值`)
    assert.ok(node.cards.length > 0 && node.required > 0 && node.required <= node.cards.length)
    assert.ok(node.cards.every((id) => ids.has(id)), `${node.id} 关联了不存在的屏`)
    assert.ok(ids.has(node.anchor.cardId), `${node.id} 锚点不是真实屏`)
    assert.ok(node.anchor.title.length >= 2 && node.anchor.href.startsWith('#/'))
    if (node.hook === 'towerDamage') assert.ok(TOWER_CLASSES.some((one) => one.id === node.tower))
  }
  // 六类塔各两阶
  for (const cls of TOWER_CLASSES) assert.equal(nodes.filter((one) => one.id.startsWith(cls.id)).length, 2)
  // 三幕分组与 CHAPTER_LORE.act 完全一致
  const actNodes = nodes.filter((one) => one.id.startsWith('act-'))
  assert.equal(actNodes.length, 3)
  for (let at = 0; at < 3; at += 1) {
    const chapters = CHAPTER_LORE.filter((one) => one.act === `act${at + 1}`).map((one) => one.topicId)
    const wanted = new Set(codex.filter((one) => chapters.includes(one.chapter)).map((one) => one.id))
    assert.deepEqual(new Set(actNodes[at].cards), wanted, `第 ${at + 1} 幕分组与剧情幕不一致`)
  }
  assert.deepEqual(insightTree(codex).map((one) => one.id), nodes.map((one) => one.id), '同内容逐位可复现')
})

test('图鉴检视解锁天赋：空检视零加成，看过对应屏才解锁，加成只落对应字段', () => {
  const nodes = insightTree(codex)
  const zero = insightBonus(codex, [])
  assert.deepEqual(zero.bonus, emptyInsight())
  assert.equal(zero.nodes.filter((one) => one.unlocked).length, 0)
  const first = nodes[0]
  const partial = first.cards.slice(0, Math.max(0, first.required - 1))
  assert.equal(insightBonus(codex, partial).nodes[0].unlocked, first.required > 1 ? false : true)
  const enough = insightBonus(codex, first.cards.slice(0, first.required))
  assert.equal(enough.nodes[0].unlocked, true)
  assert.ok(enough.bonus.unlocked.includes(first.id))
  assert.equal(enough.nodes[0].seen, first.required)
  // 只解锁这一个节点时，加成表其余字段保持 0
  const keys = Object.keys(emptyInsight()).filter((one) => one !== 'unlocked') as Array<keyof ReturnType<typeof emptyInsight>>
  const hookKey = first.hook === 'towerDamage' ? 'towerDamage' : first.hook
  for (const key of keys) {
    if (key === hookKey) continue
    const value = enough.bonus[key]
    if (typeof value === 'number') assert.equal(value, 0, `${key} 不该被误加`)
    else assert.equal(Object.keys(value).length, 0)
  }
  // 全看过：15 节点全解锁，加成非负且确定性
  const all = insightBonus(codex, codex.map((one) => one.id))
  assert.equal(all.nodes.filter((one) => one.unlocked).length, 15)
  assert.equal(all.bonus.unlocked.length, 15)
  assert.ok(all.bonus.startBandwidth > 0 && all.bonus.coreMax > 0 && all.bonus.waveEnergy > 0)
  assert.deepEqual(all.bonus, insightBonus(codex, codex.map((one) => one.id)).bonus)
  assert.ok(all.nodes.every((one) => one.seen <= one.cards.length))
})

test('遗物教材锚点：30 条遗物都锚到真实一屏并带读数，确定性且贴合知识点', () => {
  const ids = new Set(codex.map((one) => one.id))
  let titled = 0
  for (const relic of RELICS) {
    const anchor = relicAnchor(relic, codex)
    assert.ok(ids.has(anchor.cardId), `${relic.id} 没锚到真实屏`)
    assert.ok(anchor.title.length >= 2 && anchor.href.startsWith('#/'))
    assert.equal(relicAnchor(relic, codex).cardId, anchor.cardId, `${relic.id} 锚点要确定`)
    if (anchor.readingText.length > 0) titled += 1
  }
  assert.equal(RELICS.length, 30)
  assert.ok(titled >= 25, '大多数锚点屏都要有现算读数')
  // 换一屏集合会换锚点，但不能返回空
  const half = codex.slice(0, 300)
  for (const relic of RELICS.slice(0, 5)) assert.ok(ids.has(relicAnchor(relic, half).cardId))
})

test('检定战术标记：六类塔映射六种互不重样效果，标记带着来源屏', () => {
  assert.equal(Object.keys(TOKEN_KINDS).length, 6)
  const kinds = new Set<string>()
  for (const cls of TOWER_CLASSES) {
    const card = codex.find((one) => one.tower === cls.id)!
    const token = quizTactic(card.quiz, card)
    kinds.add(token.kind)
    assert.ok(TOKEN_KINDS[token.kind])
    assert.equal(token.cardId, card.id)
    assert.equal(token.title, card.title)
    assert.ok(token.name.length >= 4 && token.desc.length >= 8 && token.glyph.length >= 1)
    assert.equal(quizTactic(card.quiz, card).id, token.id)
    assert.ok(token.id.includes(card.id))
  }
  assert.equal(kinds.size, 6, '六类塔要给六种不同战术资源')
})

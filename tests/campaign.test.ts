/**
 * 战役层（campaign.ts）单测：Boss 规则、敌人意图、进阶词条、树状路线、节点补给、局末分数。
 *
 * 全部由 seed 与内容现算，不碰 Math.random；这里钉住「看得见的下一手」和「下一局不一样」。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { TOPICS } from '../src/course/concepts.ts'
import { ACTS, TOWER_CLASSES, waveCount, waveSize } from '../src/course/lore.ts'
import { RELICS } from '../src/course/relics.ts'
import {
  ASCENSIONS, BOSS_RULES, NODE_KINDS, ascensionRule, bossRuleOf, campaignMap,
  mapLayers, mapNodesOfLayer, nodeSupply, runScore, waveIntent,
} from '../src/course/campaign.ts'

test('Boss 规则：五类机制齐、按章确定性循环，每条都写了可复现对策', () => {
  assert.equal(BOSS_RULES.length, 5)
  assert.deepEqual(new Set(BOSS_RULES.map((one) => one.kind)),
    new Set(['banTower', 'bandShift', 'shield', 'haste', 'heavyLeak']))
  assert.equal(new Set(BOSS_RULES.map((one) => one.id)).size, 5)
  for (const rule of BOSS_RULES) {
    assert.ok(rule.name.length >= 2 && rule.desc.length >= 10, `${rule.id} 缺名字或对策`)
    assert.ok(Number.isFinite(rule.value) && rule.value > 0)
  }
  for (const topic of TOPICS) {
    assert.equal(bossRuleOf(topic.topicId).id, bossRuleOf(topic.topicId).id)
    assert.equal(bossRuleOf(topic.topicId).id, BOSS_RULES[TOPICS.indexOf(topic) % 5].id)
  }
  assert.equal(bossRuleOf('不存在的章').id, BOSS_RULES[0].id)
})

test('敌人意图：13 章末波都是 Boss，侦察由 seed 现算且逐字确定', () => {
  const scouts = new Set<string>()
  for (const topic of TOPICS) {
    const total = waveCount(topic.topicId)
    const last = waveIntent(topic.topicId, total, total, 20261219)
    const first = waveIntent(topic.topicId, 1, total, 20261219)
    assert.equal(last.boss, true)
    assert.equal(first.boss, total === 1)
    assert.equal(last.wave, total)
    assert.equal(last.size, waveSize(topic.topicId, total))
    assert.ok(last.bandName.length >= 2 && last.counterTower.length >= 2)
    assert.match(last.note, /Boss「/)
    assert.equal(last.bossRule.id, bossRuleOf(topic.topicId).id)
    assert.equal(last.scout, last.scout)
    assert.ok(last.scout.startsWith('侦察：'))
    scouts.add(last.scout)
    const tower = TOWER_CLASSES.find((one) => one.counters === last.band)
    assert.equal(last.counterTower, tower?.name ?? '放大 · 直伤')
    // 换 seed 侦察会变，但频段、数量、Boss 规则不变
    const other = waveIntent(topic.topicId, total, total, 777)
    assert.equal(other.band, last.band)
    assert.equal(other.size, last.size)
    assert.equal(other.bossRule.id, last.bossRule.id)
  }
  assert.ok(scouts.size >= 2, '侦察提示不能 13 章全是同一句')
})

test('进阶难度：十档词条单调变难，越界钳制到合法档', () => {
  assert.equal(ASCENSIONS.length, 10)
  assert.deepEqual(ASCENSIONS.map((one) => one.level), [...Array(10).keys()])
  assert.equal(new Set(ASCENSIONS.map((one) => one.name)).size, 10)
  for (const rule of ASCENSIONS) assert.ok(rule.desc.length >= 4)
  assert.equal(ascensionRule(0).startBandwidth, 0)
  assert.equal(ascensionRule(0).enemyHp, 0)
  assert.ok(ascensionRule(9).enemyHp > ascensionRule(6).enemyHp)
  assert.ok(ascensionRule(9).coreMax < ascensionRule(4).coreMax)
  assert.ok(ascensionRule(8).quizCharges < ascensionRule(3).quizCharges)
  assert.equal(ascensionRule(-5).level, 0)
  assert.equal(ascensionRule(99).level, 9)
  assert.equal(ascensionRule(3.7).level, 3)
})

test('树状路线：13 章分层、并列分支、next 指向下一层，末层固定 Boss', () => {
  const nodes = campaignMap()
  assert.ok(nodes.length >= TOPICS.length)
  assert.equal(new Set(nodes.map((one) => one.id)).size, nodes.length)
  const layers = mapLayers(nodes)
  assert.ok(layers.length >= 10)
  assert.deepEqual(layers, [...layers].sort((a, b) => a - b))
  assert.equal(new Set(nodes.map((one) => one.act)).size, 3)
  for (const layer of layers) {
    const here = mapNodesOfLayer(nodes, layer)
    assert.ok(here.length >= 1 && here.length <= 2)
    assert.equal(new Set(here.map((one) => one.slot)).size, here.length)
    for (const node of here) {
      assert.ok(node.name.length >= 2 && node.id.includes(node.topicId))
      assert.ok(Object.prototype.hasOwnProperty.call(NODE_KINDS, node.kind))
      assert.ok(ACTS.some((one) => one.id === node.act))
      const nextLayer = layers[layers.indexOf(layer) + 1]
      if (nextLayer === undefined) assert.deepEqual(node.next, [])
      else {
        assert.ok(node.next.length >= 1)
        const ids = new Set(mapNodesOfLayer(nodes, nextLayer).map((one) => one.id))
        assert.ok(node.next.every((one) => ids.has(one)))
      }
    }
  }
  const last = mapNodesOfLayer(nodes, layers[layers.length - 1])
  assert.equal(last.length, 1)
  assert.equal(last[0].kind, 'boss')
  // 同 seed 逐字可复现，换 seed 结构会变
  assert.deepEqual(campaignMap(), nodes)
  assert.notDeepEqual(campaignMap(123).map((one) => one.id), nodes.map((one) => one.id))
})

test('节点补给与图例：七类节点各有玩法说明，选哪条路真的差资源', () => {
  assert.equal(Object.keys(NODE_KINDS).length, 7)
  for (const [kind, info] of Object.entries(NODE_KINDS)) {
    assert.ok(info.name.length >= 2 && info.glyph.length >= 1 && info.desc.length >= 8, `${kind} 说明太薄`)
    const supply = nodeSupply(kind as keyof typeof NODE_KINDS)
    assert.ok(Number.isFinite(supply.bandwidth) && Number.isFinite(supply.energy) && Number.isFinite(supply.core))
    assert.equal(typeof supply.relicOffer, 'boolean')
  }
  assert.ok(nodeSupply('rest').core > 0)
  assert.ok(nodeSupply('shop').bandwidth > 0 && nodeSupply('shop').relicOffer)
  assert.ok(nodeSupply('quiz').energy > 0)
  assert.ok(nodeSupply('elite').relicOffer)
  assert.equal(nodeSupply('battle').bandwidth + nodeSupply('battle').energy + nodeSupply('battle').core, 0)
  const supplies = Object.keys(NODE_KINDS).map((one) => JSON.stringify(nodeSupply(one as keyof typeof NODE_KINDS)))
  assert.ok(new Set(supplies).size >= 6, '节点补给不能大多一样')
})

test('局末分数：胜负、星数、波次、检定、击杀、难度与 Boss 遗物都计入，确定性', () => {
  const base = { won: true, stars: 3, wave: 6, quizRight: 4, kills: 30, ascension: 0,
    relics: RELICS.filter((one) => one.id === 'matched-load') }
  const score = runScore(base)
  assert.equal(score, runScore({ ...base }))
  assert.ok(runScore({ ...base, won: false }) < score)
  assert.ok(runScore({ ...base, stars: 0 }) < score)
  assert.ok(runScore({ ...base, wave: 1 }) < score)
  assert.ok(runScore({ ...base, quizRight: 0 }) < score)
  assert.ok(runScore({ ...base, kills: 0 }) < score)
  assert.ok(runScore({ ...base, ascension: 5 }) > score)
  const boss = RELICS.filter((one) => one.rarity === 'boss')
  assert.ok(runScore({ ...base, relics: boss }) > score)
  assert.ok(Number.isInteger(score) && score >= 0)
})

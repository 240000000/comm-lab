/**
 * 局内构筑层（relics.ts）单测：遗物不是数值贴纸，而是「改规则」+「带知识点落点」。
 *
 * 钉住：每条遗物的 hook/lore/代价齐全；汇总只剩一张 RelicBonus 表；三选一确定性、
 * 去已持有、Boss 池受解锁点控制；永久解锁按分数逐档开。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  RELICS, UNLOCK_TIERS, relicBonus, relicOf, relicOffer, unlockedRelics, unlockTier,
} from '../src/course/relics.ts'
import { TOWER_CLASSES } from '../src/course/lore.ts'

const HOOKS = ['damage', 'towerDamage', 'range', 'counter', 'quizEnergy', 'comboStep',
  'waveBandwidth', 'waveEnergy', 'coreOnKill', 'energyRegen', 'costScale',
  'splash', 'shieldOnWave', 'quizCharges', 'slowOnHit'] as const

test('遗物清单：id 唯一、每条都能讲清是哪条教材规则，Boss 遗物必带负面', () => {
  assert.ok(RELICS.length >= 28)
  assert.equal(new Set(RELICS.map((one) => one.id)).size, RELICS.length)
  const towers = new Set(TOWER_CLASSES.map((one) => one.id))
  for (const one of RELICS) {
    assert.ok(one.name.length >= 2 && one.glyph.length >= 1, `${one.id} 缺名字或符号`)
    assert.ok(one.desc.length >= 6, `${one.id} 缺效果说明`)
    assert.ok(one.lore.length >= 10, `${one.id} 没有知识点落点`)
    assert.ok(HOOKS.includes(one.hook as typeof HOOKS[number]), `${one.id} hook 非法`)
    assert.ok(Number.isFinite(one.value) && one.value !== 0, `${one.id} 没有生效值`)
    if (one.hook === 'towerDamage') assert.ok(one.tower && towers.has(one.tower), `${one.id} 塔类专精指错塔`)
    if (one.rarity === 'boss') assert.ok(one.drawback && one.drawback.length >= 4, `${one.id} Boss 遗物没有代价`)
    assert.equal(relicOf(one.id)?.id, one.id)
  }
  assert.equal(relicOf('不存在的遗物'), undefined)
  // 三档稀有度都要有，且至少覆盖全部 15 个 hook
  assert.deepEqual([...new Set(RELICS.map((one) => one.rarity))].sort(), ['boss', 'common', 'rare'])
  assert.equal(new Set(RELICS.map((one) => one.hook)).size, HOOKS.length)
})

test('汇总：只读一张 RelicBonus 表，去重、按 hook 分字段、特例与代价都落地', () => {
  const empty = relicBonus([])
  assert.equal(empty.damage, 0)
  assert.deepEqual(empty.drawbacks, [])
  const ids = ['matched-load', 'matched-load', 'power-amp', 'eye-diagram', 'shannon-bound']
  const b = relicBonus(ids)
  assert.ok(Math.abs(b.damage - (0.08 + 0.14)) < 1e-9, '重复持有不该叠两次')
  assert.ok(Math.abs((b.towerDamage.amp ?? 0) - 0.22) < 1e-9)
  assert.ok(Math.abs(b.range - 0.5) < 1e-9)
  assert.ok(Math.abs(b.counter - 0.1) < 1e-9, '香农上限要额外给克制 +0.1')
  const boss = relicBonus(['high-order-qam', 'wideband-array', 'coherent-core', 'max-likelihood'])
  assert.ok(Math.abs(boss.damage - 0.35) < 1e-9)
  assert.ok(Math.abs(boss.range - 1.4) < 1e-9)
  assert.ok(Math.abs(boss.splash - 0.6) < 1e-9, '宽带阵列额外给溅射')
  assert.ok(Math.abs(boss.waveEnergy - 8) < 1e-9, '相干核额外给能量')
  assert.equal(boss.quizCharges, 1, '最大似然额外给一次检定')
  assert.equal(boss.drawbacks.length, 4)
  assert.ok(boss.drawbacks.every((one) => one.length >= 4))
})

test('三选一：确定性、去掉已持有、同次不重复，Boss 只在精英/末波且解锁后才出', () => {
  const a = relicOffer([], 20261219, 3, false)
  const b = relicOffer([], 20261219, 3, false)
  assert.deepEqual(a.map((one) => one.id), b.map((one) => one.id))
  assert.equal(a.length, 3)
  assert.equal(new Set(a.map((one) => one.id)).size, 3)
  assert.ok(a.every((one) => one.rarity !== 'boss'), '常规波不该出 Boss 遗物')
  // 换 seed 或换波次，池子要真的不一样
  assert.notDeepEqual(a.map((one) => one.id), relicOffer([], 20261219, 4, false).map((one) => one.id))
  assert.notDeepEqual(a.map((one) => one.id), relicOffer([], 777, 3, false).map((one) => one.id))
  // 已持有不再出现
  const owned = a.map((one) => one.id)
  assert.ok(relicOffer(owned, 20261219, 3, false).every((one) => !owned.includes(one.id)))
  // 精英波 + 没解锁时仍不出 Boss
  assert.ok(relicOffer([], 20261219, 5, true).every((one) => one.rarity !== 'boss'))
  // 精英波 + 解锁了某条 Boss 遗物，它才有机会进池
  const allowed = ['high-order-qam']
  let sawBoss = false
  for (let wave = 1; wave <= 20; wave += 1) {
    if (relicOffer([], 20261219, wave, true, allowed).some((one) => one.id === 'high-order-qam')) sawBoss = true
  }
  assert.ok(sawBoss, '解锁后的 Boss 遗物要能真的抽到')
  assert.ok(relicOffer([], 20261219, 9, true, allowed).every((one) => one.rarity !== 'boss' || allowed.includes(one.id)))
})

test('永久解锁：分数逐档开放 Boss 池，tier/next 与阈值一致', () => {
  assert.equal(UNLOCK_TIERS.length, 4)
  assert.deepEqual(unlockedRelics(0), [])
  assert.deepEqual(unlockedRelics(39), [])
  assert.deepEqual(unlockedRelics(40), ['high-order-qam'])
  assert.equal(unlockedRelics(180).length, 6)
  assert.equal(new Set(unlockedRelics(999)).size, 6)
  // 所有解锁出来的都是真 Boss 遗物
  assert.ok(unlockedRelics(999).every((id) => relicOf(id)?.rarity === 'boss'))
  assert.deepEqual(unlockTier(0), { tier: 0, next: 40 })
  assert.deepEqual(unlockTier(40), { tier: 1, next: 100 })
  assert.deepEqual(unlockTier(100), { tier: 2, next: 180 })
  assert.deepEqual(unlockTier(180), { tier: 3, next: null })
  assert.deepEqual(unlockTier(99999), { tier: 3, next: null })
  for (let points = 0; points <= 220; points += 10) {
    assert.equal(unlockedRelics(points).length, UNLOCK_TIERS.slice(0, unlockTier(points).tier + 1).flatMap((one) => one.relics).length)
  }
})

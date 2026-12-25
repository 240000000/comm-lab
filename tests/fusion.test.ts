/**
 * 塔融合判据（R697）：15 种确定性配方、净增益但收益递减、代价落在带宽与塔位、可查图鉴。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  FUSION_RECIPES, FUSION_MULTIPLIER, FUSION_BANDWIDTH_COST, recipeOf, fusionLevel,
} from '../src/course/fusion.ts'
import { TOWER_CLASSES } from '../src/course/lore.ts'

test('融合配方：六类塔两两组合恰好 15 种，确定性、可查、无重复', () => {
  assert.equal(FUSION_RECIPES.length, 15)
  const ids = FUSION_RECIPES.map((one) => one.id)
  assert.equal(new Set(ids).size, 15)
  const pairs = new Set(FUSION_RECIPES.map((one) => [one.a, one.b].sort().join('+')))
  assert.equal(pairs.size, 15)
  for (const one of FUSION_RECIPES) {
    assert.ok(one.name.length >= 3 && one.desc.length >= 8, '配方要有可读名字与说明')
    assert.equal(one.bands.length, 2)
    assert.notEqual(one.a, one.b)
    assert.ok(['splash', 'chain', 'slow', 'repair', 'aura', 'pierce'].includes(one.mechanic))
  }
  // 同塔融合没有异塔配方（走升阶），且顺序无关。
  assert.equal(recipeOf('amp', 'amp'), null)
  assert.equal(recipeOf('amp', 'filter')?.id, recipeOf('filter', 'amp')?.id)
  // 所有塔类都出现在配方里
  for (const spec of TOWER_CLASSES) {
    assert.ok(FUSION_RECIPES.some((one) => one.a === spec.id || one.b === spec.id), `${spec.id} 没有融合配方`)
  }
})

test('融合定价：净增益 >1、<2（不无脑），等级与带宽代价写清', () => {
  assert.ok(FUSION_MULTIPLIER > 1 && FUSION_MULTIPLIER < 2, '净增益必须 >1 且 <2')
  assert.ok(FUSION_BANDWIDTH_COST > 0, '融合要有带宽代价')
  assert.ok(fusionLevel(1, 1) === 2 && fusionLevel(2, 1) === 3, '融合等级 = 两者较高 +1')
  assert.equal(fusionLevel(3, 3), 3, '融合等级封顶 3 级，不越过升级上限')
  const page = readFileSync(new URL('../src/labs/SiegePage.tsx', import.meta.url), 'utf8')
  const css = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')
  for (const marker of ['FUSION_RECIPES', 'fusionPreview', 'canFuse', 'fuseTowers', 'siege-fusion-codex', '威力 ×1.85']) {
    assert.ok(page.includes(marker), `页面少了融合判据：${marker}`)
  }
  for (const rule of ['.siege-fusion {', '.siege-fusion-codex {', '.siege-fusion-grid {', '.siege-fusion-btn {']) {
    assert.ok(css.includes(rule), `样式少了：${rule}`)
  }
})

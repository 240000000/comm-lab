/**
 * 塔融合（R697）：把「多铺塔」之外开一条「合成深度」路线。
 *
 * 设计口径（来自主流合成塔防/自走棋）：
 * - 净增益但收益递减：2 合 1 给 1.85 倍（>1 才值得合，<2 才不无脑）；
 * - 代价落在别处：融合占 2 座塔位变 1 座（少一个火力点与协同）、消耗带宽、只在布阵期；
 * - 确定性配方 + 可查图鉴：15 种异塔配方一一写明，不靠随机；
 * - 保留非融合退路：两座 2 级塔有时强过一座融合塔。
 *
 * 本模块只做纯数据与纯函数，不碰 DOM、不碰状态机。
 */
import type { TowerClass } from './lore.ts'
import { TOWER_CLASSES } from './lore.ts'

export type FusionRecipe = {
  id: string
  a: TowerClass
  b: TowerClass
  name: string
  glyph: string
  desc: string
  /** 双态塔同时拥有的两种克制频段。 */
  bands: [string, string]
  /** 额外机制：溅射/连锁/减速/修复/光环等，作用在攻击结算里。 */
  mechanic: 'splash' | 'chain' | 'slow' | 'repair' | 'aura' | 'pierce'
}

const order: TowerClass[] = ['amp', 'filter', 'mod', 'code', 'sync', 'array']
const names: Record<string, string> = {
  'amp+filter': '锐波棱镜', 'amp+mod': '爆相炮', 'amp+code': '自愈射灯', 'amp+sync': '贯穿射线', 'amp+array': '聚光阵列',
  'filter+mod': '浊流净栅', 'filter+code': '稳态灯塔', 'filter+sync': '锁相链', 'filter+array': '相位穹顶',
  'mod+code': '共生蜂巢', 'mod+sync': '散射链炮', 'mod+array': '广域幕',
  'code+sync': '谐振医院', 'code+array': '守护光环', 'sync+array': '群星链路',
}
const glyphs: Record<string, string> = {
  splash: '✺', chain: '⌁', slow: '❄', repair: '✚', aura: '❖', pierce: '⟶',
}
const mechanics: Record<string, FusionRecipe['mechanic']> = {
  'amp+filter': 'pierce', 'amp+mod': 'splash', 'amp+code': 'repair', 'amp+sync': 'chain', 'amp+array': 'aura',
  'filter+mod': 'splash', 'filter+code': 'repair', 'filter+sync': 'slow', 'filter+array': 'aura',
  'mod+code': 'splash', 'mod+sync': 'chain', 'mod+array': 'aura',
  'code+sync': 'repair', 'code+array': 'aura', 'sync+array': 'chain',
}
const bandOf: Record<TowerClass, string> = {
  amp: 'noise', filter: 'isi', mod: 'alias', code: 'burst', sync: 'offset', array: 'fade',
}
export const FUSION_RECIPES: FusionRecipe[] = []
for (let i = 0; i < order.length; i += 1) {
  for (let j = i + 1; j < order.length; j += 1) {
    const a = order[i], b = order[j]
    const id = `${a}+${b}`
    const specA = TOWER_CLASSES.find((one) => one.id === a)!
    const specB = TOWER_CLASSES.find((one) => one.id === b)!
    FUSION_RECIPES.push({
      id, a, b, name: names[id], glyph: glyphs[mechanics[id]], desc: `${specA.short}与${specB.short}合流，兼得两种克制与「${mechanics[id]}」机制`,
      bands: [bandOf[a], bandOf[b]], mechanic: mechanics[id],
    })
  }
}

/** 两种塔类的融合配方；同塔融合返回 null（走同塔升级路径）。 */
export function recipeOf(a: TowerClass, b: TowerClass): FusionRecipe | null {
  if (a === b) return null
  const key = [a, b].sort().join('+')
  return FUSION_RECIPES.find((one) => one.id === key) ?? null
}

/** 融合净增益：两座塔合成后 1.85 倍（>1 净赚，<2 不无脑），阶级叠加另算。 */
export const FUSION_MULTIPLIER = 1.85
/** 融合带宽成本：两座塔已投入的成本之外再付这么多，作为时间窗口的机会成本。 */
export const FUSION_BANDWIDTH_COST = 6
/** 融合后塔等级（R712）：取较高者 +1，但封顶 3 级，与升级上限一致。 */
export function fusionLevel(a: number, b: number): number {
  return Math.min(3, Math.max(a, b) + 1)
}

/**
 * 战场图元：把 SiegeState 翻译成一份「该画什么」的纯数据，页面照它画 canvas。
 *
 * 页面不自己算游戏数值，连「塔画在哪、敌人血条多长、弹道从哪到哪」都由这一层现算；
 * 这样画布逻辑能被 npm test 直接验证，也和项目其余引擎保持同一种纯函数形态。
 * 坐标一律用格单位（0..GRID_W / 0..GRID_H），乘不乘 CELL 是页面的事。
 */

import type { CodexCard } from './codex.ts'
import { cardById } from './codex.ts'

import type { SiegeState } from './siege.ts'
import { GRID_H, GRID_W, pathPoint, siegePath } from './siege.ts'
import { enemyBandOf, towerClassOf } from './lore.ts'

export type BoardTower = {
  x: number; y: number; color: string; glyph: string; level: number
  range: number; shield: number; selected: boolean; faction: string; cardId: string
}
export type BoardEnemy = {
  x: number; y: number; color: string; glyph: string
  hp: number; maxHp: number; boss: boolean; slow: boolean
  /** 行为特性（R701）：split / phase / dash，空串是没有。 */
  trait: string
  /** 是否被手动集火标记。 */
  focus: boolean
}
export type BoardBlocker = { x: number; y: number; hp: number; maxHp: number }
export type BoardShot = { fromX: number; fromY: number; toX: number; toY: number; color: string; chain: number }
export type BoardParticle = { x: number; y: number; color: string; kind: string; life: number }

export type Board = {
  path: Array<{ x: number; y: number }>
  towers: BoardTower[]
  enemies: BoardEnemy[]
  shots: BoardShot[]
  particles: BoardParticle[]
  preview: { x: number; y: number; ok: boolean; range: number } | null
  cursor: { x: number; y: number } | null
  blockers: BoardBlocker[]
  width: number
  height: number
}

export type BoardOptions = {
  selectedCard?: string | null
  selectedTower?: string | null
  hoverCell?: number | null
  /** 键盘准星：鼠标没悬停时由它顶上来算落点预览，画布上另画一个可见焦点框。 */
  cursorCell?: number | null
}

/** 一帧的图元：路径折线、塔、敌人、弹道、粒子、落点预览。 */
export function boardOf(state: SiegeState, codex: CodexCard[], options: BoardOptions = {}): Board {
  const path = siegePath(state.topicId)
  const points = path.map((cell) => ({ x: cell % GRID_W + 0.5, y: Math.floor(cell / GRID_W) + 0.5 }))
  const towers: BoardTower[] = state.towers.map((tower) => {
    const spec = towerClassOf(tower.tower)
    return {
      x: tower.cell % GRID_W + 0.5,
      y: Math.floor(tower.cell / GRID_W) + 0.5,
      color: spec.color,
      glyph: spec.glyph,
      level: tower.level,
      range: tower.range,
      shield: Math.round(tower.shield),
      selected: options.selectedTower === tower.uid,
      faction: tower.faction,
      cardId: tower.cardId,
    }
  })
  const enemies: BoardEnemy[] = state.enemies.map((enemy) => {
    const spec = enemyBandOf(enemy.band)
    const at = pathPoint(path, enemy.pos)
    return {
      x: at.x + 0.5,
      y: at.y + 0.5,
      color: spec.color,
      glyph: spec.glyph,
      hp: Math.max(0, enemy.hp),
      maxHp: enemy.maxHp,
      boss: enemy.boss,
      slow: enemy.slow > 0,
      trait: enemy.trait ?? '',
      focus: state.focusUid === enemy.uid,
    }
  })
  const blockers: BoardBlocker[] = state.blockers.map((one) => ({
    x: one.cell % GRID_W + 0.5,
    y: Math.floor(one.cell / GRID_W) + 0.5,
    hp: Math.max(0, one.hp),
    maxHp: one.maxHp,
  }))
  const shots: BoardShot[] = state.projectiles.map((one) => ({
    fromX: one.fromX + 0.5, fromY: one.fromY + 0.5,
    toX: one.toX + 0.5, toY: one.toY + 0.5,
    color: one.color, chain: one.chain,
  }))
  const particles: BoardParticle[] = state.particles.map((one) => ({
    x: one.x + 0.5, y: one.y + 0.5, color: one.color, kind: one.kind, life: one.life,
  }))
  let cursor: Board['cursor'] = null
  const active = options.cursorCell
  if (active !== null && active !== undefined && active >= 0 && active < GRID_W * GRID_H) {
    cursor = { x: active % GRID_W + 0.5, y: Math.floor(active / GRID_W) + 0.5 }
  }
  let preview: Board['preview'] = null
  const cell = options.hoverCell ?? active
  if (cell !== null && cell !== undefined && options.selectedCard) {
    const card = cardById(codex, options.selectedCard)
    const blocked = path.includes(cell) || state.towers.some((one) => one.cell === cell)
    const ok = !!card && !blocked && cell >= 0 && cell < GRID_W * GRID_H && state.bandwidth >= card.cost
    preview = {
      x: cell % GRID_W + 0.5,
      y: Math.floor(cell / GRID_W) + 0.5,
      ok,
      range: card?.range ?? 0,
    }
  }
  return { path: points, towers, enemies, shots, particles, preview, cursor, blockers, width: GRID_W, height: GRID_H }
}

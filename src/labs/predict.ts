/**
 * 先猜后看：把「拖动滑块 → 读数怎么变」变成一次先做后讲的练习。
 *
 * 这里只放判定用的纯函数，界面状态留在 `PackPage` 里。判定口径很窄：
 * 第一项读数的数值在拖动前后往哪走，猜的是方向，不是具体数值。
 */

export type Direction = 'up' | 'down' | 'flat'

export type Guess = 'up' | 'down'

export type Verdict = 'right' | 'wrong' | 'flat'

/** 从读数文本里取第一个数字：`−32.7 dB`、`1.50 V`、`1200` 都能读。 */
export function numberIn(text: string | null | undefined): number | null {
  if (!text) return null
  const cleaned = text.replace(/[−–—]/g, '-')
  const match = cleaned.match(/-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/)
  if (!match) return null
  const value = Number(match[0])
  return Number.isFinite(value) ? value : null
}

/** 拖动前后两个读数比大小；任何一边读不出来都算「没动」。 */
export function directionOf(prev: number | null, next: number | null): Direction {
  if (prev === null || next === null) return 'flat'
  if (!Number.isFinite(prev) || !Number.isFinite(next)) return 'flat'
  const diff = next - prev
  if (Math.abs(diff) < 1e-9) return 'flat'
  return diff > 0 ? 'up' : 'down'
}

/** 判断题：猜的方向与实际方向一致算对；读数没动算平局，不算对也不算错。 */
export function judgeGuess(
  guess: Guess,
  prev: number | null,
  next: number | null,
): Verdict {
  const direction = directionOf(prev, next)
  if (direction === 'flat') return 'flat'
  return direction === guess ? 'right' : 'wrong'
}

/** 问句模板：让用户先看着滑块和读数名想一下，再动手。 */
export function predictPrompt(label: string): string {
  return `先猜一猜：拖动滑块之后，「${label}」会变大还是变小？`
}

/** 结果文案：错的时候把实际方向说清楚，比只打一个叉更有用。 */
export function verdictText(verdict: Verdict, before: number | null, after: number | null): string {
  if (verdict === 'right') return '猜对了。'
  if (verdict === 'flat') return '这次读数没动，换一档再试。'
  return directionOf(before, after) === 'up' ? '猜反了：实际是变大。' : '猜反了：实际是变小。'
}

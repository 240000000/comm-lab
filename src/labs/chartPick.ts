export const CHART_PAD = { left: 64, right: 20 } as const

export function valueFromX(
  clientX: number,
  rect: { left: number; width: number },
  range: [number, number],
  logX: boolean,
): number {
  const plotWidth = Math.max(1, rect.width - CHART_PAD.left - CHART_PAD.right)
  const t = Math.min(1, Math.max(0, (clientX - rect.left - CHART_PAD.left) / plotWidth))
  if (logX) {
    const lo = Math.log10(Math.max(range[0], 1e-12))
    const hi = Math.log10(Math.max(range[1], 1e-12))
    return 10 ** (lo + t * (hi - lo))
  }
  return range[0] + t * (range[1] - range[0])
}

/**
 * 小助教走动的纯计算：位置夹取、下一站、逐帧靠拢。
 *
 * 独立成模块是为了能在 node 里直接测，不必起浏览器。
 */

export const PET_WIDTH = 88;

/** 把目标位置夹在可视区里，两边各留 12 px，底座贴底。 */
export function clampX(x: number, viewportWidth: number): number {
  const min = 12;
  const max = Math.max(min, viewportWidth - PET_WIDTH - 12);
  return Math.min(max, Math.max(min, Math.round(x)));
}

/**
 * 挑下一站：在可视区内随机取点，离当前位置至少 `minDistance`，
 * 避免原地打转看起来像卡住。随机源可注入，测试里给固定序列。
 */
export function pickTarget(x: number, viewportWidth: number, rand: () => number, minDistance = 140): number {
  const worst = clampX(x, viewportWidth);
  for (let i = 0; i < 12; i += 1) {
    const candidate = clampX(12 + rand() * Math.max(1, viewportWidth - PET_WIDTH - 24), viewportWidth);
    if (Math.abs(candidate - worst) >= minDistance) return candidate;
  }
  // 视口太窄时退一步：走到另一端，总比不动强。
  return worst < viewportWidth / 2 ? clampX(viewportWidth, viewportWidth) : clampX(0, viewportWidth);
}

/** 朝目标走一步，最多走 `maxStep` 像素；返回新位置与是否已到。 */
export function stepToward(x: number, target: number, maxStep: number): { x: number; done: boolean } {
  const delta = target - x;
  if (Math.abs(delta) <= maxStep) return { x: target, done: true };
  return { x: x + Math.sign(delta) * maxStep, done: false };
}

/** 两次停下之间的等待时间（毫秒）。 */
export function restDelay(rand: () => number): number {
  return 6000 + Math.round(rand() * 10000);
}

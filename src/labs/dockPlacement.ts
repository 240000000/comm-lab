/**
 * 助教小窗放在哪：只管「坐标算得对不对」，不碰 DOM。
 *
 * 拖拽最容易出的两个毛病都在这里挡住：
 * 1. 窗口缩小后小窗留在屏幕外——`clampSpot` 每次都按当前视口收一遍；
 * 2. localStorage 里存着上一次的坏数据（手改过、老版本格式）——
 *    `parseSpot` 只认两个有限数，其余一律当没存过。
 */
export type DockSpot = { left: number; top: number };

export type DockBox = { width: number; height: number };

export type DockView = { width: number; height: number };

export const DOCK_SPOT_KEY = "comm-lab:assistant-dock-spot";

/** 离屏幕边缘至少留这么多，免得小窗贴死在边上拖不回来。 */
export const DOCK_MARGIN = 12;

export function clampSpot(spot: DockSpot, box: DockBox, view: DockView): DockSpot {
  const maxLeft = Math.max(DOCK_MARGIN, view.width - box.width - DOCK_MARGIN);
  const maxTop = Math.max(DOCK_MARGIN, view.height - box.height - DOCK_MARGIN);
  return {
    left: Math.min(Math.max(DOCK_MARGIN, spot.left), maxLeft),
    top: Math.min(Math.max(DOCK_MARGIN, spot.top), maxTop),
  };
}

/** 默认位置：右下角，与改版前一致。 */
export function defaultSpot(box: DockBox, view: DockView): DockSpot {
  return clampSpot(
    { left: view.width - box.width - 22, top: view.height - box.height - 22 },
    box,
    view,
  );
}

export function parseSpot(raw: string | null): DockSpot | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { left, top } = value as { left?: unknown; top?: unknown };
    if (typeof left !== "number" || typeof top !== "number") return null;
    if (!Number.isFinite(left) || !Number.isFinite(top)) return null;
    return { left, top };
  } catch {
    return null;
  }
}

export function stringifySpot(spot: DockSpot): string {
  return JSON.stringify({ left: Math.round(spot.left), top: Math.round(spot.top) });
}

/**
 * 按下去的这一刻，算「拖窗」还是算「点按钮」。
 *
 * 收起态的那个小头像本身就是 `<button>`，所以不能用「目标里有 button 就不拖」——
 * 那样永远拖不动它；只有按在抓手**里面**的按钮（关闭、声音）时才让开。
 */
export function startsDrag(
  pressed: { closest(selector: string): unknown } | null,
  handle: unknown,
): boolean {
  if (!pressed) return false;
  if (pressed === handle) return true;
  // 抓手里头还有东西：收起态的头像画在 <canvas> 上，用户按的十有八九就是它。
  // 「按在抓手自己的子孙上」和「按在抓手自己身上」一样，都该拖。
  if (
    handle &&
    typeof handle === "object" &&
    "contains" in handle &&
    typeof (handle as { contains: unknown }).contains === "function" &&
    (handle as { contains(node: unknown): boolean }).contains(pressed)
  ) {
    return true;
  }
  return !pressed.closest("button, a, input, textarea");
}

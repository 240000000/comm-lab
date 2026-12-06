/**
 * 「另讲」选题清单：哪些屏还没有第二种讲法、哪几屏最值得先补。
 *
 * 排序只是敲门砖：参数多、读数多的屏更可能拆出二阶量；
 * 要不要写、写什么，还得人看过那张图。
 *
 * 另一类要单独标出来：读数压根不接参数的屏。它们的读数全是写死的数，
 * 写另讲也只能换个说法重念一遍——先把读数接上滑块，再谈第二种讲法。
 */
import { viewOfPoint } from "./engine.ts";
import type { CoursePack, PackPoint } from "./schema.ts";

export interface AltCandidate {
  pack: string;
  id: string;
  title: string;
  /** 本屏滑块个数。 */
  params: number;
  /** 主视图读数条数。 */
  readouts: number;
}

function rowOf(packId: string, point: PackPoint): AltCandidate {
  return {
    pack: packId,
    id: point.id,
    title: point.title,
    params: point.params.length,
    readouts: point.readouts.length,
  };
}

function sortRows(rows: AltCandidate[]): void {
  rows.sort(
    (a, b) =>
      b.params - a.params ||
      b.readouts - a.readouts ||
      a.pack.localeCompare(b.pack) ||
      a.id.localeCompare(b.id),
  );
}

/**
 * 读数是否接住了参数：把每个滑块都拨到最大，再比一遍读数。
 *
 * 只要求「有一条读数变了」——不要求每条都变；读数里本来就允许放
 * 结构性的事实（比如寄存器级数），但它不能整屏全是死的。
 */
export function readoutsMove(point: PackPoint): boolean {
  if (point.params.length === 0) return false;
  const base = viewOfPoint(point);
  const overrides: Record<string, number> = {};
  for (const param of point.params) overrides[param.key] = param.max;
  const moved = viewOfPoint(point, overrides);
  return moved.readouts.some((readout, index) => readout.value !== base.readouts[index]?.value);
}

/** 没有另讲、读数至少两条、但读数不接滑块的屏：先把读数修好，别急着写另讲。 */
export function staticReadoutScreens(packs: CoursePack[]): AltCandidate[] {
  const rows: AltCandidate[] = [];
  for (const pack of packs) {
    for (const point of pack.points) {
      if ((point.alternates?.length ?? 0) > 0) continue;
      if (point.readouts.length < 2) continue;
      if (readoutsMove(point)) continue;
      rows.push(rowOf(pack.id, point));
    }
  }
  sortRows(rows);
  return rows;
}

/** 没有另讲、读数至少两条、读数也跟着滑块动的屏，按「滑块多 → 读数多 → 包 → id」排。 */
export function alternateCandidates(packs: CoursePack[], limit = 40): AltCandidate[] {
  const rows: AltCandidate[] = [];
  for (const pack of packs) {
    for (const point of pack.points) {
      if ((point.alternates?.length ?? 0) > 0) continue;
      if (point.readouts.length < 2) continue;
      if (!readoutsMove(point)) continue;
      rows.push(rowOf(pack.id, point));
    }
  }
  sortRows(rows);
  return rows.slice(0, Math.max(0, Math.floor(limit)));
}

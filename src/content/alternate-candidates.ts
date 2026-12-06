/**
 * 「另讲」选题清单：哪些屏还没有第二种讲法、哪几屏最值得先补。
 *
 * 排序只是敲门砖：参数多、读数多的屏更可能拆出二阶量；
 * 要不要写、写什么，还得人看过那张图。
 */
import type { CoursePack } from "./schema.ts";

export interface AltCandidate {
  pack: string;
  id: string;
  title: string;
  /** 本屏滑块个数。 */
  params: number;
  /** 主视图读数条数。 */
  readouts: number;
}

/** 没有另讲、读数至少两条的屏，按「滑块多 → 读数多 → 包 → id」排，最多返回 limit 条。 */
export function alternateCandidates(packs: CoursePack[], limit = 40): AltCandidate[] {
  const rows: AltCandidate[] = [];
  for (const pack of packs) {
    for (const point of pack.points) {
      if ((point.alternates?.length ?? 0) > 0) continue;
      if (point.readouts.length < 2) continue;
      rows.push({
        pack: pack.id,
        id: point.id,
        title: point.title,
        params: point.params.length,
        readouts: point.readouts.length,
      });
    }
  }
  rows.sort(
    (a, b) =>
      b.params - a.params ||
      b.readouts - a.readouts ||
      a.pack.localeCompare(b.pack) ||
      a.id.localeCompare(b.id),
  );
  return rows.slice(0, Math.max(0, Math.floor(limit)));
}

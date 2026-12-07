/**
 * 多点交换单元（commlab-points）：一次带走几个知识点，能落进另一个包的同一个位置。
 *
 * 单点换（commlab-point）只能回原来的包；这一层解决三件事：
 * 1. 跨包：目标包与来源包不同时，id 前缀改成目标包的前缀；
 * 2. 批量：一次几百个点，一份文件；
 * 3. 留痕：搬进来的点写 `importedFrom`，读者能看出这是外来的。
 *
 * 规则都是纯函数：算计划、不落盘；落盘由 scripts/content-import.ts 决定。
 */
import type { CoursePack, PackPoint } from "./schema.ts";

export const POINTS_FORMAT = "commlab-points";
export const POINTS_VERSION = 1;

export interface ExchangePointsSource {
  packId: string;
  packTitle?: string;
  course?: string;
  textbook?: string;
}

export interface ExchangePoints {
  format: typeof POINTS_FORMAT;
  version: number;
  exportedAt: string;
  source: ExchangePointsSource;
  points: PackPoint[];
}

export interface PointsExchangeResult {
  bundle: ExchangePoints;
  warnings: string[];
}

export type PointImportAction = "added" | "replaced" | "unchanged";

export interface PointImportEntry {
  from: string;
  to: string;
  action: PointImportAction;
  /** 改过 id、或覆盖了目标里同 id 的点时，写一句给操作者看。 */
  note?: string;
}

export interface PointImportPlan {
  pack: CoursePack;
  entries: PointImportEntry[];
  added: number;
  replaced: number;
  unchanged: number;
}

export interface PointImportOptions {
  /** 目标里同 id 的点内容不同时：true 覆盖，false 另起一个带数字后缀的 id（默认）。 */
  overwrite?: boolean;
  /** 留痕时间；缺省现在。测试要固定值就传一个。 */
  at?: Date | number | string;
}

const isoTime = (at: Date | number | string): string => new Date(at).toISOString();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** 去掉来源留痕再比：同一份内容搬过一次再搬，不该算「换了」。 */
const body = (point: PackPoint): string => {
  const { importedFrom: _ignored, ...rest } = point;
  return JSON.stringify(rest);
};

export const samePoint = (left: PackPoint, right: PackPoint): boolean => body(left) === body(right);

export function toPointsExchange(
  pack: CoursePack,
  ids: string[] | "all" = "all",
  at: Date | number | string = new Date(),
): ExchangePoints {
  const wanted = ids === "all" ? pack.points.map((point) => point.id) : ids;
  const points = wanted.map((id) => {
    const point = pack.points.find((one) => one.id === id);
    if (!point) throw new Error(`包 ${pack.id} 里没有这个点：${id}`);
    return point;
  });
  return {
    format: POINTS_FORMAT,
    version: POINTS_VERSION,
    exportedAt: isoTime(at),
    source: {
      packId: pack.id,
      packTitle: pack.title,
      course: pack.course,
      textbook: pack.textbook,
    },
    points,
  };
}

export function pointsExchangeJson(
  pack: CoursePack,
  ids: string[] | "all" = "all",
  at: Date | number | string = new Date(),
): string {
  return `${JSON.stringify(toPointsExchange(pack, ids, at), null, 2)}\n`;
}

export function parsePointsExchange(text: string): PointsExchangeResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("不是合法 JSON");
  }
  if (!isRecord(raw)) throw new Error("交换文件必须是一个对象");
  if (raw.format !== POINTS_FORMAT) throw new Error(`format 必须是 ${POINTS_FORMAT}`);
  const version = raw.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    throw new Error("version 必须是正整数");
  }
  if (version > POINTS_VERSION) {
    throw new Error(`version ${version} 比工具新（最高 ${POINTS_VERSION}）：先升级工具，别硬读`);
  }
  const source = raw.source;
  if (!isRecord(source) || typeof source.packId !== "string" || !source.packId) {
    throw new Error("缺少 source.packId：不知道这些点从哪来");
  }
  if (!Array.isArray(raw.points) || raw.points.length === 0) {
    throw new Error("points 必须是非空数组");
  }
  const points = raw.points.map((one, index) => {
    const at = `第 ${index + 1} 个点`;
    if (!isRecord(one)) throw new Error(`${at}不是对象`);
    if (typeof one.id !== "string" || !one.id) throw new Error(`${at}缺少 id`);
    if (typeof one.title !== "string" || !one.title) throw new Error(`${one.id} 缺少 title`);
    if (typeof one.no !== "number") throw new Error(`${one.id} 缺少 no`);
    if (!Array.isArray(one.params)) throw new Error(`${one.id} 缺少 params`);
    if (!Array.isArray(one.readouts)) throw new Error(`${one.id} 缺少 readouts`);
    if (!isRecord(one.figure)) throw new Error(`${one.id} 缺少 figure`);
    return one as unknown as PackPoint;
  });
  const seen = new Set<string>();
  for (const point of points) {
    if (seen.has(point.id)) throw new Error(`同一次交换里 id 重复：${point.id}`);
    seen.add(point.id);
  }
  const warnings: string[] = [];
  if (typeof raw.exportedAt !== "string" || !raw.exportedAt) warnings.push("没有 exportedAt：不知道这份文件是什么时候导出的");
  return {
    bundle: {
      format: POINTS_FORMAT,
      version,
      exportedAt: typeof raw.exportedAt === "string" ? raw.exportedAt : "",
      source: {
        packId: source.packId,
        packTitle: typeof source.packTitle === "string" ? source.packTitle : undefined,
        course: typeof source.course === "string" ? source.course : undefined,
        textbook: typeof source.textbook === "string" ? source.textbook : undefined,
      },
      points,
    },
    warnings,
  };
}

/** 把来源 id 的前缀换成目标包的前缀；本来就是这个前缀的不动。 */
const rebaseId = (incoming: string, sourcePackId: string, targetPackId: string): string => {
  if (incoming.startsWith(`${targetPackId}-`)) return incoming;
  const suffix = incoming.startsWith(`${sourcePackId}-`) ? incoming.slice(sourcePackId.length + 1) : incoming;
  return `${targetPackId}-${suffix}`;
};

/**
 * 算一份导入计划：不修改入参，返回新的包与逐点动作。
 * - id 撞了、内容一样 → unchanged（什么都不做）；
 * - id 撞了、内容不同 → 默认加数字后缀另立一屏（overwrite 时才覆盖）；
 * - no 空着就沿用来源的章内序号，被占了才往后排。
 */
export function planPointImport(
  target: CoursePack,
  bundle: ExchangePoints,
  options: PointImportOptions = {},
): PointImportPlan {
  const at = isoTime(options.at ?? new Date());
  const points = target.points.map((point) => ({ ...point }));
  const entries: PointImportEntry[] = [];
  let added = 0;
  let replaced = 0;
  let unchanged = 0;

  const usedIds = new Set(points.map((point) => point.id));
  let nextNo = Math.max(0, ...points.map((point) => point.no)) + 1;

  for (const incoming of bundle.points) {
    const base = rebaseId(incoming.id, bundle.source.packId, target.id);
    const existing = points.find((point) => point.id === base);

    if (existing && samePoint(existing, incoming)) {
      unchanged += 1;
      entries.push({ from: incoming.id, to: existing.id, action: "unchanged" });
      continue;
    }

    if (existing && options.overwrite) {
      const index = points.findIndex((point) => point.id === base);
      const merged: PackPoint = {
        ...incoming,
        id: base,
        importedFrom: { packId: bundle.source.packId, pointId: incoming.id, at },
      };
      points[index] = merged;
      replaced += 1;
      entries.push({
        from: incoming.id,
        to: base,
        action: "replaced",
        note: `覆盖目标里原有的 ${base}`,
      });
      continue;
    }

    let candidate = base;
    let suffix = 2;
    while (usedIds.has(candidate)) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    const no = points.some((point) => point.no === incoming.no) ? nextNo++ : incoming.no;
    points.push({
      ...incoming,
      id: candidate,
      no,
      importedFrom: { packId: bundle.source.packId, pointId: incoming.id, at },
    });
    usedIds.add(candidate);
    added += 1;
    entries.push({
      from: incoming.id,
      to: candidate,
      action: "added",
      note:
        candidate === base
          ? undefined
          : existing
            ? `目标里已有 ${base}（内容不同），另立 ${candidate}`
            : `id 前缀改成 ${target.id}`,
    });
  }

  return { pack: { ...target, points }, entries, added, replaced, unchanged };
}

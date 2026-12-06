/**
 * 可交换知识点：一个带版本号的单文件格式，用来把「一个包」原样搬进来 / 搬出去。
 *
 * 约定：包文件是交换的最小单元（课程、教材、标题都跟着走），点只是包里的一节。
 * 导出不裁剪字段、导入不改写字段——保真是这个格式的第一要求；体检是另一道关。
 */
import type { CoursePack, PackPoint } from "./schema.ts";

export const EXCHANGE_FORMAT = "commlab-pack";
export const EXCHANGE_VERSION = 1;

export interface ExchangePack {
  format: string;
  version: number;
  /** ISO 时间；只用于标记出处，不参与判断。 */
  exportedAt: string;
  pack: CoursePack;
}

export interface ExchangeResult {
  pack: CoursePack;
  /** 能读但有话要说的地方（旧版本、裸包），导入时要原样转告使用者。 */
  warnings: string[];
}

function looksLikePack(value: unknown): value is CoursePack {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.schema === "number" &&
    typeof record.id === "string" &&
    Array.isArray(record.points)
  );
}

/** 把包包进交换格式。默认不带时间参数，方便测试里固定。 */
export function toExchange(pack: CoursePack, at: Date | number | string = new Date()): ExchangePack {
  const exportedAt =
    at instanceof Date
      ? at.toISOString()
      : typeof at === "number"
        ? new Date(at).toISOString()
        : at;
  return { format: EXCHANGE_FORMAT, version: EXCHANGE_VERSION, exportedAt, pack };
}

/** 直接给出可以写盘的文件内容；缩进两格，结尾留一个换行。 */
export function exchangeJson(pack: CoursePack, at: Date | number | string = new Date()): string {
  return `${JSON.stringify(toExchange(pack, at), null, 2)}\n`;
}

/**
 * 读交换文件。能读就返回包和提醒；读不了就抛一句人话，别把 JSON 错误原样甩给使用者。
 * 不在这里做内容体检——那是 `validatePack` 的事，两步分开，才知道坏在格式还是坏在内容。
 */
export function parseExchange(text: string): ExchangeResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("这不是 JSON：文件可能被截断，或者复制时混进了别的字符。");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("最外层应当是一个对象。");
  }
  const record = value as Record<string, unknown>;
  const warnings: string[] = [];

  if (record.format === EXCHANGE_FORMAT) {
    if (!Number.isInteger(record.version)) {
      throw new Error("缺少格式版本号 version。");
    }
    const version = record.version as number;
    if (version > EXCHANGE_VERSION) {
      throw new Error(
        `这个文件是 v${version} 写的，当前只认到 v${EXCHANGE_VERSION}；先升级工具，别硬读。`,
      );
    }
    if (version < EXCHANGE_VERSION) {
      warnings.push(`文件是 v${version}，已按当前 v${EXCHANGE_VERSION} 读入。`);
    }
    if (!looksLikePack(record.pack)) {
      throw new Error("format 对上了，但 pack 不是一个内容包（缺 schema / id / points）。");
    }
    return { pack: record.pack, warnings };
  }

  if (looksLikePack(record)) {
    warnings.push("这是旧版裸包（没有 format 包装），已按当前格式读入。");
    return { pack: record, warnings };
  }

  throw new Error("认不出这个文件：既不是 commlab-pack，也不像一个内容包。");
}

export const POINT_FORMAT = "commlab-point";

export interface ExchangePoint {
  format: string;
  version: number;
  exportedAt: string;
  /** 这个点属于哪个包；合并时必须对得上。 */
  packId: string;
  packTitle?: string;
  point: PackPoint;
}

export interface PointExchangeResult {
  packId: string;
  packTitle?: string;
  point: PackPoint;
  warnings: string[];
}

export interface MergeResult {
  pack: CoursePack;
  action: "added" | "replaced";
  index: number;
}

export function toPointExchange(
  pack: CoursePack,
  pointId: string,
  at: Date | number | string = new Date(),
): ExchangePoint {
  const point = pack.points.find((one) => one.id === pointId);
  if (!point) throw new Error(`包 ${pack.id} 里没有这个点：${pointId}`);
  const exportedAt =
    at instanceof Date
      ? at.toISOString()
      : typeof at === "number"
        ? new Date(at).toISOString()
        : at;
  return {
    format: POINT_FORMAT,
    version: EXCHANGE_VERSION,
    exportedAt,
    packId: pack.id,
    packTitle: pack.title,
    point,
  };
}

export function pointExchangeJson(
  pack: CoursePack,
  pointId: string,
  at: Date | number | string = new Date(),
): string {
  return `${JSON.stringify(toPointExchange(pack, pointId, at), null, 2)}\n`;
}

function looksLikePoint(value: unknown): value is PackPoint {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.title === "string" &&
    typeof record.no === "number" &&
    Array.isArray(record.params) &&
    Array.isArray(record.readouts)
  );
}

/** 读单点交换文件；和整包一样，只解格式，不做内容体检。 */
export function parsePointExchange(text: string): PointExchangeResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("这不是 JSON：文件可能被截断，或者复制时混进了别的字符。");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("最外层应当是一个对象。");
  }
  const record = value as Record<string, unknown>;
  if (!Number.isInteger(record.version)) throw new Error("缺少格式版本号 version。");
  const version = record.version as number;
  if (version > EXCHANGE_VERSION) {
    throw new Error(
      `这个文件是 v${version} 写的，当前只认到 v${EXCHANGE_VERSION}；先升级工具，别硬读。`,
    );
  }
  const warnings = version < EXCHANGE_VERSION ? [`文件是 v${version}，已按当前 v${EXCHANGE_VERSION} 读入。`] : [];
  if (typeof record.packId !== "string" || record.packId === "") {
    throw new Error("缺少所属包的 packId。");
  }
  if (!looksLikePoint(record.point)) {
    throw new Error("point 不是一个知识点（缺 id / title / no / params / readouts）。");
  }
  return {
    packId: record.packId,
    packTitle: typeof record.packTitle === "string" ? record.packTitle : undefined,
    point: record.point,
    warnings,
  };
}

/** 把单点并进包：同一个 id 就替换，否则追加到末尾；不动其他点。 */
export function mergePoint(
  pack: CoursePack,
  incoming: { packId: string; point: PackPoint },
): MergeResult {
  if (incoming.packId !== pack.id) {
    throw new Error(`这个点是包 ${incoming.packId} 的，接不进包 ${pack.id}。`);
  }
  const index = pack.points.findIndex((one) => one.id === incoming.point.id);
  if (index >= 0) {
    const points = [...pack.points];
    points[index] = incoming.point;
    return { pack: { ...pack, points }, action: "replaced", index };
  }
  const points = [...pack.points, incoming.point];
  return { pack: { ...pack, points }, action: "added", index: points.length - 1 };
}

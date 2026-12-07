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
import { validatePack } from "./schema.ts";
import type { CoursePack, PackPoint } from "./schema.ts";

export const POINTS_FORMAT = "commlab-points";
export const POINTS_VERSION = 1;
/** 一份交换文件的上限：点太多说明拆法不对，硬导只会让体检和网格都变慢。 */
export const POINTS_MAX = 5000;
/** 文本上限按字符算（UTF-8 下中文字符最多 3 字节，CLI 再按字节复核）。 */
export const POINTS_MAX_CHARS = 32 * 1024 * 1024;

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

export interface ExchangePointsResult {
  bundle: ExchangePoints;
  warnings: string[];
}

export type PointImportAction = "added" | "replaced" | "unchanged";

export interface PointImportEntry {
  /** 落进目标包之后的 id（跨包时可能换了前缀、也可能带来源标签）。 */
  id: string;
  title?: string;
  action: PointImportAction;
  /** 搬进来的点时记来源；目标里本来就有、只是比较过的点不写。 */
  importedFrom?: PackPoint["importedFrom"];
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
  /** 目标里同 id 的点内容不同时：true 覆盖，false 另起一个带来源标签的 id（默认）。 */
  overwrite?: boolean;
  /** 覆盖本地改过的点时再要一次确认；不给就报错。 */
  force?: boolean;
  /** 留痕时间；缺省现在。测试要固定值就传一个。 */
  at?: Date | number | string;
}

const isoTime = (at: Date | number | string): string => new Date(at).toISOString();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** 包 id：小写字母开头，字母数字与中划线；与导入 CLI 的路径校验同一口径。 */
const PACK_ID_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
/** 点 id：小写字母、数字、中划线；与 schema 里的 ID_RE 同一口径。 */
const POINT_ID_RE = /^[a-z0-9][a-z0-9-]*$/;

/** 键排序后的 JSON：外部作者重排键顺序，不该算「换了」。 */
const sortedJson = (value: unknown): string | undefined => {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) {
    const items = value.map((one) => sortedJson(one) ?? "null");
    return `[${items.join(",")}]`;
  }
  if (isRecord(value)) {
    const keys = Object.keys(value).sort();
    const parts: string[] = [];
    for (const key of keys) {
      const text = sortedJson(value[key]);
      if (text !== undefined) parts.push(`${JSON.stringify(key)}:${text}`);
    }
    return `{${parts.join(",")}}`;
  }
  return JSON.stringify(value);
};

/**
 * 去掉身份与留痕再比：同一份内容搬过一次再搬，不该算「换了」。
 * `id` 已由调用方查过（同 id 或同来源），跨包时会被改前缀；`no` 由导入方按落位重新分配；
 * `importedFrom.at` 每搬一次都会变。三者都不是内容。
 */
const body = (point: PackPoint): string => {
  const { importedFrom: _ignored, no: _no, id: _id, ...rest } = point;
  return sortedJson(rest) ?? "{}";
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

export function parsePointsExchange(text: string): ExchangePointsResult {
  let raw: unknown;
  if (text.length > POINTS_MAX_CHARS) {
    throw new Error(`交换文件太大（${text.length} 字符，上限 ${POINTS_MAX_CHARS}）：一份只放需要的点`);
  }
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
  if (!PACK_ID_RE.test(source.packId)) {
    throw new Error(`source.packId 不合法：${source.packId}（只允许小写字母、数字与中划线，且字母开头）`);
  }
  if (!Array.isArray(raw.points) || raw.points.length === 0) {
    throw new Error("points 必须是非空数组");
  }
  if (raw.points.length > POINTS_MAX) {
    throw new Error(`一次最多导入 ${POINTS_MAX} 个点（这份 ${raw.points.length} 个）：拆成几份再导`);
  }
  const points = raw.points.map((one, index) => {
    const at = `第 ${index + 1} 个点`;
    if (!isRecord(one)) throw new Error(`${at}不是对象`);
    if (typeof one.id !== "string" || !one.id) throw new Error(`${at}缺少 id`);
    if (!POINT_ID_RE.test(one.id)) throw new Error(`${at}的 id 不合法：${one.id}（只允许小写字母、数字与中划线）`);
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
  // 导回自己：id 不动，撞上同 id 才走「覆盖 / 另立」的分支。
  if (sourcePackId === targetPackId) return incoming;
  if (incoming.startsWith(`${targetPackId}-`)) return incoming;
  const bare = incoming.startsWith(`${sourcePackId}-`) ? incoming.slice(sourcePackId.length + 1) : incoming;
  const slug = bare
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return `${targetPackId}-${slug || "point"}`;
};

/** 来源包 id 压成 id 里能用的标签；撞车消歧用它。 */
const labelOf = (packId: string): string =>
  packId
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "source";

/**
 * 算一份导入计划：不修改入参，返回新的包与逐点动作。
 * - 同一来源点（packId + pointId）搬过再搬：内容一样 → unchanged，不再另立一屏；
 * - id 撞了、内容不同 → 默认改用「来源包标签」另立一屏（overwrite 时才覆盖），后缀撞了继续 -2、-3；
 * - 覆盖保留本地 id 与位置，只换内容：重复 --force 不会让 no 漂移、也不会刷新成新点；
 * - no 空着就沿用来源的章内序号，被占了才往后排。
 */
export function planPointImport(
  target: CoursePack,
  bundle: ExchangePoints,
  options: PointImportOptions = {},
): PointImportPlan {
  const points: PackPoint[] = target.points.map((point) => ({ ...point }));
  const entries: PointImportEntry[] = [];
  let added = 0;
  let replaced = 0;
  let unchanged = 0;

  const baseOf = (point: PackPoint): string => rebaseId(point.id, bundle.source.packId, target.id);
  const provenanceOf = (point: PackPoint): string | null =>
    point.importedFrom ? `${point.importedFrom.packId}::${point.importedFrom.pointId}` : null;
  const pending: { incoming: PackPoint; index: number }[] = [];
  const fresh: PackPoint[] = [];

  for (const incoming of bundle.points) {
    // 认人的键是一个集合：来件现在的 id，加上它自己记着的原点（importedFrom）。
    // 只认「来源 + 来件 id」会把搬过又改过名的点当成新点；只认 id 又会把不同来源的同名点当成一个。
    const keys = new Set<string>([incoming.id]);
    const origin = provenanceOf(incoming);
    if (origin !== null) keys.add(origin);
    else keys.add(`${bundle.source.packId}::${incoming.id}`);
    // 先按「来源 + 原点」认人：同一个点的 id 被前面别的作者占成基础名时，只有来源能认出它。
    const provenanceIndex = points.findIndex((point) => {
      const own = provenanceOf(point);
      return own !== null && keys.has(own);
    });
    const idIndex = points.findIndex((point) => point.id === baseOf(incoming));
    const index = provenanceIndex !== -1 ? provenanceIndex : idIndex;
    if (index === -1) {
      fresh.push(incoming);
      continue;
    }
    const existing = points[index];
    if (samePoint(existing, incoming)) {
      unchanged += 1;
      entries.push({ id: existing.id, title: existing.title, action: "unchanged" });
      continue;
    }
    // 只有「同一点」才走覆盖：同源回导，或来源包就是目标包（点回家）。
    // 别的来源撞了同名 id，那是两位作者各写了一个点，交给后面另立标签。
    const identityMatch =
      provenanceIndex !== -1 ||
      existing.id === incoming.id ||
      (bundle.source.packId === target.id && existing.id === baseOf(incoming));
    if (!identityMatch) {
      fresh.push(incoming);
      continue;
    }
    pending.push({ incoming, index });
  }

  if (pending.length > 0 && !options.force) {
    throw new Error(`导入会覆盖 ${pending.length} 个本地改过的点；确认后加 --force`);
  }

  let nextNo = Math.max(0, ...points.map((point) => point.no)) + 1;

  for (const { incoming, index } of pending) {
    const id = points[index].id;
    const no = points[index].no;
    const point: PackPoint = { ...incoming, id, no, importedFrom: { packId: bundle.source.packId, pointId: incoming.id, at: isoTime(options.at ?? Date.now()) } };
    points[index] = point;
    replaced += 1;
    entries.push({ id, title: point.title, action: "replaced", importedFrom: point.importedFrom });
  }

  for (const incoming of fresh) {
    const base = baseOf(incoming);
    const label = labelOf(bundle.source.packId);
    let candidate = base;
    let suffix = 2;
    while (points.some((point) => point.id === candidate)) {
      candidate = suffix === 2 ? `${base}-${label}` : `${base}-${label}-${suffix}`;
      suffix += 1;
      if (suffix > 50) {
        throw new Error(`id 撞车：来源 ${bundle.source.packId} 的 ${incoming.id} 归一化后是 ${base}，连加 50 个后缀都撞上；请先在来源里改名`);
      }
    }
    let no = incoming.no;
    while (points.some((point) => point.no === no)) {
      no = nextNo;
      nextNo += 1;
    }
    nextNo = Math.max(nextNo, no + 1);
    const point: PackPoint = { ...incoming, id: candidate, no, importedFrom: { packId: bundle.source.packId, pointId: incoming.id, at: isoTime(options.at ?? Date.now()) } };
    points.push(point);
    added += 1;
    entries.push({ id: candidate, title: point.title, action: "added", importedFrom: point.importedFrom });
  }

  const next: CoursePack = { ...target, points };
  const problems = validatePack(next);
  if (problems.length > 0) {
    throw new Error(`导入后整包校验不通过：${problems.join("；")}`);
  }
  return { pack: next, entries, added, replaced, unchanged };
}

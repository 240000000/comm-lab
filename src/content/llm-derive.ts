/**
 * 模型回复 → 可交互草稿：外壳校验、五项体检过滤、待复核标注。
 *
 * 分层：llm-provider 只管「问模型、抠 JSON」，本模块管「这份 JSON 能不能进包」。
 * 判定一律复用项目既有真相源：parsePointsExchange 的外壳校验、checkPoint 的五项体检。
 * 不加第二套判据，也不因为「是模型生成的」就放宽门槛。
 */
import { checkPassed, checkPoint, type PointCheck } from "./checkpoint.ts";
import { parsePointsExchange, type ExchangePoints } from "./exchange-points.ts";
import type { CoursePack, PackPoint } from "./schema.ts";

/** 每一屏都带这句话：模型生成的可玩草稿，公式/量纲/阈值仍要人复核。 */
export const LLM_REVIEW_MARK = "模型生成，待人工复核";
/** tradeoffs 最多 3 条（validatePack 的口径）。 */
const MAX_TRADEOFFS = 3;

/**
 * R733：模型常把 figure.from/to 写成 JSON 数字；schema 里它们是表达式字符串，
 * 而纯数字本身就是合法表达式（"0"、"20"），转成字符串再送体检，语义不变、不放松门槛。
 */
function coerceFigureNumbers(point: PackPoint): PackPoint {
  const figure = point.figure as unknown as Record<string, unknown>;
  if (!figure || typeof figure !== "object") return point;
  const next: Record<string, unknown> = { ...figure };
  let changed = false;
  for (const key of ["from", "to", "markerX"]) {
    const value = next[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      next[key] = String(value);
      changed = true;
    }
  }
  return changed ? { ...point, figure: next as unknown as PackPoint["figure"] } : point;
}

/**
 * 把模型给的 JSON 当成 commlab-points 交换文件读。
 * 直接复用 parsePointsExchange：format / version / source.packId / points 的合法性一处管。
 * 可选 expectedPackId：CLI 要写进指定包时，不许模型偷偷换包。
 */
export function parseLlmBundle(payload: unknown, expectedPackId?: string): ExchangePoints {
  const { bundle } = parsePointsExchange(JSON.stringify(payload));
  if (expectedPackId !== undefined && bundle.source.packId !== expectedPackId) {
    throw new Error(`模型把 source.packId 写成「${bundle.source.packId}」，与指定包「${expectedPackId}」不一致`);
  }
  return bundle;
}

/** 给一屏打上「模型生成，待人工复核」，保留模型写的 origin 与既有取舍。 */
export function reviewPoint(point: PackPoint): PackPoint {
  const existing = (point.tradeoffs ?? []).filter((line) => line !== LLM_REVIEW_MARK);
  const tradeoffs = [LLM_REVIEW_MARK, ...existing].slice(0, MAX_TRADEOFFS);
  return { ...point, tradeoffs };
}

export interface LlmFilterResult {
  /** 五项体检放行且已标注的点。 */
  accepted: PackPoint[];
  /** 每份被丢掉的点给一句人话原因，不静默吞掉。 */
  problems: string[];
  /** 逐点体检结果，供 CLI 报告「默认不红 / 反例红读数 / 死滑块」。 */
  checks: PointCheck[];
}

/**
 * 逐点跑同款 checkPoint 五项体检：结构、id 全站唯一、默认不红、反例必红且有读数标红、
 * 每个参数拨 min/max 画布签名变化。放行的才标注重审，不过的逐条给原因。
 */
export function filterLlmPoints(bundle: ExchangePoints, packId: string, packs: CoursePack[]): LlmFilterResult {
  const accepted: PackPoint[] = [];
  const problems: string[] = [];
  const checks: PointCheck[] = [];
  for (const point of bundle.points) {
    const candidate = coerceFigureNumbers(point);
    const check = checkPoint(candidate, packId, packs);
    checks.push(check);
    if (!checkPassed(check)) {
      const reasons = check.issues
        .filter((issue) => issue.kind === "error")
        .map((issue) => issue.text)
        .join("；");
      problems.push(`${point.id}：${reasons || "五项体检没过"}`);
      continue;
    }
    accepted.push(reviewPoint(candidate));
  }
  return { accepted, problems, checks };
}

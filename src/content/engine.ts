/**
 * 通用引擎：把一个内容包里的「一道题」算成 `CourseView`。
 *
 * 这里刻意不认识任何一门课的具体名词——只做四件事：
 * 取参数 → 采样横轴 → 逐点求值画曲线 → 算读数与判据。
 */

import { sequenceStatsAll, sequenceValues } from "./sequence.ts";
import type { CourseReadout, CourseSeries, CourseView } from "../core/course";
import { evaluateCondition, evaluateExpr } from "./expr.ts";
import type { CoursePack, PackPoint, PackReadout } from "./schema.ts";

const DEFAULT_COUNT = 161;
const DEFAULT_DIGITS = 2;

const PALETTE = ["#2563eb", "#dc2626", "#059669", "#d97706", "#7c3aed", "#0891b2"];

/** 参数默认值。 */
export function defaultsOf(point: PackPoint): Record<string, number> {
  const out: Record<string, number> = {};
  for (const param of point.params) out[param.key] = param.default;
  return out;
}

/** 「让它失效」时用的参数：默认值叠上 fail.params。 */
export function failPresetOf(point: PackPoint): Record<string, number> {
  return { ...defaultsOf(point), ...(point.fail?.params ?? {}) };
}

function formatValue(value: number, digits: number): string {
  if (!Number.isFinite(value)) return "—";
  const size = Math.abs(value);
  if (size !== 0 && (size < 1e-3 || size >= 1e5)) return value.toExponential(digits);
  return value.toFixed(digits);
}

function withUnit(value: string, unit?: string): string {
  return unit ? `${value} ${unit}` : value;
}

/**
 * 结论里的 `{{读数标签}}` 用当前读数替换；标签对不上就原样留着，作者一眼能看见。
 * 这样同一句话在不同参数下说的是当前这一屏的数，而不是写死的一段话。
 */
export function fillConclusion(text: string, readouts: CourseReadout[]): string {
  return text.replace(/\{\{([^{}]+)\}\}/g, (whole, label: string) => {
    const found = readouts.find((readout) => readout.label === label.trim());
    return found ? found.value : whole;
  });
}

function readoutOf(readout: PackReadout, scope: Record<string, number>, failed: boolean): CourseReadout {
  const digits = readout.digits ?? DEFAULT_DIGITS;
  let value: number;
  try {
    value = evaluateExpr(readout.expr, scope);
  } catch {
    value = Number.NaN;
  }
  let warn = false;
  if (readout.warnWhen !== undefined) {
    try {
      warn = evaluateCondition(readout.warnWhen, scope);
    } catch {
      warn = false;
    }
  } else if (failed) {
    warn = readout.answer === true;
  }
  // 分母过零这类情况，值本身没有意义，但内容包可以说清「这是发散」而不是只留一个破折号。
  const phrase = Number.isFinite(value) ? undefined : readout.nonFinite?.trim();
  const out: CourseReadout = {
    label: readout.label,
    value: phrase ? phrase : withUnit(formatValue(value, digits), readout.unit),
  };
  if (readout.hint) out.hint = readout.hint;
  if (readout.answer) out.answer = true;
  if (warn) out.warn = true;
  return out;
}

function seriesOf(point: PackPoint, params: Record<string, number>): CourseSeries[] {
  const figure = point.figure;
  const from = evaluateExpr(figure.from, params);
  const to = evaluateExpr(figure.to, params);
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    throw new Error(`知识点「${point.id}」的横轴起止算不出有限值`);
  }
  if (to <= from) {
    throw new Error(`知识点「${point.id}」的横轴区间不成立：${from} .. ${to}`);
  }
  let positions: number[];
  if (figure.x && figure.x.length > 0) {
    positions = figure.x.map((one, index) => {
      const x = evaluateExpr(one, params);
      if (!Number.isFinite(x)) {
        throw new Error(`知识点「${point.id}」的第 ${index + 1} 个横坐标算不出有限值`);
      }
      return x;
    });
  } else {
    const rawCount = figure.count ?? DEFAULT_COUNT;
    const count = Math.max(
      8,
      Math.min(2001, Math.round(typeof rawCount === "string" ? evaluateExpr(rawCount, params) : rawCount)),
    );
    const step = (to - from) / (count - 1);
    positions = [];
    for (let i = 0; i < count; i += 1) {
      positions.push(i === count - 1 ? to : from + step * i);
    }
  }

  const curves: CourseSeries[] = (figure.curves ?? []).map((curve, index) => {
    const points: Array<[number, number]> = [];
    for (const x of positions) {
      let y: number;
      try {
        y = evaluateExpr(curve.expr, { ...params, x });
      } catch {
        y = Number.NaN;
      }
      points.push([x, y]);
    }
    const series: CourseSeries = {
      name: curve.label,
      color: curve.color ?? PALETTE[index % PALETTE.length],
      points,
    };
    if (curve.dashed) series.dashed = true;
    if (curve.bold) series.bold = true;
    if (curve.marker) series.marker = true;
    if (curve.symbol) series.symbol = curve.symbol;
    return series;
  });

  const traces = figure.traces ?? [];
  traces.forEach((group, groupIndex) => {
    const traceCount = Math.max(1, Math.min(64, Math.round(evaluateExpr(String(group.traces), params))));
    const rawCount = group.count ?? 121;
    const samples = Math.max(
      8,
      Math.min(501, Math.round(typeof rawCount === "string" ? evaluateExpr(rawCount, params) : rawCount)),
    );
    const start = evaluateExpr(group.from, params);
    const end = evaluateExpr(group.to, params);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      throw new Error(`知识点「${point.id}」的「${group.label}」横轴区间不成立`);
    }
    const step = (end - start) / (samples - 1);
    const color = group.color ?? PALETTE[(curves.length + groupIndex) % PALETTE.length];
    for (let k = 0; k < traceCount; k += 1) {
      const offset = group.offset ? evaluateExpr(group.offset, { ...params, k }) : 0;
      if (!Number.isFinite(offset)) {
        throw new Error(`知识点「${point.id}」的「${group.label}」第 ${k + 1} 条波形平移量算不出有限值`);
      }
      const points: Array<[number, number]> = [];
      for (let i = 0; i < samples; i += 1) {
        const x = i === samples - 1 ? end : start + step * i;
        let y: number;
        try {
          y = evaluateExpr(group.expr, { ...params, x: x + offset, k });
        } catch {
          y = Number.NaN;
        }
        points.push([x, y]);
      }
      const series: CourseSeries = { name: group.label, color, points };
      if (group.dashed) series.dashed = true;
      curves.push(series);
    }
  });

  const scatter = figure.scatter ?? [];
  scatter.forEach((group, index) => {
    const points: Array<[number, number]> = group.at.map((one) => {
      const x = evaluateExpr(one.x, params);
      const y = evaluateExpr(one.y, params);
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        throw new Error(`知识点「${point.id}」的「${group.label}」里有点算不出有限值`);
      }
      return [x, y];
    });
    const series: CourseSeries = {
      name: group.label,
      color: group.color ?? PALETTE[(curves.length + index) % PALETTE.length],
      points,
      marker: true,
    };
    if (group.bold) series.bold = true;
    curves.push(series);
  });

  const sequences = figure.sequences ?? [];
  sequences.forEach((sequence) => {
    const values = sequenceValues(sequence, params);
    const color = sequence.color ?? PALETTE[(curves.length + 2) % PALETTE.length];
    const points: [number, number][] = values.map((value, index) => [index, value]);
    curves.push({ name: sequence.label, color, points, bold: true, dashed: sequence.dashed === true, stepped: true });
  });

  return curves;}

/**
 * 算一屏：`overrides` 是滑块拖到的值，缺省用内容包写的默认值。
 * 判据读 `point.fail.when`；没写 fail 的题由 `validatePack` 拦下，这里当不红。
 */
export function viewOfPoint(
  point: PackPoint,
  overrides: Record<string, number> = {},
  alternateIndex = 0,
): CourseView {
  const alternate = alternateIndex > 0 ? point.alternates?.[alternateIndex - 1] : undefined;
  const readoutDefs = alternate ? alternate.readouts : point.readouts;
  const params = { ...defaultsOf(point), ...overrides };
  // 序列先算出来，读数与判据都能用 `名字.量` 读到它
  const scope = { ...params, ...sequenceStatsAll(point.figure.sequences ?? [], params) };
  const failed = point.fail ? evaluateCondition(point.fail.when, scope) : false;

  const view: CourseView = {
    series: seriesOf(point, params),
    xLabel: point.figure.xLabel,
    yLabel: point.figure.yLabel,
    readouts: readoutDefs.map((readout) => readoutOf(readout, scope, failed)),
    conclusion: alternate ? alternate.conclusion : point.conclusion,
    handsOn: point.handsOn ?? [],
    failed,
  };
  // 结论里允许写 `{{读数标签}}`：同一句话在不同参数下说当前这屏的数。
  view.conclusion = fillConclusion(view.conclusion, view.readouts);
  if (point.tradeoffs !== undefined && point.tradeoffs.length > 0) view.tradeoffs = point.tradeoffs;
  if (point.theory !== undefined) view.theory = point.theory;
  if (point.hardware !== undefined) view.hardware = point.hardware;
  if (point.figure.labels !== undefined && point.figure.labels.length > 0) {
    const bits = Math.max(0, Math.min(8, Math.round(point.figure.bits ?? 0)));
    view.labels = point.figure.labels.map((label) => {
      const x = evaluateExpr(String(label.x), params);
      const y = evaluateExpr(String(label.y), params);
      const dx = label.dx === undefined ? 0 : evaluateExpr(String(label.dx), params);
      const dy = label.dy === undefined ? 0 : evaluateExpr(String(label.dy), params);
      const value = evaluateExpr(String(label.value), params);
      const text =
        bits > 0
          ? Math.round(value).toString(2).padStart(bits, "0")
          : String(Math.round(value * 100) / 100);
      return { x: x + dx, y: y + dy, text };
    });
  }

  if (point.figure.curves2 !== undefined && point.figure.curves2.length > 0) {
    // 右轴曲线只借用 seriesOf 的采样与求值，不把 traces/scatter/sequences 再画一遍。
    view.series2 = seriesOf(
      {
        ...point,
        figure: { ...point.figure, curves: point.figure.curves2, traces: undefined, scatter: undefined, sequences: undefined, matrix: undefined },
      },
      params,
    );
    view.yLabel2 = point.figure.yLabel2 ?? "";
  }
  if (point.figure.logX) view.logX = true;
  if (point.figure.logY) view.logY = true;
  if (point.figure.bars) view.bars = true;
  if (point.figure.xTicks) view.xTicks = point.figure.xTicks;
  if (point.figure.matrix) {
    const matrix = point.figure.matrix;
    const cols = matrix.xLabels.length;
    const rows = matrix.yLabels.length;
    view.matrix = {
      xLabels: matrix.xLabels,
      yLabels: matrix.yLabels,
      blocks: matrix.blocks
        ? {
            cols: (matrix.blocks.cols ?? []).map((item) => Math.round(evaluateExpr(item, scope))),
            rows: (matrix.blocks.rows ?? []).map((item) => Math.round(evaluateExpr(item, scope))),
          }
        : undefined,
      cells:
        typeof matrix.cells === "string"
          ? Array.from({ length: cols * rows }, (_, index) =>
              evaluateExpr(matrix.cells as string, { ...scope, r: Math.floor(index / cols), c: index % cols }),
            )
          : matrix.cells.map((cell, index) =>
              evaluateExpr(cell, { ...scope, r: Math.floor(index / cols), c: index % cols }),
            ),
      xLabel: matrix.xLabel,
      yLabel: matrix.yLabel,
      digits: matrix.digits,
    };
    if (cols * rows === 0) view.matrix.cells = [];
  }
  if (point.figure.markerX !== undefined) {
    const marker = evaluateExpr(point.figure.markerX, scope);
    if (Number.isFinite(marker)) {
      view.markerX = marker;
      if (point.figure.markerLabel) view.markerLabel = point.figure.markerLabel;
    }
  }
  return view;
}

/** 包内某个知识点的方便取用；找不到就抛，免得页面静默空白。 */
export function pointOf(pack: CoursePack, id: string): PackPoint {
  const found = pack.points.find((point) => point.id === id);
  if (!found) throw new Error(`内容包「${pack.id}」里没有知识点「${id}」`);
  return found;
}

/** 这一屏要用哪几个滑块（给页面画控件用）。 */
export function paramsOf(point: PackPoint) {
  return point.params;
}

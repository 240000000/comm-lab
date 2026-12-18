/**
 * 内容包规范 v1：一门课 = 一个 JSON，一个知识点 = 一段数据。
 *
 * 设计目标只有一条：**加一门课不改引擎**。所以这里能出现的字段，正好是
 * 「公式求值 + 画图 + 读数 + 判据」四件事需要的，不承诺别的表达力。
 */

import { checkExpr } from "./expr.ts";
import type { PackSequence } from "./sequence.ts";
import type { ReadoutHint } from "../core/course.ts";

export const PACK_SCHEMA_VERSION = 1;

export interface PackParam {
  /** 表达式里的变量名，全包内唯一、且不能与函数名/常量重名。 */
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  /** 单位只用于显示，不参与计算。 */
  unit?: string;
  /** 默认值必须是 min + k*step，且落在 [min, max] 内。 */
  default: number;
}

export interface PackCurve {
  label: string;
  /** 纵坐标表达式，变量是图上的 `x` 加上所有参数。 */
  expr: string;
  color?: string;
  dashed?: boolean;
  bold?: boolean;
  /** 只画点、不连线（星座图、散点用）。 */
  marker?: boolean;
  /** 颜色之外的第二种编码：沿线每隔几个点画一个形状。 */
  symbol?: "circle" | "square" | "triangle" | "diamond";
}

/** 一组散点：星座图、眼图取样点这类「只有点、没有连线」的图。 */
export interface PackScatter {
  label: string;
  /** 每个点的横纵坐标都是表达式，可以引用参数。 */
  at: Array<{ x: string; y: string }>;
  color?: string;
  bold?: boolean;
}

/**
 * 一组叠画的短波形（眼图、多径叠加一类）。
 * 每条波形第 k 条把 `x` 平移 offset(k) 后再代进 expr，画在同一个坐标系里。
 */
export interface PackTraceGroup {
  label: string;
  /** 纵坐标表达式；作用域是参数 + `x` + `k`（第几条波形，从 0 数）。 */
  expr: string;
  /** 横轴起止，表达式。 */
  from: string;
  to: string;
  /** 每条波形的点数，缺省 121，限制 8..501。 */
  count?: number | string;
  /** 叠几条，限制 1..64。 */
  traces: number | string;
  /** 第 k 条波形的横轴平移量，表达式（用 `k`）；缺省不平移。 */
  offset?: string;
  color?: string;
  dashed?: boolean;
}

/** 表格图：按格子画矩阵（交织矩阵、码表、状态表）。 */
export interface PackMatrix {
  /** 列标签，按列从左到右。 */
  xLabels: string[];
  /** 行标签，按行从上到下。 */
  yLabels: string[];
  /** 行优先，长度 = xLabels.length * yLabels.length；也可以写一个整表表达式，用 r/c 指行列。 */
  cells: string[] | string;
  xLabel?: string;
  yLabel?: string;
  /** 单元格保留几位小数，缺省 0。 */
  digits?: number;
  /** 粗分隔线位置，写表达式（可用滑块），1 表示该列/行之前 */
  blocks?: { rows?: string[]; cols?: string[] };
}

/** 点旁标注：星座图这类点图在点旁边写三位码。 */
export interface PackLabel {
  x: string | number;
  y: string | number;
  /** 标注的数值；bits > 0 时按二进制补零打印。 */
  value: string | number;
  dx?: string | number;
  dy?: string | number;
}

export interface PackFigure {
  xLabel: string;
  yLabel: string;
  /** 横轴起点 / 终点，也是表达式（可以用参数，比如 "-2*T"）。 */
  from: string;
  to: string;
  /** 采样点数，缺省 161，限制在 8..2001；也可以写成表达式（比如 "N"）。 */
  count?: number | string;
  /**
   * 显式横坐标列表，每一项都是表达式（可以引用参数）。
   * 给了它就按这些位置画（谱线、离散频点），不再均匀采样。
   */
  x?: string[];
  curves: PackCurve[];
  /** 第二纵轴（右轴）的标题；有 curves2 时必须写。 */
  yLabel2?: string;
  /** 画在第二纵轴上的曲线：带宽、速率这类与左轴不同量纲的参考量。 */
  curves2?: PackCurve[];
  /** 点旁标注（与 scatter 配合）：位置是表达式，value 也按表达式求。 */
  labels?: PackLabel[];
  /** value 按几位二进制补零打印；0 或缺省时按普通数字打印。 */
  bits?: number;
  /** 散点组：每组画成一组点（星座图一类），可以只有它、没有曲线。 */
  scatter?: PackScatter[];
  /** 叠画的短波形（眼图一类），每条一个 series。 */
  traces?: PackTraceGroup[];
  /** 码表/序列：按 kind 生成一串 0/1（或 ±1），画成折线 */
  sequences?: PackSequence[];
  /** 表格图：只画矩阵，不画曲线。 */
  matrix?: PackMatrix;
  logX?: boolean;
  logY?: boolean;
  /** 条形图（离散分布、码重分布一类）。 */
  bars?: boolean;
  xTicks?: number[];
  /** 图上的竖线标注（答案落在哪），值是表达式。 */
  markerX?: string;
  markerLabel?: string;
}

export interface PackReadout {
  label: string;
  /** 读数值表达式，变量是全部参数。 */
  expr: string;
  unit?: string;
  /** 小数位，缺省 2；用 `auto` 时按量级自动挑（10^-3 以下用科学计数）。 */
  digits?: number;
  hint?: ReadoutHint;
  /** 这条读数是不是「回答题目问的量」。 */
  answer?: boolean;
  /** 这条读数什么时候标红；缺省跟随整屏的 failed。 */
  warnWhen?: string;
  /** 表达式算不出有限值时显示这句话（比如「∞（自激）」）；缺省只显示「—」。 */
  nonFinite?: string;
}

export interface PackFail {
  /** 点「让它失效」时把参数拨到这里；键必须都在 params 里。 */
  params: Record<string, number>;
  /** 判据表达式，非零即「坏了」。 */
  when: string;
  /** 给使用者看的一句话：为什么坏了、坏在哪。 */
  note: string;
}

export interface PackAlternate {
  /** 这一种讲法的小标题，比如「换个角度：只看功率」。 */
  title: string;
  /** 这一种讲法自己的结论，支持 {{读数}} 模板。 */
  conclusion: string;
  /** 这一种讲法只换读数，图还是同一张；读数数量不限，但至少一条。 */
  readouts: PackReadout[];
}

/**
 * 理论要点：图复现不了时，导入方至少还能拿走的三样——定义、公式与量级。
 * 全是给人读的文字，不参与表达式求值；definition 必填，formula / magnitude 可选。
 */
export interface PackTheory {
  /** 一句话定义：这个概念是什么。 */
  definition: string;
  /** 核心公式（文字式写法即可）；没有公式的概念题可省。 */
  formula?: string;
  /** 典型量级：带单位的一个参照数。 */
  magnitude?: string;
}

/**
 * 硬件落点：这一屏的算法落到真实器件上，最受什么约束、量级是多少。
 * 可选；谈不到硬件的点不写，不写就不渲染。
 */
export interface PackHardware {
  /** 一句话：最关键的那条硬件约束。 */
  constraint: string;
  /** 可选：硬件量级（位宽、主频、资源、延迟之类），1–4 条，每条不超过 120 字。 */
  figures?: string[];
}

/** 知识点在书里的出处：导入时自动带书与章，节/页可后补。 */
export interface PackOrigin {
  book?: string;
  chapter?: string;
  section?: string;
  page?: string;
}

/** 从别的包搬来的出处；import 时自动写，读者能看到这一屏不是原生写的。 */
export interface PackImportedFrom {
  /** 来源包 id。 */
  packId: string;
  /** 来源包里的那个 id（改前缀之前）。 */
  pointId: string;
  /** 搬进来的时间（ISO 字符串）。 */
  at: string;
}

export interface PackPoint {
  /** 全站唯一，`课id-短名`，只用小写字母、数字、连字符。 */
  id: string;
  /** 题目编号（章内序号），只用于显示。 */
  no: number;
  title: string;
  /** 题干；必须以「？」结尾——学生看的第一句就是这道题。 */
  question: string;
  /** 从哪本书哪一章来（可选）；导入书稿时自动填，页面显示「出自 …」。 */
  origin?: PackOrigin;
  params: PackParam[];
  figure: PackFigure;
  readouts: PackReadout[];
  /** 一句话结论：拖对了应该看到什么。 */
  conclusion: string;
  /** 动手提示：这一屏建议怎么拖、看哪条读数（可选，最多 4 条）。 */
  handsOn?: string[];
  /** 作者取舍：为什么这样画、换成另一种画法会丢掉什么（可选，最多 3 条）。 */
  tradeoffs?: string[];
  /** 理论要点：定义、公式与量级（可选）。原图复现不了时，导入方靠它带走内容。 */
  theory?: PackTheory;
  /** 硬件落点：落到器件上的关键约束与量级（可选）。 */
  hardware?: PackHardware;
  /** 同一张图的第二种讲法：换一组读数与一句结论（可选，最多 4 种）。 */
  alternates?: PackAlternate[];
  /** 外来点的出处（可选）：只由导入写，作者手写的内容不填。 */
  importedFrom?: PackImportedFrom;
  fail?: PackFail;
}

export interface CoursePack {
  schema: number;
  /** 包 id，只用小写字母、数字、连字符。 */
  id: string;
  /** 专业，比如「通信工程」。一个专业下有很多门课。 */
  major?: string;
  /** 课程名，比如「信号与系统」。同一门课的不同教材可以各是一个包。 */
  course?: string;
  /** 教材 / 课程出处，比如「奥本海姆《信号与系统》第 1–3 章」。 */
  textbook?: string;
  title: string;
  subtitle?: string;
  /** 这门课的出处说明，比如「《信号与系统》第 1–3 章」。 */
  source?: string;
  points: PackPoint[];
}

export interface PackManifestEntry {
  id: string;
  title: string;
  subtitle?: string;
  /** 专业，用于在选课页分组。 */
  major?: string;
  /** 课程名，同一门课可有多本教材的包。 */
  course?: string;
  /** 教材名，用来区分同一门课的不同书。 */
  textbook?: string;
  /** 相对 `public/content/` 的路径。 */
  path: string;
  /** 这门课有几个知识点。清单里先登记，选课页不用把六份包全拉下来就知道总数；真值由 tests/content-pack.test.ts 逐个对。 */
  points: number;
}

export interface PackManifest {
  schema: number;
  packs: PackManifestEntry[];
}

const SEQUENCE_KINDS = ["bits", "lfsr", "walsh", "barker", "linecode", "codewords", "gold", "conv"] as const;
/** 序列能供出来的统计量，键名与 sequence.ts 的 sequenceStats 一致 */
const SEQUENCE_STATS = [
  "length", "main", "peak", "ratio", "ones", "balance", "zeroRun", "pulses", "sum", "period", "acf",
  "words", "dmin", "maxWeight", "rate", "states",
];

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const DIGITS_MIN = 0;
const DIGITS_MAX = 8;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * 结论里的 {{读数标签}} 必须都能对上一张读数。
 * 对不上的占位符不会被替换，会原样留在页面上——所以体检时就要拦下来。
 */
function checkConclusion(
  conclusion: string | undefined,
  labels: string[],
  at: string,
  problems: string[],
): void {
  if (!nonEmpty(conclusion)) return;
  const known = new Set(labels.filter(nonEmpty).map((label) => label.trim()));
  for (const match of conclusion.matchAll(/\{\{([^{}]+)\}\}/g)) {
    const label = match[1].trim();
    if (!known.has(label)) problems.push(`${at} 的结论引用了没有的读数「${label}」`);
  }
}

/** 参数值是否落在滑块档位上（min + k*step）。 */
export function onGrid(param: PackParam, value: number): boolean {
  if (!isFiniteNumber(value)) return false;
  if (value < param.min - 1e-9 || value > param.max + 1e-9) return false;
  const k = (value - param.min) / param.step;
  return Math.abs(k - Math.round(k)) < 1e-6;
}

/**
 * 校验一组读数：label 要有、表达式要能算、digits/warnWhen/nonFinite 的边界。
 * 主读数与「第二种讲法」的读数共用，保证两边尺度一致。
 */
function validateReadouts(
  readouts: unknown,
  at: string,
  scopeKeys: Set<string>,
  problems: string[],
): void {
  for (const readout of Array.isArray(readouts) ? (readouts as PackReadout[]) : []) {
    const rAt = `${at} 的读数「${readout?.label}」`;
    if (!nonEmpty(readout?.label)) problems.push(`${at} 有一条读数没有 label`);
    const error = checkExpr(readout?.expr ?? "", scopeKeys);
    if (error) problems.push(`${rAt} 算不了：${error}`);
    if (readout?.digits !== undefined) {
      if (!Number.isInteger(readout.digits) || readout.digits < DIGITS_MIN || readout.digits > DIGITS_MAX) {
        problems.push(`${rAt} 的 digits 要在 ${DIGITS_MIN}..${DIGITS_MAX} 之间`);
      }
    }
    if (readout?.warnWhen !== undefined) {
      const warnError = checkExpr(readout.warnWhen, scopeKeys);
      if (warnError) problems.push(`${rAt} 的 warnWhen 算不了：${warnError}`);
    }
    if (readout?.nonFinite !== undefined && !nonEmpty(readout.nonFinite)) {
      problems.push(`${rAt} 的 nonFinite 要么不写，写了就得是给人看的一句话`);
    }
    const hint: unknown = readout?.hint;
    if (hint !== undefined) {
      if (typeof hint === "string") {
        if (!hint.trim()) problems.push(`${rAt} 的 hint 是空字符串`);
      } else if (typeof hint === "object" && hint !== null) {
        const formula = (hint as { formula?: unknown }).formula;
        const when = (hint as { when?: unknown }).when;
        if (typeof formula !== "string" || !formula.trim()) {
          problems.push(`${rAt} 的 hint.formula 要写成非空字符串`);
        }
        if (when !== undefined && typeof when !== "string") {
          problems.push(`${rAt} 的 hint.when 要么不写，写了就得是字符串`);
        }
        const extra = Object.keys(hint).filter((key) => key !== "formula" && key !== "when");
        if (extra.length > 0) problems.push(`${rAt} 的 hint 有认不得的键：${extra.join("、")}`);
      } else {
        problems.push(`${rAt} 的 hint 只能是字符串或 { formula, when }`);
      }
    }
  }
}

/**
 * 校验一个内容包，返回全部问题（空数组 = 能上）。
 * 校验故意写严：内容包是数据，坏数据不该等到运行时才炸。
 */
export function validatePack(pack: CoursePack): string[] {
  const problems: string[] = [];

  if (!pack || typeof pack !== "object") return ["内容包不是一个对象"];
  if (pack.schema !== PACK_SCHEMA_VERSION) {
    problems.push(`schema 必须是 ${PACK_SCHEMA_VERSION}，实际是 ${String(pack.schema)}`);
  }
  if (!ID_RE.test(pack.id ?? "")) problems.push(`包 id「${pack.id}」不合法：只能小写字母、数字、连字符`);
  if (!nonEmpty(pack.title)) problems.push("包缺少 title");
  for (const [key, label] of [["major", "专业"], ["course", "课程"]] as const) {
    const value = pack[key];
    if (value !== undefined && !nonEmpty(value)) problems.push(`包的 ${label}（${key}）写了但是空的`);
  }
  if (!nonEmpty(pack.course)) problems.push("包缺少 course：不知道这是哪门课，选课页就分不了组");
  if (!Array.isArray(pack.points) || pack.points.length === 0) {
    problems.push("包里的 points 是空的");
    return problems;
  }

  const seenIds = new Set<string>();
  const seenNos = new Set<number>();

  for (const [index, point] of pack.points.entries()) {
    const at = `第 ${index + 1} 个知识点${nonEmpty(point?.title) ? `「${point.title}」` : ""}`;
    if (!point || typeof point !== "object") {
      problems.push(`${at} 不是对象`);
      continue;
    }
    if (!ID_RE.test(point.id ?? "")) problems.push(`${at} 的 id「${point.id}」不合法`);
    if (seenIds.has(point.id)) problems.push(`${at} 的 id「${point.id}」重复`);
    seenIds.add(point.id);
    if (!Number.isInteger(point.no) || point.no <= 0) problems.push(`${at} 的 no 必须是正整数`);
    if (seenNos.has(point.no)) problems.push(`${at} 的 no「${point.no}」重复`);
    seenNos.add(point.no);
    if (!nonEmpty(point.title)) problems.push(`${at} 缺少 title`);
    if (!nonEmpty(point.question)) {
      problems.push(`${at} 缺少 question`);
    } else if (!/[？?]$/.test(point.question.trim())) {
      problems.push(`${at} 的 question 必须以「？」结尾：${point.question}`);
    }
    if (!Array.isArray(point.readouts) || point.readouts.length === 0) {
      problems.push(`${at} 没有 readouts：一个知识点至少要有一条读数`);
    }
    if (!nonEmpty(point.conclusion)) problems.push(`${at} 缺少 conclusion`);
    if (point.handsOn !== undefined) {
      if (!Array.isArray(point.handsOn) || point.handsOn.length === 0 || point.handsOn.length > 4) {
        problems.push(`${at} 的 handsOn 要是 1–4 条`);
      } else {
        point.handsOn.forEach((line, index) => {
          if (!nonEmpty(line)) problems.push(`${at} 的第 ${index + 1} 条动手提示是空的`);
          else if (line.length > 120) problems.push(`${at} 的第 ${index + 1} 条动手提示超过 120 字`);
        });
      }
    }
    if (point.tradeoffs !== undefined) {
      if (!Array.isArray(point.tradeoffs) || point.tradeoffs.length === 0 || point.tradeoffs.length > 3) {
        problems.push(`${at} 的 tradeoffs 要是 1–3 条`);
      } else {
        point.tradeoffs.forEach((line, index) => {
          if (!nonEmpty(line)) problems.push(`${at} 的第 ${index + 1} 条作者取舍是空的`);
          else if (line.length > 160) problems.push(`${at} 的第 ${index + 1} 条作者取舍超过 160 字`);
        });
      }
    }
    if (point.theory !== undefined) {
      const theory: unknown = point.theory;
      if (!theory || typeof theory !== "object" || Array.isArray(theory)) {
        problems.push(`${at} 的 theory 要是 { definition, formula?, magnitude? } 对象`);
      } else {
        const record = theory as Record<string, unknown>;
        const extra = Object.keys(record).filter(
          (key) => key !== "definition" && key !== "formula" && key !== "magnitude",
        );
        if (extra.length > 0) problems.push(`${at} 的 theory 有认不得的键：${extra.join("、")}`);
        if (!nonEmpty(record.definition)) problems.push(`${at} 的 theory 缺少 definition（一句定义）`);
        else if (record.definition.length > 120) problems.push(`${at} 的 theory.definition 超过 120 字`);
        for (const key of ["formula", "magnitude"] as const) {
          const value = record[key];
          if (value === undefined) continue;
          if (!nonEmpty(value)) problems.push(`${at} 的 theory.${key} 要么不写，写了就得是一句非空的话`);
          else if (value.length > 120) problems.push(`${at} 的 theory.${key} 超过 120 字`);
        }
      }
    }
    if (point.hardware !== undefined) {
      const hardware: unknown = point.hardware;
      if (!hardware || typeof hardware !== "object" || Array.isArray(hardware)) {
        problems.push(`${at} 的 hardware 要是 { constraint, figures? } 对象`);
      } else {
        const record = hardware as Record<string, unknown>;
        const extra = Object.keys(record).filter((key) => key !== "constraint" && key !== "figures");
        if (extra.length > 0) problems.push(`${at} 的 hardware 有认不得的键：${extra.join("、")}`);
        if (!nonEmpty(record.constraint)) problems.push(`${at} 的 hardware 缺少 constraint（一句硬件约束）`);
        else if (record.constraint.length > 120) problems.push(`${at} 的 hardware.constraint 超过 120 字`);
        if (record.figures !== undefined) {
          if (!Array.isArray(record.figures) || record.figures.length === 0 || record.figures.length > 4) {
            problems.push(`${at} 的 hardware.figures 要是 1–4 条`);
          } else {
            record.figures.forEach((line, index) => {
              if (!nonEmpty(line)) problems.push(`${at} 的 hardware 第 ${index + 1} 条是空的`);
              else if (line.length > 120) problems.push(`${at} 的 hardware 第 ${index + 1} 条超过 120 字`);
            });
          }
        }
      }
    }

    const params = Array.isArray(point.params) ? point.params : [];
    if (params.length === 0) problems.push(`${at} 没有 params：没有滑块就不是「做那道题」`);
    const keys = new Set<string>();
    for (const param of params) {
      const pAt = `${at} 的参数「${param?.key}」`;
      if (!param || typeof param !== "object") {
        problems.push(`${pAt} 不是对象`);
        continue;
      }
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(param.key ?? "")) problems.push(`${pAt} 的 key 不合法`);
      if (keys.has(param.key)) problems.push(`${pAt} 的 key 重复`);
      keys.add(param.key);
      if (!nonEmpty(param.label)) problems.push(`${pAt} 缺少 label`);
      if (!isFiniteNumber(param.min) || !isFiniteNumber(param.max) || param.min >= param.max) {
        problems.push(`${pAt} 的 min/max 不成立：${param.min} .. ${param.max}`);
        continue;
      }
      if (!isFiniteNumber(param.step) || param.step <= 0) {
        problems.push(`${pAt} 的 step 必须大于 0`);
        continue;
      }
      if (param.step > param.max - param.min) problems.push(`${pAt} 的 step 比整个区间还大`);
      if (!onGrid(param, param.default)) {
        problems.push(`${pAt} 的默认值 ${param.default} 不在档位上（min=${param.min} step=${param.step}）`);
      }
      if (!onGrid(param, param.max)) {
        problems.push(`${pAt} 的 max ${param.max} 不在档位上（min=${param.min} step=${param.step}）`);
      }
    }

    // 序列算出来的量以 `名字.量` 出现在读数/判据里，这里按名字放行一组键
    const seqNames = (Array.isArray(point.figure?.sequences) ? point.figure.sequences : [])
      .map((one) => one?.name)
      .filter((one): one is string => typeof one === "string" && one !== "");
    const statKeys = seqNames.flatMap((name) => SEQUENCE_STATS.map((key) => `${name}.${key}`));
    const scopeKeys = new Set<string>([...keys, ...statKeys]);
    const allowed = new Set<string>([...keys, ...statKeys, "x"]);
    const figure = point.figure;
    if (!figure || typeof figure !== "object") {
      problems.push(`${at} 没有 figure`);
    } else {
      if (!nonEmpty(figure.xLabel)) problems.push(`${at} 的图缺少 xLabel`);
      if (!nonEmpty(figure.yLabel)) problems.push(`${at} 的图缺少 yLabel`);
      const fromError = checkExpr(figure.from ?? "", allowed);
      if (fromError) problems.push(`${at} 的横轴起点算不了：${fromError}`);
      const toError = checkExpr(figure.to ?? "", allowed);
      if (toError) problems.push(`${at} 的横轴终点算不了：${toError}`);
      const count = figure.count ?? 161;
      if (typeof count === "string") {
        const error = checkExpr(count, new Set(keys));
        if (error) problems.push(`${at} 的 count 算不了：${error}`);
      } else if (!Number.isInteger(count) || count < 8 || count > 2001) {
        problems.push(`${at} 的 count 要在 8..2001 之间，实际是 ${count}`);
      }
      if (Array.isArray(figure.scatter)) {
        figure.scatter.forEach((group, index) => {
          if (!nonEmpty(group.label)) problems.push(`${at} 的第 ${index + 1} 组散点缺 label`);
          if (!Array.isArray(group.at) || group.at.length === 0) {
            problems.push(`${at} 的第 ${index + 1} 组散点是空的`);
            return;
          }
          if (group.at.length > 4096) problems.push(`${at} 的第 ${index + 1} 组散点最多 4096 个`);
          group.at.forEach((one, at2) => {
            const error = checkExpr(one.x, keys) ?? checkExpr(one.y, keys);
            if (error) problems.push(`${at} 的第 ${index + 1} 组散点第 ${at2 + 1} 个算不了：${error}`);
          });
        });
      }
      if (Array.isArray(figure.traces)) {
        const withK = new Set([...keys, "k"]);
        figure.traces.forEach((group, index) => {
          const name = `${at} 的第 ${index + 1} 组叠画`;
          if (!nonEmpty(group.label)) problems.push(`${name}缺 label`);
          const errors = [
            checkExpr(group.expr, withK),
            checkExpr(group.from, keys),
            checkExpr(group.to, keys),
            group.offset ? checkExpr(group.offset, withK) : null,
          ].filter((one): one is string => Boolean(one));
          if (errors.length > 0) problems.push(`${name}的表达式算不了：${errors[0]}`);
          const traces = Number(group.traces);
          if (!Number.isFinite(traces) || traces < 1 || traces > 64) {
            problems.push(`${name}的 traces 要在 1..64 之间，实际是 ${group.traces}`);
          }
          const count = group.count ?? 121;
          if (typeof count === "string") {
            const error = checkExpr(count, keys);
            if (error) problems.push(`${name}的 count 算不了：${error}`);
          } else if (!Number.isInteger(count) || count < 8 || count > 501) {
            problems.push(`${name}的 count 要在 8..501 之间，实际是 ${count}`);
          }
        });
      }
      const hasScatter = Array.isArray(figure.scatter) && figure.scatter.length > 0;
      const hasTraces = Array.isArray(figure.traces) && figure.traces.length > 0;
      const sequences = Array.isArray(figure.sequences) ? figure.sequences : [];
      if (sequences.length > 0 && sequences.length * 128 > 1024) {
        problems.push(`${at} 的 sequences 最多 8 组`);
      }
      sequences.forEach((one, index) => {
        const where = `${at} 的第 ${index + 1} 组序列`;
        if (!one || typeof one.label !== "string" || one.label.trim() === "") problems.push(`${where}缺 label`);
        if (!SEQUENCE_KINDS.includes(one.kind)) {
          problems.push(`${where}的 kind 只能是 ${SEQUENCE_KINDS.join(" / ")}`);
          return;
        }
        if (one.name !== undefined && !/^[a-z][a-z0-9_]*$/.test(one.name)) {
          problems.push(`${where}的 name 只能是小写字母、数字和下划线，且以字母开头`);
        }
        if (one.levels !== undefined && one.levels !== "binary" && one.levels !== "bipolar") {
          problems.push(`${where}的 levels 只能是 binary / bipolar`);
        }
        if (one.kind === "bits") {
          const raw = (one.bits ?? "").replace(/\s+/g, "");
          if (!/^[01]{1,64}$/.test(raw)) problems.push(`${where}的 bits 必须是 1..64 个 0/1`);
        }
        if (one.kind === "lfsr") {
          for (const key of ["taps", "seed", "length", "order"] as const) {
            const text = one[key];
            if (text === undefined) continue;
            const error = checkExpr(String(text), allowed);
            if (error) problems.push(`${where}的 ${key} 算不了：${error}`);
          }
        }
        if (one.kind === "barker") {
          for (const key of ["length", "flip"] as const) {
            const text = one[key];
            if (text === undefined) continue;
            const error = checkExpr(String(text), allowed);
            if (error) problems.push(`${where}的 ${key} 算不了：${error}`);
          }
        }
        if (one.kind === "linecode") {
          const raw = (one.bits ?? "").replace(/\s+/g, "");
          if (!/^[01]{1,64}$/.test(raw)) problems.push(`${where}的 bits 必须是 1..64 个 0/1`);
          const text = one.code;
          if (text !== undefined) {
            const error = checkExpr(String(text), allowed);
            if (error) problems.push(`${where}的 code 算不了：${error}`);
          }
        }
        if (one.kind === "gold") {
          for (const key of ["taps", "taps2", "seed", "seed2", "length", "shift"] as const) {
            const text = one[key];
            if (text === undefined) continue;
            const error = checkExpr(String(text), allowed);
            if (error) problems.push(`${where}的 ${key} 算不了：${error}`);
          }
        }
        if (one.kind === "conv") {
          for (const key of ["g1", "g2", "depth"] as const) {
            const text = one[key];
            if (text === undefined) continue;
            const error = checkExpr(String(text), allowed);
            if (error) problems.push(`${where}的 ${key} 算不了：${error}`);
          }
          if (one.bits !== undefined && !/^[01]{1,64}$/.test(one.bits)) {
            problems.push(`${where}的 bits 只能由 0/1 组成（1..64 位）`);
          }
        }
        if (one.kind === "codewords") {
          if (one.gen !== undefined && !/^[0-7]{2,6}$/.test(one.gen)) {
            problems.push(`${where}的 gen 必须是八进制写法，如 13 = 1011`);
          }
          const text = one.k;
          if (text !== undefined) {
            const error = checkExpr(String(text), allowed);
            if (error) problems.push(`${where}的 k 算不了：${error}`);
          }
        }
        if (one.kind === "walsh") {
          for (const key of ["order", "row"] as const) {
            const text = one[key];
            if (text === undefined) continue;
            const error = checkExpr(String(text), allowed);
            if (error) problems.push(`${where}的 ${key} 算不了：${error}`);
          }
        }
      });
      const hasSequences = sequences.length > 0;
      const hasMatrix = Boolean(figure.matrix);
      if ((!Array.isArray(figure.curves) || figure.curves.length === 0) && !hasScatter && !hasTraces && !hasSequences && !hasMatrix) {
        problems.push(`${at} 的 figure 既没有曲线、散点、叠画、序列，也没有表格`);
      } else {
        const labels = new Set<string>();
        if (Array.isArray(figure.x)) {
          if (figure.x.length === 0) problems.push(`${at} 的 figure.x 是空的`);
          if (figure.x.length > 64) problems.push(`${at} 的 figure.x 最多 64 个位置`);
          figure.x.forEach((one, index) => {
            const error = checkExpr(one ?? "", allowed);
            if (error) problems.push(`${at} 的 figure.x[${index}] 算不了：${error}`);
          });
        }
        for (const curve of figure.curves ?? []) {
          if (!nonEmpty(curve?.label)) problems.push(`${at} 有一条曲线没有 label`);
          if (labels.has(curve?.label ?? "")) problems.push(`${at} 的曲线 label 重复：${curve.label}`);
          labels.add(curve?.label ?? "");
          const error = checkExpr(curve?.expr ?? "", allowed);
          if (error) problems.push(`${at} 的曲线「${curve?.label}」算不了：${error}`);
          if (curve?.symbol !== undefined && !["circle", "square", "triangle", "diamond"].includes(curve.symbol)) {
            problems.push(`${at} 的曲线「${curve?.label}」symbol 只能是 circle / square / triangle / diamond`);
          }
        }
      }
      if (figure.matrix) {
        const matrix = figure.matrix;
        const cols = Array.isArray(matrix.xLabels) ? matrix.xLabels : [];
        const rows = Array.isArray(matrix.yLabels) ? matrix.yLabels : [];
        if (cols.length === 0) problems.push(`${at} 的表格没有列标签`);
        if (rows.length === 0) problems.push(`${at} 的表格没有行标签`);
        if (cols.length * rows.length > 144) problems.push(`${at} 的表格最多 12×12`);
        if (matrix.digits !== undefined && (!Number.isInteger(matrix.digits) || matrix.digits < 0 || matrix.digits > 8)) {
          problems.push(`${at} 的表格 digits 要在 0..8 之间`);
        }
        const cellScope = new Set([...allowed, "r", "c"]);
        if (typeof matrix.cells === "string") {
          const error = checkExpr(matrix.cells, cellScope);
          if (error) problems.push(`${at} 的表格整表表达式算不了：${error}`);
        } else if (!Array.isArray(matrix.cells) || matrix.cells.length !== cols.length * rows.length) {
          problems.push(`${at} 的表格单元格数量要等于 行×列`);
        } else {
          matrix.cells.forEach((cell, index) => {
            const error = checkExpr(cell ?? "", cellScope);
            if (error) problems.push(`${at} 的表格第 ${index} 格算不了：${error}`);
          });
        }
      }
      if (figure.matrix?.blocks) {
        for (const key of ["rows", "cols"] as const) {
          const list = figure.matrix.blocks[key];
          if (list === undefined) continue;
          if (!Array.isArray(list)) {
            problems.push(`${at} 的表格 blocks.${key} 要是数组`);
            continue;
          }
          if (list.length > 8) {
            problems.push(`${at} 的表格 blocks.${key} 最多 8 条`);
            continue;
          }
          for (const item of list) {
            const error = checkExpr(item ?? "", new Set(keys));
            if (error) problems.push(`${at} 的表格 blocks.${key} 里有算不了的：${error}`);
          }
        }
      }
      if (figure.markerX !== undefined) {
        const error = checkExpr(figure.markerX, new Set(keys));
        if (error) problems.push(`${at} 的 markerX 算不了：${error}`);
      }
      if (Array.isArray(figure.xTicks)) {
        for (const tick of figure.xTicks) {
          if (!isFiniteNumber(tick)) problems.push(`${at} 的 xTicks 里有非数字`);
        }
      }
    }

    validateReadouts(point.readouts, at, scopeKeys, problems);
    checkConclusion(
      point.conclusion,
      (point.readouts ?? []).map((one) => one.label),
      at,
      problems,
    );

    const alternates = Array.isArray(point.alternates) ? point.alternates : [];
    if (point.alternates !== undefined && !Array.isArray(point.alternates)) {
      problems.push(`${at} 的 alternates 要是数组`);
    }
    if (alternates.length > 4) problems.push(`${at} 的 alternates 最多 4 种讲法`);
    alternates.forEach((alt, index) => {
      const aAt = `${at} 的第二种讲法[${index}]`;
      if (!alt || typeof alt !== "object") {
        problems.push(`${aAt} 不是对象`);
        return;
      }
      if (!nonEmpty(alt.title)) problems.push(`${aAt} 缺少 title`);
      if (!nonEmpty(alt.conclusion)) problems.push(`${aAt} 缺少 conclusion`);
      if (!Array.isArray(alt.readouts) || alt.readouts.length === 0) {
        problems.push(`${aAt} 没有 readouts：第二种讲法至少要有一条读数`);
        return;
      }
      validateReadouts(alt.readouts, aAt, scopeKeys, problems);
      checkConclusion(
        alt.conclusion,
        alt.readouts.map((one) => one.label),
        aAt,
        problems,
      );
    });

    if (point.fail) {
      const failAt = `${at} 的反例`;
      if (!nonEmpty(point.fail.when)) problems.push(`${failAt} 缺少 when`);
      else {
        const error = checkExpr(point.fail.when, scopeKeys);
        if (error) problems.push(`${failAt} 的 when 算不了：${error}`);
      }
      if (!nonEmpty(point.fail.note)) problems.push(`${failAt} 缺少 note`);
      const failParams = point.fail.params ?? {};
      for (const [key, value] of Object.entries(failParams)) {
        const param = params.find((p) => p.key === key);
        if (!param) {
          problems.push(`${failAt} 想改的参数「${key}」不在 params 里`);
          continue;
        }
        if (!onGrid(param, value)) {
          problems.push(`${failAt} 把「${key}」拨到 ${value}，不在滑块档位上`);
        }
      }
    } else {
      problems.push(`${at} 没有 fail：没有反例就证明不了这屏「拖得坏」`);
    }
  }

  return problems;
}

export function validateManifest(manifest: PackManifest): string[] {
  const problems: string[] = [];
  if (!manifest || typeof manifest !== "object") return ["清单不是一个对象"];
  if (manifest.schema !== PACK_SCHEMA_VERSION) {
    problems.push(`清单 schema 必须是 ${PACK_SCHEMA_VERSION}`);
  }
  if (!Array.isArray(manifest.packs) || manifest.packs.length === 0) {
    problems.push("清单里的 packs 是空的");
    return problems;
  }
  const ids = new Set<string>();
  for (const entry of manifest.packs) {
    if (!ID_RE.test(entry?.id ?? "")) problems.push(`清单条目 id「${entry?.id}」不合法`);
    if (ids.has(entry.id)) problems.push(`清单条目 id「${entry.id}」重复`);
    ids.add(entry.id);
    if (!nonEmpty(entry.title)) problems.push(`清单条目「${entry.id}」缺少 title`);
    if (!nonEmpty(entry.course)) problems.push(`清单条目「${entry.id}」缺少 course`);
    if (!nonEmpty(entry.path) || entry.path.startsWith("/") || entry.path.includes("..")) {
      problems.push(`清单条目「${entry.id}」的 path 必须是相对路径`);
    }
    if (!Number.isInteger(entry.points) || entry.points <= 0) {
      problems.push(`清单条目「${entry.id}」的 points 必须是正整数（这门课有几个知识点）`);
    }
  }
  return problems;
}

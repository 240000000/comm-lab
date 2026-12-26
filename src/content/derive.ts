/**
 * 从教材正文里认出的等式派生「带真实公式」的可交互草稿点。
 *
 * 只做能解释的映射：变量 → 滑块、等式 → 曲线与读数、扫描区间 → 反例判据。
 * 认不出的（含 x、变量太多、不是白名单语法）一律给原因，不伪造公式；
 * 过不过五项体检由调用方用同一份 checkPoint 判，本模块不自己放行。
 *
 * 派生出来的每一屏都带「派生草稿」标记：公式是真的，扫描区间与量纲是待人工确认的。
 */
import { checkExpr, EXPR_IDENTIFIERS } from "./expr.ts";
import { extractEquations } from "./formulas.ts";
import type { EquationDraft } from "./formulas.ts";
import type { PackParam, PackPoint } from "./schema.ts";

export const DERIVE_MARK = "派生草稿";
/** 扫描区间只是「能拖」的档位，不是物理常数，label 与结论里都明写出来。 */
export const SCAN_MIN = 1;
export const SCAN_MAX = 8;
export const SCAN_STEP = 1;
export const SCAN_DEFAULT = 2;
/** 反例：默认 2 不红，上界 8 红；读数 answer 跟随 failed 标红。 */
export const FAIL_THRESHOLD = 6;
export const FAIL_AT = 8;
/** 变量再多说明这条公式该拆，不硬凑成一屏。 */
export const MAX_VARS = 3;

const IDENT = /[A-Za-z_][A-Za-z0-9_]*/g;

/** 等式右侧的自由变量：按出现顺序去重，排除白名单函数与常量。 */
export function variablesOf(expr: string): string[] {
  const found: string[] = [];
  for (const match of expr.matchAll(IDENT)) {
    const id = match[0];
    if (EXPR_IDENTIFIERS.has(id)) continue;
    if (!found.includes(id)) found.push(id);
  }
  return found;
}

/** 只替换完整的标识符 token，不误伤 `sin` 里的 `in`、也不动函数名。 */
export function replaceIdentifier(expr: string, from: string, to: string): string {
  return expr.replace(/[A-Za-z_][A-Za-z0-9_]*/g, (id) => (id === from ? to : id));
}

/** 按标题把正文切段，每段单独抽整行等式，顺手把章名带进 origin。 */
export interface EquationSection {
  chapter: string;
  equations: EquationDraft[];
}

export function equationSections(text: string): EquationSection[] {
  const sections: EquationSection[] = [];
  let chapter = "";
  let buffer: string[] = [];
  const flush = (): void => {
    const equations = extractEquations(buffer.join("\n"));
    buffer = [];
    if (equations.length === 0) return;
    const last = sections[sections.length - 1];
    if (last && last.chapter === chapter) last.equations.push(...equations);
    else sections.push({ chapter, equations });
  };
  for (const line of text.split(/\r?\n/)) {
    const markdown = /^\s{0,3}#{1,6}\s+(.+?)\s*$/.exec(line);
    const numbered = /^\s*(第\s*[0-9一二三四五六七八九十百]+\s*[章节篇部][^\n]*?)\s*$/.exec(line);
    const title = markdown?.[1] ?? numbered?.[1];
    if (title) {
      flush();
      chapter = title;
      continue;
    }
    buffer.push(line);
  }
  flush();
  return sections;
}

export interface DeriveOptions {
  id: string;
  no: number;
  book?: string;
  chapter?: string;
}

export interface DerivedPoint {
  equation: EquationDraft;
  /** null 表示不派生，reason 说清为什么。 */
  point: PackPoint | null;
  reason?: string;
}

/** 一条等式 → 一屏草稿；公式来自等式本身，其余字段明写「待人工确认」。 */
export function derivePoint(equation: EquationDraft, options: DeriveOptions): DerivedPoint {
  const vars = variablesOf(equation.expr);
  if (vars.length === 0) {
    return { equation, point: null, reason: "等式右侧没有可调参数" };
  }
  if (vars.includes("x")) {
    return { equation, point: null, reason: "变量 x 与横轴重名，需人工改符号" };
  }
  if (vars.length > MAX_VARS) {
    return { equation, point: null, reason: `变量 ${vars.length} 个超过 ${MAX_VARS} 个，需人工拆` };
  }
  const exprError = checkExpr(equation.expr, new Set(vars));
  if (exprError) {
    return { equation, point: null, reason: `不是白名单表达式：${exprError}` };
  }

  const first = vars[0];
  const name = equation.name;
  const curveExpr = replaceIdentifier(equation.expr, first, "x");
  const atStart = replaceIdentifier(equation.expr, first, String(SCAN_MIN));
  const params: PackParam[] = vars.map((key) => ({
    key,
    label: `${key}（扫描区间）`,
    min: SCAN_MIN,
    max: SCAN_MAX,
    step: SCAN_STEP,
    default: SCAN_DEFAULT,
  }));

  const point: PackPoint = {
    id: options.id,
    no: options.no,
    title: `${name} = ${equation.expr}`.slice(0, 80),
    question: `按 ${name} = ${equation.expr}，把 ${first} 拨到不同档位，${name} 会怎么变？`,
    origin: options.book || options.chapter ? { book: options.book, chapter: options.chapter } : undefined,
    params,
    figure: {
      xLabel: `${first} 的扫描值 x`,
      yLabel: name,
      from: String(SCAN_MIN),
      to: String(SCAN_MAX),
      count: 141,
      curves: [{ label: `${name}(x)`, expr: curveExpr }],
      markerX: first,
      markerLabel: `当前 ${first}`,
    },
    readouts: [
      { label: name, expr: equation.expr, digits: 2, answer: true, hint: "按教材等式现算" },
      { label: `${name}（起点）`, expr: atStart, digits: 2 },
    ],
    conclusion: `按 ${name} = ${equation.expr} 现算，当前是 {{${name}}}；拖动滑块看关系怎么变。（${DERIVE_MARK}，扫描区间与量纲待人工确认）`,
    handsOn: [`把 ${first} 从 ${SCAN_MIN} 拨到 ${SCAN_MAX}，看曲线和「${name}」怎么变`],
    theory: {
      definition: `由教材正文抽出的等式「${equation.raw}」，${DERIVE_MARK}；定义与量纲待人工确认`,
      formula: `${name} = ${equation.expr}`,
    },
    fail: {
      params: { [first]: FAIL_AT },
      when: `${first} > ${FAIL_THRESHOLD}`,
      note: `把 ${first} 拨到扫描上界读数标红；判据是${DERIVE_MARK}的默认档位，需人工换成真实失效条件`,
    },
  };
  return { equation, point };
}

export interface DeriveBatchOptions {
  packId: string;
  book?: string;
  startNo?: number;
  /** 目标包里已有的点 id，用于避开撞名。 */
  existingIds?: ReadonlySet<string>;
}

/** 整篇正文 → 按章归好的派生结果；id 与 no 只分给派生成功的点。 */
export function deriveDraftPoints(text: string, options: DeriveBatchOptions): DerivedPoint[] {
  const used = new Set(options.existingIds ?? []);
  const out: DerivedPoint[] = [];
  let no = options.startNo ?? 1;
  let seq = 1;
  for (const section of equationSections(text)) {
    for (const equation of section.equations) {
      const derived = derivePoint(equation, { id: "", no: 0, book: options.book, chapter: section.chapter || undefined });
      if (!derived.point) {
        out.push(derived);
        continue;
      }
      let id = `${options.packId}-eq-${seq}`;
      while (used.has(id)) {
        seq += 1;
        id = `${options.packId}-eq-${seq}`;
      }
      seq += 1;
      used.add(id);
      derived.point.id = id;
      derived.point.no = no;
      no += 1;
      out.push(derived);
    }
  }
  return out;
}

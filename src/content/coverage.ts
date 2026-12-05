/**
 * 覆盖报告：一个包用了哪些画法、哪些题型、哪些「可交互」元素。
 *
 * 为什么要有它：包里「有没有某种图」是随手写的，跨包一比就露馅——七个包
 * 可能全都只画曲线，从没用过矩阵图。这个模块只读 CoursePack，不碰 FS，
 * 给 CLI（scripts/content-coverage.ts）与将来的页面共用。
 */
import type { CoursePack, PackPoint } from "./schema.ts";

export type CoverageFeature =
  | "curves" | "curves2" | "scatter" | "traces" | "sequences" | "matrix"
  | "bars"  | "logX" | "logY" | "markerX" | "labels" ;

export const FEATURE_LABELS: Record<CoverageFeature, string> = {
  curves: "曲线",
  curves2: "第二纵轴",
  scatter: "散点",
  traces: "轨迹",
  sequences: "序列",
  matrix: "矩阵表",
  bars: "柱状",
  logX: "对数横轴",
  logY: "对数纵轴",
  markerX: "标竖线",
  labels: "点标注",
};

export type PackCoverage = {
  id: string;
  course: string;
  points: number;
  /** 第二种讲法（alternates）一共有几条。 */
  alternates: number;
  /** 每种画法用在了几个点上。 */
  features: Record<CoverageFeature, number>;
  /** 写了几条读数 / 其中会标红的 / 点名的答案。 */
  readouts: number;
  warnReadouts: number;
  answerReadouts: number;
  /** 参数总数、平均每点参数个数、带反例的点数。 */
  params: number;
  pointsWithWarn: number;
  /** 做题版字段与步骤的覆盖。 */
  /** 缺口：这一包完全没有的常见画法。 */
  gaps: CoverageFeature[];
};

/** 常见画法；缺哪几样就是「覆盖得窄」。 */
const COMMON: CoverageFeature[] = [
  "curves", "sequences", "matrix", "scatter", "traces",
  "bars", "logX", "markerX", "labels",
];

function featuresOf(point: PackPoint): CoverageFeature[] {
  const figure = point.figure;
  const got: CoverageFeature[] = [];
  if (Array.isArray(figure.curves) && figure.curves.length > 0) got.push("curves");
  if (Array.isArray(figure.curves2) && figure.curves2.length > 0) got.push("curves2");
  if (Array.isArray(figure.scatter) && figure.scatter.length > 0) got.push("scatter");
  if (Array.isArray(figure.traces) && figure.traces.length > 0) got.push("traces");
  if (Array.isArray(figure.sequences) && figure.sequences.length > 0) got.push("sequences");
  if (figure.matrix) got.push("matrix");
  if (figure.bars) got.push("bars");
  if (figure.logX) got.push("logX");
  if (figure.logY) got.push("logY");
  if (typeof figure.markerX === "string") got.push("markerX");
  if (Array.isArray(figure.labels) && figure.labels.length > 0) got.push("labels");
  return got;
}

export function coverageOf(pack: CoursePack): PackCoverage {
  const features = Object.fromEntries(
    (Object.keys(FEATURE_LABELS) as CoverageFeature[]).map((key) => [key, 0]),
  ) as Record<CoverageFeature, number>;

  let readouts = 0;
  let warnReadouts = 0;
  let answerReadouts = 0;
  let params = 0;
  let pointsWithWarn = 0;

  for (const point of pack.points) {
    for (const feature of featuresOf(point)) {
      features[feature] += 1;
    }
    params += point.params.length;
    if (point.fail && Object.keys(point.fail.params ?? {}).length > 0) {
      pointsWithWarn += 1;
    }
    for (const readout of point.readouts) {
      readouts += 1;
      if (readout.warnWhen) warnReadouts += 1;
      if (readout.answer) answerReadouts += 1;
    }
  }

  const gaps = COMMON.filter((feature) => features[feature] === 0);

  return {
    id: pack.id,
    course: pack.course ?? "",
    points: pack.points.length,
    alternates: pack.points.reduce((n, point) => n + (point.alternates?.length ?? 0), 0),
    features,
    readouts,
    warnReadouts,
    answerReadouts,
    params,
    pointsWithWarn,
    gaps,
  };
}

export function coverageOfAll(packs: CoursePack[]): PackCoverage[] {
  return packs.map(coverageOf);
}

/** 生成一张 markdown 表；数字将来会变，所以只给 CLI 打印，不落成会被体检的文档。 */
export function coverageTable(rows: PackCoverage[]): string {
  const head = ["包", "点", "另讲", ...Object.values(FEATURE_LABELS), "读数", "红字", "答案", "反例点"];
  const lines = [
    `| ${head.join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
  ];
  for (const row of rows) {
    const cells = [
      row.id,
      String(row.points),
      String(row.alternates),
      ...(Object.keys(FEATURE_LABELS) as CoverageFeature[]).map((key) => String(row.features[key])),
      String(row.readouts),
      String(row.warnReadouts),
      String(row.answerReadouts),
      String(row.pointsWithWarn),
    ];
    lines.push(`| ${cells.join(" | ")} |`);
  }
  return lines.join("\n");
}

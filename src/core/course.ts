/**
 * 课程视图的计算核。
 *
 * 13 章共用一份目录：每章一条配置（问题、参数、默认值、反例预设），
 * 已实现的四章再挂一个纯函数 compute(params) → 一屏要画的曲线、三个读数、一句结论。
 * 页面只负责把返回值摆出来，不自己算任何数字。
 *
 * 三章都只用仓库已有的 dft / idft，不引第三方库：
 * - 第 2 章：脉冲的自相关与功率谱互为傅氏对；
 * - 第 5 章：AM / DSB / SSB / FM 的波形、带宽、解调失真与输出信噪比；
 * - 第 6 章：升余弦成形的眼图、峰值 ISI 与采样相位偏差；
 * - 第 10 章：抽样混叠、量化信噪比与 PCM 码率。
 */

import { dft, idft, type Complex } from "./dft.ts";
import { qFunction } from "./ber.ts";
import { createRng } from "./rng.ts";

export type CourseParam = {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  /** 离散档位的文字；有它时滑块按整数档走，读数里显示文字而不是数字。 */
  options?: string[];
  /** 上限随别的参数走时用它算（第 12 章的 τ 跟着级数、抽头变）；不写就用 max。 */
  maxFor?: (params: Record<string, number>) => number;
};

export type CourseSeries = {
  name: string;
  color: string;
  dashed?: boolean;
  quiet?: boolean;
  /** 加粗：第 9 章当前选中的那条波形。 */
  bold?: boolean;
  /** 只画散点、不连线；第 7 章的蒙特卡洛实测点用它。 */
  marker?: boolean;
  /** 颜色之外的第二种编码：circle / square / triangle / diamond。 */
  symbol?: "circle" | "square" | "triangle" | "diamond";
  /** 画成台阶：码片、序列这类离散波形用它，不要斜线连过去。 */
  stepped?: boolean;
  points: Array<[number, number]>;
};

/** 读数解释：老内容包写一句话；新内容包可以给「公式 + 适用条件」两段。 */
export type ReadoutHint = string | { formula: string; when?: string };

/** 把两种形态的读数解释都收成能直接放进 JSX 的一句话。 */
export function hintText(hint: ReadoutHint | undefined): string | undefined {
  if (hint === undefined) return undefined;
  if (typeof hint === "string") return hint.trim() || undefined;
  const formula = hint.formula?.trim();
  const when = hint.when?.trim();
  if (formula && when) return `公式：${formula}；适用：${when}`;
  if (formula) return `公式：${formula}`;
  return when || undefined;
}

export type CourseReadout = {
  label: string;
  value: string;
  /** 一句解释：这条数是怎么算的。知识点那些只报一个数的读数可以省略。 */
  hint?: ReadoutHint;
  /** 反例触发时标红。 */
  warn?: boolean;
  /** 这条读数就是题目要的答案（做题版），渲染时高亮。 */
  answer?: boolean;
};

/** 表格图：按格子画出矩阵（交织矩阵、码表、状态表）。单元格值由表达式逐格算。 */
export type CourseMatrix = {
  xLabels: string[];
  yLabels: string[];
  /** 行优先，长度 = xLabels.length * yLabels.length。 */
  cells: number[];
  xLabel?: string;
  yLabel?: string;
  digits?: number;
  /** 粗分隔线：在第 k 列/行之前画（k 从 1 起） */
  blocks?: { rows?: number[]; cols?: number[] };
};

export type CourseView = {
  series: CourseSeries[];
  xLabel: string;
  yLabel: string;
  /** 第二纵轴的曲线与标题：只在内容包写了 curves2 时出现。 */
  series2?: CourseSeries[];
  /** 点旁标注：{x,y,text}，已按 bits 格式化好。 */
  labels?: { x: number; y: number; text: string }[];
  yLabel2?: string;
  readouts: CourseReadout[];
  conclusion: string;
  /** 这一屏的「动手试试」提示：怎么拖、看哪条读数。 */
  handsOn?: string[];
  /** 作者取舍：为什么这样画、换一种画法会丢掉什么。 */
  tradeoffs?: string[];
  /** 理论要点：定义、公式与量级；内容包写了 theory 才有。 */
  theory?: { definition: string; formula?: string; magnitude?: string };
  /** 硬件落点：关键约束与量级；内容包写了 hardware 才有。 */
  hardware?: { constraint: string; figures?: string[] };
  failed: boolean;
  /** 做题版把这一屏当一道题在问什么（「给定…求…」）。 */
  problem?: string;
  /** 可抄的算式，2–3 行：符号式 → 代入 → 结果。 */
  steps?: string[];
  /** 纵轴取对数（第 7 章的误码率曲线）。 */
  logY?: boolean;
  logX?: boolean;
  /** 画成从 0 基线拉出来的柱（第 12 章的自相关）。 */
  bars?: boolean;
  /** 画成堆叠柱（第 11 章：每档按结局分段）。 */
  stack?: boolean;
  /** 参考线：虚线横线加一行标注（第 12 章的 −1/N）。 */
  guides?: Array<{ y: number; label: string }>;
  /** 标注贴哪边。默认左对齐；「一条线压着一族柱」的图放右上角更不挡数据。 */
  guideLabelAlign?: "left" | "right";
  /** 竖参考线：标出「当前取的是第几根柱」（第 12 章的 τ）。只做渲染，不碰任何 compute。 */
  markerX?: number;
  markerLabel?: string;
  /** 章节自己指定坐标范围（第 10 章固定 ±0.05、第 12 章固定 [0,127]）；不传就走自动缩放。 */
  xRange?: [number, number];
  yRange?: [number, number];
  /** 高亮某一根柱（第 11 章当前 errors 那一档）；不传就按原样全画。 */
  highlightX?: number;
  /** 章节自己指定刻度（第 1 章）；不传就走通用图的自动算法，其余 12 章零影响。 */
  xTicks?: number[];
  yTicks?: number[];
  /** 表格图；给了就画表格，不画曲线。 */
  matrix?: CourseMatrix;
};

export type CourseChapter = {
  no: number;
  title: string;
  implemented: boolean;
  /** 未实现的原因，一句话。 */
  reason: string;
  /** 有深度实验台的章，给一个或多个入口。 */
  labs?: Array<{ label: string; href: string }>;
  question: string;
  params: CourseParam[];
  defaults: Record<string, number>;
  failPreset: Record<string, number>;
  compute?: (params: Record<string, number>) => CourseView;
};

/** 数字统一按有效位打印，避免同一页出现 0.2864500001 这种尾巴。 */
function fixed(value: number, digits = 3): string {
  return value.toFixed(digits);
}

function exponent(value: number): string {
  return value.toExponential(2);
}

function rms(values: number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const v of values) sum += v * v;
  return Math.sqrt(sum / values.length);
}

/** 周期为 1 的矩形 / 三角脉冲，宽度 tau（毫秒），总窗长 T（毫秒）。 */
function pulseSamples(tauMs: number, shape: number): number[] {
  const n = 256;
  const T = 8;
  const dt = T / n;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    if (t >= tauMs) {
      out.push(0);
    } else if (shape === 0) {
      out.push(1);
    } else {
      out.push(1 - Math.abs((2 * t) / tauMs - 1));
    }
  }
  return out;
}

/**
 * 周期脉冲串：周期 Tp（毫秒）必须整除窗长 T = 8，循环自相关才不会在窗的
 * 边界上接错位。每个周期里只放一个完整脉冲（2τ ≤ Tp），所以峰的位置就是
 * Tp 的整数倍，峰高是平均功率 E/Tp。
 */
function periodicSamples(
  tauMs: number,
  shape: number,
  periodMs: number,
): number[] {
  const n = 256;
  const T = 8;
  const dt = T / n;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const local = (i * dt) % periodMs;
    if (local >= tauMs) {
      out.push(0);
    } else if (shape === 0) {
      out.push(1);
    } else {
      out.push(1 - Math.abs((2 * local) / tauMs - 1));
    }
  }
  return out;
}

function spectrumSquared(samples: number[]): number[] {
  const x: Complex[] = samples.map((v) => ({ re: v, im: 0 }));
  return dft(x).map((c) => c.re * c.re + c.im * c.im);
}

/** 错用幅度谱：拿 |X| 当功率谱。少了一次平方，反变换回来的已经不是自相关。 */
function spectrumMagnitude(samples: number[]): number[] {
  const x: Complex[] = samples.map((v) => ({ re: v, im: 0 }));
  return dft(x).map((c) => Math.hypot(c.re, c.im));
}

/** 实数谱的反变换：补零虚部，取实部。 */
function idftReal(spectrum: number[]): number[] {
  return idft(spectrum.map((v) => ({ re: v, im: 0 }))).map((c) => c.re);
}

function computeSignal(params: Record<string, number>): CourseView {
  const tau = params.tau ?? 1.5;
  const shape = params.shape ?? 0;
  const kind = params.kind ?? 0;
  const n = 256;
  const T = 8;
  const dt = T / n;
  // 功率档换真周期信号：单脉冲只是能量信号，拿同一个 pulseSamples 再除个窗长
  // 在物理上不成立，两档的图才会长得一模一样。Tp 只从能整除窗长的档里挑，
  // 取第一个装得下一个完整脉冲的（2τ ≤ Tp）。
  const periodCandidates = [1, 2, 4, 8];
  const period =
    kind === 1 ? (periodCandidates.find((p) => p >= 2 * tau) ?? 8) : 0;
  const singlePulse = pulseSamples(tau, shape);
  const samples =
    kind === 1 ? periodicSamples(tau, shape, period) : singlePulse;
  // 反例档把幅度谱当功率谱：少一次平方，反变换出来的曲线形状就不对了。
  const used = idftReal(
    kind === 2 ? spectrumMagnitude(samples) : spectrumSquared(samples),
  );
  // 参照那条线永远走正规的 |X|²，两档才比得出「同一个归一化下还差多少」。
  const reference = kind === 2 ? idftReal(spectrumSquared(samples)) : used;
  // 单脉冲的能量 ∫x²dt；功率档的峰高是平均功率 P = E/Tp，不是这个数。
  const energyPeak = singlePulse.reduce((sum, v) => sum + v * v * dt, 0);

  // 对偶：能量信号的功率谱是 |X|²，功率信号要再除以周期 T。
  // 两条线共用同一个除数，图上比的就只剩「谱有没有用错」。
  const expectedDivisor = kind === 0 ? 1 : T;
  let worst = 0;
  let peakAbs = 0;
  for (let m = 0; m < n; m += 1) {
    const measured = (used[m] * dt) / expectedDivisor;
    const fromPsd = (reference[m] * dt) / expectedDivisor;
    worst = Math.max(worst, Math.abs(measured - fromPsd));
    peakAbs = Math.max(peakAbs, Math.abs(fromPsd));
  }
  const deviation = worst / (peakAbs || 1);

  // 相邻峰间隔直接从曲线上量：找第一个超过 1/4 峰高的局部极大，滞后乘 dt。
  let spacingLags = 0;
  for (let m = 1; m < n; m += 1) {
    const value = Math.abs(used[m]);
    if (
      value >= 0.25 * peakAbs &&
      value >= Math.abs(used[m - 1]) &&
      value >= Math.abs(used[(m + 1) % n])
    ) {
      spacingLags = m;
      break;
    }
  }
  const measuredPeriod = spacingLags > 0 ? spacingLags * dt : period;

  // 相关峰宽度按半高全宽报：先找最后一个高于半高的整数滞后，再在它和下一个
  // 采样点之间连直线求半高穿越点，穿越滞后乘 2 就是全宽。只数整数滞后的话，
  // τ 与采样间隔同量级时会被 dt 量化吃掉一截，那不是物理下限。
  const halfLevel = Math.max(...used.map(Math.abs)) / 2;
  let aboveLags = 0;
  let belowLags = 1;
  for (let m = 1; m < n / 2; m += 1) {
    if (Math.abs(used[m]) > halfLevel) {
      aboveLags = m;
      belowLags = m + 1;
    } else {
      belowLags = m;
      break;
    }
  }
  const aboveLevel = Math.abs(used[aboveLags]);
  const belowLevel = Math.abs(used[belowLags % n]);
  const levelSpan = aboveLevel - belowLevel;
  const crossFrac = levelSpan > 0 ? (aboveLevel - halfLevel) / levelSpan : 0;
  const measuredWidth = (aboveLags + crossFrac) * dt * 2;
  const theoryWidth = tau;

  const pointsOf = (source: number[]): [number, number][] =>
    Array.from({ length: n }, (_, m): [number, number] => [
      (m - n / 2) * dt,
      (source[(m + n / 2) % n] * dt) / expectedDivisor,
    ]);
  const series: CourseSeries[] = [
    {
      name: kind === 2 ? "幅度谱 |X| 反变换" : "实测自相关 R(τ)",
      color: "#3ce3c6",
      points: pointsOf(used),
    },
    {
      name: "由功率谱反变换",
      color: "#8f7fd4",
      dashed: true,
      points: pointsOf(reference),
    },
  ];

  const failed = deviation > 1e-3;
  const peakLevel = used[0] * dt;
  // 图上刻度与能量口径差一个窗长，两行读数各报各的，不许混成一个数。
  const peakReadouts: CourseReadout[] =
    kind === 0
      ? [
          {
            label: "自相关峰值 R(0)",
            value: fixed(peakLevel, 4),
            hint: `理论 E = ${fixed(energyPeak, 4)}`,
            warn: failed,
          },
        ]
      : kind === 1
        ? [
            {
              label: "平均功率 P",
              value: fixed(peakLevel / T, 4),
              hint: `P = E / Tp：单脉冲能量 E = ${fixed(energyPeak, 4)}、Tp = ${fixed(period, 2)} ms（峰高的实际读数就是这个 P）。`,
              warn: failed,
            },
            {
              label: "相邻峰间隔",
              value: `${fixed(measuredPeriod, 2)} ms`,
              hint: "从曲线上量出来的：自相关按 Tp 重复，τ 再大也不会衰到零。",
              warn: false,
            },
          ]
        : [
            {
              label: "图上 曲线峰值/T",
              value: fixed(peakLevel / T, 4),
              hint: `这条曲线是 |X| 的反变换，不是自相关；图上实线用的就是这个刻度，峰再除以窗长 T = ${fixed(T, 2)} ms。`,
              warn: failed,
            },
            {
              label: "原始 曲线峰值",
              value: fixed(peakLevel, 4),
              hint: `谱用错了，这个峰已经不等于能量 E = ${fixed(energyPeak, 4)}。`,
              warn: failed,
            },
          ];

  const readouts: CourseReadout[] = [
    ...peakReadouts,
    {
      label: "对偶偏差",
      value: deviation < 1e-12 ? "0（机器精度）" : exponent(deviation),
      hint: "自相关与功率谱反变换的最大相对差，阈值 1e-3",
      warn: failed,
    },
    {
      label: "相关峰宽度",
      value: `${fixed(measuredWidth, 2)} ms`,
      hint: `理论 ≈ 脉宽 ${fixed(theoryWidth, 2)} ms`,
      warn: false,
    },
  ];

  const nearZero = deviation < 1e-12 ? "0" : exponent(deviation);
  const conclusion =
    kind === 2
      ? `把幅度谱 |X| 当成功率谱，少了一次平方：反变换出来的不是自相关，整条曲线形状都变了，对偶偏差 ${exponent(deviation)}——两条线再也对不上，判据 1e-3 过不了。功率谱必须是 |X|²，不是 |X|。`
      : kind === 1
        ? `能量信号的自相关只在脉冲宽度内非零，τ 再大就归零，峰的读数直接是能量 E。功率信号换成了周期 Tp = ${fixed(period, 2)} ms 的脉冲串，自相关跟着按周期重复、τ 再大也不会衰到零——它读的是平均功率 P = E/Tp = ${fixed(peakLevel / T, 4)}，不是能量。两条线照样贴在一起，偏差 ${nearZero}。`
        : `两条线贴在一起：能量信号的功率谱就是 |X|²，反变换正好回到自相关，偏差 ${nearZero}，远小于 1e-3。虚线与实线的尺度完全一样、又被画在上面，所以屏幕上只剩一条——不是漏画。`;

  return {
    series,
    xLabel: "时延 τ / ms",
    yLabel: "R(τ)",
    readouts,
    conclusion,
    failed,
  };
}

/** 第 5 章的消息：1 kHz 与 1.5 kHz 两条谱线，SSB 的带宽才不会退化成一个点。 */
function messageAt(t: number): number {
  return (
    0.7 * Math.cos(2 * Math.PI * t) + 0.5 * Math.cos(2 * Math.PI * 1.5 * t)
  );
}

function hilbertAt(t: number): number {
  return (
    0.7 * Math.sin(2 * Math.PI * t) + 0.5 * Math.sin(2 * Math.PI * 1.5 * t)
  );
}

/** 理想低通：DFT 后把截止频率以外的谱线清零，再反变换。 */
function idealLowpass(values: number[], cutoff: number, fs: number): number[] {
  const n = values.length;
  const df = fs / n;
  const spectrum = dft(values.map((v) => ({ re: v, im: 0 })));
  const filtered = spectrum.map((c, k) => {
    const f = Math.abs(k <= n / 2 ? k * df : (k - n) * df);
    return f <= cutoff ? c : { re: 0, im: 0 };
  });
  return idft(filtered).map((c) => c.re);
}

// 绘图用噪声的种子：固定常量 + 四元参数组合，保证同参数同图、换参数必换图。
const MIX_SEED = 20261113;

// 结论句与 hint 按图上噪声的相对幅度（σ 相对消息峰值 1.0）分档：0.15 以下还干净，0.5 以上基本被盖住。
const NOISE_QUIET = 0.15;
const NOISE_BURIED = 0.5;

function computeModulation(params: Record<string, number>): CourseView {
  const mode = params.mode ?? 0;
  const m = params.m ?? 0.6;
  const beta = params.beta ?? 2;
  const snrIn = params.snrIn ?? 25;
  const fm = 1.5;
  // 教材里的调频指数 β 就是 D = Δf/fm。要让滑块上拖的 β 真的等于 D，消息得先
  // 归一化到「导数峰值 = 1」，再让相位乘上 β·fm：这样瞬时频偏恰好是 β·fm，
  // D = Δf/fm 才等于 β，Carson 上限 2(β+1)fm 才对得上。
  // 归一化前这条消息的导数峰值是 1.2（单位 kHz，已除过 2π）。
  const fmMsgPeak = 1.2;
  const fmMsg = (t: number) =>
    (0.7 * Math.sin(2 * Math.PI * t) +
      (0.5 * Math.sin(2 * Math.PI * 1.5 * t)) / 1.5) /
    fmMsgPeak;
  const fc = 8;
  const fs = 64;
  const total = 4;
  const n = fs * total;
  const dt = total / n;

  const msg: number[] = [];
  const msgHat: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    msg.push(messageAt(t));
    msgHat.push(hilbertAt(t));
  }

  const sent: number[] = [];
  const phase: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    if (mode === 0) {
      sent.push((1 + m * msg[i]) * Math.cos(2 * Math.PI * fc * t));
    } else if (mode === 1) {
      sent.push(m * msg[i] * Math.cos(2 * Math.PI * fc * t));
    } else if (mode === 2) {
      // 上边带：消息乘载波，减掉正交分量，下边带被抵消。
      sent.push(
        m *
          (msg[i] * Math.cos(2 * Math.PI * fc * t) -
            msgHat[i] * Math.sin(2 * Math.PI * fc * t)),
      );
    } else {
      const phi = 2 * Math.PI * fc * t + beta * fm * fmMsg(t);
      phase.push(phi);
      sent.push(Math.cos(phi));
    }
  }

  let demod: number[] = [];
  if (mode === 0) {
    // 理想包络检波：低通之后剩下的就是 |1 + m·m(t)|，m > 1 时过零点翻折。
    demod = msg.map((v) => Math.abs(1 + m * v));
  } else if (mode === 1 || mode === 2) {
    // 相干解调：乘回载波，再低通滤掉 2fc 附近的分量。
    const mix = sent.map(
      (v, i) => 2 * v * Math.cos(2 * Math.PI * fc * (i * dt)),
    );
    demod = idealLowpass(mix, 2, fs);
  } else {
    // 理想鉴频器：相位求导，扣掉载频，剩下的是 β·fm·m归一(t)。
    // 中心差分：取 i-1 与 i+1 两点，导数正好落在第 i 点上，不引入半样本延迟。
    demod = phase.map((_, i) => {
      const prev = phase[Math.max(i - 1, 0)];
      const next = phase[Math.min(i + 1, phase.length - 1)];
      const steps = i === 0 || i === phase.length - 1 ? 1 : 2;
      return (next - prev) / (2 * Math.PI * dt * steps) - fc;
    });
    // 除以 β·fm 才能还原归一化后的消息；β 或 fm 很小时留一个下限防止数值炸开。
    demod = demod.map((v) => v / Math.max(beta * fm, 0.2));
  }

  // 对齐幅度后再比失真，免得只比缩放。前后各留 12% 不比较，避开滤波器起停的边界。
  const from = Math.floor(n * 0.12);
  const to = Math.ceil(n * 0.88);
  const span = (list: number[]) => list.slice(from, to);
  const demodCore = span(demod);
  const msgCore = span(msg);
  const demodMean = demodCore.reduce((a, b) => a + b, 0) / demodCore.length;
  const msgMean = msgCore.reduce((a, b) => a + b, 0) / msgCore.length;
  const a = demodCore.map((v) => v - demodMean);
  const b = msgCore.map((v) => v - msgMean);
  const dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
  const norm = a.reduce((sum, v) => sum + v * v, 0) || 1;
  const gain = dot / norm;
  const aligned = span(demod.map((v) => (v - demodMean) * (gain || 0)));
  const distortion = rms(aligned.map((v, i) => v - b[i])) / (rms(b) || 1);

  // 98% 能量带宽：正频率半边里，左右各切掉 1% 能量，剩下的宽度就是占用带宽。
  const spectrum = spectrumSquared(sent);
  const half = Math.floor(spectrum.length / 2);
  let halfEnergy = 0;
  for (let k = 0; k <= half; k++) halfEnergy += spectrum[k];
  let acc = 0;
  let low = 0;
  let high = half;
  for (let k = 0; k <= half; k++) {
    acc += spectrum[k];
    if (acc / halfEnergy >= 0.01) {
      low = k;
      break;
    }
  }
  acc = 0;
  for (let k = half; k >= 0; k--) {
    acc += spectrum[k];
    if (acc / halfEnergy >= 0.01) {
      high = k;
      break;
    }
  }
  const measuredBand = ((high - low) * fs) / n;

  // 消息两条谱线在 1 kHz 与 1.5 kHz：AM/DSB 要把两条都搬过去，占 3 kHz；
  // SSB 只搬一边，两条线之间只差 0.5 kHz；FM 给 Carson 上限。
  const theoryBand =
    mode === 3 ? 2 * (beta + 1) * fm : mode === 2 ? 0.5 : 2 * fm;
  const bandHint =
    mode === 3
      ? "Carson 上限 2(β+1)f_m"
      : mode === 2
        ? "消息两条线在 1 与 1.5 kHz，上边带只占 f_c+1 到 f_c+1.5，所以是 0.5 kHz；一般情况 SSB 带宽等于消息最高频"
        : "消息最高 1.5 kHz，双边带占 3 kHz";
  // 制度增益是输出信噪比与输入信噪比之比，两个功率之比，无量纲。
  // 单音 FM 的标准式 G = 3β²(β+1)：β=1 时为 6，即 +7.78 dB。
  // 解调器噪声按角频率积分的那个 2π 是单位换算，已经包含在该式的口径里，不能再除一次。
  const gainDb =
    mode === 0
      ? (2 * m * m) / (2 + m * m)
      : mode === 1
        ? 2
        : mode === 2
          ? 1
          : 3 * beta * beta * (beta + 1);
  let outSnr = snrIn + 10 * Math.log10(Math.max(gainDb, 1e-9));
  // 门限效应：β 越大，鉴频器要过的带宽越宽，门限来得越早。
  // 拐点取经验式 10 + 3·log2(1+β) dB，拐点之下按 2.5 dB/dB 掉——示意模型，不是解析结果。
  const fmKnee = 10 + 3 * Math.log2(1 + beta);
  let threshold = false;
  if (mode === 3 && snrIn < fmKnee) {
    outSnr -= (fmKnee - snrIn) * 2.5;
    threshold = true;
  }
  const envelopeFail = mode === 0 && m > 1;
  const failed = envelopeFail || threshold;

  // 只给绘图用的含噪解调波形：σ 由「输出信噪比」读数换回幅度比，读数本身仍走理想路径。
  const mixSigma = Math.pow(10, -outSnr / 20);
  const mixRng = createRng(
    MIX_SEED +
      mode * 1009 +
      Math.round(m * 100) * 31 +
      Math.round(beta * 10) * 17 +
      Math.round(snrIn) * 7,
  );
  const noisy = aligned.map((v) => v + mixSigma * mixRng.gauss());

  const series: CourseSeries[] = [
    {
      name: "消息 m(t)",
      color: "#6f8399",
      dashed: true,
      points: msg.map((v, i) => [i * dt, v] as [number, number]),
    },
    {
      name: "解调输出（含噪声）",
      color: "#3ce3c6",
      points: noisy.map((v, i) => [i * dt + from * dt, v] as [number, number]),
    },
  ];

  const bandRatio = measuredBand / theoryBand;

  return {
    series,
    xLabel: "时间 t / s",
    yLabel: "归一化幅度",
    readouts: [
      {
        label: "占用带宽",
        value: `${fixed(measuredBand, 2)} kHz`,
        hint: `理论 ${fixed(theoryBand, 2)} kHz（实测占理论的 ${fixed(bandRatio * 100, 0)}%）· ${bandHint}`,
        warn: Math.abs(measuredBand - theoryBand) > theoryBand * 0.3,
      },
      {
        label: "解调失真",
        value: `${fixed(distortion * 100, 1)}%`,
        hint: "解调输出与消息的归一化均方误差，阈值 5%",
        warn: distortion > 0.05,
      },
      {
        label: "输出信噪比",
        value: `${fixed(outSnr, 1)} dB`,
        hint:
          (mode === 3
            ? `输入 ${fixed(snrIn, 1)} dB · 制度增益 3β²(β+1) = ${fixed(10 * Math.log10(Math.max(gainDb, 1e-9)), 2)} dB（β=${fixed(beta, 1)}）· 门限拐点 ${fixed(fmKnee, 1)} dB 是示意模型，不是解析结果`
            : `输入 ${fixed(snrIn, 1)} dB · 增益 ${fixed(10 * Math.log10(Math.max(gainDb, 1e-9)), 1)} dB`) +
          ` · ${noiseHint(mixSigma)}`,
        warn: threshold,
      },
    ],
    conclusion: failed
      ? envelopeFail
        ? "调制度 m 超过 1，包络在过零点翻折，检波出来的波形已经不再是原来的消息——失真读数越过 5%，包络检波失效。"
        : `FM 输入信噪比跌破门限（β=${fixed(beta, 1)} 时拐点在 ${fixed(fmKnee, 1)} dB），输出信噪比断崖式下跌，增加带宽换来的增益在这一段不管用了。`
      : `${noiseSentence(mixSigma, outSnr, distortion)}带宽实测 ${fixed(measuredBand, 2)} kHz，${mode === 3 ? "是 Carson 上限" : "是理论值"} ${fixed(theoryBand, 2)} kHz 的 ${fixed(bandRatio * 100, 0)}%——${mode === 3 ? "98% 能量带宽天然比上限窄，β 越大越贴近上限。" : mode === 2 ? "本图消息只有 1 kHz 与 1.5 kHz 两条谱线，上边带从 f_c+1 到 f_c+1.5，所以只占 0.5 kHz；一般情况 SSB 带宽等于消息最高频。" : "两条谱线都被搬过去，双边带正好占满。"}`,
    failed,
  };
}

// 结论句与 hint 共用同一套分档，避免「图上被噪声盖住」还配一句「贴着消息」。
function noiseTierPhrase(sigma: number): string {
  if (sigma < NOISE_QUIET) return "图上基本干净";
  if (sigma < NOISE_BURIED) return "图上开始起毛";
  return "图上已被噪声盖住";
}

function noiseHint(sigma: number): string {
  return `图上这条线按这个信噪比标了噪声（σ = ${fixed(sigma, 3)}，${noiseTierPhrase(sigma)}）`;
}

function noiseSentence(
  sigma: number,
  outSnr: number,
  distortion: number,
): string {
  const snr = fixed(outSnr, 1);
  const level = fixed(sigma, 3);
  const pct = fixed(distortion * 100, 1);
  if (sigma < NOISE_QUIET) {
    return `解调输出贴着消息，失真与带宽读数都按理想路径算、不是从图上量的；图上这条线按输出信噪比 ${snr} dB 标了噪声（σ = ${level}），只有细看才见毛刺。`;
  }
  if (sigma < NOISE_BURIED) {
    return `解调输出开始起毛，还能看出消息形状；读数是按理想路径算的，不是从这张图上量的，图上这条线按输出信噪比 ${snr} dB 标了噪声（σ = ${level}）。`;
  }
  return `这条线已经被噪声盖住，图上看不出消息；但失真读数仍按理想路径算，是 ${pct}%，不是从这张图上量的，图上按输出信噪比 ${snr} dB 标了噪声（σ = ${level}）。`;
}

function aLawCompress(x: number, A = 87.6): number {
  const ax = Math.abs(x);
  const y =
    ax < 1 / A
      ? (A * ax) / (1 + Math.log(A))
      : (1 + Math.log(A * ax)) / (1 + Math.log(A));
  return Math.sign(x) * y;
}

function aLawExpand(y: number, A = 87.6): number {
  const ay = Math.abs(y);
  const x =
    ay < 1 / (1 + Math.log(A))
      ? (ay * (1 + Math.log(A))) / A
      : Math.exp(ay * (1 + Math.log(A)) - 1) / A;
  return Math.sign(y) * x;
}

function computeSource(params: Record<string, number>): CourseView {
  const ratio = params.fs ?? 4;
  const bits = params.bits ?? 8;
  const companding = params.compand ?? 0;
  const fh = 1;
  const duration = 4;
  const n = 1024;
  const dt = duration / n;

  const original: number[] = [];
  for (let i = 0; i < n; i++)
    original.push(Math.cos(2 * Math.PI * fh * i * dt));

  // 理想插值重建：抽样率低于 2f_H 时，重建出来的是折回的频率 f'，误差直接体现混叠。
  // 只比较中间段（0.5–3.5 s），两端没有样本可用，端点效应不该算进混叠。
  const fold = Math.abs(fh - Math.round(fh / ratio) * ratio);
  const errs: number[] = [];
  const refs: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    if (t < 0.5 || t > 3.5) continue;
    const rebuilt =
      ratio >= 2 * fh
        ? Math.cos(2 * Math.PI * fh * t)
        : Math.cos(2 * Math.PI * fold * t);
    errs.push(original[i] - rebuilt);
    refs.push(original[i]);
  }
  const aliasError = rms(errs) / (rms(refs) || 1);

  // 量化（可选 A 律压扩）：2^n 个格点，量程比信号峰值多留半个台阶。
  // 留这半个台阶是有原因的：正弦峰值恰好压在量程边界上会被削顶，
  // 那部分误差远大于 q/2，6.02n + 1.76 的前提（误差在 ±q/2 内均匀）就不成立了——
  // 四位时这一削顶就要吃掉 0.5 dB，正好等于旧判据里那笔对不上的账。
  const levels = 2 ** Math.round(bits);
  const guard = 1 / levels;
  const floorLevel = -1 - guard;
  const span = 2 + 2 * guard;
  const quantizeWith = (x: number, compand: number) => {
    // 压扩开时先把幅度压扁再均匀量化，收端展开：小信号拿到的台阶更细。
    const v = compand === 1 ? aLawCompress(x) : x;
    const q = Math.min(
      levels - 1,
      Math.max(0, Math.floor(((v - floorLevel) / span) * levels)),
    );
    const step = floorLevel + (q + 0.5) * (span / levels);
    return compand === 1 ? aLawExpand(step) : step;
  };
  const quantize = (x: number) => quantizeWith(x, companding);
  // 量化信噪比在更密的相位网格上统计，别让 1,024 个点的取样偏差混进来。
  const dense = 8192;
  const measureSnr = (compand: number) => {
    let signal = 0;
    let noise = 0;
    for (let i = 0; i < dense; i++) {
      const x = Math.cos((2 * Math.PI * i) / dense);
      const y = quantizeWith(x, compand);
      signal += x * x;
      noise += (y - x) * (y - x);
    }
    return 10 * Math.log10(signal / Math.max(noise, 1e-18));
  };
  const snrMeasured = measureSnr(companding);
  // 压扩档要一个参照：同样位数、同样信号，不开压扩的均匀量化实测值。
  const snrUniform = companding === 1 ? measureSnr(0) : snrMeasured;
  const snrTheory = 6.02 * bits + 1.76;
  // 判据用相对误差：差值除以理论值。6.02n + 1.76 是渐近式，
  // 位数越少（台阶越粗）偏得越多，绝对阈值会把四位数一律判红。
  const snrError = (snrMeasured - snrTheory) / snrTheory;
  const compandDelta = snrMeasured - snrUniform;
  const bitrate = ratio * fh * bits;

  const aliasing = ratio < 2;
  // 两套判据，各管各的：
  // 均匀档比 6.02n + 1.76（相对差 2% 以内）；压扩档拿它没意义——那个式子只对均匀量化成立——
  // 改判「压扩在满量程正弦上必须是净损失」：压扩把台阶按幅度重分配，小信号变细、大信号变粗，
  // 本例信号正好铺满量程，所以信噪比只会比同位数均匀量化低、不会高；高出来就是压扩没生效。
  const snrFail =
    companding === 1 ? compandDelta >= 0 : Math.abs(snrError) > 0.02;

  // 抽样 → 量化 → 零阶保持：主图画两条阶梯——原信号 s(t) 与量化重建波形。
  // 台阶高度由位数决定（3 位时 0.25，8 位时 0.0078），台阶宽度由抽样率决定，
  // 压扩把台阶按幅度重新分配；三个参数各自都动这条线。
  // 横轴只画前 8 个抽样间隔：位数一降，台阶立刻有半个屏幕高；8 位时看不见
  // 是物理事实（0.0078 在图上不到 2 px），位数对小信号的意义交给下面那条
  // SQNR 读数去说，不靠换一张图表达。
  // 三条读数仍由上面那条 8192 点密网格与解析式算出，不经过这里的阶梯。
  const sampleCount = Math.max(2, Math.round(ratio * fh * duration));
  const sampleStep = duration / sampleCount;
  const shown = Math.min(8, sampleCount);
  const spanEnd = shown * sampleStep;
  // 零阶保持的阶梯点：每个抽样间隔给「本样值 → 下一个样值」两段水平线。
  const stairPoints = (values: number[]): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (let k = 0; k < values.length; k += 1) {
      const t = k * sampleStep;
      const next = (k + 1) * sampleStep;
      out.push([t, values[k]]);
      out.push([next, values[k]]);
    }
    return out;
  };
  const exactValues: number[] = [];
  const rebuiltValues: number[] = [];
  for (let k = 0; k < shown; k += 1) {
    const t = k * sampleStep;
    const exact = Math.cos(2 * Math.PI * fh * t);
    exactValues.push(exact);
    rebuiltValues.push(quantize(exact));
  }

  const series: CourseSeries[] = [
    {
      name: "原信号 s(t)",
      color: "#8fb3d1",
      points: stairPoints(exactValues),
    },
    {
      name: `抽样重建（${Math.round(bits)} bit，零阶保持）`,
      color: "#3ce3c6",
      points: stairPoints(rebuiltValues),
    },
  ];

  return {
    series,
    xLabel: "时间 t / s",
    yLabel: "幅度",
    xRange: [0, spanEnd],
    readouts: [
      {
        label: "混叠误差",
        value: aliasing
          ? `${fixed(aliasError * 100, 1)}%`
          : `${exponent(aliasError)}`,
        hint: `抽样率 ${fixed(ratio, 2)} f_H，奈奎斯特要求 ≥ 2 f_H`,
        warn: aliasing,
      },
      {
        label: companding === 1 ? "量化信噪比（A 律）" : "量化信噪比",
        value: `${fixed(snrMeasured, 2)} dB`,
        hint:
          companding === 1
            ? `同位数均匀量化实测 ${fixed(snrUniform, 2)} dB，压扩后 ${fixed(snrMeasured, 2)} dB（差 ${compandDelta >= 0 ? "+" : ""}${fixed(compandDelta, 2)} dB）；本图信号铺满量程，压扩只该是净损失，差值为正说明压扩没生效`
            : `理论 6.02n + 1.76 = ${fixed(snrTheory, 2)} dB（n = ${Math.round(bits)}）；相对差 ${fixed(snrError * 100, 2)}%，阈值 2%`,
        warn: snrFail && !aliasing,
      },
      {
        label: "PCM 码率",
        value: `${fixed(bitrate, 1)} kb/s`,
        hint: `抽样率 × 量化位数 = ${fixed(ratio, 2)} × ${Math.round(bits)}`,
        warn: false,
      },
    ],
    conclusion: aliasing
      ? `抽样率 ${fixed(ratio, 2)} f_H 低于 2 f_H，谱的高频部分折回来，重建误差 ${fixed(aliasError * 100, 1)}%——这就是混叠。`
      : companding === 1
        ? snrFail
          ? `A 律档不套 6.02n + 1.76（那个只对均匀量化成立），改跟同位数均匀量化的实测值比：压扩后 ${fixed(snrMeasured, 2)} dB 反而比均匀的 ${fixed(snrUniform, 2)} dB 高 ${fixed(compandDelta, 2)} dB，可本图信号铺满量程，压扩只该是净损失——压扩这条路没走通。`
          : `A 律档不套 6.02n + 1.76（那个只对均匀量化成立），改跟同位数均匀量化的实测值比：压扩后 ${fixed(snrMeasured, 2)} dB，均匀的是 ${fixed(snrUniform, 2)} dB，差 ${fixed(compandDelta, 2)} dB。压扩把台阶按幅度重新分配，小信号拿到的台阶更细、大信号更粗；本图信号铺满量程，落在粗的这一头，所以整体是净损失——压扩换的不是总信噪比，是信噪比在幅度上的分布。`
        : snrFail
          ? `量化信噪比 ${fixed(snrMeasured, 2)} dB，相对 6.02n + 1.76 = ${fixed(snrTheory, 2)} dB 差 ${fixed(snrError * 100, 2)}%，越过 2% 阈值，量化台阶没铺满。`
          : `抽样率 ${fixed(ratio, 2)} f_H 满足奈奎斯特，量化信噪比 ${fixed(snrMeasured, 2)} dB 与 6.02n + 1.76 = ${fixed(snrTheory, 2)} dB 差 ${fixed(snrError * 100, 2)}%，在 2% 以内。`,
    failed: aliasing || (snrFail && !aliasing),
  };
}

/* ---------- 第 6 章：数字基带传输的眼图 ---------- */

const alphaParam: CourseParam = {
  key: "alpha",
  label: "滚降系数 α",
  min: 0.05,
  max: 1,
  step: 0.05,
  unit: "",
};
const eyeSnrParam: CourseParam = {
  key: "eyeSnrDb",
  label: "信噪比 Eb/N0",
  min: 0,
  max: 30,
  step: 1,
  unit: "dB",
};
const timingParam: CourseParam = {
  key: "timing",
  label: "定时误差",
  min: 0,
  max: 0.5,
  step: 0.05,
  unit: "Ts",
};
const multipathParam: CourseParam = {
  key: "multipath",
  label: "多径",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["关", "开"],
};

const EYE_SEED = 20261027;
const EYE_SYMBOLS = 400;
const EYE_GRID = 32;
const EYE_SPAN = 6;
/** 采样时钟偏差，单位是一个码元周期：真实接收机对不上点，正是眼图要防的事。 */

/**
 * 升余弦脉冲的时域值，t 以码元周期为单位。
 * 在 t = ±1/(2α) 处分子分母同时为零，取极限 (π/4)·sinc(t)。
 */
function raisedCosine(t: number, alpha: number): number {
  if (Math.abs(t) < 1e-9) return 1;
  const sinc = Math.sin(Math.PI * t) / (Math.PI * t);
  const denom = 1 - (2 * alpha * t) ** 2;
  if (Math.abs(denom) < 1e-9) return (Math.PI / 4) * sinc;
  return (sinc * Math.cos(Math.PI * alpha * t)) / denom;
}

/** 某一时刻的接收值：只累加 ±EYE_SPAN 个码元内的脉冲尾巴，截断本身就是实测的一部分。 */
function eyeSample(
  t: number,
  symbols: number[],
  alpha: number,
  echo: number,
): number {
  let sum = 0;
  const from = Math.floor(t) - EYE_SPAN;
  const to = Math.ceil(t) + EYE_SPAN;
  for (let k = from; k <= to; k += 1) {
    if (k < 0 || k >= symbols.length) continue;
    sum += symbols[k] * raisedCosine(t - k, alpha);
    if (echo > 0) sum += symbols[k] * echo * raisedCosine(t - k - 0.5, alpha);
  }
  return sum;
}

function computeEye(params: Record<string, number>): CourseView {
  // 这两个参数没传时算不出眼图，按章表默认档兜底，别让 compute({}) 出 NaN。
  const alpha = params.alpha ?? 0.35;
  const snrDb = params.eyeSnrDb ?? 20;
  const echo = params.multipath === 1 ? 0.5 : 0;
  const timing = Math.min(0.5, Math.max(0, params.timing ?? 0));
  const seed =
    EYE_SEED +
    Math.round(alpha * 100) * 7 +
    Math.round(snrDb) * 3 +
    Math.round(echo * 10) +
    Math.round(timing * 100) * 11;
  const rng = createRng(seed);
  const ebN0 = 10 ** (snrDb / 10);
  const sigma = Math.sqrt(1 / (2 * ebN0));

  const symbols: number[] = [];
  for (let k = 0; k < EYE_SYMBOLS; k += 1)
    symbols.push(rng.next() < 0.5 ? -1 : 1);

  const phases: number[] = [];
  for (let i = -EYE_GRID; i <= EYE_GRID; i += 1) phases.push(i / EYE_GRID);
  const columns: number[][] = phases.map(() => []);
  const center: number[] = [];
  // 判决点上的两条分簇：+1 的样本与 -1 的样本分开收，后面各取内沿。
  const plusCenter: number[] = [];
  const minusCenter: number[] = [];
  let errors = 0;
  let decided = 0;

  for (let m = 10; m < EYE_SYMBOLS - 10; m += 1) {
    for (let i = 0; i < phases.length; i += 1) {
      const value =
        eyeSample(m + timing + phases[i], symbols, alpha, echo) +
        sigma * rng.gauss();
      columns[i].push(value);
      if (i === EYE_GRID) {
        center.push(value);
        if (symbols[m] > 0) plusCenter.push(value);
        else minusCenter.push(value);
        decided += 1;
        if (Math.sign(value) !== Math.sign(symbols[m])) errors += 1;
      }
    }
  }

  // 峰值 ISI：同一时刻所有别的码元尾巴（含回波）绝对值的和，可以在纸上算。
  let isi = 0;
  for (let k = -EYE_SPAN; k <= EYE_SPAN; k += 1) {
    if (k !== 0) isi += Math.abs(raisedCosine(k + timing, alpha));
    if (echo > 0) isi += echo * Math.abs(raisedCosine(k + timing - 0.5, alpha));
  }

  // 取 2% / 98% 分位而不是极值：极值由 380 条轨迹里最倒霉的那几条噪声决定，
  // 会把开口撑到 2 以上，和「眼高」这个量对不上。
  const quantile = (values: number[], q: number): number => {
    const sorted = [...values].sort((a, b) => a - b);
    const pos = (sorted.length - 1) * q;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  };
  const upper = columns.map((values) => quantile(values, 0.98));
  const lower = columns.map((values) => quantile(values, 0.02));
  // 眼高要按发送符号分簇算：+1 那一簇的上沿取 p2、-1 那一簇的下沿取 p98，
  // 两者相减就是「最靠里的两只眼睛之间的距离」。满开是 2，直接用它比。
  // 旧写法取两簇混在一起的 p2–p98 再折半，噪声一大外侧分位反而往外撑，
  // 数值会往上走——方向和「眼图闭了」相反，是量纲错。
  const eyeUp = quantile(plusCenter, 0.02);
  const eyeDown = quantile(minusCenter, 0.98);
  const eyeHeight = Math.max(0, Math.min(2, eyeUp - eyeDown));
  const theoryHeight = Math.max(0, 2 * (1 - isi));
  const ber = decided > 0 ? errors / decided : 0;
  const theoryBer = qFunction(Math.sqrt(2 * ebN0));
  // 判定只看三个读数：眼高、峰值 ISI、误码率。不再带 snrDb <= 8 的硬阈值——
  // 低信噪比但眼还张着的时候，硬判闭眼会和屏幕上的读数打架。
  const failed =
    isi > 0.85 || eyeHeight < 0.6 || (ber > theoryBer * 10 && ber > 0);

  const traces: CourseSeries[] = [];
  for (let t = 0; t < 40; t += 1) {
    traces.push({
      name: "迹线",
      color: "#5d7f95",
      quiet: true,
      points: phases.map(
        (p) =>
          [p, eyeSample(40 + t + timing + p, symbols, alpha, echo)] as [
            number,
            number,
          ],
      ),
    });
  }
  const series: CourseSeries[] = [
    ...traces,
    {
      name: "上包络（最坏的那个码元）",
      color: "#3ce3c6",
      points: phases.map((p, i) => [p, upper[i]] as [number, number]),
    },
    {
      name: "下包络（最坏的那个码元）",
      color: "#8f7fd4",
      points: phases.map((p, i) => [p, lower[i]] as [number, number]),
    },
  ];

  const fmtBer = (value: number): string =>
    value === 0 ? "0（本批没出错）" : value.toExponential(2);

  return {
    series,
    xLabel: "相对判决点的位置（码元周期）",
    yLabel: "接收幅度",
    readouts: [
      {
        label: "眼高（实测）",
        value: eyeHeight.toFixed(2),
        hint: `判决点上 +1 簇 p2 减 −1 簇 p98，满开为 2；理论开口 ${theoryHeight.toFixed(2)}`,
        warn: eyeHeight < 0.6,
      },
      {
        label: `峰值 ISI（采样偏 ${timing.toFixed(2)}Ts）`,
        value: isi.toFixed(3),
        hint: `截断到 ±${EYE_SPAN} 个码元、采样偏 ${timing.toFixed(2)} 个码元；超过 0.85 就闭上`,
        warn: isi > 0.85,
      },
      {
        label: "误码率（实测）",
        value: fmtBer(ber),
        hint: `理论 Q(√(2Eb/N0)) = ${theoryBer.toExponential(2)}（只计噪声、不含 ISI）`,
        warn: ber > theoryBer * 10 && ber > 0,
      },
    ],
    // 结论完全按读数分支，先看最硬的那条：眼高被压到 0.6 以下才说闭眼。
    conclusion:
      eyeHeight < 0.6
        ? `眼高只剩 ${eyeHeight.toFixed(2)}，上下两条包络在判决点上已经叠到一起，判决基本靠猜。`
        : ber > theoryBer * 10 && ber > 0
          ? `误码率 ${fmtBer(ber)} 是理论值的十倍以上，这一批确实判错了；峰值 ISI ${isi.toFixed(3)}，眼高还有 ${eyeHeight.toFixed(2)}。`
          : isi > 0.85
            ? `峰值 ISI ${isi.toFixed(3)}，脉冲尾巴拖到邻近码元上，判决点上的余量快被吃光了。`
            : `还开着，只是开口比满开收窄了：眼高 ${eyeHeight.toFixed(2)}、峰值 ISI ${isi.toFixed(3)}、误码率 ${fmtBer(ber)}，三条线一条都没踩。`,
    failed,
  };
}

/* ------------------------------------------------------------------ *
 * 第 6 章的知识点评分（R152）
 *
 * 老入口 `?no=6&preset=b` 只带 alpha / eyeSnrDb / multipath / timing 四个键，
 * 走的是上面的 computeEye，读数 1.24 / 0.193 一个数都不许动。
 * 知识点在参数里多带一个「开关键」——symbolRate（频谱）、taps（均衡）、response（部分响应）——
 * 哪个键在就说明这一屏要看哪张图，转给对应的 compute；三个都没有，还是 computeEye。
 * ------------------------------------------------------------------ */

const symbolRateParam: CourseParam = {
  key: "symbolRate",
  label: "符号率",
  min: 1,
  max: 20,
  step: 1,
  unit: "kBd",
};
const echoParam: CourseParam = {
  key: "echo",
  label: "多径幅度",
  min: 0,
  max: 1,
  step: 0.05,
  unit: "",
};
const tapsParam: CourseParam = {
  key: "taps",
  label: "均衡抽头数",
  min: 1,
  max: 5,
  step: 1,
  unit: "个",
};
const responseParam: CourseParam = {
  key: "response",
  label: "部分响应类型",
  min: 0,
  max: 3,
  step: 1,
  unit: "",
  options: ["双二进制", "改进双二进制", "三电平", "变坏档 1−D"],
};

/** 截断脉冲的频谱：取 ±16 个码元、每码元 32 点的升余弦脉冲，零填充后做 DFT。 */
const spectrumCache = new Map<number, number[]>();

/** 截断谱按 α 缓存：这份 DFT 是 O(N²)，一条曲线扫七档 alpha 就是七次全量变换。 */
function cachedSpectrum(alpha: number): number[] {
  const key = Math.round(alpha * 100);
  const hit = spectrumCache.get(key);
  if (hit) return hit;
  const mag = truncatedSpectrum(alpha);
  spectrumCache.set(key, mag);
  return mag;
}

function truncatedSpectrum(alpha: number): number[] {
  const sps = 32;
  const span = 16;
  const size = 4096;
  const half = span * sps;
  const frame: Complex[] = Array.from({ length: size }, () => ({
    re: 0,
    im: 0,
  }));
  for (let n = -half; n <= half; n += 1)
    frame[n + size / 2] = { re: raisedCosine(n / sps, alpha), im: 0 };
  const bins = dft(frame);
  return bins.slice(0, size / 2).map((value) => Math.hypot(value.re, value.im));
}

/** 6-spec：基带信号频谱。主瓣宽度给「理论值 / 实测值」一对，旁瓣峰值按截断后的泄漏量测。 */
function computeSpectrum(params: Record<string, number>): CourseView {
  const alpha = Math.min(1, Math.max(0.01, params.alpha ?? 0.35));
  const rateKhz = Math.max(1, params.symbolRate ?? 10);
  const sps = 32;
  const size = 4096;
  const mag = cachedSpectrum(alpha);
  const peak = Math.max(...mag);
  const binKhz = (rateKhz * sps) / size;
  const edgeKhz = ((1 + alpha) * rateKhz) / 2;
  const edgeBin = Math.max(2, Math.round(edgeKhz / binKhz));

  // 实测主瓣宽度：谱密度掉到峰值的 1%（−40 dB）那一段够宽，再取两倍（两侧对称）。
  const cut = peak * 0.01;
  let widthBin = 1;
  while (widthBin < mag.length - 1 && mag[widthBin] > cut) widthBin += 1;
  const measuredKhz = 2 * widthBin * binKhz;
  const theoryKhz = (1 + alpha) * rateKhz;

  // 旁瓣峰值：主瓣边沿之外的残余最大值，按 dBc 报。
  let sidelobe = 1e-12;
  for (let k = edgeBin; k < mag.length; k += 1)
    sidelobe = Math.max(sidelobe, mag[k]);
  const sidelobeDb = 20 * Math.log10(sidelobe / peak);

  const limitKhz = Math.min(rateKhz * 2.2, 24);
  const points = mag
    .slice(0, Math.max(8, Math.round(limitKhz / binKhz)))
    .map((value, index): [number, number] => [
      index * binKhz,
      20 * Math.log10(Math.max(value / peak, 1e-4)),
    ]);

  const flat = alpha < 0.15;
  return {
    series: [
      {
        name: `α = ${alpha.toFixed(2)} 的脉冲谱`,
        color: flat ? "#b45309" : "#0f766e",
        points,
      },
    ],
    xLabel: "频率（kHz）",
    yLabel: "相对幅度（dB）",
    yRange: [-80, 5],
    readouts: [
      {
        label: "主瓣宽度（理论值）",
        value: `${fixed(theoryKhz, 1)} kHz`,
        hint: `升余弦谱在 ±${fixed(edgeKhz, 1)} kHz 处归零，(1+α)R_B = ${fixed(theoryKhz, 1)} kHz`,
        warn: false,
      },
      {
        label: "主瓣宽度（实测值）",
        value: `${fixed(measuredKhz, 1)} kHz`,
        hint: "按 4096 点谱上 −40 dB 的边沿量的，和理论值差不到 10% 才算这一档立得住",
        warn: Math.abs(measuredKhz - theoryKhz) / theoryKhz > 0.15,
      },
      {
        label: "旁瓣峰值",
        value: `${fixed(sidelobeDb, 1)} dBc`,
        hint: "截断脉冲漏出去的尾巴；α 越小尾巴越拖，旁瓣就越压不住",
        warn: sidelobeDb > -35,
      },
    ],
    conclusion: flat
      ? `α = ${alpha.toFixed(2)} 时谱边几乎是刀切的，旁瓣只落到 ${fixed(sidelobeDb, 1)} dBc——理想矩形谱要靠无限长的脉冲，截断之后尾巴一定漏到邻道。`
      : `α = ${alpha.toFixed(2)}：主瓣 ${fixed(measuredKhz, 1)} kHz 与理论 ${fixed(theoryKhz, 1)} kHz 对得上，旁瓣压到 ${fixed(sidelobeDb, 1)} dBc，滚降换来的就是这条尾巴。`,
    failed: sidelobeDb > -35,
  };
}

/** 三抽头信道的零迫均衡：h = [1, a, 0.3a]，抽头够长时能把拖尾整条消掉。 */
function zeroForcingTaps(echo: number, taps: number): number[] {
  const target = [1, echo, 0.3 * echo];
  const weights: number[] = [];
  for (let k = 0; k < taps; k += 1) {
    let value = k === 0 ? 1 : 0;
    for (let j = 0; j < k; j += 1) {
      const h = k - j < target.length ? target[k - j] : 0;
      value -= h * weights[j];
    }
    weights.push(value);
  }
  return weights;
}

function convolve(a: number[], b: number[]): number[] {
  const out = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i += 1)
    for (let j = 0; j < b.length; j += 1) out[i + j] += a[i] * b[j];
  return out;
}

/** 6-eq：多径与均衡。两条眼图叠在一起：均衡前和均衡后。 */
function computeEqualizer(params: Record<string, number>): CourseView {
  const echo = Math.min(1, Math.max(0, params.echo ?? 0.6));
  const taps = Math.min(5, Math.max(1, Math.round(params.taps ?? 3)));
  const channel = [1, echo, 0.3 * echo];
  const weights = zeroForcingTaps(echo, taps);
  const overall = convolve(channel, weights);
  const main = Math.abs(overall[0]) || 1;
  let isiAfter = 0;
  for (let k = 1; k < overall.length; k += 1)
    isiAfter += Math.abs(overall[k]) / main;
  const isiBefore = Math.abs(channel[1]) + Math.abs(channel[2]);

  const rng = createRng(EYE_SEED + Math.round(echo * 100) * 7 + taps * 13);
  const symbols = Array.from({ length: 60 }, () => (rng.next() < 0.5 ? -1 : 1));
  const trace = (filter: number[]): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    const half = Math.floor(filter.length / 2);
    for (let t = 0; t <= 2.0001; t += 0.02) {
      let value = 0;
      for (let k = 0; k < filter.length; k += 1) {
        const index = Math.round(t) - half + k;
        const symbol =
          symbols[((index % symbols.length) + symbols.length) % symbols.length];
        value += filter[k] * symbol * raisedCosine(t - index, 0.35);
      }
      out.push([t, value / main]);
    }
    return out;
  };
  const before = trace(channel);
  const after = trace(overall);

  return {
    series: [
      { name: "均衡前", color: "#b45309", quiet: true, points: before },
      { name: `均衡后（${taps} 抽头）`, color: "#0f766e", points: after },
    ],
    xLabel: "时间（Ts）",
    yLabel: "归一化幅度",
    readouts: [
      {
        label: "均衡前 ISI",
        value: fixed(isiBefore, 3),
        hint: `信道三条径 [1, ${echo.toFixed(2)}, ${(0.3 * echo).toFixed(2)}]，主抽头之外的能量全算拖尾`,
        // 均衡前是「待治理」的起点，不标红；红点只留给没压住的结果。
        warn: false,
      },
      {
        label: "均衡后 ISI",
        value: fixed(isiAfter, 3),
        hint: `${taps} 个抽头能把 h 卷成 δ 的只剩一个主抽头；剩下的就是没消掉的拖尾`,
        warn: isiAfter > 0.1,
      },
      {
        label: "抽头数",
        value: `${taps} 个`,
        hint: "1 个抽头等于没均衡，2 个能吃掉第二条径，3 个才能连第三段拖尾一起压下去",
        warn: taps < 2,
      },
    ],
    conclusion:
      taps < 2
        ? `抽头不够，拖尾没消掉：均衡后 ISI 还是 ${fixed(isiAfter, 3)}，等于把多径原样搬到了判决点上。`
        : isiAfter > 0.1
          ? `抽头 ${taps} 个只压掉一部分，均衡后 ISI 还有 ${fixed(isiAfter, 3)}——拖尾落在抽头长度之外，再加抽头才动得了它。`
          : `抽头 ${taps} 个把 ISI 从 ${fixed(isiBefore, 3)} 压到 ${fixed(isiAfter, 3)}，眼图重新张开。`,
    failed: taps < 2 || isiAfter > 0.1,
  };
}

const RESPONSE_TAPS: number[][] = [
  [1, 1],
  [1, 2, 1],
  [1, 0, -1],
  [1, -2, 1],
];
const RESPONSE_NAMES = [
  "双二进制（1+D）",
  "改进双二进制（1+2D+D²）",
  "三电平（1−D²）",
  "变坏档（1−D）²",
];

/** 6-pr：部分响应。类型 3 是拿来对照的坏档：峰值 0、噪声放大 4 倍。 */
function computePartialResponse(params: Record<string, number>): CourseView {
  const kind = Math.min(3, Math.max(0, Math.round(params.response ?? 0)));
  const snrDb = params.eyeSnrDb ?? 20;
  const taps = RESPONSE_TAPS[kind];
  const peak = taps.reduce((sum, value) => sum + value, 0);
  const noiseGain = Math.sqrt(
    taps.reduce((sum, value) => sum + value * value, 0),
  );
  const sigma = (0.5 / Math.sqrt(10 ** (snrDb / 10))) * noiseGain;
  const rng = createRng(EYE_SEED + kind * 31 + Math.round(snrDb));

  const series: CourseSeries[] = [];
  for (let index = 0; index < 16; index += 1) {
    const points: Array<[number, number]> = [];
    const bits = Array.from({ length: 4 }, () => (rng.next() < 0.5 ? -1 : 1));
    for (let t = 0; t <= 3.0001; t += 0.02) {
      let value = 0;
      for (let k = 0; k < taps.length; k += 1) {
        const slot = Math.floor(t + 0.5) - 1 + k;
        const bit = bits[((slot % bits.length) + bits.length) % bits.length];
        value += taps[k] * bit * raisedCosine(t - (slot - k + 1), 0.35);
      }
      points.push([t, value + (rng.gauss() - 0.5) * 2 * sigma]);
    }
    series.push({
      name: `第 ${index + 1} 段`,
      color: kind === 3 ? "#b45309" : "#0f766e",
      quiet: true,
      points,
    });
  }

  return {
    series,
    xLabel: "时间（Ts）",
    yLabel: "归一化幅度",
    readouts: [
      {
        label: "当前类型",
        value: RESPONSE_NAMES[kind],
        hint: "部分响应用「把前一个码元带进来」换带宽，代价是电平数变多、判决变难",
        warn: kind === 3,
      },
      {
        label: "理论峰值",
        value: fixed(peak, 2),
        hint: `直流增益 Σh = ${taps.map((value) => value).join(" + ")} = ${fixed(peak, 2)}；等于 0 的档把直流整个挖掉了`,
        warn: Math.abs(peak) < 1e-9,
      },
      {
        label: "噪声放大",
        value: `${fixed(noiseGain, 2)} ×`,
        hint: "√(Σh²)——相关编码在收端做差分时会把噪声一起放大，倍率就是它",
        warn: noiseGain > 2,
      },
    ],
    conclusion:
      kind === 3
        ? `类型 3（1−D）² 的理论峰值是 ${fixed(peak, 2)}，直流被挖空、噪声放大 ${fixed(noiseGain, 2)} 倍——这一档是故意留的坏例子：带宽省下来了，判决余量全赔进去。`
        : `${RESPONSE_NAMES[kind]}：峰值 ${fixed(peak, 2)}、噪声放大 ${fixed(noiseGain, 2)} 倍，眼图还开着，带宽比理想低通省了一半。`,
    failed: kind === 3,
  };
}

const tauParam: CourseParam = {
  key: "tau",
  label: "脉冲宽度 τ",
  min: 0.2,
  max: 4,
  step: 0.1,
  unit: "ms",
};
const shapeParam: CourseParam = {
  key: "shape",
  label: "脉冲形状",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["矩形", "三角"],
};
const kindParam: CourseParam = {
  key: "kind",
  label: "信号判据",
  min: 0,
  max: 2,
  step: 1,
  unit: "",
  options: ["能量信号", "功率信号", "错用幅度谱"],
};
const modeParam: CourseParam = {
  key: "mode",
  label: "调制方式",
  min: 0,
  max: 3,
  step: 1,
  unit: "",
  options: ["AM", "DSB", "SSB", "FM"],
};
const mParam: CourseParam = {
  key: "m",
  label: "调制度 m",
  min: 0.1,
  max: 1.5,
  step: 0.05,
  unit: "",
};
const betaParam: CourseParam = {
  key: "beta",
  label: "调频指数 β",
  min: 0.5,
  max: 8,
  step: 0.5,
  unit: "",
};
const snrParam: CourseParam = {
  key: "snrIn",
  label: "输入信噪比",
  min: 0,
  max: 30,
  step: 1,
  unit: "dB",
};
const fsParam: CourseParam = {
  key: "fs",
  label: "抽样率 fs / f_H",
  min: 1,
  max: 8,
  step: 0.2,
  unit: "",
};
const bitsParam: CourseParam = {
  key: "bits",
  label: "量化位数 n",
  min: 3,
  max: 12,
  step: 1,
  unit: "bit",
};
const compandParam: CourseParam = {
  key: "compand",
  label: "A 律压扩",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["关", "开"],
};
const spcParam: CourseParam = {
  key: "spc",
  label: "每周期采样点数",
  min: 8,
  max: 64,
  step: 8,
  unit: "",
};
const worderParam: CourseParam = {
  key: "worder",
  label: "码长 N",
  min: 0,
  max: 3,
  step: 1,
  unit: "",
  options: ["4", "8", "16", "32"],
};
const wcodeParam: CourseParam = {
  key: "wcode",
  label: "用户 2 的码字",
  min: 0,
  max: 31,
  step: 1,
  unit: "号",
};

/** 13 章目录。顺序与教材一致，未实现的原因写清楚，不藏。 */

/* ---------- 第 7 章：四种二进制带通调制，差的那 3 dB 到底差在哪 ---------- */

const BAND_SCHEMES = ["2ASK", "2FSK", "2PSK", "2DPSK"] as const;
const BAND_COLORS = ["#7fb3d5", "#e0a45c", "#5ad1a5", "#c58bf0"];

/**
 * 基带极性：2ASK（下标 0）是单极性 0/1，其余是双极性 ±1。
 * 答题模式的波形图也走这里，不在组件里另写一份波形生成。
 */
export function basebandLevel(scheme: number, bit: number): number {
  if (scheme === 0) return bit === 1 ? 1 : 0;
  return bit === 1 ? 1 : -1;
}

/** 载波样值 cos(2π f_c t)，t 以秒为单位。 */
export function carrierSample(carrierHz: number, seconds: number): number {
  return Math.cos(2 * Math.PI * carrierHz * seconds);
}

/**
 * 2DPSK 的差分编码：本码元送出的相位 = 前一码元相位 ⊕ 本码元，初值 0。
 * 返回每个码元实际用到的相位比特（0 表示 0 相位，1 表示 π 相位）。
 */
export function differentialBits(bits: number[]): number[] {
  let state = 0;
  return bits.map((bit) => {
    state = bit ^ state;
    return state;
  });
}
/** 蒙特卡洛样本数；固定种子，所以同一档每次重跑结果逐位相同。 */
const BAND_SAMPLES = 20000;
const BAND_SEED = 20261107;
/** 曲线横轴 0…12 dB，每 1 dB 一个点。 */
const BAND_POINTS = 13;

const bandSchemeParam: CourseParam = {
  key: "scheme",
  label: "调制方式",
  min: 0,
  max: 3,
  step: 1,
  unit: "",
  options: [...BAND_SCHEMES],
};
const bandEbn0Param: CourseParam = {
  key: "ebn0Db",
  label: "Eb/N0",
  min: 0,
  max: 12,
  step: 1,
  unit: "dB",
};
const bandPhaseParam: CourseParam = {
  key: "phaseDeg",
  label: "相干载波相位误差 φ",
  min: 0,
  max: 45,
  step: 5,
  unit: "°",
};

/** 相位误差打掉的有效能量：只有相干检测的 2ASK / 2PSK 吃 cos²φ。 */
function coherentLoss(phaseDeg: number): number {
  return Math.cos((phaseDeg * Math.PI) / 180) ** 2;
}

/** 四种调制的理论误码率；全部现算，不抄教材上的数。 */
function bandTheory(scheme: number, ebn0Db: number, phaseDeg: number): number {
  const gamma = 10 ** (ebn0Db / 10);
  const loss = coherentLoss(phaseDeg);
  if (scheme === 0) return qFunction(Math.sqrt(gamma * loss)); // 2ASK 单极性 OOK
  if (scheme === 1) return qFunction(Math.sqrt(gamma)); // 2FSK 相干
  if (scheme === 3) return 0.5 * Math.exp(-gamma); // 2DPSK 差分相干
  return qFunction(Math.sqrt(2 * gamma * loss)); // 2PSK 相干
}

/**
 * 反解 2FSK 的 Q(√γ)：给定一个误码率，问 2FSK 要多少 γ 才达到它。
 * Q 随 γ 单调下降，二分即可，不需要闭式解。
 */
function fskGammaFor(ber: number): number {
  let lo = 1e-6;
  let hi = 1e4;
  for (let i = 0; i < 200; i += 1) {
    const mid = (lo + hi) / 2;
    if (qFunction(Math.sqrt(mid)) > ber) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** 蒙特卡洛：按当前档的判决式逐比特送噪声，数错了多少个。 */
function shootBits(scheme: number, ebn0Db: number, phaseDeg: number): number {
  const rng = createRng(
    BAND_SEED +
      scheme * 101 +
      Math.round(ebn0Db) * 7 +
      Math.round(phaseDeg / 5) * 13,
  );
  const gamma = 10 ** (ebn0Db / 10);
  const amp =
    scheme === 1
      ? Math.sqrt(gamma)
      : Math.sqrt(2 * gamma * coherentLoss(phaseDeg));
  let errors = 0;
  for (let i = 0; i < BAND_SAMPLES; i += 1) {
    const bit = rng.next() < 0.5 ? 0 : 1;
    let wrong: boolean;
    if (scheme === 3) {
      // 差分相干：拿前一个码元当参考，判据是复相关 Re(r1·conj(r2)) 的符号。
      // 参考码元与当前码元各带一路独立的复噪声（实虚各 N(0,1)，噪声功率 2），
      // 幅度取 √(2γ) 使每码元 Es = 2γ，于是 Eb/N0 = Es/2 = γ。
      // 两条支路都带噪声，判决量的信噪比才真的是 γ，蒙特卡洛才落在 0.5·exp(−Eb/N0) 上。
      const a = Math.sqrt(2 * gamma);
      const r1Re = a + rng.gauss();
      const r1Im = rng.gauss();
      const r2Re = (bit === 1 ? a : -a) + rng.gauss();
      const r2Im = rng.gauss();
      const product = r1Re * r2Re + r1Im * r2Im;
      wrong = bit === 1 ? product < 0 : product > 0;
    } else if (scheme === 0) {
      // 单极性 OOK：σ=1 时 Eb = 2γ，峰值幅度取 A = 2√(γ·loss)，
      // 判决门限摆在 A/2 = √(γ·loss) 上，这样噪声才正好落在 Q(√(γ·loss)) 这条线上。
      const a = 2 * Math.sqrt(gamma * coherentLoss(phaseDeg));
      const z = (bit === 1 ? a : 0) + rng.gauss();
      wrong = bit === 1 ? z < a / 2 : z > a / 2;
    } else {
      const z = (bit === 1 ? amp : -amp) + rng.gauss();
      wrong = bit === 1 ? z < 0 : z > 0;
    }
    if (wrong) errors += 1;
  }
  return errors / BAND_SAMPLES;
}

function computeBandpass(params: Record<string, number>): CourseView {
  // 没传档位时按章表默认的 2PSK 兜底；默认 0 会把「没参数」算成 2ASK。
  const scheme = Math.min(3, Math.max(0, Math.round(params.scheme ?? 2)));
  const ebn0Db = Math.min(12, Math.max(0, Math.round(params.ebn0Db ?? 8)));
  const phaseDeg = Math.min(
    45,
    Math.max(0, Math.round((params.phaseDeg ?? 0) / 5) * 5),
  );
  const label = BAND_SCHEMES[scheme];

  // 四条理论曲线画在同一坐标系里，当前档再叠一组实测点。
  const series: CourseSeries[] = BAND_SCHEMES.map((name, index) => ({
    name,
    color: BAND_COLORS[index],
    points: Array.from(
      { length: BAND_POINTS },
      (_, i) => [i, bandTheory(index, i, phaseDeg)] as [number, number],
    ),
  }));

  const theoryBer = bandTheory(scheme, ebn0Db, phaseDeg);
  const measuredBer = shootBits(scheme, ebn0Db, phaseDeg);
  series.push({
    name: `${label} 实测`,
    color: BAND_COLORS[scheme],
    marker: true,
    points: [[ebn0Db, measuredBer]],
  });

  // 同一条误码率水平线上，2FSK 要比当前档多花多少 dB。
  const gammaNow = 10 ** (ebn0Db / 10);
  const gainDb = 10 * Math.log10(fskGammaFor(theoryBer) / gammaNow);
  const phaseLostDb = -10 * Math.log10(coherentLoss(phaseDeg));
  // 只有「单支路 + cos²φ 损失」的相干检测（2PSK / 2ASK）才会被相位误差拖到与 2FSK 打平。
  // 2FSK 在本模型里两路正交、判决只用一路幅度，理论式与仿真都不含 cos²φ 这一项，
  // φ 对它零影响，所以不能把它也判成 collapsed。
  const collapsed = scheme !== 1 && phaseDeg >= 40 && Math.abs(gainDb) < 0.5;

  const deviate =
    measuredBer > 0 &&
    (measuredBer > theoryBer * 3 || measuredBer < theoryBer / 3);
  const errors = Math.round(measuredBer * BAND_SAMPLES);

  const readouts: CourseReadout[] = [
    {
      label: `${label} 理论误码率`,
      value: exponent(theoryBer),
      hint:
        scheme === 0
          ? `Q(√(Eb/N0·cos²φ))：单极性 OOK 要付的代价——平均每比特能量只有峰值幅度的一半，同样的峰值就白丢 3 dB。${phaseDeg > 0 ? `相位误差 ${phaseDeg}° 再打下 ${phaseLostDb.toFixed(2)} dB。` : ""}`
          : scheme === 1
            ? "Q(√(Eb/N0))：2FSK 两路正交，同样的 Eb 只有一路能量在起作用。"
            : scheme === 3
              ? "0.5·exp(−Eb/N0)：差分相干不恢复载波，代价是比相干 2PSK 差一截。"
              : `Q(√(2Eb/N0·cos²φ))：相位误差 ${phaseDeg}° 先把有效能量打下 ${phaseLostDb.toFixed(2)} dB。`,
      warn: false,
    },
    {
      label: "实测误码率（20000 比特）",
      value: exponent(measuredBer),
      hint: `${errors} / ${BAND_SAMPLES} 比特判错；与理论比 ${measuredBer === 0 ? "本批没出错" : `${(measuredBer / theoryBer).toFixed(2)} 倍`}`,
      warn: deviate,
    },
    {
      label: "相对 2FSK 的增益",
      value: `${Math.abs(gainDb) < 0.05 ? "" : gainDb > 0 ? "" : "−"}${Math.abs(gainDb) < 0.05 ? "0.0" : Math.abs(gainDb).toFixed(1)} dB`,
      hint: collapsed
        ? `相位误差吃了 ${phaseLostDb.toFixed(2)} dB，与 2FSK 已经打平。`
        : `同样误码率下，2FSK 要 ${(ebn0Db + gainDb).toFixed(1)} dB，当前档 ${ebn0Db.toFixed(1)} dB。`,
      warn: collapsed || Math.abs(gainDb) < 0.5,
    },
  ];

  let conclusion: string;
  if (collapsed) {
    conclusion = `相位误差 45 度吃掉了整整 3 dB，2PSK 现在和 2FSK 打平：增益 ${gainDb.toFixed(1)} dB，曲线退到 2FSK 上，那个「省 3 dB」的结论就没了。`;
  } else if (scheme === 1) {
    conclusion =
      phaseDeg > 0
        ? `2FSK 不需要相干载波相位：两路正交各走各的，接收端比的是两路能量谁大，φ 只让两路一起缩一点，判决门限跟着缩，误码率不动。理论式和实测里都没有 cos²φ 这一项，相位误差 ${phaseDeg} 度对它零影响，实测仍贴着 Q(√(Eb/N0))。`
        : `2FSK 自己就是基准，增益 0.0 dB；同样误码率下 2PSK 只要 ${Math.max(0, ebn0Db - 3.01).toFixed(1)} dB，差的正是那 3 dB。`;
  } else if (phaseDeg > 0) {
    conclusion = `相位误差 ${phaseDeg} 度先吃掉 ${phaseLostDb.toFixed(2)} dB，剩下的才是 ${label} 相对 2FSK 的净增益 ${gainDb.toFixed(1)} dB。`;
  } else {
    conclusion = `2PSK 的曲线整体比 2FSK 往左移 3.01 dB：同样的误码率，2FSK 要 ${(ebn0Db + gainDb).toFixed(1)} dB，2PSK 只要 ${(ebn0Db + gainDb - 3.01).toFixed(1)} dB。这 3 dB 相对 2ASK 和 2FSK 两条线都成立——它俩都落在 Q(√γ) 上，图上重合，所以参照的不是唯一一条线。`;
  }

  return {
    series,
    xLabel: "Eb/N0（dB）",
    yLabel: "误码率 Pb",
    logY: true,
    readouts,
    conclusion,
    failed: collapsed,
  };
}

/* ---------- 第 7 章的四条知识点：各自带一个能点开的模型 ---------- */

/** 符号率只给第 7 章的知识点用：频带利用率必须从「每秒多少符号」算起。 */
const bandSymbolRateParam: CourseParam = {
  key: "symbolRateBd",
  label: "符号率 Rs",
  min: 1,
  max: 20,
  step: 1,
  unit: "kBd",
};

/** 判决门限偏移，单位是峰值幅度 A；0 表示吊在正中间。 */
const bandThresholdParam: CourseParam = {
  key: "thresholdShift",
  label: "判决门限偏移",
  min: 0,
  max: 0.4,
  step: 0.05,
  unit: "A",
};

/** 从中心往一侧扫，过峰之后落到峰值的 1% 以下就算出了主瓣——返回格点数。 */
function edgeIndex(
  mag: number[],
  mid: number,
  step: 1 | -1,
  baseline: number,
): number {
  let index = mid;
  // 中心本身就是峰（2ASK/2PSK）时，一开始就算「过了峰」。
  let passedPeak = mag[mid] >= baseline * 100 - 1e-12;
  for (let guard = 0; guard < mag.length; guard += 1) {
    const next = index + step;
    if (next < 0 || next >= mag.length) break;
    if (mag[next] >= mag[index]) {
      passedPeak = mag[next] > baseline;
    } else if (passedPeak && mag[next] < baseline) {
      return Math.abs(next - mid);
    }
    index = next;
  }
  return Math.abs(index - mid);
}

/**
 * 单个码元的谱：矩形脉冲是 |sinc|，2FSK 是两路各偏 Rs 的 |sinc| 相加。
 * 数值扫一遍谱，从中心向两侧各量到主瓣落下去的位置，两段加起来就是占用带宽。
 */
function measureOccupiedBw(scheme: number, rsHz: number): number {
  const span = 6 * rsHz;
  const bins = 2048;
  const stepHz = (2 * span) / bins;
  const mag: number[] = [];
  for (let i = 0; i < bins; i += 1) {
    const f = -span + i * stepHz;
    const lobe = (center: number): number => {
      const x = (f - center) / rsHz;
      return Math.abs(x) < 1e-9
        ? 1
        : Math.abs(Math.sin(Math.PI * x) / (Math.PI * x));
    };
    mag.push(scheme === 1 ? lobe(rsHz) + lobe(-rsHz) : lobe(0));
  }
  const peak = mag.reduce((best, value) => (value > best ? value : best), 0);
  // 2FSK 两条支路在 f = 0 处正好抵消，中心是谷不是峰：先过峰再往下量。
  const mid = Math.round(bins / 2);
  const baseline = peak * 0.01;
  return (
    (edgeIndex(mag, mid, 1, baseline) + edgeIndex(mag, mid, -1, baseline)) *
    stepHz
  );
}

function computeBandWidth(params: Record<string, number>): CourseView {
  const scheme = Math.min(3, Math.max(0, Math.round(params.scheme ?? 0)));
  const rsKbd = Math.min(
    20,
    Math.max(1, Math.round(params.symbolRateBd ?? 10)),
  );
  const rsHz = rsKbd * 1000;
  const label = BAND_SCHEMES[scheme];

  // 理论：2ASK / 2PSK / 2DPSK 一个码元占 2Rs（双边主瓣）；2FSK 两路各 2Rs，正交间隔又是 2Rs。
  const theoryBw = (scheme === 1 ? 4 : 2) * rsHz;
  const measuredBw = measureOccupiedBw(scheme, rsHz);
  const bitRate = rsHz;
  const efficiencyTheory = bitRate / theoryBw;
  const efficiency = bitRate / measuredBw;

  const series: CourseSeries[] = [
    {
      name: `${label} 谱`,
      color: BAND_COLORS[scheme],
      points: Array.from({ length: 121 }, (_, i) => {
        const f = -3 + (i * 6) / 120;
        const lobe = (center: number): number => {
          const x = (f - center) / 1;
          return Math.abs(x) < 1e-9
            ? 1
            : Math.abs(Math.sin(Math.PI * x) / (Math.PI * x));
        };
        return [f, scheme === 1 ? lobe(1) + lobe(-1) : lobe(0)] as [
          number,
          number,
        ];
      }),
    },
  ];

  const readouts: CourseReadout[] = [
    {
      label: "占用带宽（理论值）",
      value: `${(theoryBw / 1000).toFixed(1)} kHz`,
      hint:
        scheme === 1
          ? "2FSK 两条支路各占 2Rs，正交还要求两个频点隔开 2Rs，主瓣并起来就是 4Rs。"
          : "一个码元的主瓣宽度是 2Rs（双边），2ASK / 2PSK / 2DPSK 都一样。",
      warn: false,
    },
    {
      label: "占用带宽（实测值）",
      value: `${(measuredBw / 1000).toFixed(1)} kHz`,
      hint: `按 ${rsKbd} kBd 的矩形码元扫一遍谱，第一零点之间的宽度。`,
      warn: false,
    },
    {
      label: "频带利用率",
      value: `${efficiency.toFixed(2)} bit/s/Hz`,
      hint: `理论 ${efficiencyTheory.toFixed(2)} bit/s/Hz：同样的比特率，2FSK 要两倍带宽。`,
      warn: scheme === 1,
    },
  ];

  const conclusion =
    scheme === 1
      ? `同样的 ${bitRate / 1000} kbit/s，2FSK 要 ${(measuredBw / 1000).toFixed(1)} kHz 才装得下，频带利用率从 ${(bitRate / (2 * rsHz)).toFixed(2)} 砍到 ${efficiency.toFixed(2)} bit/s/Hz——正交的两个频点就是这笔开销。`
      : `${label} 占 ${(measuredBw / 1000).toFixed(1)} kHz，理论 ${(theoryBw / 1000).toFixed(1)} kHz，频带利用率 ${efficiency.toFixed(2)} bit/s/Hz：一个码元一个主瓣，带宽就压到 2Rs。`;

  return {
    series,
    xLabel: "归一化频率 f / Rs",
    yLabel: "归一化幅度",
    readouts,
    conclusion,
    failed: scheme === 1,
  };
}

function computeAskGain(params: Record<string, number>): CourseView {
  const ebn0Db = Math.min(12, Math.max(0, Math.round(params.ebn0Db ?? 8)));
  const shift = Math.min(
    0.4,
    Math.max(0, Math.round((params.thresholdShift ?? 0) * 20) / 20),
  );
  const gamma = 10 ** (ebn0Db / 10);
  // OOK 的峰值幅度取 A = 1：优化门限在 A/2，噪声标准差 σ = 1/(2√γ) 时 Q(√γ) 正好成立。
  const sigma = 1 / (2 * Math.sqrt(gamma));
  const threshold = 0.5 + shift;
  const theoryOok =
    0.5 * qFunction((1 - threshold) / sigma) +
    0.5 * qFunction(threshold / sigma);
  const theoryBpsk = qFunction(Math.sqrt(2 * gamma));

  const rng = createRng(
    BAND_SEED + 3301 + Math.round(shift * 100) * 17 + ebn0Db,
  );
  let errors = 0;
  for (let i = 0; i < BAND_SAMPLES; i += 1) {
    const bit = rng.next() < 0.5 ? 0 : 1;
    const level = bit === 1 ? 1 : 0;
    const sample = level + sigma * rng.gauss();
    const decided = sample > threshold ? 1 : 0;
    if (decided !== bit) errors += 1;
  }
  const measured = errors / BAND_SAMPLES;

  // 同一条误码率线上，OOK 要比 BPSK 多花多少 dB：Q(√γ) = Q(√(2γ_b)) → γ = 2γ_b。
  const gapDb = 10 * Math.log10(2);
  // 地板要和「门限吊在正中间」时的理论值比：门限一偏，实测就离开那条线。
  const theoryOptimal = qFunction(Math.sqrt(gamma));
  const floor = measured > theoryOptimal * 3;

  const series: CourseSeries[] = [
    {
      name: "2ASK 理论",
      color: BAND_COLORS[0],
      points: Array.from({ length: BAND_POINTS }, (_, i) => {
        const g = 10 ** (i / 10);
        const s = 1 / (2 * Math.sqrt(g));
        return [
          i,
          0.5 * qFunction((1 - threshold) / s) + 0.5 * qFunction(threshold / s),
        ] as [number, number];
      }),
    },
    {
      name: "2PSK 理论",
      color: BAND_COLORS[2],
      points: Array.from({ length: BAND_POINTS }, (_, i) => {
        const g = 10 ** (i / 10);
        return [i, qFunction(Math.sqrt(2 * g))] as [number, number];
      }),
    },
    {
      name:
        shift > 0 ? `2ASK 实测（门限偏 ${shift.toFixed(2)}A）` : "2ASK 实测",
      color: BAND_COLORS[0],
      marker: true,
      points: [[ebn0Db, measured]],
    },
  ];

  const readouts: CourseReadout[] = [
    {
      label: "OOK 误码率",
      value: exponent(theoryOok),
      hint:
        shift > 0
          ? `门限吊在 ${threshold.toFixed(2)}A：1 码的判决余量只剩 ${(1 - threshold).toFixed(2)}A，误码率先撞上地板。`
          : "Q(√(Eb/N0))：单极性平均能量只有峰值的一半，同样的峰值就白丢 3 dB。",
      warn: false,
    },
    {
      label: "BPSK 误码率",
      value: exponent(theoryBpsk),
      hint: "Q(√(2Eb/N0))：双极性把这一半能量拿回来了。",
      warn: false,
    },
    {
      label: "同误码率下相差的 dB",
      value: `${gapDb.toFixed(2)} dB`,
      hint: "把两条 Q(·) 的幅角对齐：√γ_ook = √(2γ_bpsk)，差的就是 10·log10(2) = 3.01 dB。",
      warn: floor,
    },
  ];

  const conclusion = floor
    ? `门限偏到 ${threshold.toFixed(2)}A，1 码的余量只剩 ${(1 - threshold).toFixed(2)}A：实测 ${exponent(measured)}，是最优门限理论值 ${exponent(theoryOptimal)} 的 ${(measured / theoryOptimal).toFixed(1)} 倍——门限一歪，3 dB 的账还没算就先赔进去了。`
    : `OOK 的 ${exponent(theoryOok)} 与 BPSK 的 ${exponent(theoryBpsk)} 之间差 ${gapDb.toFixed(2)} dB：同样的峰值幅度，单极性只用到一半能量，双极性把这一半拿回来，正好 10·log10(2)。`;

  return {
    series,
    xLabel: "Eb/N0（dB）",
    yLabel: "误码率 Pb",
    logY: true,
    readouts,
    conclusion,
    failed: floor,
  };
}

function computeBandGain(params: Record<string, number>): CourseView {
  const scheme = Math.min(3, Math.max(0, Math.round(params.scheme ?? 2)));
  const ebn0Db = Math.min(12, Math.max(0, Math.round(params.ebn0Db ?? 8)));
  const label = BAND_SCHEMES[scheme];
  const theoryBer = bandTheory(scheme, ebn0Db, 0);
  const gammaNow = 10 ** (ebn0Db / 10);
  const gainDb = 10 * Math.log10(fskGammaFor(theoryBer) / gammaNow);
  const collapsed = Math.abs(gainDb) < 0.5;

  const series: CourseSeries[] = [
    {
      name: "2FSK 基准",
      color: BAND_COLORS[1],
      points: Array.from(
        { length: BAND_POINTS },
        (_, i) => [i, bandTheory(1, i, 0)] as [number, number],
      ),
    },
    {
      name: `${label} 曲线`,
      color: BAND_COLORS[scheme],
      points: Array.from(
        { length: BAND_POINTS },
        (_, i) => [i, bandTheory(scheme, i, 0)] as [number, number],
      ),
    },
    {
      name: `${label} 工作点`,
      color: BAND_COLORS[scheme],
      marker: true,
      points: [[ebn0Db, theoryBer]],
    },
  ];

  const readouts: CourseReadout[] = [
    {
      label: "当前档误码率",
      value: exponent(theoryBer),
      hint: `${label} 在 ${ebn0Db} dB 上的理论值。`,
      warn: false,
    },
    {
      label: "2FSK 达到同一误码率要",
      value: `${(ebn0Db + gainDb).toFixed(2)} dB`,
      hint: "把 2FSK 的 Q(√γ) 反解到同一条误码率水平线上。",
      warn: false,
    },
    {
      label: "相对 2FSK 的增益",
      value: `${Math.abs(gainDb) < 0.005 ? "" : gainDb < 0 ? "−" : ""}${Math.abs(gainDb) < 0.005 ? "0.00" : Math.abs(gainDb).toFixed(2)} dB`,
      hint: collapsed
        ? "2FSK 是基准自己，增益归零：两条曲线落在同一条 Q(√γ) 上。"
        : "增益来自两处：2PSK 的幅角是 √(2γ)（+3.01 dB），而 FSK 只有一路能量在起作用。",
      warn: collapsed,
    },
  ];

  const conclusion = collapsed
    ? `切到 2FSK 基准，增益 ${Math.abs(gainDb) < 0.005 ? "0.00" : gainDb.toFixed(2)} dB：两条曲线本来就落在同一条 Q(√γ) 上，这个数字不是「省下来的」，是参照系自己。`
    : `${label} 比 2FSK 省 ${gainDb.toFixed(2)} dB：2PSK 判的是极性、幅角是 √(2γ)，2FSK 两路正交但判决只用一路幅度，幅角只有 √γ——10·log10(2) = 3.01 dB 就是这么来的。`;

  return {
    series,
    xLabel: "Eb/N0（dB）",
    yLabel: "误码率 Pb",
    logY: true,
    readouts,
    conclusion,
    failed: collapsed,
  };
}

/** 差分检测：前一样点做参考是标准做法；反馈支路改用已判决的相位，错一个带偏下一个。 */
function shootDpsk(ebn0Db: number, feedback: boolean): number {
  const gamma = 10 ** (ebn0Db / 10);
  const rng = createRng(
    BAND_SEED + 6101 + Math.round(ebn0Db) * 19 + (feedback ? 1 : 0),
  );
  const sigma = Math.sqrt(1 / (2 * gamma));
  let sendPhase = 0;
  let decidedPhase = 0;
  let previousI = 1;
  let previousQ = 0;
  let errors = 0;
  for (let i = 0; i < BAND_SAMPLES; i += 1) {
    const bit = rng.next() < 0.5 ? 0 : 1;
    sendPhase += bit === 1 ? Math.PI : 0;
    const sampleI = Math.cos(sendPhase) + sigma * rng.gauss();
    const sampleQ = Math.sin(sendPhase) + sigma * rng.gauss();
    // 判决反馈的参考相位不是白给的：低信噪比下它自己也在抖，方差按 0.5/γ 走。
    const jitter = feedback ? rng.gauss() * Math.sqrt(0.5 / gamma) : 0;
    const refPhase = decidedPhase + jitter;
    const refI = feedback ? Math.cos(refPhase) : previousI;
    const refQ = feedback ? Math.sin(refPhase) : previousQ;
    const product = sampleI * refI + sampleQ * refQ;
    const decided = product > 0 ? 0 : 1;
    if (decided !== bit) errors += 1;
    decidedPhase += decided === 1 ? Math.PI : 0;
    previousI = sampleI;
    previousQ = sampleQ;
  }
  return errors / BAND_SAMPLES;
}

function computeDpsk(params: Record<string, number>): CourseView {
  const ebn0Db = Math.min(12, Math.max(0, Math.round(params.ebn0Db ?? 8)));
  const gamma = 10 ** (ebn0Db / 10);
  const theoryDpsk = 0.5 * Math.exp(-gamma);
  const theoryPsk = qFunction(Math.sqrt(2 * gamma));
  const measured = shootDpsk(ebn0Db, true);
  const ratio = theoryDpsk > 0 ? measured / theoryDpsk : 0;
  // 实测比理论差 25% 以上才算偏：20000 比特里一个错都不出（实测 0）时不能判红。
  const deviate = measured > theoryDpsk * 1.25;

  const series: CourseSeries[] = [
    {
      name: "2DPSK 理论（0.5·e^(−Eb/N0)）",
      color: BAND_COLORS[3],
      points: Array.from(
        { length: BAND_POINTS },
        (_, i) => [i, 0.5 * Math.exp(-(10 ** (i / 10)))] as [number, number],
      ),
    },
    {
      name: "2PSK 理论（Q(√(2Eb/N0))）",
      color: BAND_COLORS[2],
      points: Array.from(
        { length: BAND_POINTS },
        (_, i) =>
          [i, qFunction(Math.sqrt(2 * 10 ** (i / 10)))] as [number, number],
      ),
    },
    {
      name: "2DPSK 实测",
      color: BAND_COLORS[3],
      marker: true,
      points: [[ebn0Db, measured]],
    },
  ];

  const readouts: CourseReadout[] = [
    {
      label: "理论误码率（DPSK）",
      value: exponent(theoryDpsk),
      hint: "0.5·exp(−Eb/N0)：差分检测把前后两个码元乘起来判，代价是比相干 2PSK 慢一截。",
      warn: false,
    },
    {
      label: "理论误码率（2PSK）",
      value: exponent(theoryPsk),
      hint: "Q(√(2Eb/N0))：相干 2PSK 是这条图上的下界。",
      warn: false,
    },
    {
      label: "实测误码率",
      value: exponent(measured),
      hint: `判决反馈支路里前一个码元判错会带偏下一个，实测是理论的 ${ratio.toFixed(2)} 倍。`,
      warn: deviate,
    },
  ];

  const conclusion = deviate
    ? `Eb/N0 = ${ebn0Db} dB 时实测 ${exponent(measured)}，理论只有 ${exponent(theoryDpsk)}，整整 ${ratio.toFixed(1)} 倍：差分译码把错误成对扩散，低信噪比下实测点整条偏离理论曲线。`
    : `Eb/N0 = ${ebn0Db} dB 时实测 ${exponent(measured)}，理论 ${exponent(theoryDpsk)}，相差 ${ratio.toFixed(2)} 倍：差分检测省掉相干载波，代价是低信噪比下错误成对出现，越高信噪比这笔账越轻。`;

  return {
    series,
    xLabel: "Eb/N0（dB）",
    yLabel: "误码率 Pb",
    logY: true,
    readouts,
    conclusion,
    failed: deviate,
  };
}

/* ---------- 第 8 章：方形 QAM，多传的那点比特要用多少 dB 换 ---------- */

const QAM_ORDERS = [4, 16, 64, 256] as const;
const QAM_LABELS = ["QPSK", "16QAM", "64QAM", "256QAM"] as const;
const QAM_COLORS = ["#7fb3d5", "#e0a45c", "#5ad1a5", "#c58bf0"];
/** 蒙特卡洛符号数；固定种子，同一档每次重跑逐位相同。 */
const QAM_SAMPLES = 20000;
const QAM_SEED = 20261108;
/** 曲线横轴 0…20 dB，每 1 dB 一个点。 */
const QAM_POINTS = 21;

const qamModParam: CourseParam = {
  key: "mod",
  label: "调制阶数 M",
  min: 0,
  max: 3,
  step: 1,
  unit: "",
  options: QAM_LABELS.map((name, index) => `${name}（M=${QAM_ORDERS[index]}）`),
};
const qamEbn0Param: CourseParam = {
  key: "ebn0Db",
  label: "Eb/N0（按它取值，图上按 C/N 展开）",
  min: 0,
  max: 20,
  step: 1,
  unit: "dB",
};
const qamAlphaParam: CourseParam = {
  key: "alpha",
  label: "滚降系数 α",
  min: 0,
  max: 1,
  step: 0.05,
  unit: "",
};

/** 方形星座的标准近似：Pb ≈ (4/k)(1 − 1/√M)·Q(√(3k·Eb/((M−1)N0)))。 */
function qamTheory(order: number, ebn0Db: number): number {
  const k = Math.log2(order);
  const gamma = 10 ** (ebn0Db / 10);
  const arg = Math.sqrt((3 * k * gamma) / (order - 1));
  return (4 / k) * (1 - 1 / Math.sqrt(order)) * qFunction(arg);
}

/** 反解「达到某个误码率要多少 Eb/N0」：Q 单调，二分即可。 */
function qamGammaFor(order: number, ber: number): number {
  let lo = 1e-6;
  let hi = 1e6;
  for (let i = 0; i < 200; i += 1) {
    const mid = (lo + hi) / 2;
    if (qamTheory(order, 10 * Math.log10(mid)) > ber) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** 格雷码：相邻星座点只差一位，这样按位异或数出来的错比特不会虚高。 */
function grayOf(index: number): number {
  return index ^ (index >> 1);
}

/**
 * 蒙特卡洛：逐符号独立加噪 → 判 I/Q → 格雷映射数错比特。
 * 链路里没有成型滤波，也不设采样偏差：理想误码率本来就不随滚降系数变，
 * 想让 α 去动 BER 曲线，只能靠人造码间串扰，那是画出来的假偏差。
 * α 的真实作用在带宽上——同样带宽里能塞多少比特——所以它体现在横轴
 * （C/N 相对 Eb/N0 的平移）上，见 computeQam 里的 shiftDb。
 */
function shootQam(
  order: number,
  ebn0Db: number,
): { ber: number; errors: number; bits: number } {
  const rng = createRng(QAM_SEED + order * 131 + Math.round(ebn0Db) * 7);
  const gamma = 10 ** (ebn0Db / 10);
  const k = Math.log2(order);
  const side = Math.round(Math.sqrt(order));
  // 每维噪声方差取 1（即 N0 = 2），电平间隔 d 由平均符号能量 Es = k·Eb 定出。
  const d = Math.sqrt((3 * k * gamma) / (order - 1));
  const levelI = (index: number) => 2 * (index % side) - (side - 1);
  const levelQ = (index: number) => 2 * Math.floor(index / side) - (side - 1);
  let errors = 0;
  for (let m = 0; m < QAM_SAMPLES; m += 1) {
    const symbol = Math.floor(rng.next() * order);
    const ri = levelI(symbol) * d + rng.gauss();
    const rq = levelQ(symbol) * d + rng.gauss();
    const di = Math.min(
      side - 1,
      Math.max(0, Math.round((ri / d + (side - 1)) / 2)),
    );
    const dq = Math.min(
      side - 1,
      Math.max(0, Math.round((rq / d + (side - 1)) / 2)),
    );
    const decided = dq * side + di;
    if (decided !== symbol) {
      let diff = grayOf(symbol) ^ grayOf(decided);
      while (diff > 0) {
        errors += diff & 1;
        diff >>= 1;
      }
    }
  }
  const bits = QAM_SAMPLES * k;
  return { ber: errors / bits, errors, bits };
}

function computeQam(params: Record<string, number>): CourseView {
  const mod = Math.min(3, Math.max(0, Math.round(params.mod ?? 1)));
  const ebn0Db = Math.min(20, Math.max(0, Math.round(params.ebn0Db ?? 12)));
  const alpha = Math.min(
    1,
    Math.max(0, Math.round((params.alpha ?? 0.35) * 20) / 20),
  );
  const order = QAM_ORDERS[mod];
  const label = QAM_LABELS[mod];
  const k = Math.log2(order);

  // 横轴换成 C/N：C/N = (Eb/N0)·log₂M/(1+α)，成型滤波多出来的带宽全在这里。
  // 每条曲线按自己的 log₂M/(1+α) 平移，所以四档位移互不相同：α 从 0.05 拉到 0.9，
  // 同一条曲线横移 10log10(1.90/1.05) = 2.58 dB，滑块一拖整族曲线跟着走。
  // 读数仍按 Eb/N0 报——那是链路本身的指标，不随带宽怎么定义而变。
  const shiftDb = 10 * Math.log10(k / (1 + alpha));
  // 读数按 Eb/N0 报（链路指标），图上横轴是 C/N——两个口径同时写出来，免得读数和横坐标对不上。
  const dualAxis = `按 Eb/N0 取值：Eb/N0 ${ebn0Db.toFixed(1)} dB，图上折算 C/N ${(ebn0Db + shiftDb).toFixed(1)} dB。`;
  const series: CourseSeries[] = QAM_ORDERS.map((value, index) => ({
    name: QAM_LABELS[index],
    color: QAM_COLORS[index],
    points: Array.from(
      { length: QAM_POINTS },
      (_, i) =>
        [
          i + 10 * Math.log10(Math.log2(value) / (1 + alpha)),
          qamTheory(value, i),
        ] as [number, number],
    ),
  }));

  const theoryBer = qamTheory(order, ebn0Db);
  const shot = shootQam(order, ebn0Db);
  const measuredBer = shot.ber;
  series.push({
    name: `${label} 实测`,
    color: QAM_COLORS[mod],
    marker: true,
    points: [[ebn0Db + shiftDb, measuredBer]],
  });

  const efficiency = k / (1 + alpha);
  const moreBits = ((k - 4) / 4) * 100;
  const gammaNow = 10 ** (ebn0Db / 10);
  const gammaSameBer = qamGammaFor(16, theoryBer);
  const extraDb = 10 * Math.log10(gammaNow / gammaSameBer);
  const extra64 = 10 * Math.log10(qamGammaFor(64, theoryBer) / gammaSameBer);
  // 链路里没有人造码间串扰，实测与理论只剩蒙特卡洛抖动：20,000 个符号
  // （12 dB 下约 12 个错）本来就该落在 3 倍以内，所以判据回到 3 倍。
  const deviate =
    measuredBer > 0 &&
    (measuredBer > theoryBer * 3 || measuredBer < theoryBer / 3);
  const failed = mod === 3 && theoryBer > 0.01;

  const readouts: CourseReadout[] = [
    {
      label: "谱效率",
      value: `${efficiency.toFixed(2)} bit/s/Hz`,
      hint: `log₂M/(1+α) = ${k}/(1+${alpha.toFixed(2)})；滚降越小，同样带宽里塞的比特越多。${dualAxis}`,
      warn: false,
    },
    {
      label: "理论误码率",
      value: exponent(theoryBer),
      hint: `(4/k)(1−1/√M)·Q(√(3k·Eb/((M−1)N0)))，k = ${k}；M=4 时退化成 2PSK 的 Q(√(2Eb/N0))。${dualAxis}`,
      warn: failed,
    },
    {
      label: "实测误码率",
      value: measuredBer === 0 ? "0（本批没出错）" : exponent(measuredBer),
      hint: `${shot.errors} / ${shot.bits} 比特判错；与理论比 ${measuredBer === 0 ? "本批没出错" : `${(measuredBer / theoryBer).toFixed(2)} 倍`}。${dualAxis}`,
      warn: deviate || failed,
    },
  ];

  let conclusion: string;
  if (failed) {
    conclusion = `同样这 ${ebn0Db} dB，256QAM 每传 20 个符号就错一个：理论 ${exponent(theoryBer)}、实测 ${exponent(measuredBer)}。多传的那一倍比特全赔进去了，这个信噪比下它没用。`;
  } else if (mod === 1) {
    conclusion = `16QAM 每赫兹传 ${efficiency.toFixed(2)} bit，${ebn0Db} dB 下理论 ${exponent(theoryBer)}。同样这条误码率，64QAM 要多花 ${extra64.toFixed(1)} dB，换来多传 50% 的比特；256QAM 多传一倍，贵得也更多。教材常按每比特 3 dB 粗估成 6 dB，按方形星座式精确算是 ${extra64.toFixed(1)} dB。`;
  } else if (moreBits > 0) {
    conclusion = `${label} 比 16QAM 多传 ${moreBits.toFixed(0)}% 的比特（每赫兹 ${efficiency.toFixed(2)} bit），代价是同一条误码率下多花 ${extraDb.toFixed(1)} dB。`;
  } else {
    conclusion = `${label} 每赫兹只传 ${efficiency.toFixed(2)} bit，比 16QAM 少 ${Math.abs(moreBits).toFixed(0)}% 的比特，省下 ${Math.abs(extraDb).toFixed(1)} dB。`;
  }
  // 横轴是 C/N，α 变大会把整条曲线往左推，读起来像「滚降越大越好」——代价记在带宽利用率里。
  conclusion += `别把左移读成「滚降越大越好」：同样带宽里能塞的比特率是 log₂M/(1+α) = ${efficiency.toFixed(2)} bit/s/Hz，α 越大这个数越小。滚降是拿带宽换旁瓣，不是白捡的 dB。`;

  return {
    series,
    xLabel: "C/N（dB）",
    yLabel: "误码率 Pb",
    logY: true,
    readouts,
    conclusion,
    failed,
  };
}

/* ---------- 第 9 章：匹配滤波，波形换成什么样峰值信噪比都不变 ---------- */

const MATCH_WAVES = ["矩形", "三角", "半正弦"] as const;
const MATCH_COLORS = ["#5ad1a5", "#e0a45c", "#c58bf0"];
/** 非当前档用压暗的同色系，图例里三条都在，但不抢主线。 */
const MATCH_DIM = ["#2f6b57", "#6b5a35", "#5a4568"];
/** 蒙特卡洛比特数；固定种子，同一档重跑逐位相同。 */
const MATCH_SAMPLES = 20000;
const MATCH_SEED = 20261109;
/** 相关用的离散点数（1024 点一段码元）与画图的相对时刻点数。 */
const MATCH_GRID = 1024;
const MATCH_POINTS = 81;

const matchWaveParam: CourseParam = {
  key: "wave",
  label: "发送波形",
  min: 0,
  max: 2,
  step: 1,
  unit: "",
  options: [...MATCH_WAVES],
};
const matchDtParam: CourseParam = {
  key: "dt",
  label: "采样失配 Δt",
  min: 0,
  max: 0.5,
  step: 0.05,
  unit: "Ts",
};
const matchEbn0Param: CourseParam = {
  key: "ebn0Db",
  label: "Eb/N0",
  min: 0,
  max: 12,
  step: 1,
  unit: "dB",
};

/** 一个码元内的三种波形，能量各自不同但都会被归一化掉。 */
function matchShape(wave: number, t: number): number {
  if (t < 0 || t >= 1) return 0;
  if (wave === 0) return 1;
  if (wave === 1) return 1 - Math.abs(2 * t - 1);
  return Math.sin(Math.PI * t);
}

/** 连续取值用网格线性插值，分数位移才有一致的算法，不用给波形写分段解析式。 */
function matchAt(wave: number, t: number): number {
  const pos = t * MATCH_GRID;
  const i = Math.floor(pos);
  const frac = pos - i;
  const a = matchShape(wave, i / MATCH_GRID);
  const b = matchShape(wave, (i + 1) / MATCH_GRID);
  return a + (b - a) * frac;
}

function matchEnergy(wave: number): number {
  let sum = 0;
  for (let i = 0; i < MATCH_GRID; i += 1) {
    const v = matchShape(wave, i / MATCH_GRID);
    sum += v * v;
  }
  return sum / MATCH_GRID;
}

/** 归一化自相关：τ=0 时恒为 1，所以峰值与波形形状无关。 */
function matchCorr(wave: number, tau: number): number {
  let sum = 0;
  for (let i = 0; i < MATCH_GRID; i += 1) {
    const t = i / MATCH_GRID;
    sum += matchShape(wave, t) * matchAt(wave, t - tau);
  }
  return sum / MATCH_GRID / matchEnergy(wave);
}

/** 采样偏了 Δt，相关峰只剩 ρ(Δt)，噪声方差不变。 */
function shootMatch(rho: number, ebn0Db: number): number {
  const rng = createRng(
    MATCH_SEED + Math.round(rho * 1000) * 13 + Math.round(ebn0Db) * 7,
  );
  const amp = rho * Math.sqrt(2 * 10 ** (ebn0Db / 10));
  let errors = 0;
  for (let i = 0; i < MATCH_SAMPLES; i += 1) {
    const bit = rng.next() < 0.5 ? 0 : 1;
    const z = (bit === 1 ? amp : -amp) + rng.gauss();
    const decided = z > 0 ? 1 : 0;
    if (decided !== bit) errors += 1;
  }
  return errors / MATCH_SAMPLES;
}

function computeMatch(params: Record<string, number>): CourseView {
  const wave = Math.min(2, Math.max(0, Math.round(params.wave ?? 0)));
  const dt = Math.min(0.5, Math.max(0, Math.round((params.dt ?? 0) * 20) / 20));
  const ebn0Db = Math.min(12, Math.max(0, Math.round(params.ebn0Db ?? 8)));
  const gamma = 10 ** (ebn0Db / 10);
  const label = MATCH_WAVES[wave];

  const rho = matchCorr(wave, dt);
  const snrDb = 10 * Math.log10(2 * gamma);
  const lossDb = -20 * Math.log10(Math.max(rho, 1e-6));
  const theoryBer = qFunction(Math.sqrt(2 * rho * rho * gamma));
  const measuredBer = shootMatch(rho, ebn0Db);
  const cleanBer = qFunction(Math.sqrt(2 * gamma));
  const deviate =
    measuredBer > 0 &&
    (measuredBer > theoryBer * 3 || measuredBer < theoryBer / 3);

  // 接收端噪声的一个实现：σ = 10^(−SNR/20)，只叠在当前选中的那条波形上。
  // 种子按档位固定，换波形、换 Δt、换 Eb/N0 各得到一条可复现的实现，不是每帧重掷的随机数。
  const sigma = 10 ** (-snrDb / 20);
  const series: CourseSeries[] = MATCH_WAVES.map((name, index) => ({
    name,
    color: index === wave ? MATCH_COLORS[index] : MATCH_DIM[index],
    quiet: index !== wave,
    bold: index === wave,
    points: Array.from({ length: MATCH_POINTS }, (_, i) => {
      const tau = -1 + (2 * i) / (MATCH_POINTS - 1);
      return [tau, matchCorr(index, tau)] as [number, number];
    }),
  }));
  const noiseRng = createRng(
    MATCH_SEED + wave * 17 + Math.round(dt * 100) * 3 + ebn0Db * 7 + 1,
  );
  series.push({
    name: `含噪匹配滤波输出（σ = ${sigma.toFixed(3)}）`,
    color: "#ffd166",
    dashed: true,
    points: Array.from({ length: MATCH_POINTS }, (_, i) => {
      const tau = -1 + (2 * i) / (MATCH_POINTS - 1);
      return [tau, matchCorr(wave, tau) + sigma * noiseRng.gauss()] as [
        number,
        number,
      ];
    }),
  });
  if (dt > 0) {
    series.push({
      name: "失配后的相关输出",
      color: "#e05c5c",
      dashed: true,
      points: Array.from({ length: MATCH_POINTS }, (_, i) => {
        const tau = -1 + (2 * i) / (MATCH_POINTS - 1);
        return [tau, rho * matchCorr(wave, tau - dt)] as [number, number];
      }),
    });
  }

  const loss = lossDb;
  const readouts: CourseReadout[] = [
    {
      label: "峰值信噪比（理论）",
      value: `${snrDb.toFixed(1)} dB`,
      hint: `10·log10(2Eb/N0) = ${snrDb.toFixed(1)} dB；只与能量有关，与波形形状无关。`,
      warn: false,
    },
    {
      label: "失配损失",
      value: `${loss.toFixed(2)} dB`,
      hint: `归一化相关 ρ(${dt.toFixed(2)}Ts) = ${rho.toFixed(3)}；损失 = −20·log10ρ。`,
      warn: loss > 1,
    },
    {
      label: "采样点信噪比",
      value: `${(snrDb - loss).toFixed(1)} dB`,
      hint: `10·log10(2ρ²γ) = ${snrDb.toFixed(1)} − ${loss.toFixed(2)} = ${(snrDb - loss).toFixed(1)} dB；峰值信噪比是滤波器能给出的上限，采样点信噪比是这一次实际拿到的。`,
      warn: snrDb - loss < 8,
    },
    {
      label: "误码率",
      value: exponent(theoryBer),
      hint: `理论 Q(√(2ρ²γ))；实测 ${exponent(measuredBer)}（${MATCH_SAMPLES} 比特）。`,
      warn: deviate || loss > 3,
    },
  ];

  const failed = loss > 3;
  let conclusion: string;
  if (failed) {
    conclusion = `滤波器没错，是采样点偏了 ${dt.toFixed(2)} 个码元：${label}波的 ρ 掉到 ${rho.toFixed(2)}，${loss.toFixed(2)} dB 白送掉，误码率从 ${exponent(cleanBer)} 掉到 ${exponent(theoryBer)}。`;
  } else if (dt > 0) {
    conclusion = `采样偏了 ${dt.toFixed(2)} 个码元，ρ 还有 ${rho.toFixed(2)}，只丢 ${loss.toFixed(2)} dB；峰值信噪比仍是 ${snrDb.toFixed(1)} dB——偏的是采样时刻，不是波形。`;
  } else {
    conclusion = `三种波形能量一样，峰值信噪比都是 ${snrDb.toFixed(1)} dB：匹配滤波器只认能量，不挑形状，差别只在脉冲形状合不合它的喜好。`;
  }

  return {
    series,
    xLabel: "相对时刻（码元）",
    yLabel: "归一化输出",
    readouts,
    conclusion,
    failed,
  };
}

/* ---------- 第 12 章：m 序列的自相关为什么只有 1 和 −1/N ---------- */

/** 七档级数，各配一个本原多项式（抽头写成 x 的幂次，含最高次）。 */
const MSEO_TAPS: Record<number, number[]> = {
  4: [4, 1],
  5: [5, 2],
  6: [6, 1],
  7: [7, 3],
  8: [8, 4, 3, 2],
  9: [9, 4],
  10: [10, 3],
};
/**
 * 反例抽头：七档都换成一个非本原（或可约）多项式，周期分别掉到 6 / 21 / 9 / 35 / 12 / 21 / 15。
 * n=4 用 1+x²+x⁴ = (x²+x+1)²，它不是生成多项式；周期 6，自相关取值 1 / ±1/3。
 * n=6 用 1+x³+x⁶，同样不可约但非本原，周期 9；自相关取值 1 / 5/9 / 1/9 / −1/3。
 * n=5 用 1+x⁵（周期 21）。不能取全 1 的 1+x+…+x⁵——奇数级全 1 多项式在全 1 初态下
 * 每拍只翻一次符号，序列锁死成 1,0,1,0…，周期没有讨论价值。
 * n=7 用 1+x+x³+x⁴+x⁷（周期 35）。
 * n=8 用 1+x⁴+x⁸（可约，周期 12）；n=9 用 1+x³+x⁹（周期 21）；n=10 用 1+x⁵+x¹⁰（周期 15）。
 */
const MSEO_BAD_TAPS: Record<number, number[]> = {
  4: [2, 4],
  5: [1, 5],
  6: [3, 6],
  7: [1, 3, 4, 7],
  8: [4, 8],
  9: [3, 9],
  10: [5, 10],
};
const MSEO_LEVELS = [4, 5, 6, 7, 8, 9, 10];
/** 初始状态三档，默认全 1；每档补齐到 10 位，高阶级数按前 level 位切片。 */
const MSEO_INITS: number[][] = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
];

const mseqLevelParam: CourseParam = {
  key: "level",
  label: "级数 n",
  min: 0,
  max: MSEO_LEVELS.length - 1,
  step: 1,
  unit: "",
  options: MSEO_LEVELS.map((n) => `n=${n}（N=${2 ** n - 1}）`),
};
/** 当前参数下序列的实际周期；本原抽头等于 2^n−1，非本原会掉下来。 */
function mseqPeriodFor(params: Record<string, number>): number {
  const levelIdx = Math.min(
    MSEO_LEVELS.length - 1,
    Math.max(0, Math.round(params.level ?? 3)),
  );
  const level = MSEO_LEVELS[levelIdx];
  const bad = Math.round(params.taps ?? 0) === 1;
  const taps = (bad ? MSEO_BAD_TAPS : MSEO_TAPS)[level];
  const full = 2 ** level - 1;
  return mseqPeriod(
    mseqBits(level, taps, MSEO_INITS[0].slice(0, level), 4 * full),
    full,
  );
}

const mseqTauParam: CourseParam = {
  key: "tau",
  label: "延迟 τ",
  min: 0,
  max: 252,
  step: 1,
  unit: "",
  maxFor: (params) => 2 * mseqPeriodFor(params) - 2,
};
const mseqTapsParam: CourseParam = {
  key: "taps",
  label: "反馈多项式",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["本原抽头", "非本原抽头"],
};

/** 线性反馈移位寄存器：a[i] = ⊕ a[i−t]，t 取抽头。 */
function mseqBits(
  level: number,
  taps: number[],
  init: number[],
  length: number,
): number[] {
  const a = init.slice(0, level);
  for (let i = level; i < length; i += 1) {
    let bit = 0;
    for (const t of taps) bit ^= a[i - t];
    a.push(bit);
  }
  return a;
}

/** 在一段序列上找出最小的周期 p；找不到就退回上限。 */
function mseqPeriod(bits: number[], limit: number): number {
  for (let p = 1; p <= limit; p += 1) {
    let ok = true;
    for (let i = 0; i + p < bits.length; i += 1) {
      if (bits[i] !== bits[i + p]) {
        ok = false;
        break;
      }
    }
    if (ok) return p;
  }
  return limit;
}

/** 循环自相关：R(τ) = (1/N)·Σ s[i]·s[(i+τ) mod N]，s 由 0/1 转成 ±1。 */
function mseqAuto(bits: number[]): number[] {
  const n = bits.length;
  const s = bits.map((b) => 1 - 2 * b);
  return Array.from({ length: n }, (_, tau) => {
    let sum = 0;
    for (let i = 0; i < n; i += 1) sum += s[i] * s[(i + tau) % n];
    return sum / n;
  });
}

function computeMseq(params: Record<string, number>): CourseView {
  const levelIdx = Math.min(MSEO_LEVELS.length - 1, Math.max(0, Math.round(params.level ?? 3)));
  const level = MSEO_LEVELS[levelIdx];
  // 抽头两档：本原多项式给出满周期 m 序列；非本原多项式给出短周期序列，这才是本章真正的反例。
  const tapsIdx = Math.min(1, Math.max(0, Math.round(params.taps ?? 0)));
  const tapsText = tapsIdx === 1 ? "非本原" : "本原";
  const init = MSEO_INITS[0].slice(0, level);
  const bad = tapsIdx === 1;
  const taps = (bad ? MSEO_BAD_TAPS : MSEO_TAPS)[level];
  const full = 2 ** level - 1;
  const tauRaw = Math.max(0, Math.round(params.tau ?? 0));

  const raw = mseqBits(level, taps, init, 4 * full);
  const period = mseqPeriod(raw, full);
  const bits = raw.slice(0, period);
  const auto = mseqAuto(bits);
  // τ 跟着周期走：滑块画到 2N−2，取样时折回一个周期（R 本身以 N 为周期）。
  const tau = Math.min(2 * period - 2, tauRaw);
  const tauPhase = tau % period;
  const peak = auto[0];
  let sidelobe = -Infinity;
  for (let i = 1; i < auto.length; i += 1)
    sidelobe = Math.max(sidelobe, auto[i]);
  const ones = bits.filter((b) => b === 1).length;
  const balance = 2 * ones - period;
  const theorySide = -1 / period;
  const distinct = [...new Set(auto.map((v) => v.toFixed(9)))].length;
  const failed = period !== full;
  // 纵轴留白：正常情况 −1.3/N 就够；非本原抽头的旁瓣会掉到 −0.6，框必须装下它。
  const dataMin = Math.min(...auto);
  // 平底线的留白按数据跨度算：N=127 时 −1.3/N 只给 0.8 像素，看着仍贴底。
  const pad = 0.08 * (1 - dataMin);
  const yLow = dataMin - pad;

  // 画两个周期：R(τ) 以 N 为周期，τ=N 那里又是一根顶到 1 的杆，
  // 「周期」是画出来的而不是读出来的——一眼能看见第二根尖峰就在 N 处。
  const shown = 2 * period;
  const series: CourseSeries[] = [
    {
      name: `R(τ) · n=${level}（N=${period}）· ${tapsText}抽头 ${taps.join(",")}`,
      color: "#5ad1a5",
      points: Array.from(
        { length: shown },
        (_, i) => [i, auto[i % period]] as [number, number],
      ),
    },
  ];

  const readouts: CourseReadout[] = [
    {
      label: `周期 N（${tapsText}抽头）`,
      value: `${period}`,
      hint: `本原抽头时周期是 ${full}；当前这条是 ${period}。`,
      warn: failed,
    },
    {
      label: "峰值自相关",
      value: peak.toFixed(4),
      hint: `R(0) = 1：能量归一化之后，自己和自己对齐必然是满值；当前延迟 τ = ${tau}，折回一个周期是第 ${tauPhase} 根，R = ${auto[tauPhase].toFixed(4)}。`,
      warn: Math.abs(peak - 1) > 1e-9,
    },
    {
      label: "最大旁瓣",
      value: sidelobe.toFixed(4),
      hint: failed
        ? `周期掉到 ${period}，参考线改成 −1/p = ${theorySide.toFixed(5)}；可这一档的旁瓣根本没跟着走——非原抽头下「全落在这条线上」不再成立。`
        : `理论 −1/N = ${theorySide.toFixed(5)}；${period - 1} 个非零延迟应当全落在这条线上。`,
      warn: Math.abs(sidelobe - theorySide) > 1e-6,
    },
    {
      label: "平衡性（1 的个数 − 0 的个数）",
      value: `${balance}`,
      hint: `一个周期里 ${ones} 个 1、${period - ones} 个 0；m 序列的平衡性正好差 1。`,
      warn: balance !== 1,
    },
    {
      label: "当前延迟 τ 的 R(τ)",
      value: tauPhase === 0 ? peak.toFixed(4) : auto[tauPhase].toFixed(5),
      hint:
        tauPhase === 0
          ? `图上那条竖线标在第 ${tau} 根柱上；折回一个周期正好是峰值 R(0) = ${peak.toFixed(4)}。`
          : `图上那条竖线标在第 ${tau} 根柱上；折回一个周期是第 ${tauPhase} 根，R = ${auto[tauPhase].toFixed(5)}${Math.abs(auto[tauPhase] - theorySide) < 1e-12 ? `（= −1/${period} = ${theorySide.toFixed(5)}）。` : "。"}`,
      warn: false,
    },
    {
      label: `序列前 8 位（n=${level}）`,
      value: raw.slice(0, 8).join(""),
      hint: `反馈多项式抽头取 (${taps.join(", ")})，初态 ${init.join("")}：换抽头就是换多项式，序列本身跟着换。`,
      warn: false,
    },
  ];

  let conclusion: string;
  if (failed) {
    // 短周期序列的旁瓣不一定是 −1/p：n=4、n=6 这两档短周期里只剩 1 和 1/p 两个值，
    // 所以不能笼统说「不再只有两个值」——按实测 distinct 分两种说法，屏上看到什么就说什么。
    conclusion =
      distinct > 2
        ? `抽头一换，周期从 ${full} 掉到 ${period}：序列还是 0/1 序列，但 ${period} 个延迟里的自相关不再只有两个值——屏上一共 ${distinct} 个台阶，最大旁瓣 ${sidelobe.toFixed(4)} 也离开了 −1/p = ${theorySide.toFixed(5)}。拿去做扩频，就分不清「同相」和「错一位」。`
        : `抽头一换，周期从 ${full} 掉到 ${period}：序列还是 0/1 序列，这一档的短周期里只剩 1 和 ${sidelobe.toFixed(4)} 两个值，但旁瓣对不上 −1/p = ${theorySide.toFixed(5)}；相关峰不再唯一，拿去做扩频，就分不清「同相」和「错一位」。`;
  } else {
    conclusion = `${period} 个延迟里，自相关只有两个值：τ=0 处 1，其余 ${period - 1} 个全是 −1/${period} = ${theorySide.toFixed(5)}。这就是扩频能抗多址干扰的底：别人错开一个码元，相关输出就掉到噪声量级。这两个值来自${tapsText}抽头 (${taps.join(", ")}) 定下的反馈多项式，而不是某一段具体码：把抽头切到「非本原」，N 从 ${full} 掉下来，自相关立刻不再只有两个值。`;
  }

  return {
    series,
    xLabel: "延迟 τ（码元）",
    yLabel: "归一化自相关",
    readouts,
    conclusion,
    failed,
    bars: true,
    // x 轴由 N 现算：正好铺满两个周期，换级数时轴跟着变，但「两根尖峰相隔 N」永远看得见。
    xRange: [0, shown - 1],
    // 纵轴下界 = 实测最小旁瓣 − 0.08 × (1 − 最小旁瓣)：留白按数据跨度给，三档都看得见。
    yRange: [yLow, 1.06],
    guides: [
      {
        y: theorySide,
        label: `${failed ? "−1/p" : "−1/N"} = ${theorySide.toFixed(4)}`,
      },
    ],
    guideLabelAlign: "right",
    markerX: tau,
    markerLabel: `τ = ${tau}`,
  };
}

/* ---------- 第 11 章：汉明码的纠错边界，e=2 为什么反而更糟 ---------- */

/** 三档汉明码：(n, k)，校验位 m = n − k。 */
const HAMMING_CODES = [
  { n: 7, k: 4 },
  { n: 15, k: 11 },
  { n: 31, k: 26 },
] as const;
const HAMMING_RESULT_COLORS = ["#5ad1a5", "#e0a45c", "#c58bf0"];

const hamLevelParam: CourseParam = {
  key: "level",
  label: "码长档",
  min: 0,
  max: 2,
  step: 1,
  unit: "",
  options: ["(7,4)", "(15,11)", "(31,26)"],
};
const hamErrorsParam: CourseParam = {
  key: "errors",
  label: "错误个数 e",
  min: 0,
  max: 3,
  step: 1,
  unit: "",
};

/** 校验矩阵第 i 列就是 i 的二进制（第 1 列在最左）。 */
function hammingColumn(index: number, m: number): number[] {
  return Array.from({ length: m }, (_, bit) => (index >> bit) & 1);
}

/** H·r 的模 2 结果，按二进制读成一个整数，正好等于列号。 */
function hammingSyndrome(bits: number[], m: number): number {
  let syndrome = 0;
  for (let bit = 0; bit < m; bit += 1) {
    let acc = 0;
    for (let i = 0; i < bits.length; i += 1)
      acc ^= bits[i] & hammingColumn(i + 1, m)[bit];
    syndrome |= acc << bit;
  }
  return syndrome;
}

/** 枚举全部重量不超过 w 的错误模式；用来量最小距离，避免枚举 2^k 个码字。 */
function hammingMinDistance(n: number, m: number): number {
  const bits = new Array<number>(n).fill(0);
  for (let weight = 1; weight <= 3; weight += 1) {
    const walk = (start: number, left: number): boolean => {
      if (left === 0) return hammingSyndrome(bits, m) === 0;
      for (let i = start; i < n; i += 1) {
        bits[i] = 1;
        if (walk(i + 1, left - 1)) return true;
        bits[i] = 0;
      }
      return false;
    };
    if (walk(0, weight)) return weight;
  }
  return 4;
}

function combinations<T>(items: T[], pick: number): T[][] {
  const out: T[][] = [];
  const walk = (start: number, acc: T[]) => {
    if (acc.length === pick) {
      out.push([...acc]);
      return;
    }
    for (let i = start; i < items.length; i += 1) {
      acc.push(items[i]);
      walk(i + 1, acc);
      acc.pop();
    }
  };
  walk(0, []);
  return out;
}

interface HammingTally {
  corrected: number;
  miscorrected: number;
  silent: number;
  total: number;
}

function hammingTally(n: number, m: number, errors: number): HammingTally {
  const tally = { corrected: 0, miscorrected: 0, silent: 0, total: 0 };
  for (const pattern of combinations([...Array(n).keys()], errors)) {
    const bits = new Array<number>(n).fill(0);
    for (const index of pattern) bits[index] = 1;
    const syndrome = hammingSyndrome(bits, m);
    tally.total += 1;
    if (syndrome === 0) {
      // 一个错都没有时，原样通过就是答对了；有权重的多错才是静默放行。
      if (errors === 0) tally.corrected += 1;
      else tally.silent += 1;
      continue;
    }
    const flipped = [...bits];
    flipped[syndrome - 1] ^= 1;
    if (flipped.every((b) => b === 0)) tally.corrected += 1;
    else tally.miscorrected += 1;
  }
  return tally;
}

function computeHamming(params: Record<string, number>): CourseView {
  const level = Math.min(2, Math.max(0, Math.round(params.level ?? 0)));
  const errors = Math.min(3, Math.max(0, Math.round(params.errors ?? 1)));
  const { n, k } = HAMMING_CODES[level];
  const m = n - k;
  const distance = hammingMinDistance(n, m);
  const correctable = Math.floor((distance - 1) / 2);
  const current = hammingTally(n, m, errors);
  const correctRate =
    current.total === 0 ? 0 : (current.corrected / current.total) * 100;
  const miscorrectRate =
    current.total === 0 ? 0 : (current.miscorrected / current.total) * 100;
  const bucket = 2 ** k;

  const counts = [0, 1, 2, 3].map((e) => ({ e, ...hammingTally(n, m, e) }));
  const series: CourseSeries[] = [
    {
      name: "正确纠回",
      color: HAMMING_RESULT_COLORS[0],
      points: counts.map((c) => [c.e, c.corrected] as [number, number]),
    },
    {
      name: "误纠成别的码字",
      color: HAMMING_RESULT_COLORS[1],
      points: counts.map((c) => [c.e, c.miscorrected] as [number, number]),
    },
    {
      name: "静默放行",
      color: HAMMING_RESULT_COLORS[2],
      points: counts.map((c) => [c.e, c.silent] as [number, number]),
    },
  ];

  const failed = current.miscorrected > 0;
  const readouts: CourseReadout[] = [
    {
      label: "最小距离 d",
      value: String(distance),
      hint: `校验矩阵的 ${n} 列两两不同且没有零列，所以最小重量不超过 ${distance}；重量 ≤ 3 的模式里确实有一个落在零校正子上，d = ${distance} 是枚举出来的。`,
      warn: false,
    },
    {
      label: "可纠位数 t",
      value: String(correctable),
      hint: `理论上 t = ⌊(d−1)/2⌋ = ${correctable}：距离 ${distance} 只能保证纠 ${correctable} 位，再多就分不清是哪个码字出错。`,
      warn: false,
    },
    {
      label: `正确率（e = ${errors}）`,
      value: `${correctRate.toFixed(1)}%`,
      hint: `这一档 ${current.total} 个错误模式：纠回 ${current.corrected}、误纠 ${current.miscorrected}（${miscorrectRate.toFixed(1)}%）、静默放行 ${current.silent}。校正子只有 ${2 ** (n - k)} 种取值，每种对应 ${bucket} 个错误模式。`,
      warn: current.miscorrected > 0,
    },
  ];

  let conclusion: string;
  if (errors <= correctable) {
    conclusion =
      errors === 0
        ? `没错的时候原样通过：零校正子这个桶里装着 ${bucket} 个错误模式，只有一个是真的没错（权重 0），其余都是被顺手纠成别的东西的多错。`
        : `${n} 种单错各对应一个非零校正子；加上零校正子一共 ${2 ** (n - k)} 个桶，每个桶装着 2^${k} = ${bucket} 个错误模式。所以「纠 ${correctable} 位」的意思不是多错也能救，而是每个桶里只保证有一个是真该救的。`;
  } else if (current.miscorrected > 0 && current.silent === 0) {
    conclusion = `e = ${errors} 的 ${current.total} 个模式一个也没落在零校正子上——距离 ${distance} 的码里不存在距离 ${errors} 的相邻码字，于是它们全被「纠」成别的码字，纠完离原码字还差 ${errors + 1} 位。错 ${correctable} 位能救，错 ${errors} 位会被救到更远的地方去；这时候该做的是检错重传，不是纠错。`;
  } else {
    conclusion = `e = ${errors} 时有 ${current.silent} 个模式本身就是合法码字，解码器看不出任何异常；另有 ${current.miscorrected} 个被纠到别的码字上。校正子只能指出「哪个桶」，指不回「几个错」，这就是汉明码的边界。`;
  }

  return {
    series,
    xLabel: "错误个数 e",
    yLabel: "错误模式个数",
    stack: true,
    readouts,
    conclusion,
    failed,
    markerX: errors,
    markerLabel: `e = ${errors}`,
    highlightX: errors,
  };
}

/* ---------- 第 1 章：信息量看单次，熵看平均 ---------- */

const INFO_SAMPLES = [1000, 10000, 100000, 200000];
const INFO_SAMPLE_NAMES = ["1 千", "1 万", "10 万", "20 万"];
const INFO_SEED = 20261110;
/** p 从 0.01 扫到 0.99，每 0.01 一个点。 */
const INFO_POINTS = 99;

const infoProbParam: CourseParam = {
  key: "p",
  label: "事件概率 p",
  min: 0.01,
  max: 0.99,
  step: 0.01,
  unit: "",
};
const infoSampleParam: CourseParam = {
  key: "sample",
  label: "观测样本数 n",
  min: 0,
  max: 3,
  step: 1,
  unit: "",
  options: [...INFO_SAMPLE_NAMES],
};

/** 本章唯一的错法不是 p 取多少，而是「拿单次信息量当平均」这个口径。 */
const INFO_BASES = ["按概率加权（对）", "拿单次信息量当平均（错）"] as const;

const infoBasisParam: CourseParam = {
  key: "basis",
  label: "计算口径",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: [...INFO_BASES],
};

function log2(x: number): number {
  return Math.log(x) / Math.LN2;
}

/** 单次信息量按定义就是 −log2 p，p 越大它越小，p→1 时趋于 0。 */
export function selfInfo(p: number): number {
  return -log2(p);
}

/** 二元信源的熵：平均每次观测给多少比特。 */
export function binaryEntropy(p: number): number {
  return -p * log2(p) - (1 - p) * log2(1 - p);
}

/**
 * 错档里「I(p) 与 H(p) 差多少」的那半句。
 *
 * 这里算出来的数是**比值**、不是差：p > 0.5 时 I/H < 1，「差 0.18 倍」在中文里
 * 读不通（差一倍是差很多，而 0.18 倍其实是「只有它的 18%」）。所以分三种情形写：
 * 比值大于 1 说倍数；小于 1 说百分比并反过来给一个大于 1 的倍数；
 * 恰好相等只发生在 p = 0.5，那一档要说明「错在这一档看不出来」。
 */
export function infoGapText(info: number, entropy: number): string {
  if (Math.abs(info - entropy) < 1e-9) {
    return `两种口径在 p = 0.5 恰好给出同一个数（${info.toFixed(3)} bit），错在这一档看不出来——把 p 拖到 0.01 或 0.99，差别才会露出来`;
  }
  if (info > entropy) {
    return `单次信息量是平均的 ${(info / entropy).toFixed(2)} 倍`;
  }
  return `单次信息量只有平均的 ${((info / entropy) * 100).toFixed(1)}%，反过来平均是单次的 ${(entropy / info).toFixed(2)} 倍`;
}

/** 按 p 抽 n 个 0/1，累计 −log2(抽到那个符号的概率) 再平均；纯抽样，不套公式。 */
function sampleInfo(p: number, n: number): number {
  const rng = createRng(INFO_SEED + n);
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    const hit = rng.next() < p;
    total += hit ? -log2(p) : -log2(1 - p);
  }
  return total / n;
}

function computeInfo(params: Record<string, number>): CourseView {
  const p = Math.min(
    0.99,
    Math.max(0.01, Math.round((params.p ?? 0.5) * 100) / 100),
  );
  const sampleIndex = Math.min(
    INFO_SAMPLES.length - 1,
    Math.max(0, Math.round(params.sample ?? 3)),
  );
  const n = INFO_SAMPLES[sampleIndex];
  const basis = Math.min(
    INFO_BASES.length - 1,
    Math.max(0, Math.round(params.basis ?? 0)),
  );
  const info = selfInfo(p);
  const entropy = binaryEntropy(p);
  // 口径错的时候不去抽样：直接把单次信息量当成平均信息量报上去，差多少倍一眼能看出来。
  const measured = basis === 1 ? info : sampleInfo(p, n);
  const grid = Array.from({ length: INFO_POINTS }, (_, i) => (i + 1) / 100);

  const series: CourseSeries[] = [
    {
      name: "单次信息量 I(p)",
      color: "#7fb3d5",
      points: grid.map((x) => [x, selfInfo(x)] as [number, number]),
    },
    {
      name: "熵 H(p)",
      color: "#5ad1a5",
      points: grid.map((x) => [x, binaryEntropy(x)] as [number, number]),
    },
    {
      name: "当前 p",
      color: "#e0a45c",
      marker: true,
      points: [
        [p, info],
        [p, entropy],
      ],
    },
    {
      name: "当前 p 的竖线",
      color: "#3a5568",
      dashed: true,
      quiet: true,
      points: [
        [p, 0],
        [p, 7.2],
      ],
    },
  ];

  const readouts: CourseReadout[] = [
    {
      label: "单次信息量 I(p)",
      value: `${info.toFixed(2)} bit`,
      hint: `−log2 p = ${info.toFixed(3)}；概率越大，这一次带来的信息越少，p → 1 时趋于 0。这一条是单次的理论值，下一条才是平均。`,
      warn: false,
    },
    {
      label: "熵 H(p)",
      value: `${entropy.toFixed(3)} bit`,
      hint: `−p·log2 p − (1−p)·log2(1−p)；一串观测平均每次给多少，才是熵。`,
      warn: false,
    },
    {
      label: "实测平均信息量",
      value: `${measured.toFixed(3)} bit`,
      hint:
        basis === 1
          ? `这一档把单次信息量 I(p) = ${info.toFixed(3)} bit 直接当成平均信息量报上来，没有按 p 与 1−p 加权；真正的平均是 H(p) = ${entropy.toFixed(3)} bit，${infoGapText(info, entropy)}。`
          : `抽 ${n.toLocaleString("en-US")} 个 0/1 样本，累计 −log2(该符号的概率) 再除以 n；理论上是 H(p) = ${entropy.toFixed(3)} bit，实测与它比 ${(measured / entropy).toFixed(3)} 倍。`,
      warn: basis === 1 || Math.abs(measured - entropy) > 0.05,
    },
  ];

  // 错法只有一处，且不在 p 上：p 是自由参数，任何合法取值都不该判红。
  // 判据挂在「计算口径」上——拿单次信息量当平均，等于假设每个符号都和这一次一样罕见。
  const failed = basis === 1;
  let conclusion: string;
  if (basis === 1) {
    conclusion = `把单次信息量当平均，等于假设每个符号都同样罕见：I(p) = ${info.toFixed(2)} bit，${infoGapText(info, entropy)}——平均要按 p 与 1−p 加权，不能拿单次顶上。`;
  } else if (Math.abs(p - 0.5) < 0.02) {
    conclusion = `两条线都到 ${info.toFixed(2)} bit，这是标尺：一次抛硬币带走的信息量，正好等于整条源的平均。`;
  } else if (p > 0.5) {
    conclusion = `一个几乎必然发生的事件，单次只带 ${info.toFixed(2)} bit；可平均仍有 ${entropy.toFixed(3)} bit，因为那 ${Math.round((1 - p) * 100)}% 的「不发生」一次就值 ${(-log2(1 - p)).toFixed(2)} bit——一个事件的信息量，不等于整条源的信息量。`;
  } else {
    conclusion = `单次 ${info.toFixed(2)} bit 很值钱，可平均只有 ${entropy.toFixed(3)} bit，它太罕见了，摊到整条源上就只剩这点。`;
  }

  return {
    series,
    xLabel: "事件概率 p",
    yLabel: "比特",
    readouts,
    conclusion,
    failed,
    // 刻度按本章的语义定：p 只关心 0.01 与 0.99 两个极端和中间三档，纵轴到 6 bit 一档。
    xTicks: [0.01, 0.25, 0.5, 0.75, 0.99],
    yTicks: [0, 2, 4, 6],
  };
}

/* ---------- 第 3 章：从一条曲线到一个集合 ---------- */

const PROC_KINDS = [
  "白噪声",
  "一阶低通（τ = 1 ms）",
  "非平稳（均值漂移）",
] as const;
/** 采样率固定 10 kHz：观测时长决定样本数，样本数决定时间平均的涨落。 */
const PROC_FS = 10000;
/** 一阶低通的相关时间，固定 1 ms。 */
const PROC_CORR_MS = 1;
/** 观测时长的对数档：10 ms 到 1 s。 */
export const PROC_TIMES_MS = [10, 20, 50, 100, 200, 500, 1000] as const;
const PROC_TIME_LABELS = PROC_TIMES_MS.map((t) => `${t} ms`);
const PROC_SEED = 20261111;
/** 非平稳档的漂移斜率（1/s）：每 100 ms 均值往外漂 0.2。 */
const PROC_DRIFT = 2;

const procKindParam: CourseParam = {
  key: "kind",
  label: "过程类型",
  min: 0,
  max: PROC_KINDS.length - 1,
  step: 1,
  unit: "",
  options: [...PROC_KINDS],
};
const procTimeParam: CourseParam = {
  key: "timeIndex",
  label: "观测时长 T",
  min: 0,
  max: PROC_TIMES_MS.length - 1,
  step: 1,
  unit: "",
  options: [...PROC_TIME_LABELS],
};
const procCountParam: CourseParam = {
  key: "k",
  label: "样本条数 K",
  min: 20,
  max: 200,
  step: 10,
  unit: "条",
};

/** AR(1) 的系数 ρ = exp(−1/(τ·fs))：一阶低通里相邻两个采样的相关程度。 */
export function arCoefficient(corrMs: number, fs: number): number {
  return Math.exp(-1 / ((corrMs / 1000) * fs));
}

/**
 * 时间平均的涨落 σ_T：平稳过程的解析值。
 * 白噪声 1/√N；一阶低通 √((1+ρ)/((1−ρ)N))，等价于 √(2τ/T)。
 */
export function processSigmaTheory(kind: number, timeMs: number): number {
  const n = Math.max(1, Math.round((timeMs / 1000) * PROC_FS));
  if (kind === 1) {
    const rho = arCoefficient(PROC_CORR_MS, PROC_FS);
    return Math.sqrt((1 + rho) / (1 - rho) / n);
  }
  return 1 / Math.sqrt(n);
}

export type ProcessStats = {
  /** K 条曲线的时间平均。 */
  averages: number[];
  /** 这 K 个平均值的均值。 */
  mean: number;
  /** 这 K 个平均值的标准差，也就是实测的 σ_T。 */
  sigma: number;
  /** 落在 ±4σ_T（理论）之外的条数比例。 */
  outside: number;
  /** 同样条件下、若过程平稳时的理论 σ_T。 */
  sigmaTheory: number;
  /** 容许带的中心：平稳档为 0；非平稳档取末时刻期望 c·T。 */
  center: number;
};

/**
 * 跑 K 条曲线：每条各截一段观测，算它自己的时间平均；
 * 再把这 K 个平均值当成一个集合，统计均值、标准差与带外比例。
 */
export function processStats(
  kind: number,
  timeMs: number,
  k: number,
): ProcessStats {
  const n = Math.max(1, Math.round((timeMs / 1000) * PROC_FS));
  const rng = createRng(
    PROC_SEED + kind * 977 + Math.round(timeMs) * 13 + k * 7,
  );
  const rho = arCoefficient(PROC_CORR_MS, PROC_FS);
  const drive = Math.sqrt(1 - rho * rho);
  const averages: number[] = [];
  for (let c = 0; c < k; c += 1) {
    let acc = 0;
    if (kind === 1) {
      // x[n] = ρ·x[n−1] + √(1−ρ²)·w[n]：方差稳在 1，相关时间由 ρ 定。
      let prev = rng.gauss();
      acc += prev;
      for (let i = 1; i < n; i += 1) {
        prev = rho * prev + drive * rng.gauss();
        acc += prev;
      }
    } else if (kind === 2) {
      // 每条曲线从各自的随机偏置出发，再以固定斜率线性漂移：
      // 集合平均 E[x(t)] = c·t 随时间变，所以它不平稳，时间平均也就不认 0。
      const offset = rng.gauss();
      for (let i = 0; i < n; i += 1) {
        acc += offset + (PROC_DRIFT * i) / PROC_FS + rng.gauss();
      }
    } else {
      for (let i = 0; i < n; i += 1) acc += rng.gauss();
    }
    averages.push(acc / n);
  }
  const mean = averages.reduce((sum, v) => sum + v, 0) / k;
  const variance =
    averages.reduce((sum, v) => sum + (v - mean) ** 2, 0) / Math.max(1, k - 1);
  const sigmaTheory = processSigmaTheory(kind, timeMs);
  // 容许带的中心不能再钉死在 0 上：非平稳档的集合平均 E[x(t)] = c·t 本身就随时间漂，
  // 带心取观测窗口末时刻的期望值 c·T，带外比例量的才是「时间平均跑偏多少」。
  const center = kind === 2 ? (PROC_DRIFT * timeMs) / 1000 : 0;
  const outside =
    averages.filter((v) => Math.abs(v - center) > 4 * sigmaTheory).length / k;
  return {
    averages,
    mean,
    sigma: Math.sqrt(variance),
    outside,
    sigmaTheory,
    center,
  };
}

function computeProcess(params: Record<string, number>): CourseView {
  const kind = Math.min(
    PROC_KINDS.length - 1,
    Math.max(0, Math.round(params.kind ?? 0)),
  );
  const timeIndex = Math.min(
    PROC_TIMES_MS.length - 1,
    Math.max(0, Math.round(params.timeIndex ?? 3)),
  );
  const k = Math.min(
    200,
    Math.max(20, Math.round((params.k ?? 100) / 10) * 10),
  );
  const timeMs = PROC_TIMES_MS[timeIndex];
  const stats = processStats(kind, timeMs, k);
  const band = 4 * stats.sigmaTheory;
  // 比较基准是同样观测时长下白噪声的 σ_T：低通档「慢多少倍」就是跟它比。
  const whiteSigma = processSigmaTheory(0, timeMs);

  const inBand: Array<[number, number]> = [];
  const outBand: Array<[number, number]> = [];
  stats.averages.forEach((value, i) => {
    const point: [number, number] = [i + 1, value];
    if (Math.abs(value - stats.center) > band) outBand.push(point);
    else inBand.push(point);
  });

  const series: CourseSeries[] = [
    { name: "带内的时间平均", color: "#5ad1a5", marker: true, points: inBand },
    { name: "带外的时间平均", color: "#e0a45c", marker: true, points: outBand },
  ];

  const failByDrift = kind === 2;
  const readouts: CourseReadout[] = [
    {
      label: "理论统计平均",
      value: stats.center === 0 ? "0.000" : stats.center.toFixed(3),
      hint:
        kind === 2
          ? `E[x(t)] = c·t 随时间线性变化，这一档根本没有一个常数均值：容许带中心取观测窗口末时刻的期望值 c·T = ${PROC_DRIFT} × ${(timeMs / 1000).toFixed(3)} s = ${stats.center.toFixed(3)}，也就是这段时间里均值漂到的地方。`
          : "集合平均 E[x(t)]；这一档平稳，E[x(t)] 恒为 0，时间平均该不该收敛到它，正是这一屏要验的事。",
      warn: false,
    },
    {
      label: "时间平均的实测标准差 σ_T",
      value: `${stats.sigma.toFixed(3)}`,
      hint: `把 ${k} 条曲线各自的时间平均当成一个集合算标准差；这一档的解析值是 ${stats.sigmaTheory.toFixed(3)}（同条件下白噪声只有 ${whiteSigma.toFixed(3)}），实测与解析值比 ${(stats.sigma / stats.sigmaTheory).toFixed(2)}。`,
      warn: stats.sigma > stats.sigmaTheory * 3,
    },
    {
      label: "带外比例（±4σ_T 之外）",
      value: `${(stats.outside * 100).toFixed(1)} %`,
      hint: `容许带取 ${stats.center === 0 ? "±4·σ_T" : `以 ${stats.center.toFixed(3)} 为中心、±4·σ_T`} = ${stats.center === 0 ? `±${band.toFixed(3)}` : `${(stats.center - band).toFixed(3)} … ${(stats.center + band).toFixed(3)}`}；比例高说明这些曲线的时间平均根本没围着理论均值转。`,
      warn: stats.outside > 0.5,
    },
  ];

  let conclusion: string;
  if (kind === 2) {
    conclusion = `均值在漂的时候，时间平均不再指向同一个常数：理论均值 E[x(t)] = c·t 一路从 0 涨到 ${stats.center.toFixed(3)}，${k} 条曲线各自偏在不同的地方，取末时刻期望作带心后带外比例 ${(stats.outside * 100).toFixed(1)} %。时间平均能当统计平均用，前提是过程平稳；一旦均值在漂，抓一条曲线算出来的东西只属于那一段时间，换一条就不一样了。`;
  } else if (kind === 1) {
    conclusion = `相关时间 ${PROC_CORR_MS} ms 的低通过程，${timeMs} ms 里只装得下约 ${Math.round(timeMs / 2 / PROC_CORR_MS)} 个独立样本，σ_T 涨到 ${stats.sigma.toFixed(3)}，是白噪声的 ${(stats.sigma / whiteSigma).toFixed(1)} 倍：相关时间越长，时间平均收敛越慢，一条曲线要观测得更久才顶用。`;
  } else {
    conclusion = `白噪声在 ${timeMs} ms 里落进 ${Math.round((timeMs / 1000) * PROC_FS)} 个独立样本，时间平均的标准差是 1/√${Math.round((timeMs / 1000) * PROC_FS)} ≈ ${stats.sigmaTheory.toFixed(3)}；${k} 条曲线的时间平均全挤在 0 附近（带外 ${(stats.outside * 100).toFixed(1)} %），所以抓一条曲线算时间平均，就等于算集合平均——这就是各态历经。`;
  }

  return {
    series,
    guides: [
      {
        y: stats.center,
        label:
          stats.center === 0
            ? "统计平均 0"
            : `统计平均 ${stats.center.toFixed(3)}（末时刻 c·T）`,
      },
      {
        y: stats.center + band,
        label: `+4σ_T = ${(stats.center + band).toFixed(3)}`,
      },
      {
        y: stats.center - band,
        label: `−4σ_T = ${(stats.center - band).toFixed(3)}`,
      },
    ],
    xLabel: `样本编号（1…${k}）`,
    yLabel: "时间平均",
    readouts,
    conclusion,
    failed: failByDrift && stats.outside > 0.5,
  };
}

/* ---------- 第 4 章：香农公式与带宽的天花板 ---------- */

/** 对数步进的带宽档，每档之间是 2 倍或 2.5 倍，滑杆上按对数均匀分布。 */
export const CHANNEL_BANDS = [
  0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000,
] as const;
const CHANNEL_BAND_LABELS = CHANNEL_BANDS.map((b) =>
  b >= 1000 ? "1000 kHz" : `${b} kHz`,
);
const CHANNEL_POINTS = 121;
/** 参考带宽：SNR₀ 是在 1 kHz 下测的，所以 S/N0 的单位是 kHz 乘功率。 */
const CHANNEL_REF_KHZ = 1;

const channelSnrParam: CourseParam = {
  key: "snr0Db",
  label: "参考带宽下的信噪比 SNR₀（1 kHz 下测得）",
  min: 0,
  max: 40,
  step: 1,
  unit: "dB",
};
const channelBandParam: CourseParam = {
  key: "bandIndex",
  label: "带宽 B（对数档）",
  min: 0,
  max: CHANNEL_BANDS.length - 1,
  step: 1,
  unit: "",
  options: [...CHANNEL_BAND_LABELS],
};

/** 香农容量 C(B) = B·log2(1 + S/(N0·B))，B 用 kHz，结果换算成 kbit/s。 */
export function channelCapacity(bandKhz: number, snr0Db: number): number {
  const density = 10 ** (snr0Db / 10) * CHANNEL_REF_KHZ;
  return bandKhz * Math.log2(1 + density / bandKhz);
}

/** 无限带宽极限 C∞ = S/N0 · log2(e) ≈ 1.4427·S/N0。 */
export function channelLimit(snr0Db: number): number {
  return 10 ** (snr0Db / 10) * Math.log2(Math.E);
}

function computeChannel(params: Record<string, number>): CourseView {
  // 滑杆本身是整数步进，但题设带过来的 preset 允许小数（5 kHz＋30 dB 折算是 36.99 dB），
  // 这里只夹范围、不取整，否则「左栏 49.8 / 右栏 49.9」会被静默改数。
  const snr0Db = Math.min(40, Math.max(0, params.snr0Db ?? 20));
  const bandIndex = Math.min(
    CHANNEL_BANDS.length - 1,
    Math.max(0, Math.round(params.bandIndex ?? 3)),
  );
  const band = CHANNEL_BANDS[bandIndex];
  const limit = channelLimit(snr0Db);

  const curve: Array<[number, number]> = [];
  for (let i = 0; i < CHANNEL_POINTS; i += 1) {
    // 横轴按 log10 均匀取点，0.1 kHz 到 1000 kHz 共四个数量级。
    const b = 0.1 * 10 ** ((4 * i) / (CHANNEL_POINTS - 1));
    curve.push([b, channelCapacity(b, snr0Db)]);
  }

  const capacity = channelCapacity(band, snr0Db);
  const efficiency = capacity / band;
  const share = (capacity / limit) * 100;
  const failed = band >= 1000;

  const readouts: CourseReadout[] = [
    {
      label: "容量 C（kbit/s）",
      value: `${capacity.toFixed(2)} kbit/s`,
      hint: `理论上 C = B·log2(1 + S/(N0·B))，B = ${band} kHz；SNR₀ = ${snr0Db} dB 折算成 S/N0 = ${(10 ** (snr0Db / 10)).toFixed(0)} kHz。`,
      warn: false,
    },
    {
      label: "频谱效率 C/B（bit/s/Hz）",
      value: `${efficiency.toFixed(3)} bit/s/Hz`,
      hint: "每赫兹每秒搬多少比特；带宽越大，这个数掉得越狠。",
      warn: false,
    },
    {
      label: "占无限带宽极限",
      value: `${share.toFixed(1)} %`,
      hint: `极限 C∞ = 1.4427·S/N0 = ${limit.toFixed(1)} kbit/s；百分比越接近 100%，越说明再宽的带宽也换不来更多容量。`,
      warn: failed,
    },
  ];

  let conclusion: string;
  if (failed) {
    conclusion = `带宽不是免费的：SNR₀ 固定时容量有硬天花板 ${limit.toFixed(1)} kbit/s（1.4427·S/N0），再宽的带宽也只是逼近它。想真涨容量，只能提信噪比或者多点几根天线。`;
  } else if (band <= 1) {
    conclusion = `1 kHz 下容量 ${capacity.toFixed(2)} kbit/s、频谱效率 ${efficiency.toFixed(2)} bit/s/Hz；把带宽放大一千倍到 1 MHz，容量只到 ${channelCapacity(1000, snr0Db).toFixed(1)} kbit/s，离天花板 ${limit.toFixed(1)} kbit/s 还差一点，频谱效率只剩 ${(channelCapacity(1000, snr0Db) / 1000).toFixed(2)}——宽带宽的每一赫兹都在打折。`;
  } else {
    conclusion = `带宽拉到 ${band} kHz，容量 ${capacity.toFixed(1)} kbit/s，只占极限的 ${share.toFixed(1)}%；频谱效率已经掉到 ${efficiency.toFixed(3)} bit/s/Hz。`;
  }

  return {
    series: [
      { name: "容量 C(B)", color: "#5ad1a5", points: curve },
      {
        name: "当前带宽",
        color: "#e0a45c",
        marker: true,
        points: [[band, capacity]],
      },
    ],
    guides: [
      {
        y: limit,
        label: `C∞ = ${limit.toFixed(1)} kbit/s：带宽再大也超不过它`,
      },
    ],
    xLabel: "带宽 B（kHz，对数刻度）",
    yLabel: "容量 C（kbit/s）",
    logX: true,
    readouts,
    conclusion,
    failed,
  };
}

/* ---------- 第 13 章：一阶数字锁相环凭什么把相位误差抹平 ---------- */

// 种子写死在文件顶：同一条曲线每次打开都一样，截图和结论才对得上。
const PLL_SEED = 20261112;
const PLL_STEPS = 60;
const PLL_BAND = 0.02;
const PLL_GHOSTS = 40;

const pllGainParam: CourseParam = {
  key: "k",
  label: "环路增益 K",
  min: 0.05,
  max: 2.5,
  step: 0.05,
  unit: "",
};

const pllThetaParam: CourseParam = {
  key: "theta0",
  label: "初始相位误差 θ₀",
  min: 0.1,
  max: 3,
  step: 0.1,
  unit: "弧度",
};

const pllNoiseParam: CourseParam = {
  key: "sigma",
  label: "每步相位噪声 σ",
  min: 0,
  max: 0.3,
  step: 0.01,
  unit: "弧度",
};

// 一阶环的全部内容就是这一行：θ(n+1) = θ(n) − K·sin θ(n) + σ·w。
// 不写成小角度近似，也不加阻尼项——「增益决定收敛」这件事就藏在原式的 sin 里。
export function pllStep(
  theta: number,
  gain: number,
  sigma: number,
  noise: number,
): number {
  return theta - gain * Math.sin(theta) + sigma * noise;
}

/** 跑一条轨迹，返回 n = 0…steps 共 steps+1 个相位误差。 */
export function pllTrace(
  gain: number,
  theta0: number,
  sigma: number,
  seed: number,
  steps = PLL_STEPS,
): number[] {
  const rng = createRng(seed);
  const trace: number[] = [theta0];
  let theta = theta0;
  for (let n = 0; n < steps; n += 1) {
    theta = pllStep(theta, gain, sigma, rng.gauss());
    trace.push(theta);
  }
  return trace;
}

/** 收敛步数：首次进入 ±0.02 且之后不再离开的那一步；一直没进来就返回 null。 */
export function pllLockStep(trace: number[]): number | null {
  // 停在最后一步不算「进去过」：得留一步在后面确认它真的没再出来。
  for (let i = 1; i < trace.length - 1; i += 1) {
    if (Math.abs(trace[i]) > PLL_BAND) continue;
    let stays = true;
    for (let j = i + 1; j < trace.length; j += 1) {
      if (Math.abs(trace[j]) > PLL_BAND) {
        stays = false;
        break;
      }
    }
    if (stays) return i;
  }
  return null;
}

/** 最后 10 步 |θ| 的平均：这就是「稳态」在屏幕上的样子。 */
/**
 * 理论稳态残余（RMS）。
 *
 * 每步灌 σ 的白噪声、环路以 1−K 的乘数往回拉，稳态方差是 σ² / (2K − K²)，
 * 开方就是 RMS；σ = 0 时当然是 0。K ≥ 2 时环路把误差放大，稳态不存在，返回 null。
 */
export function pllTheoryResidual(gain: number, sigma: number): number | null {
  if (!(gain > 0) || gain >= 2) return null;
  if (sigma === 0) return 0;
  return sigma / Math.sqrt(2 * gain - gain * gain);
}

/** 理论值的显示口径：0 报 0.000，发散报字符串，其余三位小数。 */
export function pllTheoryText(gain: number, sigma: number): string {
  const theory = pllTheoryResidual(gain, sigma);
  return theory === null ? "发散，无稳态" : theory.toFixed(3);
}

export type PllVerdict = "锁住" | "未收敛" | "残余过大" | "发散";

/**
 * 判定：K ≥ 2 直接判发散；否则看末段——末 10 步平均 |θ| 比前 10 步还在掉超过
 * 15% 就算还没收敛；稳住了再看残余是否落在 max(3×理论, 0.02) 以内。
 */
export function pllVerdict(
  gain: number,
  trace: number[],
  sigma: number,
): PllVerdict {
  const theory = pllTheoryResidual(gain, sigma);
  if (theory === null) return "发散";
  const tail = pllResidual(trace, 10);
  // 已经在允许带里就别再问「还掉不掉」：K < 1 时误差本来就按 1−K 的乘数一直
  // 指数下降，拿下降率当判据会把已经进带的默认档也判成未收敛。
  if (tail <= Math.max(3 * theory, 0.02)) return "锁住";
  const prev = pllResidual(trace.slice(0, -10), 10);
  return prev > 0 && (prev - tail) / prev > 0.15 ? "未收敛" : "残余过大";
}

export function pllResidual(trace: number[], tail = 10): number {
  const slice = trace.slice(Math.max(0, trace.length - tail));
  return slice.reduce((sum, v) => sum + Math.abs(v), 0) / slice.length;
}

function computePll(params: Record<string, number>): CourseView {
  // 三个参数都带默认值：compute({}) 与 compute(defaults) 必须逐字相等。
  // 少了 ?? 就是 NaN，夹紧之后变成 min/max 的怪值，判据还会把环路判成发散——
  // 一个没传参数的调用不该让整页变红。
  const gain = Math.min(
    pllGainParam.max,
    Math.max(pllGainParam.min, params.k ?? 0.6),
  );
  const theta0 = Math.min(
    pllThetaParam.max,
    Math.max(pllThetaParam.min, params.theta0 ?? 2),
  );
  const sigma = Math.min(
    pllNoiseParam.max,
    Math.max(pllNoiseParam.min, params.sigma ?? 0),
  );

  const trace = pllTrace(gain, theta0, sigma, PLL_SEED);
  const lockStep = pllLockStep(trace);
  const residual = pllResidual(trace);
  const multiplier = 1 - gain;
  const theoryText = pllTheoryText(gain, sigma);
  const verdict = pllVerdict(gain, trace, sigma);
  const residualBand = Math.max(
    3 * (pllTheoryResidual(gain, sigma) ?? 0),
    0.02,
  );

  // 淡迹线先入数组、主迹线最后画，读数的这一条才压在最上面。
  const series: CourseSeries[] = [];
  if (sigma > 0) {
    for (let g = 0; g < PLL_GHOSTS; g += 1) {
      const ghost = pllTrace(gain, theta0, sigma, PLL_SEED + 101 * (g + 1));
      series.push({
        name: "同参数的另一条轨迹",
        color: "#5d7f95",
        quiet: true,
        points: ghost.map((v, n) => [n, v] as [number, number]),
      });
    }
  }
  series.push({
    name: "相位误差 θ(n)",
    color: "#5ad1a5",
    points: trace.map((v, n) => [n, v] as [number, number]),
  });

  const readouts: CourseReadout[] = [
    {
      label: "末段残余（实测 / 理论）",
      value: `${residual.toFixed(3)} / ${theoryText}`,
      hint: "实测取第 51–60 步 |θ| 的平均；理论是噪声下的稳态残余 RMS，不是零——σ = 0 时才是 0.000，σ > 0 时是 σ/√(2K−K²)，K ≥ 2 时环路发散、没有稳态。",
      warn: verdict !== "锁住",
    },
    {
      label: "收敛步数",
      value: lockStep === null ? "—" : `${lockStep}`,
      hint: "首次进入 ±0.02 弧度、并且之后不再离开的那一步；小角度下 θ(n+1) ≈ (1−K)·θ(n)，误差每步乘上 1−K。",
      warn: lockStep === null,
    },
    {
      label: "锁定判定",
      value: verdict,
      hint: `K ≥ 2 直接判发散；否则末 10 步平均 |θ| 比前 10 步还在掉超过 15% 算未收敛；稳住了且不超过 max(3×理论, 0.02) = ${residualBand.toFixed(3)} 算锁住，超了算残余过大。当前 K = ${gain.toFixed(2)}，误差乘数 1−K = ${multiplier.toFixed(2)}。这一屏是一阶数字锁相环的抽象模型：对应教材 13.2 载波同步与 13.3 码元同步里的环路，教材没有同名小节，这里只演示一件事——增益决定收不收敛、噪声决定残余多大。`,
      warn: verdict !== "锁住",
    },
  ];

  let conclusion: string;
  if (verdict === "发散") {
    conclusion = `K = ${gain.toFixed(2)} 时 |1−K| = ${Math.abs(multiplier).toFixed(2)} > 1，一阶环把相位误差越放越大：θ 在正负之间来回摆、摆幅还在长，60 步走完根本没进 ±0.02 的判定带。增益越过 2，环路把误差放大而不是抹平，锁相环不是随便给个增益就能锁上——这种参数下连稳态残余都不存在，理论值只能写「发散」。`;
  } else if (verdict === "未收敛") {
    conclusion = `K = ${gain.toFixed(2)} 时 |1−K| = ${Math.abs(multiplier).toFixed(2)} < 1，收是收敛的，但每步只抹掉 ${(100 * gain).toFixed(0)}% 的误差，末 10 步平均还在往下掉——60 步后还剩 ${residual.toFixed(3)} 弧度，判定带外。增益太小不是锁不上，是 60 步里来不及锁。`;
  } else if (verdict === "残余过大") {
    conclusion = `K = ${gain.toFixed(2)} 时环路是收敛的，但噪声一直灌进来：末 10 步平均残余 ${residual.toFixed(3)} 弧度，超过 max(3×理论 ${theoryText}，0.02) = ${residualBand.toFixed(3)} 的允许带。稳态残余的理论值是 σ/√(2K−K²)，不是零——要压小它，只能减小 σ 或者换更大的 K。`;
  } else {
    conclusion = `接收端和解调端各自有一个时钟，相位对不上，判出来的符号就整段错位——所以要先追相位，再谈判决。K = ${gain.toFixed(2)} 时误差乘数 1−K = ${multiplier.toFixed(2)}，θ₀ = ${theta0.toFixed(2)} 弧度在第 ${lockStep} 步就落进 ±0.02，60 步后只剩 ${residual.toFixed(3)}。一阶环的好处就是这个乘数能一眼算出来：|1−K| < 1，也就是 0 < K < 2，才收敛。`;
    if (sigma > 0) {
      conclusion += ` 现在叠了 σ = ${sigma.toFixed(2)} 弧度的每步噪声，误差收不到 0，只在 0 附近来回抖——背景那 40 条淡迹线就是同一参数下的另外 40 次实验。`;
    }
  }

  return {
    series,
    xLabel: "迭代次数 n",
    yLabel: "相位误差 θ（弧度）",
    guides: [
      { y: PLL_BAND, label: `±${PLL_BAND.toFixed(2)} 弧度：判定带的上下沿` },
      { y: -PLL_BAND, label: "" },
    ],
    readouts,
    conclusion,
    failed: verdict !== "锁住",
  };
}

export const COURSE_CHAPTERS: CourseChapter[] = [
  {
    no: 1,
    title: "绪论",
    implemented: true,
    reason: "",
    question: "一个几乎必然发生的事件，告诉你的信息为什么几乎为零？",
    params: [infoProbParam, infoSampleParam, infoBasisParam],
    defaults: { p: 0.5, sample: 3, basis: 0 },
    failPreset: { p: 0.99, sample: 3, basis: 1 },
    compute: computeInfo,
  },
  {
    no: 2,
    title: "确知信号",
    implemented: true,
    reason: "",
    question: "同一个自相关，为什么能量信号只开一个峰、周期功率信号开一串？",
    params: [tauParam, shapeParam, kindParam],
    defaults: { tau: 1.5, shape: 0, kind: 0 },
    failPreset: { tau: 1.5, shape: 0, kind: 2 },
    compute: computeSignal,
  },
  {
    no: 3,
    title: "随机过程",
    implemented: true,
    reason: "",
    question: "随手抓一条曲线，凭什么代表整个过程？",
    params: [procKindParam, procTimeParam, procCountParam],
    defaults: { kind: 0, timeIndex: 3, k: 100 },
    failPreset: { kind: 2, timeIndex: 3, k: 100 },
    compute: computeProcess,
  },
  {
    no: 4,
    title: "信道",
    implemented: true,
    reason: "",
    labs: [{ label: "OFDM 实验台", href: "#/ofdm" }],
    question: "带宽翻十倍，信道容量为什么翻不了十倍？",
    params: [channelSnrParam, channelBandParam],
    defaults: { snr0Db: 20, bandIndex: 3 },
    failPreset: { snr0Db: 20, bandIndex: 12 },
    compute: computeChannel,
  },
  {
    no: 5,
    title: "模拟调制系统",
    implemented: true,
    reason: "",
    question: "调制度超过 1 之后，包络检波为什么就认不出原来的波形了？",
    params: [modeParam, mParam, betaParam, snrParam],
    defaults: { mode: 0, m: 0.6, beta: 2, snrIn: 25 },
    failPreset: { mode: 0, m: 1.4, beta: 2, snrIn: 25 },
    compute: computeModulation,
  },
  {
    no: 6,
    title: "数字基带传输系统",
    implemented: true,
    reason: "",
    question: "滚降系数压到很小、采样又偏了一点，眼图为什么就闭上了？",
    params: [alphaParam, eyeSnrParam, multipathParam, timingParam],
    defaults: { alpha: 0.35, eyeSnrDb: 20, multipath: 0, timing: 0 },
    failPreset: { alpha: 0.05, eyeSnrDb: 20, multipath: 0, timing: 0.45 },
    compute: computeEye,
  },
  {
    no: 7,
    title: "数字带通传输系统",
    implemented: true,
    reason: "",
    question:
      "同样的比特率，为什么 2PSK 比 2FSK 少用 3 dB 就能达到同样的误码率？",
    params: [bandSchemeParam, bandEbn0Param, bandPhaseParam],
    defaults: { scheme: 2, ebn0Db: 8, phaseDeg: 0 },
    failPreset: { scheme: 2, ebn0Db: 8, phaseDeg: 45 },
    compute: computeBandpass,
  },
  {
    no: 8,
    title: "新型数字带通调制技术",
    implemented: true,
    question: "同样的带宽，为什么 64QAM 能多传 50% 的比特，却要多花几 dB？",
    reason: "",
    labs: [
      { label: "QAM 实验台", href: "#/qam" },
      { label: "OFDM 实验台", href: "#/ofdm" },
    ],
    params: [qamModParam, qamEbn0Param, qamAlphaParam],
    defaults: { mod: 1, ebn0Db: 12, alpha: 0.35 },
    failPreset: { mod: 3, ebn0Db: 12, alpha: 0.35 },
    compute: computeQam,
  },
  {
    no: 9,
    title: "数字信号的最佳接收",
    implemented: true,
    reason: "",
    question: "换一种波形，匹配滤波器的输出信噪比为什么一点不变？",
    params: [matchWaveParam, matchDtParam, matchEbn0Param],
    defaults: { wave: 0, dt: 0, ebn0Db: 8 },
    failPreset: { wave: 0, dt: 0.4, ebn0Db: 8 },
    compute: computeMatch,
  },
  {
    no: 10,
    title: "信源编码",
    implemented: true,
    reason: "",
    question: "抽样率降到 2 倍最高频率以下，频谱里多出来的那些东西是什么？",
    params: [fsParam, bitsParam, compandParam],
    defaults: { fs: 4, bits: 8, compand: 0 },
    failPreset: { fs: 1.2, bits: 8, compand: 0 },
    compute: computeSource,
  },
  {
    no: 11,
    title: "差错控制编码",
    implemented: true,
    reason: "",
    labs: [{ label: "卷积码实验台", href: "#/conv" }],
    question: "多传 3 个校验位，为什么只能纠 1 位错？——而且错 2 位比不纠还糟？",
    params: [hamLevelParam, hamErrorsParam],
    defaults: { level: 0, errors: 1 },
    failPreset: { level: 0, errors: 2 },
    compute: computeHamming,
  },
  {
    no: 12,
    title: "正交编码与伪随机序列",
    implemented: true,
    reason: "",
    question: "m 序列的自相关，为什么只有 1 和 −1/N 两个值？",
    params: [mseqLevelParam, mseqTauParam, mseqTapsParam],
    defaults: { level: 3, tau: 0, taps: 0 },
    failPreset: { level: 3, tau: 0, taps: 1 },
    compute: computeMseq,
  },
  {
    no: 13,
    title: "同步原理",
    implemented: true,
    reason: "",
    question: "相位差着半个符号，环路凭什么自己追上去？",
    params: [pllGainParam, pllThetaParam, pllNoiseParam],
    defaults: { k: 0.6, theta0: 2, sigma: 0 },
    failPreset: { k: 2.4, theta0: 2, sigma: 0 },
    compute: computePll,
  },
];

/** 有深度实验台的章号，页面左树打 ●。 */
export const DEEP_LAB_CHAPTERS = [4, 8, 11];

export function chapterByNo(no: number): CourseChapter | undefined {
  return COURSE_CHAPTERS.find((c) => c.no === no);
}

/** 知识点专属模型的类别：一条注册项用哪一种，就调哪一种。 */
/* ---------- 第 8 章三条知识点：滚降换带宽、每上一阶的代价、实测点漂不漂 ---------- */

/** 8-rolloff 的符号率固定 10 kBd：只让滚降一个变量动，带宽的变化才归因得清。 */
const ROLLOFF_RATE_KHZ = 10;
/** 实做滤波器的频谱模板：−60 dB 占用带宽不得超过理论值的 15%。 */
const ROLLOFF_BUDGET = 1.15;
/** 每上一阶的工程预算：同一条误码率上多花的 dB 不该超过它。 */
const QAM_STEP_BUDGET_DB = 4;

/**
 * 理论占用带宽是 (1+α)·Rs，实做的滤波器抽头有限（这里截断到 ±16 符号），
 * 滚降压得越狠，截断造成的旁瓣越压不下去，−60 dB 边沿反而撑得越远。
 */
function rolloffBandwidth(
  alpha: number,
  rateKhz: number,
): { theory: number; measured: number } {
  const sps = 32;
  const size = 4096;
  const mag = cachedSpectrum(alpha);
  const peak = Math.max(...mag);
  const binKhz = (rateKhz * sps) / size;
  const cut = peak * 1e-3;
  let edge = 1;
  while (edge < mag.length - 1 && mag[edge] > cut) edge += 1;
  return { theory: (1 + alpha) * rateKhz, measured: 2 * edge * binKhz };
}

/** 8-rolloff：占用带宽（kHz）随 α 的走势 + 「理论 / 实测 / 余量」三个读数。 */
function computeRolloffBw(params: Record<string, number>): CourseView {
  const alpha = Math.min(
    1,
    Math.max(0.05, Math.round((params.alpha ?? 0.35) * 20) / 20),
  );
  const now = rolloffBandwidth(alpha, ROLLOFF_RATE_KHZ);
  const budget = now.theory * ROLLOFF_BUDGET;
  const overRatio = now.measured / now.theory;
  const overBudget = now.measured > budget;
  const marginPct = ((budget - now.measured) / budget) * 100;

  // 曲线：α 从 0.05 到 1 扫一遍，理论一条、实测一条，滑块落点就是两条线的间距。
  // 七档够画出趋势：DFT 是 O(N²)，再细就是拿全量变换换像素。
  const grid = [0.05, 0.1, 0.2, 0.35, 0.5, 0.75, 1];
  const theoryLine: [number, number][] = grid.map((value) => [
    value,
    rolloffBandwidth(value, ROLLOFF_RATE_KHZ).theory,
  ]);
  const measuredLine: [number, number][] = grid.map((value) => [
    value,
    rolloffBandwidth(value, ROLLOFF_RATE_KHZ).measured,
  ]);
  const series: CourseSeries[] = [
    { name: "理论占用带宽 (1+α)·Rs", color: "#7fb3d5", points: theoryLine },
    {
      name: "实测占用带宽（−60 dB 边沿）",
      color: "#e0a45c",
      points: measuredLine,
    },
    {
      name: "当前档",
      color: "#c58bf0",
      marker: true,
      points: [[alpha, now.measured]],
    },
  ];

  const readouts: CourseReadout[] = [
    {
      label: "占用带宽（理论值）",
      value: `${now.theory.toFixed(1)} kHz`,
      hint: `(1+α)·Rs = ${(1 + alpha).toFixed(2)} × ${ROLLOFF_RATE_KHZ} kBd；这就是滚降要付的那笔带宽。`,
      warn: false,
    },
    {
      label: "占用带宽（实测值）",
      value: `${now.measured.toFixed(1)} kHz`,
      hint: `截断到 ±16 符号后按 −60 dB 边沿量，比理论多 ${((overRatio - 1) * 100).toFixed(0)}%。`,
      warn: overBudget,
    },
    {
      label: "带宽预算余量",
      value: `${marginPct >= 0 ? "" : "超 "}${Math.abs(marginPct).toFixed(0)}%`,
      hint: `把占用带宽顶到理论值的 ${ROLLOFF_BUDGET} 倍以内算过；现在实测 ${now.measured.toFixed(1)} kHz、上限 ${budget.toFixed(1)} kHz。`,
      warn: overBudget,
    },
  ];

  let conclusion: string;
  if (overBudget) {
    conclusion = `α 压到 ${alpha.toFixed(2)}，理论只要 ${now.theory.toFixed(1)} kHz，实做出来的边沿却撑到 ${now.measured.toFixed(1)} kHz（超预算 ${Math.abs(marginPct).toFixed(0)}%）：滚降不是白压的，抽头一有限，旁瓣就把带宽还回去了。`;
  } else {
    conclusion = `α=${alpha.toFixed(2)} 时理论 ${now.theory.toFixed(1)} kHz、实测 ${now.measured.toFixed(1)} kHz，落在 ${ROLLOFF_BUDGET} 倍的模板里。滚降换的是带宽，α 越大占得越宽、旁瓣越低，两头都得付账。`;
  }

  return {
    series,
    xLabel: "滚降系数 α",
    yLabel: "占用带宽（kHz）",
    readouts,
    conclusion,
    failed: overBudget,
  };
}

/** 8-penalty：同一条误码率上，16QAM 比 QPSK、64QAM 比 16QAM 各多要几 dB。 */
function computeQamPenalty(params: Record<string, number>): CourseView {
  const mod = Math.min(3, Math.max(0, Math.round(params.mod ?? 1)));
  const targetBer = 1e-5;
  const gamma4 = qamGammaFor(4, targetBer);
  const gamma16 = qamGammaFor(16, targetBer);
  const gamma64 = qamGammaFor(64, targetBer);
  const gamma256 = qamGammaFor(256, targetBer);
  const step16 = 10 * Math.log10(gamma16 / gamma4);
  const step64 = 10 * Math.log10(gamma64 / gamma16);
  const step256 = 10 * Math.log10(gamma256 / gamma64);
  const stepNow =
    mod === 1 ? step16 : mod === 2 ? step64 : mod === 3 ? step256 : 0;
  const overBudget = stepNow > QAM_STEP_BUDGET_DB;

  // 曲线：目标误码率从 1e-6 到 1e-2，横轴取 10 的幂，两条「每上一阶多要几 dB」。
  const berGrid = Array.from({ length: 21 }, (_, i) => -6 + i * 0.2);
  const line16: [number, number][] = berGrid.map((lg) => {
    const ber = 10 ** lg;
    return [lg, 10 * Math.log10(qamGammaFor(16, ber) / qamGammaFor(4, ber))];
  });
  const line64: [number, number][] = berGrid.map((lg) => {
    const ber = 10 ** lg;
    return [lg, 10 * Math.log10(qamGammaFor(64, ber) / qamGammaFor(16, ber))];
  });
  const series: CourseSeries[] = [
    { name: "16QAM 比 QPSK", color: "#7fb3d5", points: line16 },
    { name: "64QAM 比 16QAM", color: "#e0a45c", points: line64 },
    {
      name: "当前档",
      color: "#c58bf0",
      marker: true,
      points: [[Math.log10(targetBer), stepNow]],
    },
  ];

  const readouts: CourseReadout[] = [
    {
      label: "16QAM 比 QPSK（同 BER=1e-5）",
      value: `${step16.toFixed(2)} dB`,
      hint: `QPSK 要的 Eb/N0 ×${(gamma16 / gamma4).toFixed(2)}；每赫兹多传一倍比特，代价就这 ${step16.toFixed(2)} dB。`,
      warn: false,
    },
    {
      label: "64QAM 比 16QAM（同 BER=1e-5）",
      value: `${step64.toFixed(2)} dB`,
      hint: `教材按每比特 3 dB 粗估成 6 dB，方形星座精确算是 ${step64.toFixed(2)} dB——粗估高了一截。`,
      warn: false,
    },
    {
      label: "当前档比上一档",
      value: `${stepNow.toFixed(2)} dB`,
      hint: `工程预算每上一阶 ${QAM_STEP_BUDGET_DB} dB；超了就说明这一阶在这个链路预算里买不起。`,
      warn: overBudget,
    },
  ];

  let conclusion: string;
  if (overBudget) {
    conclusion = `从 ${QAM_LABELS[mod - 1]} 升到 ${QAM_LABELS[mod]}，同一条 1e-5 要多花 ${stepNow.toFixed(2)} dB，超过每上一阶 ${QAM_STEP_BUDGET_DB} dB 的预算：多传的那些比特是拿信噪比硬换的，链路没余量就撑不住。`;
  } else {
    conclusion = `16QAM 只比 QPSK 多要 ${step16.toFixed(2)} dB，64QAM 再往上一阶是 ${step64.toFixed(2)} dB——都不是教材粗估的 6 dB，但每上一阶都要真金白银。`;
  }

  return {
    series,
    xLabel: "目标误码率（log₁₀）",
    yLabel: "同误码率下多要的 dB",
    readouts,
    conclusion,
    failed: overBudget,
  };
}

/** 8-mc：20000 个符号的实测点，按「偏离理论线多少倍」判它还在不在线上。 */
function computeQamMonteCarlo(params: Record<string, number>): CourseView {
  const mod = Math.min(3, Math.max(0, Math.round(params.mod ?? 1)));
  const ebn0Db = Math.min(20, Math.max(0, Math.round(params.ebn0Db ?? 12)));
  const order = QAM_ORDERS[mod];
  const theory = qamTheory(order, ebn0Db);
  const shot = shootQam(order, ebn0Db);
  const ratio = theory > 0 ? shot.ber / theory : 1;
  const drifted = shot.ber > 0 && (ratio > 1.4 || ratio < 0.7);
  // 伯努利抽样的相对标准差：1/sqrt(错数)，给「这个偏离量算不算大」一个尺子。
  const relSigma = shot.ber > 0 ? 1 / Math.sqrt(shot.ber * shot.bits) : 0;
  const band3 = 3 * relSigma * 100;

  const series: CourseSeries[] = [
    {
      name: `${QAM_LABELS[mod]} 理论`,
      color: QAM_COLORS[mod],
      points: Array.from(
        { length: QAM_POINTS },
        (_, i) => [i, qamTheory(order, i)] as [number, number],
      ),
    },
    {
      name: `${QAM_LABELS[mod]} 实测（${QAM_SAMPLES} 符号）`,
      color: "#c58bf0",
      marker: true,
      points: [[ebn0Db, shot.ber]],
    },
  ];

  const readouts: CourseReadout[] = [
    {
      label: "理论误码率",
      value: exponent(theory),
      hint: `方形星座近似式在 ${ebn0Db} dB 给出的期望值；曲线就是它画的。`,
      warn: false,
    },
    {
      label: "实测误码率（20000 符号）",
      value: shot.ber === 0 ? "0（本批没出错）" : exponent(shot.ber),
      hint: `${shot.errors} / ${shot.bits} 比特判错；本批种子固定，同一档重跑逐位相同。`,
      warn: drifted,
    },
    {
      label: "偏离倍数（实测 / 理论）",
      value: shot.ber === 0 ? "无错可除" : `${ratio.toFixed(2)} 倍`,
      hint: `3σ 抽样带 ±${band3.toFixed(1)}%；倍数是看「点还在不在线上」，不是看绝对值对不对。`,
      warn: drifted,
    },
  ];

  let conclusion: string;
  if (drifted) {
    conclusion = `${ebn0Db} dB 下实测 ${exponent(shot.ber)}，比理论 ${exponent(theory)} 高 ${((ratio - 1) * 100).toFixed(0)}%，早就出了 ±${band3.toFixed(1)}% 的抽样带：低信噪比时最近邻近似不再贴脸，实测点就这么被顶离理论线。`;
  } else {
    conclusion = `${ebn0Db} dB 下实测 ${exponent(shot.ber)} 对理论 ${exponent(theory)}，偏离 ${ratio.toFixed(2)} 倍，落在 ±${band3.toFixed(1)}% 的抽样带里——两万个符号的实测点，是拿偏离量而不是绝对值在给理论线背书。`;
  }

  return {
    series,
    xLabel: "Eb/N0（dB）",
    yLabel: "误码率 Pb",
    logY: true,
    readouts,
    conclusion,
    failed: drifted,
  };
}

/* ---------- 第 9 章四条知识点的模型：同一套匹配滤波，四种问法 ---------- */

/**
 * 第 9 章知识点自己的滑块：只在知识点入口出现，不进章参数表。
 *
 * 「匹配滤波还是矩形滤波」不是物理参数，是这台仪器换成哪只滤波器——放在知识点
 * 的 `controls` 里，章那层仍然是 wave / dt / ebn0Db 三个滑块。
 */
const matchFilterParam: CourseParam = {
  key: "mfKind",
  label: "接收滤波器",
  min: 0,
  max: 1,
  unit: "",
  step: 1,
  options: ["匹配滤波", "矩形滤波"],
};

/** 三种波形的归一化自相关解析式，用来和数值相关对拍。 */
function matchCorrTheory(wave: number, tau: number): number {
  const d = Math.min(1, Math.abs(tau));
  if (wave === 1) return (1 - d) ** 2 * (1 + d / 2);
  if (wave === 2)
    return (1 - d) * Math.cos(Math.PI * d) + Math.sin(Math.PI * d) / Math.PI;
  return 1 - d;
}

/** 9-wave：三种波形的匹配滤波输出叠在一起，峰值信噪比只认能量。 */
function computeMatchWave(params: Record<string, number>): CourseView {
  const ebn0Db = Math.min(12, Math.max(0, Math.round(params.ebn0Db ?? 8)));
  const wave = Math.min(2, Math.max(0, Math.round(params.wave ?? 0)));
  const gamma = 10 ** (ebn0Db / 10);
  const refDb = 10 * Math.log10(2 * gamma);
  const energies = MATCH_WAVES.map((_, index) => matchEnergy(index));
  const snrDb = energies.map((energy) => 10 * Math.log10(2 * energy * gamma));
  const drift = Math.abs(snrDb[wave] - refDb);

  const series: CourseSeries[] = MATCH_WAVES.map((name, index) => ({
    name: `${name}（能量 ${energies[index].toFixed(3)}，峰值 ${snrDb[index].toFixed(1)} dB）`,
    color: index === wave ? MATCH_COLORS[index] : MATCH_DIM[index],
    bold: index === wave,
    quiet: index !== wave,
    points: Array.from({ length: MATCH_POINTS }, (_, i) => {
      const tau = -1 + (2 * i) / (MATCH_POINTS - 1);
      return [tau, energies[index] * matchCorr(index, tau)] as [number, number];
    }),
  }));

  const readouts: CourseReadout[] = [
    { label: "峰值信噪比（单位能量理论）", value: `${refDb.toFixed(1)} dB` },
    {
      label: "峰值信噪比（本波形理论）",
      value: `${snrDb[wave].toFixed(1)} dB`,
      warn: drift > 2,
    },
    { label: "波形能量（数值积分）", value: energies[wave].toFixed(3) },
  ];

  const okText =
    drift > 2
      ? `${MATCH_WAVES[wave]}的能量只有 ${energies[wave].toFixed(3)}，峰值信噪比掉到 ${snrDb[wave].toFixed(1)} dB，比单位能量的 ${refDb.toFixed(1)} dB 少了 ${drift.toFixed(1)} dB——差的不是波形，是能量没归一化。`
      : `${MATCH_WAVES[wave]}的能量是 ${energies[wave].toFixed(3)}，峰值信噪比 ${snrDb[wave].toFixed(1)} dB，正好等于 10·log10(2E/N0)；换成另外两种波形，只要能量一样，这个数就不动。峰值只认能量，不认形状。`;

  return {
    series,
    xLabel: "滞后 τ（Ts）",
    yLabel: "归一化相关",
    readouts,
    conclusion: okText,
    failed: drift > 2,
  };
}

/** 9-rho：归一化相关曲线与失配损失曲线共用一条横轴。 */
function computeMatchRho(params: Record<string, number>): CourseView {
  const wave = Math.min(2, Math.max(0, Math.round(params.wave ?? 0)));
  const dt = Math.min(0.5, Math.max(0, Math.round((params.dt ?? 0) * 20) / 20));
  const rho = matchCorr(wave, dt);
  const rhoTheory = matchCorrTheory(wave, dt);
  const lossDb = -20 * Math.log10(Math.max(rho, 1e-6));
  const lossTheory = -20 * Math.log10(Math.max(rhoTheory, 1e-6));

  const points = 41;
  const rhoCurve: [number, number][] = [];
  const lossCurve: [number, number][] = [];
  for (let i = 0; i < points; i += 1) {
    const tau = (0.5 * i) / (points - 1);
    const value = matchCorr(wave, tau);
    rhoCurve.push([tau, value]);
    lossCurve.push([tau, -20 * Math.log10(Math.max(value, 1e-6))]);
  }

  const series: CourseSeries[] = [
    {
      name: `ρ(Δt)（${MATCH_WAVES[wave]}）`,
      color: MATCH_COLORS[wave],
      bold: true,
      points: rhoCurve,
    },
    {
      name: "−20·log10ρ（dB，右轴量级）",
      color: "#ffd166",
      dashed: true,
      points: lossCurve,
    },
  ];

  const readouts: CourseReadout[] = [
    { label: "归一化相关 ρ（理论）", value: rhoTheory.toFixed(3) },
    { label: "归一化相关 ρ（数值）", value: rho.toFixed(3) },
    {
      label: "失配损失（实测 / 理论）",
      value: `${lossDb.toFixed(2)} / ${lossTheory.toFixed(2)} dB`,
      warn: lossDb > 3,
    },
  ];

  const conclusion =
    lossDb > 3
      ? `Δt = ${dt.toFixed(2)} Ts 时 ρ 掉到 ${rho.toFixed(2)}，−20·log10ρ = ${lossDb.toFixed(2)} dB：这 ${lossDb.toFixed(2)} dB 是白送掉的，接收端怎么加放大器都补不回来。`
      : `Δt = ${dt.toFixed(2)} Ts 时 ρ = ${rho.toFixed(2)}，只白送 ${lossDb.toFixed(2)} dB；ρ 这条曲线就是「采样点偏了多少」换算成 dB 损失的全部依据。`;

  return {
    series,
    xLabel: "采样偏移 Δt（Ts）",
    yLabel: "ρ 与失配损失（dB）",
    readouts,
    conclusion,
    failed: lossDb > 3,
  };
}

/** 9-mf：同一输入过匹配滤波器与矩形滤波器，比峰高与峰位。 */
function computeMatchFilter(params: Record<string, number>): CourseView {
  const wave = Math.min(2, Math.max(0, Math.round(params.wave ?? 0)));
  const kind = Math.min(1, Math.max(0, Math.round(params.mfKind ?? 0)));
  const energy = matchEnergy(wave);

  const points = 81;
  const matched: [number, number][] = [];
  const boxcar: [number, number][] = [];
  for (let i = 0; i < points; i += 1) {
    const t = (1.5 * i) / (points - 1);
    matched.push([t, matchCorr(wave, t - 0.5)]);
    // 矩形滤波就是一个宽度为 1 个符号的滑动积分窗：峰高等于波形能量，峰位在符号末尾。
    const upper = Math.min(1, t);
    const lower = Math.max(0, t - 1);
    let sum = 0;
    const step = 1 / MATCH_GRID;
    for (
      let k = Math.floor(lower * MATCH_GRID);
      k < Math.ceil(upper * MATCH_GRID);
      k += 1
    ) {
      sum += matchShape(wave, k * step + step / 2) * step;
    }
    boxcar.push([t, sum / Math.sqrt(Math.max(energy, 1e-9))]);
  }

  const matchedPeak = matched.reduce(
    (best, row) => (row[1] > best[1] ? row : best),
    matched[0],
  );
  const boxPeak = boxcar.reduce(
    (best, row) => (row[1] > best[1] ? row : best),
    boxcar[0],
  );
  const peak = kind === 1 ? boxPeak : matchedPeak;

  const series: CourseSeries[] = [
    {
      name: "匹配滤波输出",
      color: MATCH_COLORS[wave],
      quiet: kind === 1,
      bold: kind === 0,
      points: matched,
    },
    {
      name: "矩形滤波输出（窗宽 1 Ts）",
      color: "#ffd166",
      dashed: true,
      quiet: kind === 0,
      bold: kind === 1,
      points: boxcar,
    },
  ];

  const readouts: CourseReadout[] = [
    { label: "峰值（匹配滤波）", value: "1.000" },
    {
      label: "峰值（当前滤波器）",
      value: peak[1].toFixed(3),
      warn: peak[1] < 0.95,
    },
    { label: "峰值位置", value: `${peak[0].toFixed(2)} Ts` },
  ];

  const conclusion =
    kind === 1
      ? `矩形滤波器的峰高只有 ${boxPeak[1].toFixed(3)}（匹配滤波是 1.000），峰位也挪到 ${boxPeak[0].toFixed(2)} Ts：它积的是「窗里有多少面积」，不管波形本身长什么样，${(100 - boxPeak[1] * 100).toFixed(0)}% 的峰值功率就这么没了。`
      : `匹配滤波的峰高是 1.000、峰位在 ${matchedPeak[0].toFixed(2)} Ts；同一路输入换成矩形滤波器，峰高只剩 ${boxPeak[1].toFixed(3)}（掉 ${(100 - boxPeak[1] * 100).toFixed(0)}%），峰位也挪到 ${boxPeak[0].toFixed(2)} Ts——峰高比的是「输出与输入的相关」，形状不对就掉。`;

  return {
    series,
    xLabel: "时间（Ts）",
    yLabel: "归一化幅度",
    readouts,
    conclusion,
    failed: peak[1] < 0.95,
  };
}

/** 9-ber：理论 Q(√(2γ)) 与 2 万比特蒙特卡洛实测点叠画；判红只看理论误码率是否过了 1e-2。 */
function computeMatchBer(params: Record<string, number>): CourseView {
  const ebn0Db = Math.min(12, Math.max(0, Math.round(params.ebn0Db ?? 8)));
  const gamma = 10 ** (ebn0Db / 10);
  const theory = qFunction(Math.sqrt(2 * gamma));
  const measured = shootMatch(1, ebn0Db);
  const ratio = theory > 0 ? measured / theory : 1;
  const floor = theory > 1e-2;

  const theoryCurve: [number, number][] = [];
  const measuredCurve: [number, number][] = [];
  for (let x = 0; x <= 12; x += 1) {
    const g = 10 ** (x / 10);
    theoryCurve.push([
      x,
      Math.log10(Math.max(qFunction(Math.sqrt(2 * g)), 1e-12)),
    ]);
  }
  for (let x = 0; x <= 12; x += 2) {
    measuredCurve.push([x, Math.log10(Math.max(shootMatch(1, x), 1e-6))]);
  }

  const series: CourseSeries[] = [
    {
      name: "理论 Q(√(2γ))",
      color: "#5ad1a5",
      bold: true,
      points: theoryCurve,
    },
    {
      name: `实测（${MATCH_SAMPLES} 比特蒙特卡洛）`,
      color: "#ffd166",
      dashed: true,
      points: measuredCurve,
    },
  ];

  const readouts: CourseReadout[] = [
    { label: "理论误码率", value: theory.toExponential(2), warn: floor },
    { label: "实测误码率", value: measured.toExponential(2) },
    { label: "偏离倍数（实测 / 理论）", value: `${ratio.toFixed(2)} 倍` },
  ];

  const conclusion = floor
    ? `${ebn0Db} dB 时理论误码率已经涨到 ${theory.toExponential(2)}，差不多每 ${Math.round(1 / theory)} 个比特就错一个，判决基本靠猜。实测 ${measured.toExponential(2)}，与理论差 ${ratio.toFixed(2)} 倍，这点差是 2 万比特的抽样涨落，不是模型误差。`
    : `${ebn0Db} dB 时理论 ${theory.toExponential(2)}、实测 ${measured.toExponential(2)}，相差 ${ratio.toFixed(2)} 倍：Eb/N0 每加 3 dB，误码率往下掉一个量级，曲线上就是往左下走一大格。`;

  return {
    series,
    markerX: ebn0Db,
    markerLabel: `当前 Eb/N0 = ${ebn0Db.toFixed(1)} dB`,
    xLabel: "Eb/N0（dB）",
    yLabel: "log10 误码率",
    readouts,
    conclusion,
    failed: floor,
  };
}

/* ---------- 第 10 章的知识点模型：量化台阶、压扩增益、PCM 码率、差分预测 ---------- */

const SN_QGRID = 8192;

/** 均匀量化（中平型）：把 [-1,1] 均分 levels 档，取每档中点。 */
function quantUniform(value: number, levels: number): number {
  const step = 2 / levels;
  const clipped = Math.max(-1, Math.min(1, value));
  const index = Math.min(levels - 1, Math.floor((clipped + 1) / step));
  return (index + 0.5) * step - 1;
}

function snrOf(signal: number[], noise: number[]): number {
  let ps = 0;
  let pn = 0;
  for (let i = 0; i < signal.length; i += 1) {
    ps += signal[i] * signal[i];
    pn += noise[i] * noise[i];
  }
  if (pn <= 0) return 120;
  return 10 * Math.log10(ps / pn);
}

/** 量化台阶：位数决定台阶粗细，台阶决定噪声地板。 */
function computeQuantStep(params: Record<string, number>): CourseView {
  const bits = Math.round(params.bits ?? 8);
  const levels = 2 ** bits;
  const step = 2 / levels;
  const sine: number[] = [];
  const quant: number[] = [];
  for (let i = 0; i < SN_QGRID; i += 1) {
    const value = Math.sin((2 * Math.PI * i) / 32);
    sine.push(value);
    quant.push(quantUniform(value, levels));
  }
  const error = sine.map((value, i) => value - quant[i]);
  const measured = snrOf(sine, error);
  const theory = 6.02 * bits + 1.76;
  const stepIsCoarse = step / 2 > 0.01;

  const series: CourseSeries[] = [
    {
      name: "原正弦",
      color: "#0f766e",
      points: Array.from(
        { length: 65 },
        (_, i) =>
          [(i / 64) * 2, Math.sin(2 * Math.PI * (i / 32))] as [number, number],
      ),
    },
    {
      name: "量化后（台阶值）",
      color: "#b45309",
      points: Array.from({ length: 65 }, (_, i) => {
        const t = (i / 64) * 2;
        return [t, quantUniform(Math.sin(2 * Math.PI * (i / 32)), levels)] as [
          number,
          number,
        ];
      }),
    },
  ];

  return {
    series,
    xLabel: "时间（周期）",
    yLabel: "归一化幅度",
    readouts: [
      {
        label: "台阶高度",
        value: fixed(step, 4),
        hint: `2/2^${bits}——满量程 2 被切成 ${levels} 档，每档这么高`,
      },
      {
        label: "实测 SQNR",
        value: `${fixed(measured, 1)} dB`,
        hint: "满量程正弦的量化误差功率比（8192 点统计）",
      },
      {
        label: "理论 6.02n+1.76",
        value: `${fixed(theory, 1)} dB`,
        hint: "每多 1 bit 抬 6.02 dB，1.76 是正弦的峰均比",
        answer: true,
      },
      {
        label: "实测 − 理论",
        value: `${fixed(measured - theory, 2)} dB`,
        hint: "靠得越近说明量化误差越接近白、越像公式假设",
        warn: Math.abs(measured - theory) > 3,
      },
      {
        label: "半个台阶",
        value: fixed(step / 2, 4),
        hint: "判决时最多差半个台阶；超过满量程 1% 时，小信号会被整个台阶吃掉",
        warn: stepIsCoarse,
      },
    ],
    problem: `满量程 ±1 V 的正弦用 ${bits} bit 量化：量化台阶多高，量化信噪比又是多少？`,
    steps: [
      `Δ = 2 / 2^n = 2 / 2^${bits} = ${fixed(step, 4)}（满量程 2 V 被切成 ${levels} 档）`,
      `SQNR ≈ 6.02n + 1.76 = 6.02 × ${bits} + 1.76 = ${fixed(theory, 1)} dB`,
      `实测 ${fixed(measured, 1)} dB（8192 点统计），与公式差 ${fixed(measured - theory, 2)} dB`,
    ],
    conclusion: stepIsCoarse
      ? `半个台阶 ${fixed(step / 2, 3)} 已经超过满量程的 1%：弱信号那一段整块落进同一个台阶，SQNR 数字虽然还贴着 ${fixed(theory, 1)} dB 的公式，绝对质量已经不够用——加位数不是为了对公式，是为了把这个台阶压下去。`
      : `半个台阶 ${fixed(step / 2, 4)}，远小于满量程 1%：量化误差近似均匀分布，实测 ${fixed(measured, 1)} dB 与理论 ${fixed(theory, 1)} dB 对得上。`,
    failed: stepIsCoarse,
  };
}

/** 压扩：A 律对小信号更细，代价是大信号被压平。 */
function computeCompandGain(params: Record<string, number>): CourseView {
  const bits = Math.round(params.bits ?? 8);
  const levels = 2 ** bits;
  const amplitude = 0.1;
  const sine: number[] = [];
  const uniformOut: number[] = [];
  const compandOut: number[] = [];
  for (let i = 0; i < SN_QGRID; i += 1) {
    const value = amplitude * Math.sin((2 * Math.PI * i) / 32);
    sine.push(value);
    uniformOut.push(quantUniform(value, levels));
    compandOut.push(aLawExpand(quantUniform(aLawCompress(value), levels)));
  }
  const uniform = snrOf(
    sine,
    sine.map((value, i) => value - uniformOut[i]),
  );
  const companded = snrOf(
    sine,
    sine.map((value, i) => value - compandOut[i]),
  );
  const gain = companded - uniform;
  const companding = Math.round(params.compand ?? 1) === 1;
  // A 律 13 折线：正半轴 8 段，段边界是 2 的负幂；每段再等分 16 个量化级。
  const segBounds = [1 / 128, 1 / 64, 1 / 32, 1 / 16, 1 / 8, 1 / 4, 1 / 2, 1];
  let segIndex = segBounds.length;
  for (let i = 0; i < segBounds.length; i += 1) {
    if (Math.abs(amplitude) < segBounds[i]) {
      segIndex = i + 1;
      break;
    }
  }
  const segStart = segIndex === 1 ? 0 : segBounds[segIndex - 2];
  const segDelta = (segBounds[segIndex - 1] - segStart) / 16;
  const uniformDelta = 2 / levels;
  const deltaRatio = uniformDelta / segDelta;

  const series: CourseSeries[] = [
    {
      name: "线性（不压扩）",
      color: "#94a3b8",
      points: Array.from({ length: 65 }, (_, i) => {
        const x = -1 + (i / 64) * 2;
        return [x, x] as [number, number];
      }),
    },
    {
      name: "A 律压缩曲线（A=87.6）",
      color: "#0f766e",
      points: Array.from({ length: 65 }, (_, i) => {
        const x = -1 + (i / 64) * 2;
        return [x, aLawCompress(x)] as [number, number];
      }),
    },
    {
      name: "输入信号所在的一段",
      color: "#b45309",
      points: Array.from({ length: 33 }, (_, i) => {
        const x = -amplitude + (i / 32) * 2 * amplitude;
        return [x, aLawCompress(x)] as [number, number];
      }),
    },
  ];

  return {
    series,
    xLabel: "输入幅度",
    yLabel: "压缩后幅度",
    readouts: [
      {
        label: "输入幅度",
        value: fixed(amplitude, 2),
        hint: "这里固定用小信号（1/10 满量程）——压扩就是为它准备的",
      },
      {
        label: "均匀量化 SQNR",
        value: `${fixed(uniform, 1)} dB`,
        hint: "小信号只用到几个台阶，噪声占比大",
      },
      {
        label: "A 律压扩 SQNR",
        value: `${fixed(companded, 1)} dB`,
        hint: "压缩后小信号落进更细的台阶",
      },
      {
        label: "压扩增益",
        value: `${fixed(gain, 1)} dB`,
        hint: "同一套编码位数下，只改压扩得到的改善；关掉时这一栏不算数",
        warn: !companding || gain < 6,
      },
      {
        label: "13 折线里落在第几段",
        value: `第 ${segIndex} 段（正半轴共 8 段）`,
        hint: "前两段斜率都是 16，合成一段才叫 13 折线；15 折线前两段斜率不同，折数才多出两段",
        answer: true,
      },
      {
        label: "段内量化间隔",
        value: fixed(segDelta, 5),
        hint: `第 ${segIndex} 段长 ${fixed(segBounds[segIndex - 1] - segStart, 5)}，等分 16 份`,
      },
      {
        label: "比均匀量化细几倍",
        value: `${fixed(deltaRatio, 1)} 倍`,
        hint: `均匀量化间隔 ${fixed(uniformDelta, 5)} = 2 / 2^${bits}`,
      },
    ],
    conclusion: !companding
      ? `压扩关掉了，小信号只剩均匀量化那 ${fixed(uniform, 1)} dB：同样的位数下，小信号比满量程信号少了近 ${fixed(48.5 - uniform, 0)} dB 的信噪比，这就是 8 bit PCM 必须配 A 律的原因。`
      : gain < 6
        ? `压扩开是开了，可这套位数下小信号只抬了 ${fixed(gain, 1)} dB，压扩的细分台阶已经不够用——要么加位数，要么就别指望它救小信号。`
        : `压扩把 ${fixed(amplitude, 2)} 的小信号抬到 ${fixed(companded, 1)} dB，比均匀量化高 ${fixed(gain, 1)} dB——不是白捡的，代价是大信号被压平、动态范围往下让。`,
    failed: !companding || gain < 6,
  };
}

/** PCM 码率：抽样率 × 位数，带宽是它的一半。 */
function computePcmRate(params: Record<string, number>): CourseView {
  const fs = params.fs ?? 4;
  const bits = Math.round(params.bits ?? 8);
  const bitrate = fs * 1000 * bits;
  const band = bitrate / 2;
  const budget = 64000;
  const over = bitrate > budget;

  const series: CourseSeries[] = [
    {
      name: `比特率（${bits} bit/样值）`,
      color: "#0f766e",
      points: Array.from({ length: 36 }, (_, i) => {
        const f = 1 + (i / 35) * 7;
        return [f, f * 1000 * bits] as [number, number];
      }),
    },
    {
      name: "当前档",
      color: "#b45309",
      quiet: true,
      points: [[fs, bitrate]] as Array<[number, number]>,
    },
  ];

  return {
    series,
    xLabel: "抽样率 fs / f_H",
    yLabel: "比特率（bit/s）",
    guides: [{ y: budget, label: "64 kb/s 的一条话音信道" }],
    readouts: [
      {
        label: "比特率",
        value: `${fixed(bitrate / 1000, 1)} kb/s`,
        hint: `fs × n = ${fixed(fs, 1)} kHz × ${bits} bit`,
        warn: over,
      },
      {
        label: "最小带宽",
        value: `${fixed(band / 1000, 2)} kHz`,
        hint: "奈奎斯特意义上，码元率 = 比特率时占带宽的一半",
      },
      {
        label: "每赫兹比特",
        value: `${fixed(bitrate / band, 2)} bit/s/Hz`,
        hint: "二进制 PCM 恒为 2：码元率等于比特率，占用带宽是它的一半",
      },
      {
        label: "离 64 kb/s",
        value: `${fixed((bitrate - budget) / 1000, 1)} kb/s`,
        hint: "正数就是超了",
        warn: over,
      },
    ],
    conclusion: over
      ? `${fixed(bitrate / 1000, 1)} kb/s 已经压过 64 kb/s：要么降抽样率、要么降位数，或者换 A 律 PCM 把位数省下来。`
      : `${fixed(bitrate / 1000, 1)} kb/s，离 64 kb/s 还有 ${fixed((budget - bitrate) / 1000, 1)} kb/s。位数和抽样率一动，码率是乘法涨的。`,
    failed: over,
  };
}

/** 差分预测：相邻样点越像，残差越小，同样的位数就更准。 */
function computeDpcmGain(params: Record<string, number>): CourseView {
  const bits = Math.round(params.bits ?? 8);
  const levels = 2 ** bits;
  const spc = Math.round(params.spc ?? 32);
  const n = 1024;
  /** 一阶差分残差的上界：|x[n]−x[n−1]| ≤ 2·sin(π/spc)，量化器按这个量程设计。 */
  const residualBound = 2 * Math.sin(Math.PI / spc);
  const signal: number[] = [];
  const pcmOut: number[] = [];
  const dpcmOut: number[] = [];
  let recon = 0;
  for (let i = 0; i < n; i += 1) {
    const value = Math.sin((2 * Math.PI * i) / spc);
    signal.push(value);
    pcmOut.push(quantUniform(value, levels));
    const residual = value - recon;
    const quantized =
      quantUniform(residual / residualBound, levels) * residualBound;
    recon += quantized;
    dpcmOut.push(recon);
  }
  const pcmNoise = Math.sqrt(
    signal.reduce((sum, value, i) => sum + (value - pcmOut[i]) ** 2, 0) / n,
  );
  const dpcmNoise = Math.sqrt(
    signal.reduce((sum, value, i) => sum + (value - dpcmOut[i]) ** 2, 0) / n,
  );
  const gain = 20 * Math.log10(pcmNoise / Math.max(dpcmNoise, 1e-12));
  const pcmStep = 2 / levels;
  const dpcmStep = (2 * residualBound) / levels;
  const tooSlow = gain < 6;

  const series: CourseSeries[] = [
    {
      name: "原正弦",
      color: "#0f766e",
      points: Array.from(
        { length: 65 },
        (_, i) =>
          [(i / 64) * 2, Math.sin(2 * Math.PI * (i / 64) * 2)] as [
            number,
            number,
          ],
      ),
    },
    {
      name: "DPCM 重建",
      color: "#b45309",
      points: Array.from(
        { length: 65 },
        (_, i) =>
          [(i / 64) * 2, dpcmOut[Math.round((i / 64) * 2 * spc)] ?? 0] as [
            number,
            number,
          ],
      ),
    },
    {
      name: "PCM 重建",
      color: "#94a3b8",
      quiet: true,
      points: Array.from(
        { length: 65 },
        (_, i) =>
          [(i / 64) * 2, pcmOut[Math.round((i / 64) * 2 * spc)] ?? 0] as [
            number,
            number,
          ],
      ),
    },
  ];

  return {
    series,
    xLabel: "时间（周期）",
    yLabel: "归一化幅度",
    readouts: [
      {
        label: "每周期采样点数",
        value: String(spc),
        hint: "点数越少，相邻样点差得越多，残差上界越大，差分就越不划算",
      },
      {
        label: "残差上界 / 量化台阶",
        value: fixed(dpcmStep, 4),
        hint: `2·sin(π/${spc})/2^${bits}；PCM 的台阶是 ${fixed(pcmStep, 4)}`,
      },
      {
        label: "噪声改善",
        value: `${fixed(gain, 1)} dB`,
        hint: "同样位数下，重建误差比 PCM 好多少",
        warn: tooSlow,
      },
    ],
    conclusion: tooSlow
      ? `每周期只采 ${spc} 点，相邻样点差得太多，残差上界 ${fixed(residualBound, 3)} 已经接近满量程：差分只省下 ${fixed(gain, 1)} dB，不如老老实实提高位数。`
      : `每周期 ${spc} 点，相邻样点高度相关，残差上界只有 ${fixed(residualBound, 3)}；同样 ${bits} bit，重建误差比 PCM 低 ${fixed(gain, 1)} dB——这就是 DPCM 省位数的来路。`,
    failed: tooSlow,
  };
}

/* ---------- 第 11 章三个知识点：桶占用、误纠距离、静默放行 ---------- */

interface HammingScan {
  corrected: number;
  miscorrected: number;
  silent: number;
  total: number;
  /** 解码后离原码字还差几位：纠对记 0，误纠记翻完后剩下的重量，静默记 e。 */
  distances: number[];
}

/** 逐个数重量恰好为 errors 的错误模式，记下解码器的结局。 */
function hammingScan(n: number, m: number, errors: number): HammingScan {
  const out: HammingScan = {
    corrected: 0,
    miscorrected: 0,
    silent: 0,
    total: 0,
    distances: [],
  };
  for (const pattern of combinations([...Array(n).keys()], errors)) {
    const bits = new Array<number>(n).fill(0);
    for (const index of pattern) bits[index] = 1;
    out.total += 1;
    const syndrome = hammingSyndrome(bits, m);
    if (syndrome === 0) {
      if (errors === 0) {
        out.corrected += 1;
        out.distances.push(0);
      } else {
        // 校正子是 0 等于「没算错」——收端原封不动交出去，离原码字还是 e 位。
        out.silent += 1;
        out.distances.push(errors);
      }
      continue;
    }
    const flipped = [...bits];
    flipped[syndrome - 1] ^= 1;
    const weight = flipped.reduce((acc, bit) => acc + bit, 0);
    if (weight === 0) {
      out.corrected += 1;
      out.distances.push(0);
    } else {
      out.miscorrected += 1;
      out.distances.push(weight);
    }
  }
  return out;
}

/** 重量不超过 errors 的模式，按校正子分桶后的占用数。 */
function hammingBucketCounts(n: number, m: number, errors: number): number[] {
  const counts = new Array<number>(2 ** m).fill(0);
  for (let weight = 0; weight <= errors; weight += 1) {
    for (const pattern of combinations([...Array(n).keys()], weight)) {
      const bits = new Array<number>(n).fill(0);
      for (const index of pattern) bits[index] = 1;
      counts[hammingSyndrome(bits, m)] += 1;
    }
  }
  return counts;
}

/** 11-bucket：桶均分 2^k 个模式，但解码器只认桶里最轻的那个候选。 */
function computeHamBucket(params: Record<string, number>): CourseView {
  const level = Math.min(2, Math.max(0, Math.round(params.level ?? 0)));
  const errors = Math.min(3, Math.max(0, Math.round(params.errors ?? 1)));
  const { n, k } = HAMMING_CODES[level];
  const m = n - k;
  const syndromes = 2 ** m;
  const capacity = 2 ** k;
  const counts = hammingBucketCounts(n, m, errors);
  const busiest = Math.max(...counts);
  const emptiest = Math.min(...counts);
  const candidates = counts.reduce((acc, value) => acc + value, 0);
  const failed = busiest > 1;

  return {
    series: [
      {
        name: `重量 ≤ ${errors} 的候选`,
        color: "#5ad1a5",
        points: counts.map(
          (value, index) => [index, value] as [number, number],
        ),
      },
    ],
    xLabel: "校正子（按列号读出的整数）",
    yLabel: "桶里的候选个数",
    bars: true,
    xTicks: Array.from({ length: syndromes }, (_, index) => index),
    readouts: [
      {
        label: "校正子个数",
        value: String(syndromes),
        hint: `2^(n−k) = 2^${m}，每个校正子就是一个桶`,
      },
      {
        label: "每桶均分",
        value: `${capacity} 个模式`,
        hint: `全部 2^${n} 个模式平摊到 ${syndromes} 个桶，每桶 2^k = ${capacity}`,
      },
      {
        label: "当前候选数",
        value: String(candidates),
        hint: `重量不超过 ${errors} 的模式加起来，装进桶里当候选`,
      },
      {
        label: "最满的桶",
        value: `${busiest} 个`,
        hint: `最空的桶 ${emptiest} 个；桶里超过 1 个候选，解码器就得自己挑`,
        warn: failed,
      },
    ],
    conclusion: failed
      ? `重量 ≤ ${errors} 时，最满的桶里挤了 ${busiest} 个候选：解码器只认翻一位的那个最近邻，其余候选真发生时会把它推到更远的地方——桶装得下，不等于挑得对。`
      : `${syndromes} 个校正子把 2^${n} 个模式平摊成每桶 ${capacity} 个，一个不落；而重量 ≤ ${errors} 时每个桶里只站着唯一一个候选，解码器根本不用挑，按校正子翻一位就是真错位。`,
    failed,
  };
}

/** 11-miscorrect：错得比纠一位多时，校正子会把码字推向哪里。 */
function computeHamMiscorrect(params: Record<string, number>): CourseView {
  const level = Math.min(2, Math.max(0, Math.round(params.level ?? 0)));
  const errors = Math.min(3, Math.max(0, Math.round(params.errors ?? 1)));
  const { n, k } = HAMMING_CODES[level];
  const m = n - k;
  const scan = hammingScan(n, m, errors);
  const perWeight = [0, 1, 2, 3].map(
    (weight) => hammingScan(n, m, weight).miscorrected,
  );
  const failed = scan.miscorrected > 0;
  const reach = scan.distances.length === 0 ? 0 : Math.max(...scan.distances);
  const share = scan.total === 0 ? 0 : (scan.miscorrected / scan.total) * 100;

  return {
    series: [
      {
        name: "误纠模式数",
        color: "#e0a45c",
        points: perWeight.map(
          (value, weight) => [weight, value] as [number, number],
        ),
      },
    ],
    xLabel: "错误个数 e",
    yLabel: "被纠到别处的模式数",
    bars: true,
    xTicks: [0, 1, 2, 3],
    markerX: errors,
    readouts: [
      {
        label: "误纠模式数",
        value: `${scan.miscorrected} / ${scan.total}`,
        hint: `e = ${errors} 的模式里，解码器给出错答案的个数`,
        warn: failed,
      },
      {
        label: "纠完离原码字",
        value: `${reach} 位`,
        hint: "翻完之后离原来的合法码字还差几位；不纠本来只差 e 位",
        warn: failed,
      },
      {
        label: "误纠占比",
        value: `${fixed(share, 1)}%`,
        hint: "这一档错误里被改坏的比例",
        warn: failed,
      },
      {
        label: "本轮判据",
        value: failed ? "误纠 > 0" : "误纠 = 0",
        hint: `可纠位数是 ${Math.floor((hammingMinDistance(n, m) - 1) / 2)}，超了就只能被最近的邻居抢走`,
      },
    ],
    conclusion: failed
      ? `e = ${errors} 的 ${scan.total} 个模式一个也没纠回原样：校正子指向的是「桶里最轻的那个」，不是真错位；翻完之后离原码字 ${reach} 位，比不纠（${errors} 位）还远。`
      : `e = ${errors}：${scan.corrected} 个模式全部纠回原样，一个也没被推远——每个桶里只有真错这一个候选，最近邻就是真错位。`,
    failed,
  };
}

/** 11-silent：错成别的合法码字时，校正子是 0，解码器一声不吭。 */
function computeHamSilent(params: Record<string, number>): CourseView {
  const level = Math.min(2, Math.max(0, Math.round(params.level ?? 0)));
  const errors = Math.min(3, Math.max(0, Math.round(params.errors ?? 1)));
  const { n, k } = HAMMING_CODES[level];
  const m = n - k;
  const scan = hammingScan(n, m, errors);
  const perWeightTotal = [0, 1, 2, 3].map(
    (weight) => combinations([...Array(n).keys()], weight).length,
  );
  const perWeightSilent = [0, 1, 2, 3].map(
    (weight) => hammingScan(n, m, weight).silent,
  );
  const failed = scan.silent > 0;
  const share = scan.total === 0 ? 0 : (scan.silent / scan.total) * 100;

  return {
    series: [
      {
        name: "静默放行模式数",
        color: "#c58bf0",
        points: perWeightSilent.map(
          (value, weight) => [weight, value] as [number, number],
        ),
      },
    ],
    xLabel: "错误个数 e",
    yLabel: "校正子为 0 的模式数",
    bars: true,
    xTicks: [0, 1, 2, 3],
    markerX: errors,
    readouts: [
      {
        label: "静默放行",
        value: `${scan.silent} / ${scan.total}`,
        hint: `e = ${errors} 的模式里，收端认为「没错」的个数`,
        warn: failed,
      },
      {
        label: "该重的模式总数",
        value: String(perWeightTotal[errors]),
        hint: `C(${n}, ${errors})，分母`,
      },
      {
        label: "静默占比",
        value: `${fixed(share, 1)}%`,
        hint: "这一档里收端完全没察觉的比例",
        warn: failed,
      },
      {
        label: "本轮判据",
        value: failed ? "静默 > 0" : "静默 = 0",
        hint: `最小距离是 ${hammingMinDistance(n, m)}：错到 ${hammingMinDistance(n, m)} 位就可能正好落回码字的形状`,
      },
    ],
    conclusion: failed
      ? `e = ${errors} 里有 ${scan.silent} 个模式本身就是合法码字，校正子算出来是 0：收端认为「没有错」，一声不吭地交出去，实际离真码字还差 ${errors} 位。`
      : `e = ${errors} 时 ${scan.total} 个模式没有一个是合法码字，校正子全不为 0，收端一定会动手——静默放行要到错够 ${hammingMinDistance(n, m)} 位才会出现。`,
    failed,
  };
}

/* ---------- 第 12 章知识点：Walsh 码凭什么两两正交 ---------- */

const WALSH_ORDERS = [4, 8, 16, 32];

/** Sylvester 递归：H(2N) = [[H, H], [H, −H]]，矩阵的每一行就是一个码字。 */
function hadamardRows(order: number): number[][] {
  if (order <= 1) return [[1]];
  const half = hadamardRows(order / 2);
  const top = half.map((row) => [...row, ...row]);
  const bottom = half.map((row) => [...row, ...row.map((value) => -value)]);
  return [...top, ...bottom];
}

function computeWalshOrth(params: Record<string, number>): CourseView {
  const orderIndex = Math.min(
    WALSH_ORDERS.length - 1,
    Math.max(0, Math.round(params.worder ?? 1)),
  );
  const order = WALSH_ORDERS[orderIndex];
  const code = Math.min(order - 1, Math.max(0, Math.round(params.wcode ?? 1)));
  const rows = hadamardRows(order);
  const first = rows[0];
  const second = rows[code];
  const inner = first.reduce((sum, value, i) => sum + value * second[i], 0);
  const products = first.map((value, i) => value * second[i]);
  const plus = products.filter((value) => value > 0).length;
  const minus = products.filter((value) => value < 0).length;
  const failed = inner !== 0;
  const tickStep = order <= 8 ? 1 : order / 8;
  // 码片是「持续一个码片宽」的方波，所以每个码片送两个点，连线才是台阶而不是斜线。
  const stepPoints = (row: number[]): Array<[number, number]> => {
    const points: Array<[number, number]> = [];
    row.forEach((value, i) => {
      points.push([i, value]);
      points.push([i + 1, value]);
    });
    return points;
  };

  return {
    series: [
      {
        name: "用户 1 的码字（0 号）",
        color: "#5ad1a5",
        points: stepPoints(first),
      },
      {
        name: `用户 2 的码字（${code} 号）`,
        color: "#e0a45c",
        points: stepPoints(second),
      },
    ],
    xLabel: "码片序号",
    yLabel: "码片取值（±1）",
    yRange: [-1.7, 1.7],
    xRange: [0, order],
    xTicks: Array.from({ length: 9 }, (_, i) => i * tickStep),
    readouts: [
      {
        label: "码长",
        value: `${order} 个码片`,
        hint: "Walsh 码长取 2 的幂，每个码片一个 ±1",
        warn: false,
      },
      {
        label: "对齐内积",
        value: String(inner),
        hint: "逐项相乘再相加；「正交」的定义就是这个和等于 0",
        warn: failed,
      },
      {
        label: "相乘的结果",
        value: `+1 有 ${plus} 个 · −1 有 ${minus} 个`,
        hint: "同号相乘得 +1，异号得 −1，最后看正负是否成对",
        warn: false,
      },
      {
        label: "本轮判据",
        value: failed ? `内积 = ${inner} ≠ 0` : "内积 = 0",
        hint: failed
          ? "两个用户拿到同一个码字，内积变成了自相关"
          : `${code} 号码字与 0 号码字逐项相乘后正负成对，加起来正好是 0`,
        warn: failed,
      },
    ],
    conclusion: failed
      ? `用户 2 拿到的是 0 号码字本身：${order} 个码片逐项相乘全是 +1，加起来 ${inner}，等于这个码字自己的自相关。收端拿相关器一算，两路信号长得一模一样，怎么分都分不开——正交的第一步是「不同用户给不同码字」。`
      : `用户 1 用 0 号码字（全是 +1，等于直流）、用户 2 用 ${code} 号码字：${order} 个码片里 ${plus} 次同号、${minus} 次异号，相乘再相加正好抵消成 0。0 号码字全是 +1，所以这里「内积为零」就等价于「另一个码字自己正负各半」——正交不是谁比谁能量大，而是加号与减号刚好成对，一个也不能多。`,
    failed,
  };
}

/** 知识点用：第一次进 ±band 是哪一步。最后一步不算——得留一步在后面确认。 */
function pllFirstInside(trace: number[], band: number): number | null {
  for (let i = 1; i < trace.length - 1; i += 1) {
    if (Math.abs(trace[i]) <= band) return i;
  }
  return null;
}

/** 从 from 起，进带之后又出去过几次。 */
function pllExitsAfter(trace: number[], band: number, from: number): number {
  let exits = 0;
  let inside = true;
  for (let i = from + 1; i < trace.length; i += 1) {
    const now = Math.abs(trace[i]) <= band;
    if (inside && !now) {
      exits += 1;
      inside = false;
    } else if (!inside && now) {
      inside = true;
    }
  }
  return exits;
}

/** 高斯抖动下 |θ| 的均值与标准差之比：√(2/π) ≈ 0.798。 */
const GAUSSIAN_MEAN_RATIO = Math.sqrt(2 / Math.PI);

/** Costas 环的增益要单独一个：鉴相是 sin(2θ)，线性化后乘数是 1−2K，K ≥ 1 就发散。 */
const costasKParam: CourseParam = {
  key: "k",
  label: "环路增益 K",
  min: 0.05,
  max: 0.9,
  step: 0.05,
  unit: "",
};

/** 知识点用的宽噪声档：章里 σ 到 0.3 就够看抖动了，这里要能看到小角近似破掉。 */
const noiseWideParam: CourseParam = {
  key: "sigma",
  label: "每步相位噪声 σ",
  min: 0,
  max: 0.9,
  step: 0.05,
  unit: "弧度",
};

/** 噪声把残余顶到多高：实测末段 |θ| 均值对理论 σ/√(2K−K²)。 */
function computePllNoise(params: Record<string, number>): CourseView {
  const gain = Math.min(
    pllGainParam.max,
    Math.max(pllGainParam.min, params.k ?? 0.6),
  );
  const sigma = Math.min(
    noiseWideParam.max,
    Math.max(noiseWideParam.min, params.sigma ?? 0.1),
  );
  // 60 步还带着初始 2 弧度的暂态，均值会被拉偏；跑到 600 步、取末 40 步才是稳态。
  const trace = pllTrace(gain, 2, sigma, PLL_SEED, 600);
  const measured = pllResidual(trace, 40);
  const theory = pllTheoryResidual(gain, sigma);
  const theoryValue = theory ?? 0;
  const ratio = theoryValue > 0 ? measured / theoryValue : 0;
  const failed = theory === null || theoryValue > 0.5;

  return {
    series: [
      {
        name: "相位误差 θ(n)",
        color: "#5ad1a5",
        points: trace.map((v, i) => [i, v] as [number, number]),
      },
    ],
    xLabel: "环路步数 n",
    yLabel: "相位误差 θ（弧度）",
    xRange: [0, 600],
    guides: [
      { y: 0.5, label: "小角近似界线 +0.5" },
      { y: -0.5, label: "−0.5" },
    ],
    readouts: [
      {
        label: "末段残余（实测）",
        value: `${measured.toFixed(3)} 弧度`,
        hint: "最后 40 步 |θ| 的平均",
        warn: false,
      },
      {
        label: "理论 σ/√(2K−K²)",
        value: theory === null ? "发散，无稳态" : theoryValue.toFixed(3),
        hint: "环路每步拉回 1−K、噪声每步灌 σ，两边平衡的位置",
        warn: theory === null,
      },
      {
        label: "实测 ÷ 理论",
        value: theoryValue > 0 ? ratio.toFixed(2) : "—",
        hint: `高斯抖动下 |θ| 均值是标准差的 √(2/π) = ${GAUSSIAN_MEAN_RATIO.toFixed(3)}`,
        warn: false,
      },
      {
        label: "本轮判据",
        value: failed ? "理论残余 > 0.5 弧度" : "理论残余 ≤ 0.5 弧度",
        hint: "超过 0.5 弧度，sin θ ≈ θ 这一步就不成立了",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `σ 抬到 ${sigma.toFixed(2)}，理论稳态残余 ${theory === null ? "发散" : `${theoryValue.toFixed(3)} 弧度`}，实测也到了 ${measured.toFixed(3)}——两头都越过 0.5，小角近似 sin θ ≈ θ 这一步已经不成立，环路随时会在几个周期里滑掉一整圈。判「残余多大」可以，判「还能不能按线性模型算」不行：这条线本身就不该再信。`
      : `${sigma === 0 ? "σ = 0：没有任何东西推它，θ 就一路按 1−K 的乘数往 0 收。" : `噪声不会把 θ 推回 0，它把 θ 变成一个绕着 0 抖的随机过程：环路每步往回拉 1−K，噪声每步又推一下，两边平衡在 σ/√(2K−K²) = ${theoryValue.toFixed(3)} 弧度。`}实测末段残余 ${measured.toFixed(3)}，是理论的 ${ratio.toFixed(2)} 倍——正好是 |θ| 均值与标准差之比 √(2/π) = ${GAUSSIAN_MEAN_RATIO.toFixed(3)}，说明它确实在按这个公式抖，不是没锁住。`,
    failed,
  };
}

/** 「锁住」到底怎么判：固定 0.02 的窄带，还是跟着噪声长的带。 */
function computePllDetect(params: Record<string, number>): CourseView {
  const gain = Math.min(
    pllGainParam.max,
    Math.max(pllGainParam.min, params.k ?? 0.6),
  );
  const sigma = Math.min(
    pllNoiseParam.max,
    Math.max(pllNoiseParam.min, params.sigma ?? 0),
  );
  const trace = pllTrace(gain, 2, sigma, PLL_SEED);
  const theory = pllTheoryResidual(gain, sigma) ?? 0;
  const adaptive = Math.max(3 * theory, PLL_BAND);
  const fixedFirst = pllFirstInside(trace, PLL_BAND);
  const fixedExits =
    fixedFirst === null ? 0 : pllExitsAfter(trace, PLL_BAND, fixedFirst);
  const adaptiveFirst = pllFirstInside(trace, adaptive);
  const adaptiveExits =
    adaptiveFirst === null ? 0 : pllExitsAfter(trace, adaptive, adaptiveFirst);
  const naiveLocked = fixedFirst !== null && fixedExits === 0;
  const realLocked = adaptiveFirst !== null && adaptiveExits === 0;
  const failed = naiveLocked !== realLocked;

  return {
    series: [
      {
        name: "相位误差 θ(n)",
        color: "#5ad1a5",
        points: trace.map((v, i) => [i, v] as [number, number]),
      },
    ],
    xLabel: "环路步数 n",
    yLabel: "相位误差 θ（弧度）",
    xRange: [0, PLL_STEPS],
    guides: [
      { y: PLL_BAND, label: `固定带 +${PLL_BAND}` },
      { y: -PLL_BAND, label: `−${PLL_BAND}` },
      { y: adaptive, label: `自适应带 +${adaptive.toFixed(3)}` },
      { y: -adaptive, label: `−${adaptive.toFixed(3)}` },
    ],
    readouts: [
      {
        label: "首次进 ±0.02 带",
        value: fixedFirst === null ? "没有进去过" : `第 ${fixedFirst} 步`,
        hint: "固定带就是章里那句「±0.02 就算锁住」用的线",
        warn: false,
      },
      {
        label: "进带后又出带",
        value: `${fixedExits} 次`,
        hint: "按「进去就不再出来」判，出过一次就算没锁住",
        warn: fixedExits > 0,
      },
      {
        label: "自适应带",
        value: `±${adaptive.toFixed(3)}，出带 ${adaptiveExits} 次`,
        hint: "max(3×理论残余, 0.02)：带跟着噪声一起长",
        warn: false,
      },
      {
        label: "本轮判据",
        value: failed ? "两种判法打架" : "两种判法一致",
        hint: `固定带说${naiveLocked ? "锁住" : "没锁住"}，自适应带说${realLocked ? "锁住" : "没锁住"}`,
        warn: failed,
      },
    ],
    conclusion: failed
      ? `σ = ${sigma.toFixed(2)} 一开，θ 就在 0 附近抖：第 ${fixedFirst ?? "—"} 步进 ±0.02 带，之后又出去 ${fixedExits} 次——按「进带不再出带」的窄带判法，这就叫没锁住。但它其实锁得好好的，只是抖动幅度过了 0.02。屏幕上那句「锁住」用的是跟着噪声一起长的带 max(3×理论, 0.02) = ±${adaptive.toFixed(3)}，在这个带里它一次都没出去。判锁定，带必须先跟噪声对齐；固定 0.02 只在无噪声时才算数。`
      : `σ = 0 时没有噪声顶它，θ 一路按 1−K 的乘数往 0 收：第 ${fixedFirst ?? "—"} 步进 ±0.02 带，之后一步都没出来——固定窄带和自适应带（±${adaptive.toFixed(3)}）给出同一个答案。判「锁住」用的不是「θ 很小」，而是「进带之后不再出来」：一次都不出去，才叫稳。`,
    failed,
  };
}

/** Costas 环的相位模糊：sin(2θ) 让它停在 0 和 π 两处，从哪边出发决定落哪边。 */
function computeCostasAmbiguity(params: Record<string, number>): CourseView {
  const gain = Math.min(
    costasKParam.max,
    Math.max(costasKParam.min, params.k ?? 0.4),
  );
  const theta0 = Math.min(
    pllThetaParam.max,
    Math.max(pllThetaParam.min, params.theta0 ?? 1),
  );
  const trace: number[] = [theta0];
  let theta = theta0;
  for (let i = 0; i < PLL_STEPS; i += 1) {
    theta -= gain * Math.sin(2 * theta);
    trace.push(theta);
  }
  const final = trace[trace.length - 1];
  const lockedPi = Math.abs(Math.abs(final) - Math.PI) < 0.2;
  const deg = (final * 180) / Math.PI;

  return {
    series: [
      {
        name: "相位误差 θ(n)",
        color: "#5ad1a5",
        points: trace.map((v, i) => [i, v] as [number, number]),
      },
    ],
    xLabel: "环路步数 n",
    yLabel: "相位误差 θ（弧度）",
    xRange: [0, PLL_STEPS],
    yRange: [-0.4, 3.6],
    guides: [
      { y: 0, label: "同相 0" },
      { y: Math.PI / 2, label: "分界 π/2" },
      { y: Math.PI, label: "反相 π" },
    ],
    readouts: [
      {
        label: "起始相位 θ₀",
        value: `${theta0.toFixed(2)} 弧度`,
        hint: "本地载波和收到的载波差多少",
        warn: false,
      },
      {
        label: "收敛相位",
        value: `${deg.toFixed(1)}°`,
        hint: "一阶环停下来之后 θ 的值",
        warn: lockedPi,
      },
      {
        label: "I 路判决",
        value: lockedPi ? "整圈反相（180°）" : "同相（0°）",
        hint: "相位反 180°，I 路的符号全部取反",
        warn: lockedPi,
      },
      {
        label: "本轮判据",
        value: lockedPi ? "收敛到 π，有模糊" : "收敛到 0，无模糊",
        hint: "π 也是稳定点，环自己分不清 0 和 π",
        warn: lockedPi,
      },
    ],
    conclusion: lockedPi
      ? `从 ${theta0.toFixed(2)} 弧度出发，θ 已经越过 π/2 这个不稳定点，环就顺势滑到 π 才停：本地载波和收到的一整圈反了 180°，I 路的判决全部取反。同一路数据，锁得住和锁得对是两回事——这就是相位模糊，Costas 环自己解决不了，要靠差分编码或插入独特码来认方向。`
      : `从 ${theta0.toFixed(2)} 弧度出发，θ 一路收向 0，收敛到 ${deg.toFixed(1)}°：本地载波和收到的对上了，I 路判决符号正确。Costas 环的鉴相器是 sin(2θ)，0 和 π 都让它停下来，π/2 是中间那个不稳定的分界——从哪一侧出发，它就落到哪一侧。这次出发点在分界左边，所以没出模糊。`,
    failed: lockedPi,
  };
}

/* ---------- 第 1 章的知识点模型：样本量、熵的形状、互信息、奈奎斯特带宽、
   两种信噪比、量化天花板、香农上限、速率换可靠性 ---------- */

const kpSymParam: CourseParam = {
  key: "sym",
  label: "符号数 M",
  min: 0,
  max: 3,
  step: 1,
  unit: "",
  options: ["2", "4", "8", "16"],
};
const kpQParam: CourseParam = {
  key: "q",
  label: "交叉概率 q",
  min: 0,
  max: 0.5,
  step: 0.01,
  unit: "",
};
const kpBwParam: CourseParam = {
  key: "bw",
  label: "带宽 B",
  min: 2,
  max: 128,
  step: 2,
  unit: "kHz",
};
const kpRateParam: CourseParam = {
  key: "rate",
  label: "速率",
  min: 8,
  max: 1024,
  step: 8,
  unit: "kb/s",
};
const kpSnrParam: CourseParam = {
  key: "snr",
  label: "功率信噪比 S/N",
  min: 0,
  max: 30,
  step: 1,
  unit: "dB",
};
const kpUnitParam: CourseParam = {
  key: "unit",
  label: "换算口径",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["按带宽换算（对）", "直接当每比特（错）"],
};

/** 符号数的四档，索引存在 `sym` 里。 */
const KP_SYM_ORDER = [2, 4, 8, 16];
/** 数字系统常见的误码率目标。 */
const KP_TARGET_BER = 1e-3;

/** 实测平均信息量要多大的样本才等于熵：偏差随样本数收敛，偏差大于 0.02 bit 就是样本不够。 */
function computeInfoSample(params: Record<string, number>): CourseView {
  const p = Math.min(0.99, Math.max(0.01, params.p ?? 0.125));
  const basis = Math.round(params.basis ?? 0);
  const index = Math.min(
    INFO_SAMPLES.length - 1,
    Math.max(0, Math.round(params.sample ?? 2)),
  );
  const n = INFO_SAMPLES[index];
  const entropy = binaryEntropy(p);
  const info = selfInfo(p);
  const empirical = sampleInfo(p, n);
  const common = selfInfo(1 - p);
  const meanSquare = p * info * info + (1 - p) * common * common;
  const spread = Math.sqrt(Math.max(0, meanSquare - entropy * entropy));
  const standardError = spread / Math.sqrt(n);
  const relative = entropy > 0 ? standardError / entropy : 0;
  const failed = basis === 1 || relative > 0.1;
  const low = Math.log10(INFO_SAMPLES[0]);
  const high = Math.log10(INFO_SAMPLES[INFO_SAMPLES.length - 1]);
  const series: CourseSeries[] = [
    {
      name: "实测平均信息量",
      color: "#5ad1a5",
      points: INFO_SAMPLES.map(
        (size) => [Math.log10(size), sampleInfo(p, size)] as [number, number],
      ),
    },
    {
      name: `熵 H(p) = ${entropy.toFixed(3)} bit`,
      color: "#e0a45c",
      dashed: true,
      points: [
        [low, entropy],
        [high, entropy],
      ],
    },
    {
      name: `当前 ${INFO_SAMPLE_NAMES[index]} 个样本`,
      color: "#7fb3d5",
      marker: true,
      points: [[Math.log10(n), empirical]],
    },
  ];
  const conclusion =
    basis === 1
      ? `口径一错，实测怎么攒都白攒：按概率加权平均才是熵，拿单个符号的信息量当平均，只会在 p 很偏时给出偏大的数，样本再多也收不回来。`
      : failed
        ? `${INFO_SAMPLE_NAMES[index]} 个样本、稀有事件概率 ${(p * 100).toFixed(0)}%，相对标准误 ${(relative * 100).toFixed(1)}%——就算真值就是 ${entropy.toFixed(3)} bit，这个样本量下测出来的数也会在 ${empirical.toFixed(3)} 附近大幅晃动。平均信息量是统计量，稀有事件的贡献抽不够次数，样本再多也只是把偏差摊薄。`
        : `${INFO_SAMPLE_NAMES[index]} 个样本测出 ${empirical.toFixed(3)} bit，熵 ${entropy.toFixed(3)} bit，相对标准误只有 ${(relative * 100).toFixed(1)}%——平均信息量要被「测」出来，前提是把稀有事件抽够次数；样本够了，实测才稳在熵附近。`;
  return {
    series,
    xLabel: "样本数（log₁₀）",
    yLabel: "bit",
    readouts: [
      {
        label: "单次信息量",
        value: `${info.toFixed(2)} bit`,
        hint: `−log₂ ${p}，只看这一个符号`,
      },
      {
        label: "熵",
        value: `${entropy.toFixed(3)} bit`,
        hint: "按概率加权，才是平均",
      },
      {
        label: "实测平均",
        value: `${empirical.toFixed(3)} bit`,
        hint: `${INFO_SAMPLE_NAMES[index]} 个样本`,
      },
      {
        label: "相对标准误",
        value: `${(relative * 100).toFixed(1)}%`,
        warn: relative > 0.1,
        hint: "σ/√n ÷ H，容差 10%",
      },
    ],
    conclusion,
    failed,
  };
}

/** 熵是分布的属性，不是符号数的属性：偏斜分布怎么加符号都撑不到 log₂M。 */
function computeEntropyPeak(params: Record<string, number>): CourseView {
  const symIndex = Math.min(
    KP_SYM_ORDER.length - 1,
    Math.max(0, Math.round(params.sym ?? 1)),
  );
  const m = KP_SYM_ORDER[symIndex];
  const p = Math.min(0.98, Math.max(0.02, params.p ?? 0.25));
  const peak = log2(m);
  const share = (x: number): number => {
    const rest = (1 - x) / (m - 1);
    return -x * log2(x) - (m - 1) * rest * log2(rest);
  };
  const entropy = share(p);
  const ratio = entropy / peak;
  const failed = ratio < 0.9;
  const curve = Array.from({ length: 49 }, (_, i) => {
    const x = 0.02 + (i / 48) * 0.96;
    return [x, share(x)] as [number, number];
  });
  const series: CourseSeries[] = [
    { name: `H(p)，M = ${m}`, color: "#5ad1a5", points: curve },
    {
      name: `等概上限 log₂${m} = ${peak.toFixed(2)} bit`,
      color: "#e0a45c",
      dashed: true,
      points: [
        [0.02, peak],
        [0.98, peak],
      ],
    },
    {
      name: "当前分布",
      color: "#7fb3d5",
      marker: true,
      points: [[p, entropy]],
    },
  ];
  const conclusion = failed
    ? `主符号占了 ${(p * 100).toFixed(0)}%，熵只剩 ${entropy.toFixed(3)} bit，只有等概上限 ${peak.toFixed(2)} 的 ${(ratio * 100).toFixed(1)}%——不是符号少了，是分布太偏：绝大多数时候发的是同一个符号，接收端早就猜得到，可传的信息自然少。`
    : `主符号占 ${(p * 100).toFixed(0)}%，熵 ${entropy.toFixed(3)} bit，达到等概上限 ${peak.toFixed(2)} bit 的 ${(ratio * 100).toFixed(1)}%——熵盯着的是分布，符号数只是天花板：M 越大天花板越高，但分布一偏，实际高度立刻掉下来。`;
  return {
    series,
    xLabel: "主符号概率 p",
    yLabel: "bit",
    readouts: [
      { label: "符号数", value: `${m} 个`, hint: "上限 log₂M" },
      {
        label: "等概熵",
        value: `${peak.toFixed(2)} bit`,
        hint: "每个符号都等概时",
      },
      {
        label: "当前熵",
        value: `${entropy.toFixed(3)} bit`,
        hint: "主符号 p、其余均分",
      },
      {
        label: "占上限",
        value: `${(ratio * 100).toFixed(1)}%`,
        warn: failed,
        hint: "低于 90% 判红",
      },
    ],
    conclusion,
    failed,
  };
}

/** 对称信道里交叉概率到 0.5，就能把「观察」的信息量清零。 */
function computeBscMutual(params: Record<string, number>): CourseView {
  const q = Math.min(0.5, Math.max(0, params.q ?? 0.01));
  const cond = q <= 0 || q >= 1 ? 0 : binaryEntropy(q);
  const mutual = 1 - cond;
  const failed = mutual <= 0.001;
  const curve = Array.from({ length: 26 }, (_, i) => {
    const x = i / 50;
    return [x, 1 - (x <= 0 || x >= 1 ? 0 : binaryEntropy(x))] as [
      number,
      number,
    ];
  });
  const series: CourseSeries[] = [
    { name: "互信息 I(X;Y)", color: "#5ad1a5", points: curve },
    {
      name: "当前交叉概率",
      color: "#e0a45c",
      marker: true,
      points: [[q, mutual]],
    },
  ];
  const conclusion = failed
    ? `交叉概率正好 ${q.toFixed(2)}：收到 0 时对方发的是 0 还是 1 各一半，条件熵 H(X|Y) 顶到 1 bit，与 H(X) 一样大，互信息 = 1 − 1 = 0——观察没带来任何信息，信道等于断了。`
    : `交叉概率 ${q.toFixed(2)}：输入等概时 H(X) = 1 bit，收到输出后还剩 H(X|Y) = ${cond.toFixed(3)} bit，互信息 = ${mutual.toFixed(3)} bit——这就是这次观察真正拿到的信息，也是无差错能传的上限。`;
  return {
    series,
    xLabel: "交叉概率 q",
    yLabel: "bit / 符号",
    readouts: [
      { label: "交叉概率", value: q.toFixed(2), hint: "发 0 收 1 的概率" },
      {
        label: "条件熵 H(X|Y)",
        value: `${cond.toFixed(3)} bit`,
        hint: "收到后还剩的不确定性",
      },
      {
        label: "互信息 I(X;Y)",
        value: `${mutual.toFixed(3)} bit`,
        warn: failed,
        hint: "H(X) − H(X|Y)",
      },
      {
        label: "本轮判据",
        value: mutual > 0.001 ? "I > 0" : "I = 0",
        warn: failed,
        hint: "观察必须减少不确定性",
      },
    ],
    conclusion,
    failed,
  };
}

/** 奈奎斯特准则：带宽至少要有符号率的一半，否则码元尾巴叠在一起。 */
function computeNyquistBand(params: Record<string, number>): CourseView {
  const rate = Math.max(1, params.rate ?? 8);
  const bw = Math.max(1, params.bw ?? 8);
  const need = rate / 2;
  const margin = bw - need;
  const failed = bw < need;
  const series: CourseSeries[] = [
    {
      name: "奈奎斯特上限 2B",
      color: "#5ad1a5",
      points: [
        [0, 0],
        [64, 128],
      ],
    },
    {
      name: `当前：B = ${bw} kHz 传 ${rate} kBd`,
      color: "#e0a45c",
      marker: true,
      points: [[bw, rate]],
    },
  ];
  const conclusion = failed
    ? `${rate} kBd 的码元至少需要 ${need} kHz 带宽，现在只给 ${bw} kHz：理想低通也装不下，前后码元的 sinc 尾巴会叠到当前判决点上——这是奈奎斯特准则，不是滤波器做得好不好的问题。`
    : `${rate} kBd 至少要 ${need} kHz，现在给了 ${bw} kHz，余量 ${margin.toFixed(1)} kHz——理想低通的极限就是 2 bit/s·Hz，带宽是码元通过率的硬门槛。`;
  return {
    series,
    xLabel: "带宽 B / kHz",
    yLabel: "符号率 / kBd",
    readouts: [
      {
        label: "符号率",
        value: `${rate.toFixed(0)} kBd`,
        hint: "每秒传多少个码元",
      },
      {
        label: "最小带宽",
        value: `${need.toFixed(1)} kHz`,
        hint: "理想低通 = Rs / 2",
      },
      { label: "实际带宽", value: `${bw.toFixed(1)} kHz`, hint: "现在给的" },
      {
        label: "余量",
        value: `${margin.toFixed(1)} kHz`,
        warn: failed,
        hint: "小于 0 就串码",
      },
    ],
    conclusion,
    failed,
  };
}

/** 同一个链路，功率信噪比和每比特信噪比差 10·log₁₀(B/R)。 */
function computeSnrUnit(params: Record<string, number>): CourseView {
  const snr = params.snr ?? 10;
  const bw = Math.max(1, params.bw ?? 64);
  const rate = Math.max(1, params.rate ?? 64);
  const ratio = bw / rate;
  const shift = 10 * Math.log10(ratio);
  const ebn0 = snr + shift;
  const unit = Math.round(params.unit ?? 0);
  const shown = unit === 1 ? snr : ebn0;
  const gap = Math.abs(shown - ebn0);
  const failed = unit === 1;
  const curve = Array.from({ length: 25 }, (_, i) => {
    const b = 2 + i * 5;
    return [b, snr + 10 * Math.log10(b / rate)] as [number, number];
  });
  const series: CourseSeries[] = [
    { name: "按带宽换算的 Eb/N0", color: "#5ad1a5", points: curve },
    {
      name: `直接当 Eb/N0 的 S/N = ${snr.toFixed(0)} dB`,
      color: "#e0a45c",
      dashed: true,
      points: [
        [2, snr],
        [122, snr],
      ],
    },
    { name: "当前链路", color: "#7fb3d5", marker: true, points: [[bw, shown]] },
  ];
  const conclusion = failed
    ? `读数报的是 ${snr.toFixed(0)} dB，可这条链路带宽 ${bw.toFixed(0)} kHz、速率 ${rate.toFixed(0)} kb/s，换算下来 Eb/N0 = ${ebn0.toFixed(1)} dB，两边差了 ${gap.toFixed(1)} dB——S/N 是「总功率比」，Eb/N0 是「一个比特摊到的能量比」，中间隔 10·log₁₀(B/R)，题型里最爱在这里埋坑。`
    : `带宽 ${bw.toFixed(0)} kHz、速率 ${rate.toFixed(0)} kb/s，B/R = ${ratio.toFixed(2)}，换算量 ${shift.toFixed(1)} dB；S/N = ${snr.toFixed(0)} dB 换成 Eb/N0 = ${ebn0.toFixed(1)} dB——同一个链路两种写法，差的就是这 ${shift.toFixed(1)} dB。`;
  return {
    series,
    xLabel: "带宽 B / kHz",
    yLabel: "dB",
    readouts: [
      {
        label: "功率信噪比 S/N",
        value: `${snr.toFixed(0)} dB`,
        hint: "总功率之比",
      },
      { label: "带宽 / 速率", value: ratio.toFixed(2), hint: "B/R" },
      {
        label: "每比特 Eb/N0",
        value: `${ebn0.toFixed(1)} dB`,
        hint: "S/N + 10log₁₀(B/R)",
      },
      {
        label: "口径差",
        value: `${gap.toFixed(1)} dB`,
        warn: failed,
        hint: "两口径不该差这么多",
      },
    ],
    conclusion,
    failed,
  };
}

/** 量化位数把信噪比钉死：6.02n + 1.76 dB，加一位多 6 dB。 */
function computeQuantCeiling(params: Record<string, number>): CourseView {
  const bits = Math.min(12, Math.max(2, Math.round(params.bits ?? 12)));
  const levels = 2 ** bits;
  const step = 2 / levels;
  const sqnr = 6.02 * bits + 1.76;
  const failed = sqnr < 50;
  const signal = Array.from({ length: 129 }, (_, i) => {
    const x = -1 + (2 * i) / 128;
    return [x, x] as [number, number];
  });
  const quantized = signal.map(
    ([x]) => [x, quantUniform(x, levels)] as [number, number],
  );
  const series: CourseSeries[] = [
    { name: "原信号", color: "#3a5568", dashed: true, points: signal },
    {
      name: `${bits} bit 量化（${levels} 级台阶）`,
      color: "#5ad1a5",
      points: quantized,
    },
  ];
  const conclusion = failed
    ? `${bits} bit 只有 ${levels} 级台阶，台阶高 ${step.toFixed(4)}，理论 SQNR 只有 ${sqnr.toFixed(1)} dB——低于 50 dB，小信号直接被台阶吃掉。位数一少，模拟信号再干净也救不回来：量化噪声是数字系统自己加的，它把动态范围钉死。`
    : `${bits} bit 分 ${levels} 级，台阶高 ${step.toFixed(5)}，理论 SQNR ${sqnr.toFixed(1)} dB——每多一位多 6.02 dB，这就是「16 bit 比 8 bit 多 48 dB 动态范围」的出处，位数决定一切，跟采样做得多准无关。`;
  return {
    series,
    xLabel: "归一化幅度",
    yLabel: "量化输出",
    readouts: [
      { label: "量化位数", value: `${bits} bit`, hint: "每样本几个二进制位" },
      { label: "台阶数", value: `${levels} 级`, hint: "2ⁿ" },
      { label: "台阶高度", value: step.toFixed(5), hint: "满量程 2 除以级数" },
      {
        label: "理论 SQNR",
        value: `${sqnr.toFixed(1)} dB`,
        warn: failed,
        hint: "6.02n + 1.76",
      },
    ],
    conclusion,
    failed,
  };
}

/** 香农上限：C = B·log₂(1 + S/N)，要传的速率超过它，再好的编码也不行。 */
function computeShannonLimit(params: Record<string, number>): CourseView {
  const bw = Math.max(1, params.bw ?? 64);
  const snr = params.snr ?? 20;
  const rate = Math.max(1, params.rate ?? 100);
  const linear = 10 ** (snr / 10);
  const capacity = bw * log2(1 + linear);
  const margin = capacity - rate;
  const failed = rate > capacity;
  const curve = Array.from({ length: 25 }, (_, i) => {
    const b = 2 + i * 5;
    return [b, b * log2(1 + linear)] as [number, number];
  });
  const series: CourseSeries[] = [
    { name: "信道容量 C", color: "#5ad1a5", points: curve },
    {
      name: "当前带宽下的容量",
      color: "#7fb3d5",
      marker: true,
      points: [[bw, capacity]],
    },
  ];
  const conclusion = failed
    ? `带宽 ${bw.toFixed(0)} kHz、S/N ${snr.toFixed(0)} dB，容量只有 ${capacity.toFixed(0)} kb/s，可你要传 ${rate.toFixed(0)} kb/s，超出 ${Math.abs(margin).toFixed(0)} kb/s——香农说这不可能无差错，换编码、加冗余都没用，只能加带宽、提信噪比或降速率。`
    : `带宽 ${bw.toFixed(0)} kHz、S/N ${snr.toFixed(0)} dB，容量 ${capacity.toFixed(0)} kb/s，传 ${rate.toFixed(0)} kb/s 还剩 ${margin.toFixed(0)} kb/s 余量——只要速率压在容量以下，理论上总能找到编码把它无差错传完，容量是那条不可越过的线。`;
  return {
    series,
    markerX: bw,
    markerLabel: `当前带宽 ${bw.toFixed(0)} kHz`,
    xLabel: "带宽 B / kHz",
    yLabel: "容量 / kb/s",
    readouts: [
      { label: "带宽", value: `${bw.toFixed(0)} kHz`, hint: "信道占的频宽" },
      {
        label: "信噪比",
        value: `${snr.toFixed(0)} dB`,
        hint: "线性值 " + linear.toFixed(0),
      },
      {
        label: "容量 C",
        value: `${capacity.toFixed(0)} kb/s`,
        hint: "B·log₂(1 + S/N)",
        answer: true,
      },
      {
        label: "余量",
        value: `${margin.toFixed(0)} kb/s`,
        warn: failed,
        hint: "C − R，小于 0 就不可靠",
      },
    ],
    conclusion,
    failed,
  };
}

/** 同样的带宽与功率，传得越快每个比特摊到的能量越少，误码率就往上顶。 */
function computeRateReliability(params: Record<string, number>): CourseView {
  const snr = params.snr ?? 10;
  const bw = Math.max(1, params.bw ?? 64);
  const rate = Math.max(1, params.rate ?? 64);
  const ratio = bw / rate;
  const ebn0Db = snr + 10 * Math.log10(ratio);
  const ebn0 = 10 ** (ebn0Db / 10);
  const ber = qFunction(Math.sqrt(2 * ebn0));
  const failed = ber > KP_TARGET_BER;
  const curve = Array.from({ length: 25 }, (_, i) => {
    const r = 8 + i * 40;
    const e = 10 ** ((snr + 10 * Math.log10(bw / r)) / 10);
    return [r, Math.max(qFunction(Math.sqrt(2 * e)), 1e-12)] as [
      number,
      number,
    ];
  });
  const series: CourseSeries[] = [
    { name: "误码率随速率变化", color: "#5ad1a5", points: curve },
    {
      name: "当前速率",
      color: "#e0a45c",
      marker: true,
      points: [[rate, Math.max(ber, 1e-12)]],
    },
  ];
  const conclusion = failed
    ? `功率信噪比 ${snr.toFixed(0)} dB 不变，速率提到 ${rate.toFixed(0)} kb/s 后每个比特的 Eb/N0 只剩 ${ebn0Db.toFixed(1)} dB，误码率 ${ber.toExponential(2)}，比 10⁻³ 的目标差了两个量级以上——快是用能量换的：同样的功率摊到更多比特上，每个比特就更脆。`
    : `速率 ${rate.toFixed(0)} kb/s、带宽 ${bw.toFixed(0)} kHz 时每个比特的 Eb/N0 = ${ebn0Db.toFixed(1)} dB，误码率 ${ber.toExponential(2)}，稳在 10⁻³ 目标以下——有效性和可靠性是一根滑杆：要传得快，就得让每个比特更扛噪，或者接受更高的错。`;
  return {
    series,
    xLabel: "速率 / kb/s",
    yLabel: "误码率",
    logY: true,
    guides: [{ y: KP_TARGET_BER, label: "目标 10⁻³" }],
    readouts: [
      {
        label: "每比特信噪比",
        value: `${ebn0Db.toFixed(1)} dB`,
        hint: "S/N + 10log₁₀(B/R)",
      },
      {
        label: "理论误码率",
        value: ber.toExponential(2),
        warn: failed,
        hint: "Q(√(2Eb/N0))",
      },
      {
        label: "离目标",
        value: `${(ber / KP_TARGET_BER).toExponential(1)} 倍`,
        hint: "与 10⁻³ 相比",
      },
      {
        label: "本轮判据",
        value: ber <= KP_TARGET_BER ? "Pb ≤ 10⁻³" : "Pb > 10⁻³",
        warn: failed,
        hint: "可靠性目标",
      },
    ],
    conclusion,
    failed,
  };
}

/* ---------- 第 2 章的知识点模型：能量口径、平均功率、谱密度、自相关、时宽带宽、旁瓣、谱线、卷积 ---------- */

const sigBasis = (
  key: string,
  label: string,
  good: string,
  bad: string,
): CourseParam => ({
  key,
  label,
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: [good, bad],
});

const kpEnergyBasisParam = sigBasis(
  "ebasis",
  "能量的算法",
  "按 |X|² 相加（对）",
  "按 |X| 相加（错）",
);
const kpPowerBasisParam = sigBasis(
  "pbasis",
  "平均功率的算法",
  "除以窗长（对）",
  "把窗内能量当功率（错）",
);
const kpPsdBasisParam = sigBasis(
  "psdbasis",
  "谱密度的算法",
  "除以周期（对）",
  "不除（错）",
);
const kpAutoBasisParam = sigBasis(
  "abasis",
  "自相关的算法",
  "用 |X|² 反变换（对）",
  "用 |X| 反变换（错）",
);
const kpLineBasisParam = sigBasis(
  "tbasis",
  "谱线间隔的算法",
  "按毫秒折算（对）",
  "把毫秒当秒（错）",
);
const kpConvBasisParam = sigBasis(
  "cbasis",
  "卷积宽度的算法",
  "宽度相加（对）",
  "宽度相乘（错）",
);

const SIG_N = 256;
const SIG_T = 8;
const SIG_DT = SIG_T / SIG_N;
const SIG_BIN_KHZ = 1 / SIG_T;

/** 周期取 2τ 以上、且整除窗长的那个，基准表就这么定的。 */
function sigPeriod(tau: number): number {
  for (const p of [1, 2, 4, 8]) {
    if (p >= 2 * tau) return p;
  }
  return 8;
}

/** 主瓣半高全宽（kHz）：只数谱峰两侧高于半高的频点。 */
function sigLobeWidth(spectrum: number[]): number {
  const half = spectrum.length / 2;
  let peak = 0;
  for (let i = 0; i <= half; i++) peak = Math.max(peak, spectrum[i]);
  if (peak <= 0) return 0;
  const target = peak / 2;
  let bins = 0;
  for (let i = 0; i <= half; i++) {
    if (spectrum[i] >= target) bins++;
    else if (bins > 0) break;
  }
  return bins * SIG_BIN_KHZ;
}

/** 第一旁瓣相对主瓣的电平（dB）。 */
function sigSidelobeDb(spectrum: number[]): number {
  const half = spectrum.length / 2;
  let peak = 0;
  for (let i = 1; i <= half; i++) peak = Math.max(peak, spectrum[i]);
  if (peak <= 0) return 0;
  let i = 1;
  while (i <= half && spectrum[i - 1] <= spectrum[i]) i++;
  while (i <= half && spectrum[i - 1] >= spectrum[i]) i++;
  let side = 0;
  while (i <= half && spectrum[i - 1] <= spectrum[i]) {
    side = Math.max(side, spectrum[i]);
    i++;
  }
  return side <= 0 ? -120 : 10 * Math.log10(side / peak);
}

/** 离散卷积，返回第一个与最后一个非零样点之间的距离（ms）。 */
function sigConvWidth(a: number[], b: number[]): number {
  const out: number[] = [];
  for (let i = 0; i < a.length + b.length - 1; i++) {
    let sum = 0;
    for (let j = 0; j < a.length; j++) {
      const k = i - j;
      if (k >= 0 && k < b.length) sum += a[j] * b[k];
    }
    out.push(sum);
  }
  let first = -1;
  let last = -1;
  for (let i = 0; i < out.length; i++) {
    if (out[i] > 1e-9) {
      if (first < 0) first = i;
      last = i;
    }
  }
  if (first < 0) return 0;
  return (last - first + 1) * SIG_DT;
}

/**
 * 1 号：能量信号的能量。时域逐点平方求和，频域按帕塞瓦尔逐个频点平方求和，
 * 两条路必须相等；拿幅度谱相加就少了那一次平方（教材 2.2 节）。
 */
function computeSigEnergy(params: Record<string, number>): CourseView {
  const tau = params.tau ?? 1.5;
  const shape = params.shape ?? 0;
  const basis = params.ebasis ?? 0;
  const x = pulseSamples(tau, shape);
  const sq = spectrumSquared(x);
  const mag = spectrumMagnitude(x);
  const time = x.reduce((sum, v) => sum + v * v, 0) * SIG_DT;
  const freqSq = (sq.reduce((sum, v) => sum + v, 0) / SIG_N) * SIG_DT;
  const freqMag = (mag.reduce((sum, v) => sum + v, 0) / SIG_N) * SIG_DT;
  const used = basis === 1 ? freqMag : freqSq;
  const gap = time > 0 ? Math.abs(used - time) / time : 0;
  const failed = basis === 1;
  const points = sq
    .slice(0, 64)
    .map(
      (v, i) =>
        [i * SIG_BIN_KHZ, 10 * Math.log10(v + 1e-12) * SIG_DT] as [
          number,
          number,
        ],
    );
  const magPoints = mag
    .slice(0, 64)
    .map(
      (v, i) =>
        [i * SIG_BIN_KHZ, 10 * Math.log10(v + 1e-12) * SIG_DT] as [
          number,
          number,
        ],
    );
  return {
    series: [
      { name: "按 |X|² 算（对）", color: "#5ad1a5", points },
      { name: "按 |X| 算（错）", color: "#e0a45c", points: magPoints },
    ],
    xLabel: "频率 (kHz)",
    yLabel: "功率谱 (dB)",
    logX: false,
    readouts: [
      { label: "时域能量 ∫x²dt", value: `${fixed(time, 3)} ms` },
      { label: "频域能量（帕塞瓦尔）", value: `${fixed(freqSq, 3)} ms` },
      {
        label: "按幅度谱算出来的",
        value: `${fixed(freqMag, 3)} ms`,
        warn: basis === 1,
      },
      {
        label: "与真值的相对差",
        value: `${fixed(gap * 100, 1)}%`,
        hint: "两条路相等才算对",
        warn: gap > 0.01,
      },
    ],
    conclusion: failed
      ? `拿 |X| 相加只有 ${fixed(freqMag, 3)}，比真值 ${fixed(time, 3)} 少了 ${fixed(gap * 100, 1)}%——帕塞瓦尔说的是 |X|² 而不是 |X|，少这一次平方，能量就凭空缩水，后面的信噪比、误码率全跟着错。`
      : `时域逐点平方加出来 ${fixed(time, 3)}，频域把 ${fixed(freqSq, 3)} 也加出来同一个数：能量可以只算一次，从时域算和从频域算必须相等。差别只在「平方」这一刻——幅度谱是电压，平方之后才是能量。`,
    failed,
  };
}

/**
 * 2 号：周期信号的平均功率。同一段波形，除以窗长就是平均功率，
 * 不除就是这段窗里的能量——两者差整整一个窗长（教材 2.3 节）。
 */
function computeSigPower(params: Record<string, number>): CourseView {
  const tau = params.tau ?? 1.5;
  const shape = params.shape ?? 0;
  const basis = params.pbasis ?? 0;
  const period = sigPeriod(tau);
  const x = periodicSamples(tau, shape, period);
  const energy = x.reduce((sum, v) => sum + v * v, 0) * SIG_DT;
  const power = energy / SIG_T;
  const wrong = energy;
  const failed = basis === 1;
  const points: Array<[number, number]> = [];
  for (let i = 0; i < 128; i++) points.push([i * (SIG_T / 128), x[i] * x[i]]);
  return {
    series: [{ name: "x²(t) 的窗内累积", color: "#5ad1a5", points }],
    xLabel: "时间 (ms)",
    yLabel: "x²(t)",
    readouts: [
      { label: "周期 Tp", value: `${fixed(period, 1)} ms` },
      { label: "窗内能量 ∫x²dt", value: `${fixed(energy, 3)} ms` },
      { label: "平均功率（除以窗长）", value: `${fixed(power, 3)}` },
      {
        label: "不除窗长的话",
        value: `${fixed(wrong, 3)}`,
        hint: "差一个窗长 8 ms",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `把窗内能量 ${fixed(energy, 3)} 直接当成功率的，比真值 ${fixed(power, 3)} 大了 ${fixed(SIG_T, 1)} 倍——功率是「每秒多少能量」，不除以时间就还是在数总能量。周期信号的功率与窗取多长无关，这正是它能一直开着的原因。`
      : `窗里放 ${fixed(energy, 3)} 的 x²，除以 8 ms 的窗长就是 ${fixed(power, 3)}。换更长的窗，分子分母一起涨，比值不动——平均功率是周期信号的固有属性，不随观察时长变。`,
    failed,
  };
}

/**
 * 3 号：能量谱与功率谱密度。同一个 |X|²，能量信号直接用，
 * 功率信号还得除以周期（教材 2.2 节末）。
 */
function computeSigPsd(params: Record<string, number>): CourseView {
  const tau = params.tau ?? 1.5;
  const shape = params.shape ?? 0;
  const basis = params.psdbasis ?? 0;
  const period = sigPeriod(tau);
  const x = pulseSamples(tau, shape);
  const sq = spectrumSquared(x);
  const peakE = Math.max(...sq) * SIG_DT * SIG_DT;
  const peakP = peakE / period;
  const usedPeak = basis === 1 ? peakE : peakP;
  const diffDb = 10 * Math.log10(peakE / usedPeak);
  const failed = basis === 1;
  const ePoints = sq
    .slice(0, 48)
    .map(
      (v, i) =>
        [i * SIG_BIN_KHZ, 10 * Math.log10(v + 1e-12)] as [number, number],
    );
  const pPoints = ePoints.map(([f, v]) => [f, v - diffDb] as [number, number]);
  return {
    series: [
      { name: "能量谱密度 |X|²", color: "#5ad1a5", points: ePoints },
      { name: "功率谱密度（除以 Tp）", color: "#e0a45c", points: pPoints },
    ],
    xLabel: "频率 (kHz)",
    yLabel: "谱密度 (dB)",
    readouts: [
      { label: "周期 Tp", value: `${fixed(period, 1)} ms` },
      { label: "能量谱峰值", value: `${exponent(peakE)}` },
      { label: "功率谱峰值", value: `${exponent(usedPeak)}`, warn: failed },
      {
        label: "两者差",
        value: `${fixed(diffDb, 2)} dB`,
        hint: "= 10log₁₀(Tp)",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `不除周期，把能量谱当功率谱，峰值就高了 ${fixed(diffDb, 2)} dB——这 ${fixed(diffDb, 2)} dB 正是 10log₁₀(${fixed(period, 1)} ms)。能量谱回答「一共给了多少」，功率谱回答「每秒给多少」，单位不同，画在同一张图上必然差一条常数，这条常数就是周期。`
      : `能量谱 ${exponent(peakE)} 除以 ${fixed(period, 1)} ms 的周期，得到 ${exponent(peakP)}，两者正好差 ${fixed(diffDb, 2)} dB = 10log₁₀(Tp)。同一个 |X|²，问「总共多少」还是「每秒多少」，差的就是这一个周期。`,
    failed,
  };
}

/**
 * 4 号：自相关与功率谱互为傅氏对。反变换必须喂 |X|²，
 * 喂 |X| 反变换回来的曲线自己都不是偶函数（教材 2.4 节）。
 */
function computeSigAuto(params: Record<string, number>): CourseView {
  const tau = params.tau ?? 1.5;
  const shape = params.shape ?? 0;
  const basis = params.abasis ?? 0;
  const x = pulseSamples(tau, shape);
  const sq = spectrumSquared(x);
  const mag = spectrumMagnitude(x);
  const rRight = idftReal(sq);
  const rWrong = idftReal(mag);
  const r0 = rRight[0];
  const bad0 = rWrong[0];
  const failed = basis === 1;
  const points: Array<[number, number]> = [];
  const badPoints: Array<[number, number]> = [];
  for (let lag = -63; lag <= 63; lag++) {
    const idx = (lag + 256) % 256;
    points.push([lag * SIG_DT, rRight[idx]]);
    badPoints.push([lag * SIG_DT, rWrong[idx]]);
  }
  return {
    series: [
      { name: "用 |X|² 反变换（对）", color: "#5ad1a5", points },
      { name: "用 |X| 反变换（错）", color: "#e0a45c", points: badPoints },
    ],
    xLabel: "时延 τ (ms)",
    yLabel: "R(τ)",
    readouts: [
      { label: "R(0) 真值", value: `${fixed(r0, 3)} ms` },
      {
        label: "用 |X| 反变换的 R(0)",
        value: `${fixed(bad0, 3)} ms`,
        warn: basis === 1,
      },
      {
        label: "两条曲线在 0 的差",
        value: `${fixed(Math.abs(bad0 - r0), 3)}`,
        hint: "对的那条 0 处最大",
      },
      {
        label: "本轮判据",
        value: basis === 1 ? "口径用错" : "两条重合",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `用 |X| 反变换回来，R(0) 只剩 ${fixed(bad0, 3)}，而且峰值跑偏、曲线也不再左右对称——自相关是「能量随延时铺开」的曲线，它对应的谱必须是平方之后的那一个。`
      : `|X|² 反变换回来，R(0) = ${fixed(r0, 3)} 是最大值，往外单调衰减、左右对称——教科书里「自相关与功率谱互为傅氏对」，说的就是这一对，平方不能少。`,
    failed,
  };
}

/**
 * 5 号：脉冲越窄，谱越宽。窄脉冲不是「占的带宽少」，反而更费带宽（教材 2.2 节）。
 */
function computeSigNarrow(params: Record<string, number>): CourseView {
  const tau = params.tau ?? 1.5;
  const shape = params.shape ?? 0;
  const x = pulseSamples(tau, shape);
  const sq = spectrumSquared(x);
  const width = sigLobeWidth(sq);
  const product = width * tau;
  const failed = width > 1;
  const points = sq
    .slice(0, 64)
    .map(
      (v, i) =>
        [i * SIG_BIN_KHZ, 10 * Math.log10(v + 1e-12)] as [number, number],
    );
  return {
    series: [{ name: "功率谱 |X|²", color: "#5ad1a5", points }],
    xLabel: "频率 (kHz)",
    yLabel: "功率谱 (dB)",
    readouts: [
      { label: "脉宽 τ", value: `${fixed(tau, 1)} ms` },
      {
        label: "谱的主瓣半高宽",
        value: `${fixed(width, 2)} kHz`,
        warn: failed,
      },
      {
        label: "时宽 × 带宽",
        value: `${fixed(product, 2)}`,
        hint: "矩形约 0.89",
      },
      {
        label: "本轮判据",
        value: failed ? "半高宽 > 1 kHz" : "半高宽 ≤ 1 kHz",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `脉冲压到 ${fixed(tau, 1)} ms，谱的主瓣撑到 ${fixed(width, 2)} kHz——窄脉冲在时域省下的，全都要在频域还回去。想同时要窄脉冲和窄带宽，只能换调制方式，不能靠把脉冲拧细。`
      : `${fixed(tau, 1)} ms 的脉冲，谱的主瓣只有 ${fixed(width, 2)} kHz，时宽乘带宽 ${fixed(product, 2)} 是个常数——这一条不是巧合，是傅氏变换的不确定性。`,
    failed,
  };
}

/**
 * 6 号：换脉冲形状压旁瓣。矩形第一旁瓣 −13.3 dB，三角 −26.5 dB，
 * 主瓣宽一点换旁瓣低一截（教材 2.2 节）。
 */
function computeSigSidelobe(params: Record<string, number>): CourseView {
  const tau = params.tau ?? 1.5;
  const shape = params.shape ?? 0;
  const x = pulseSamples(tau, shape);
  const sq = spectrumSquared(x);
  const width = sigLobeWidth(sq);
  const side = sigSidelobeDb(sq);
  const failed = side > -20;
  const points = sq
    .slice(0, 64)
    .map(
      (v, i) =>
        [i * SIG_BIN_KHZ, 10 * Math.log10(v + 1e-12)] as [number, number],
    );
  return {
    series: [
      {
        name: shape === 0 ? "矩形脉冲的谱" : "三角脉冲的谱",
        color: "#5ad1a5",
        points,
      },
    ],
    xLabel: "频率 (kHz)",
    yLabel: "功率谱 (dB)",
    readouts: [
      { label: "脉冲形状", value: shape === 0 ? "矩形" : "三角" },
      { label: "主瓣半高宽", value: `${fixed(width, 2)} kHz` },
      { label: "第一旁瓣", value: `${fixed(side, 1)} dB`, warn: failed },
      {
        label: "本轮判据",
        value: failed ? "旁瓣高于 −20 dB" : "旁瓣低于 −20 dB",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `矩形脉冲的旁瓣只压到 ${fixed(side, 1)} dB，离主瓣太近——邻道一有信号就漏进来。旁瓣是形状决定的，不是功率大小决定的，把幅度调小只会整体下降，比例一点不变。`
      : `换成三角脉冲，第一旁瓣掉到 ${fixed(side, 1)} dB，代价是主瓣从矩形的 ${fixed(sigLobeWidth(spectrumSquared(pulseSamples(tau, 0))), 2)} kHz 宽到 ${fixed(width, 2)} kHz——压低旁瓣永远是「拿主瓣宽度换的」，没有免费的。`,
    failed,
  };
}

/**
 * 7 号：周期信号的谱是一根根线，间隔 1/Tp（教材 2.5 节）。
 */
function computeSigLine(params: Record<string, number>): CourseView {
  const tau = params.tau ?? 1.5;
  const basis = params.tbasis ?? 0;
  const period = sigPeriod(tau);
  const spacing = 1 / period;
  const wrong = 1 / (period / 1000);
  const failed = basis === 1;
  const bars: Array<[number, number]> = [];
  for (let k = 1; k <= 8; k++) bars.push([k * spacing, 1 / k]);
  return {
    series: [{ name: "谱线的相对高度", color: "#5ad1a5", points: bars }],
    xLabel: "频率 (kHz)",
    yLabel: "相对幅度",
    bars: true,
    readouts: [
      { label: "周期 Tp", value: `${fixed(period, 1)} ms` },
      { label: "谱线间隔 1/Tp", value: `${fixed(spacing, 3)} kHz` },
      {
        label: "把毫秒当秒算出",
        value: `${fixed(wrong, 1)} kHz`,
        warn: failed,
      },
      {
        label: "本轮判据",
        value: failed ? "差 1000 倍" : "单位对上了",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `1/${fixed(period, 1)} 里的时间单位是毫秒，写出来是 ${fixed(spacing, 3)} kHz；把毫秒当秒，结果就顶到 ${fixed(wrong, 1)} kHz，频谱轴整整错 1000 倍。单位换算错一次，图上所有线都搬到错的刻度上。`
      : `周期 ${fixed(period, 1)} ms，谱线间隔 1/Tp = ${fixed(spacing, 3)} kHz，一根不少地排在上面。周期信号只有这些离散的线，线外面的频率上一点能量都没有。`,
    failed,
  };
}

/**
 * 8 号：两个矩形卷积，宽度相加而不是相乘（教材 2.4 节）。
 */
function computeSigConv(params: Record<string, number>): CourseView {
  const tau = params.tau ?? 1.5;
  const shape = params.shape ?? 0;
  const basis = params.cbasis ?? 0;
  const x = pulseSamples(tau, shape);
  const conv: number[] = [];
  for (let i = 0; i < 2 * x.length - 1; i++) {
    let sum = 0;
    for (let j = 0; j < x.length; j++) {
      const k = i - j;
      if (k >= 0 && k < x.length) sum += x[j] * x[k];
    }
    conv.push(sum);
  }
  const widthReal = sigConvWidth(x, x);
  const widthWrong = tau * tau;
  const failed = basis === 1;
  const top = Math.max(...conv);
  const points: Array<[number, number]> = [];
  for (let i = 0; i < conv.length; i++) {
    if (conv[i] > 1e-9) points.push([i * SIG_DT, conv[i] / top]);
  }
  return {
    series: [{ name: "矩形 ⋆ 矩形", color: "#5ad1a5", points }],
    xLabel: "时间 (ms)",
    yLabel: "归一化幅度",
    readouts: [
      { label: "两个矩形的宽度", value: `${fixed(tau, 1)} ms` },
      { label: "卷积后的宽度", value: `${fixed(widthReal, 1)} ms` },
      {
        label: "按宽度相乘算",
        value: `${fixed(widthWrong, 1)} ms`,
        warn: failed,
      },
      {
        label: "本轮判据",
        value: failed ? "宽度相乘了" : "宽度相加了",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `${fixed(tau, 1)} × ${fixed(tau, 1)} 得 ${fixed(widthWrong, 2)}，可卷积出来明明宽 ${fixed(widthReal, 1)} ms——卷积是「两个支撑区相加」，不是面积相乘。宽度算错的滤波器，通带也就跟着错。`
      : `两个 ${fixed(tau, 1)} ms 的矩形卷起来，宽度变成 ${fixed(widthReal, 1)} ms，正好相加；形状也从方变成三角。卷积让波形变宽变缓，这一步是所有滤波器的底层动作。`,
    failed,
  };
}

const rayleighBasisParam: CourseParam = {
  key: "rbasis",
  label: "分布口径",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["I、Q 两路合成包络", "只取 I 路绝对值"],
};

const filterBasisParam: CourseParam = {
  key: "fbasis",
  label: "方差口径",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["乘 1/(1−ρ²)（对）", "当成不变（错）"],
};

/* ---------- 第 3 章的知识点模型：样本数、集平均、平稳性、相关时间、高斯、瑞利、白噪声、过系统 ---------- */

/** 把一条观测曲线从头生成出来（与章层 processStats 同一套随机源，便于对拍）。 */
function procKPSeries(kind: number, timeMs: number, seed: number): number[] {
  const n = Math.max(1, Math.round((timeMs / 1000) * PROC_FS));
  const rng = createRng(seed);
  const rho = arCoefficient(PROC_CORR_MS, PROC_FS);
  const drive = Math.sqrt(1 - rho * rho);
  const out: number[] = [];
  if (kind === 1) {
    let prev = rng.gauss();
    out.push(prev);
    for (let i = 1; i < n; i += 1) {
      prev = rho * prev + drive * rng.gauss();
      out.push(prev);
    }
  } else if (kind === 2) {
    const offset = rng.gauss();
    for (let i = 0; i < n; i += 1)
      out.push(offset + (PROC_DRIFT * i) / n + 0.2 * rng.gauss());
  } else {
    for (let i = 0; i < n; i += 1) out.push(rng.gauss());
  }
  return out;
}

function procKPMean(x: number[]): number {
  let sum = 0;
  for (const v of x) sum += v;
  return x.length > 0 ? sum / x.length : 0;
}

function procKPVariance(x: number[]): number {
  const m = procKPMean(x);
  let sum = 0;
  for (const v of x) sum += (v - m) ** 2;
  return x.length > 0 ? sum / x.length : 0;
}

/** 归一化自相关：R(0)=1，滞后 m 时看两段还像不像。 */
function procKPAcf(x: number[], lag: number): number {
  const m = procKPMean(x);
  let num = 0;
  let den = 0;
  for (let i = 0; i < x.length; i += 1) {
    const d = x[i] - m;
    den += d * d;
    if (i + lag < x.length) num += d * (x[i + lag] - m);
  }
  return den > 0 ? num / den : 0;
}

function procKPHistogram(
  x: number[],
  min: number,
  max: number,
  bins: number,
): number[] {
  const counts = new Array<number>(bins).fill(0);
  const width = (max - min) / bins;
  for (const v of x) {
    const index = Math.floor((v - min) / width);
    if (index >= 0 && index < bins) counts[index] += 1;
  }
  return counts.map((c) => c / (x.length * width));
}

/** 3-sigma：观测越长，时间平均的起伏越小——但缩得对不对要跟解析的 σ_T 比。 */
function computeProcSigma(params: Record<string, number>): CourseView {
  const kind = Math.min(2, Math.max(0, Math.round(params.kind ?? 0)));
  const current = Math.min(
    PROC_TIMES_MS.length - 1,
    Math.max(0, Math.round(params.timeIndex ?? 3)),
  );
  const k = Math.round(params.k ?? 100);
  const measuredSeries: [number, number][] = [];
  const theorySeries: [number, number][] = [];
  for (let i = 0; i < PROC_TIMES_MS.length; i += 1) {
    const stats = processStats(kind, PROC_TIMES_MS[i], k);
    measuredSeries.push([
      Math.log10((PROC_TIMES_MS[i] / 1000) * PROC_FS),
      stats.sigma,
    ]);
    theorySeries.push([
      Math.log10((PROC_TIMES_MS[i] / 1000) * PROC_FS),
      stats.sigmaTheory,
    ]);
  }
  const stats = processStats(kind, PROC_TIMES_MS[current], k);
  const n = Math.round((PROC_TIMES_MS[current] / 1000) * PROC_FS);
  const ratio = stats.sigmaTheory > 0 ? stats.sigma / stats.sigmaTheory : 0;
  const failed = ratio > 1.6 || ratio < 0.5;

  return {
    series: [
      {
        name: "实测 σ_T（K 条曲线的时间平均的散布）",
        color: "#5ad1a5",
        bold: true,
        points: measuredSeries,
      },
      {
        name: "理论 σ_T",
        color: "#e0a45c",
        dashed: true,
        points: theorySeries,
      },
    ],
    xLabel: "log10 样本数",
    yLabel: "时间平均的散度 σ_T",
    readouts: [
      {
        label: "观测时长",
        value: `${PROC_TIME_LABELS[current]}`,
        hint: "一条曲线截多长",
      },
      { label: "样本数 N", value: `${n}`, hint: "时长 × 采样率 10 kHz" },
      {
        label: "实测 σ_T",
        value: stats.sigma.toFixed(4),
        hint: "K 条曲线时间平均的标准差",
      },
      {
        label: "理论 σ_T",
        value: stats.sigmaTheory.toFixed(4),
        hint: kind === 1 ? "√((1+ρ)/(1−ρ)/N)" : "1/√N",
      },
      {
        label: "实测 ÷ 理论",
        value: ratio.toFixed(2),
        warn: failed,
        hint: "0.5 ~ 1.6 之间算对得上",
      },
    ],
    conclusion: failed
      ? `实测 σ_T 是理论的 ${ratio.toFixed(2)} 倍：${PROC_KINDS[kind]}这一档里，单条曲线的时间平均并不围绕过程均值收拢，长短观测给出的答案差很远——「抓一条代表全体」的前提已经不成立。`
      : `观测 ${PROC_TIME_LABELS[current]}（${n} 个样本），实测 σ_T = ${stats.sigma.toFixed(4)}，理论 ${stats.sigmaTheory.toFixed(4)}，比值 ${ratio.toFixed(2)}。时间越长比值越小，收敛速度就是 1/√N；低通档慢一些，因为相邻样本还相关、等效独立样本变少。`,
    failed,
  };
}

/** 3-ensemble：一条曲线的时间平均，凭什么等于这一时刻的集平均？ */
function computeProcEnsemble(params: Record<string, number>): CourseView {
  const kind = Math.min(2, Math.max(0, Math.round(params.kind ?? 0)));
  const timeIndex = Math.min(
    PROC_TIMES_MS.length - 1,
    Math.max(0, Math.round(params.timeIndex ?? 3)),
  );
  const timeMs = PROC_TIMES_MS[timeIndex];
  const k = Math.round(params.k ?? 100);
  const stats = processStats(kind, timeMs, k);
  const trace = procKPSeries(kind, timeMs, PROC_SEED + 31);
  const timeAverage = procKPMean(trace);
  const gap = Math.abs(timeAverage - stats.mean);
  const gate = 3 * stats.sigmaTheory;
  const failed = kind === 2 || gap > gate;
  const points: [number, number][] = stats.averages.map((value, index) => [
    index + 1,
    value,
  ]);

  return {
    series: [
      { name: "K 条曲线各自的时间平均", color: "#5ad1a5", bold: true, points },
    ],
    xLabel: "第几条曲线",
    yLabel: "时间平均",
    guides: [
      { y: stats.mean, label: "集平均" },
      { y: stats.mean + gate, label: "+3σ_T" },
      { y: stats.mean - gate, label: "−3σ_T" },
    ],
    readouts: [
      {
        label: "集平均",
        value: stats.mean.toFixed(3),
        hint: "K 条曲线的时间平均再取平均",
      },
      {
        label: "单条曲线的时间平均",
        value: timeAverage.toFixed(3),
        hint: "随手抓一条",
      },
      { label: "两者之差", value: gap.toFixed(3), hint: "3σ_T 以内算撞上了" },
      {
        label: "容差 3σ_T",
        value: gate.toFixed(3),
        hint: kind === 1 ? "低通档 σ_T 更大" : "1/√N 的三倍",
      },
      {
        label: "本轮判据",
        value: failed ? "差 > 3σ_T" : "差 ≤ 3σ_T",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `随手抓的那条曲线，时间平均是 ${timeAverage.toFixed(3)}，而同一时刻的集平均是 ${stats.mean.toFixed(3)}，差了 ${gap.toFixed(3)}，超过 3σ_T = ${gate.toFixed(3)}。${PROC_KINDS[kind]}这一档本来就不平稳，集平均随时间漂，时间平均自然追不上。`
      : `随手抓一条：时间平均 ${timeAverage.toFixed(3)}；把 100 条在同一时刻的值平均起来是 ${stats.mean.toFixed(3)}，差 ${gap.toFixed(3)}，在 3σ_T = ${gate.toFixed(3)} 之内。这就是各态历经：能用一条长时间观测去换集合平均。`,
    failed,
  };
}

/** 3-drift：平稳过程前后两段应该像一个模子；非平稳会露馅。 */
function computeProcDrift(params: Record<string, number>): CourseView {
  const kind = Math.min(2, Math.max(0, Math.round(params.kind ?? 0)));
  const timeIndex = Math.min(
    PROC_TIMES_MS.length - 1,
    Math.max(0, Math.round(params.timeIndex ?? 3)),
  );
  const timeMs = PROC_TIMES_MS[timeIndex];
  const trace = procKPSeries(kind, timeMs, PROC_SEED + 57);
  const half = Math.floor(trace.length / 2);
  const first = procKPMean(trace.slice(0, half));
  const second = procKPMean(trace.slice(half));
  const gap = Math.abs(second - first);
  const gate = 3 * processSigmaTheory(kind, timeMs);
  const failed = kind === 2 || gap > gate;
  const points: [number, number][] = trace.map((value, index) => [
    index,
    value,
  ]);

  return {
    series: [
      {
        name: `一条观测曲线（${PROC_KINDS[kind]}）`,
        color: "#5ad1a5",
        bold: true,
        points,
      },
    ],
    xLabel: "样本序号",
    yLabel: "取值",
    guides: [
      { y: first, label: "前半均值" },
      { y: second, label: "后半均值" },
    ],
    readouts: [
      { label: "前半段均值", value: first.toFixed(3) },
      { label: "后半段均值", value: second.toFixed(3) },
      { label: "两段之差", value: gap.toFixed(3), warn: failed },
      {
        label: "容差 3σ_T",
        value: gate.toFixed(3),
        hint: "平稳时两段只该差这么点",
      },
      {
        label: "本轮判据",
        value: failed ? "差 > 3σ_T" : "差 ≤ 3σ_T",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `前半段均值 ${first.toFixed(3)}，后半段 ${second.toFixed(3)}，差 ${gap.toFixed(3)}，远超 3σ_T = ${gate.toFixed(3)}。均值自己在动，说明这条过程不平稳——教科书里所有「时间平均收敛到常数」的结论，都建立在平稳这个前提上。`
      : `前半段均值 ${first.toFixed(3)}、后半段 ${second.toFixed(3)}，差 ${gap.toFixed(3)}，在 3σ_T = ${gate.toFixed(3)} 之内。前后两段统计上分不出彼此，这就是平稳的样子。`,
    failed,
  };
}

/** 3-acf：相关时间有多长——自相关掉到 1/e 需要几个样本。 */
function computeProcAcf(params: Record<string, number>): CourseView {
  const kind = Math.min(2, Math.max(0, Math.round(params.kind ?? 0)));
  const timeIndex = Math.min(
    PROC_TIMES_MS.length - 1,
    Math.max(0, Math.round(params.timeIndex ?? 3)),
  );
  const timeMs = PROC_TIMES_MS[timeIndex];
  const trace = procKPSeries(kind, timeMs, PROC_SEED + 71);
  const rho = arCoefficient(PROC_CORR_MS, PROC_FS);
  const lags = 40;
  const measured: [number, number][] = [];
  const theory: [number, number][] = [];
  for (let lag = 0; lag <= lags; lag += 1) {
    measured.push([lag, procKPAcf(trace, lag)]);
    theory.push([lag, kind === 1 ? rho ** lag : lag === 0 ? 1 : 0]);
  }
  let measuredLag = 0;
  for (let lag = 1; lag <= lags; lag += 1) {
    if (measured[lag][1] < Math.exp(-1)) {
      measuredLag = lag;
      break;
    }
  }
  const theoryLag = Math.round(1 / -Math.log(rho));
  const failed = kind !== 1 || Math.abs(measuredLag - theoryLag) > 3;

  return {
    series: [
      {
        name: "实测自相关 R(τ)/R(0)",
        color: "#5ad1a5",
        bold: true,
        points: measured,
      },
      {
        name: kind === 1 ? "理论 ρ^m" : "理论（无相关）",
        color: "#e0a45c",
        dashed: true,
        points: theory,
      },
    ],
    xLabel: "滞后（样本数）",
    yLabel: "归一化自相关",
    guides: [{ y: Math.exp(-1), label: "1/e" }],
    readouts: [
      {
        label: "R(1)/R(0)",
        value: measured[1][1].toFixed(3),
        hint: "相邻两个样本有多像",
      },
      {
        label: "相关时间（实测）",
        value: `${measuredLag} 个样本`,
        hint: "自相关掉到 1/e 的滞后",
      },
      {
        label: "相关时间（理论）",
        value: `${theoryLag} 个样本`,
        hint: "ρ = exp(−1/(τ·fs))，τ = 1 ms、fs = 10 kHz",
      },
      {
        label: "本轮判据",
        value: failed ? "相关时间对不上" : "相关时间对得上",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `实测自相关在 ${measuredLag} 个样本就掉到 1/e，理论上应该是 ${theoryLag} 个——${PROC_KINDS[kind]}这一档的相关结构已经不是「一阶低通」那副样子了，所谓相关时间只是对特定谱形才有意义。`
      : `相邻样本相关 ${measured[1][1].toFixed(3)}，一路衰减到 1/e 用了 ${measuredLag} 个样本，与理论上 ρ^m 的 ${theoryLag} 个一致。相关时间就是「隔多久还像同一个值」，它由谱宽决定：带宽越窄，相关时间越长。`,
    failed,
  };
}

/** 3-gauss：高斯过程的取值分布该贴着钟形曲线。 */
function computeProcGauss(params: Record<string, number>): CourseView {
  const kind = Math.min(2, Math.max(0, Math.round(params.kind ?? 0)));
  // 观测时长 T 在这里就是样本数：时间越长，直方图越顺、最大偏差越小。100 ms 那档是 2000 个样本。
  const gaussTimeIndex = Math.min(
    PROC_TIMES_MS.length - 1,
    Math.max(0, Math.round(params.timeIndex ?? 3)),
  );
  const gaussSamples = 20 * PROC_TIMES_MS[gaussTimeIndex];
  const trace = procKPSeries(kind, gaussSamples, PROC_SEED + 83);
  const bins = 41;
  const hist = procKPHistogram(trace, -4, 4, bins);
  const measured: [number, number][] = [];
  const theory: [number, number][] = [];
  let dev = 0;
  for (let i = 0; i < bins; i += 1) {
    const x = -4 + (i + 0.5) * (8 / bins);
    const p = Math.exp(-(x * x) / 2) / Math.sqrt(2 * Math.PI);
    measured.push([x, hist[i]]);
    theory.push([x, p]);
    dev = Math.max(dev, Math.abs(hist[i] - p));
  }
  const mean = procKPMean(trace);
  const failed = kind === 2 || dev > 0.05;

  return {
    series: [
      {
        name: "实测取值分布（直方图）",
        color: "#5ad1a5",
        bold: true,
        points: measured,
      },
      { name: "理论高斯分布", color: "#e0a45c", dashed: true, points: theory },
    ],
    xLabel: "取值",
    yLabel: "概率密度",
    readouts: [
      {
        label: "样本均值",
        value: mean.toFixed(3),
        warn: Math.abs(mean) > 0.2,
        hint: "平稳时该在 0 附近",
      },
      {
        label: "样本标准差",
        value: Math.sqrt(procKPVariance(trace)).toFixed(3),
      },
      {
        label: "与钟形曲线的最大偏差",
        value: dev.toFixed(3),
        warn: failed,
        hint: "大于 0.05 就不像高斯了",
      },
      {
        label: "观测时长",
        value: `${PROC_TIMES_MS[gaussTimeIndex]} ms`,
        hint: `对应 ${gaussSamples} 个样本`,
      },
      {
        label: "本轮判据",
        value: failed ? "偏差 > 0.05" : "偏差 ≤ 0.05",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `直方图与钟形曲线的最大偏差 ${dev.toFixed(3)}，均值 ${mean.toFixed(3)} 也压不住——${PROC_KINDS[kind]}这一档的取值分布已经不是高斯的了。高斯过程的价值在于「一阶、二阶矩定完，全部统计特性就定了」，前提是真的高斯。`
      : `直方图贴着 σ = 1 的钟形曲线，最大偏差 ${dev.toFixed(3)}，均值 ${mean.toFixed(3)}、标准差 ${Math.sqrt(procKPVariance(trace)).toFixed(3)}。对高斯过程，只要这两个数对了，整条分布就定了——这是后面噪声分析全靠它的原因。`,
    failed,
  };
}

/** 3-rayleigh：窄带噪声的包络不是高斯的，是瑞利的。 */
function computeProcRayleigh(params: Record<string, number>): CourseView {
  const basis = Math.round(params.rbasis ?? 0);
  const n = 20000;
  const rng = createRng(PROC_SEED + 97);
  const env: number[] = [];
  const absOne: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const iPart = rng.gauss();
    const qPart = rng.gauss();
    env.push(Math.sqrt(iPart * iPart + qPart * qPart));
    absOne.push(Math.abs(iPart));
  }
  const used = basis === 1 ? absOne : env;
  const bins = 40;
  const hist = procKPHistogram(used, 0, 4, bins);
  const measured: [number, number][] = [];
  const theory: [number, number][] = [];
  let dev = 0;
  for (let i = 0; i < bins; i += 1) {
    const x = (i + 0.5) * (4 / bins);
    const p = x * Math.exp(-(x * x) / 2);
    measured.push([x, hist[i]]);
    theory.push([x, p]);
    dev = Math.max(dev, Math.abs(hist[i] - p));
  }
  const mean = procKPMean(used);
  const theoryMean = Math.sqrt(Math.PI / 2);
  let peak = 0;
  let peakX = 0;
  for (const [x, y] of measured) {
    if (y > peak) {
      peak = y;
      peakX = x;
    }
  }
  const failed = basis === 1 || dev > 0.06;

  return {
    series: [
      {
        name: basis === 1 ? "实测：单路取绝对值" : "实测：包络分布",
        color: "#5ad1a5",
        bold: true,
        points: measured,
      },
      { name: "理论瑞利分布", color: "#e0a45c", dashed: true, points: theory },
    ],
    xLabel: "取值",
    yLabel: "概率密度",
    readouts: [
      { label: "均值", value: mean.toFixed(3), hint: "瑞利是 √(π/2) ≈ 1.253" },
      { label: "理论均值", value: theoryMean.toFixed(3) },
      {
        label: "峰值位置（实测）",
        value: peakX.toFixed(2),
        hint: "瑞利峰值在 σ = 1",
      },
      { label: "与瑞利曲线的最大偏差", value: dev.toFixed(3), warn: failed },
      {
        label: "本轮判据",
        value: failed ? "不是包络" : "贴着瑞利",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `这是单路取绝对值，均值 ${mean.toFixed(3)}，而窄带噪声的包络均值应该是 ${theoryMean.toFixed(3)}——少了正交的那一路，分布就从瑞利退化成半正态。包络检波要的是 I、Q 两路一起。`
      : `包络的均值 ${mean.toFixed(3)}，与瑞利的 √(π/2) = ${theoryMean.toFixed(3)} 吻合，峰值落在 ${peakX.toFixed(2)}（理论 σ = 1），与瑞利曲线最大偏差 ${dev.toFixed(3)}。窄带噪声的包络服从瑞利、相位服从均匀，这是包络检波误码分析的起点。`,
    failed,
  };
}

/** 3-white：白噪声的自相关只在零滞后有值，其余全是 0。 */
function computeProcWhite(params: Record<string, number>): CourseView {
  const kind = Math.min(2, Math.max(0, Math.round(params.kind ?? 0)));
  const timeIndex = Math.min(
    PROC_TIMES_MS.length - 1,
    Math.max(0, Math.round(params.timeIndex ?? 3)),
  );
  const timeMs = PROC_TIMES_MS[timeIndex];
  const trace = procKPSeries(kind, timeMs, PROC_SEED + 91);
  const rho = arCoefficient(PROC_CORR_MS, PROC_FS);
  const lags = 30;
  const measured: [number, number][] = [];
  const theory: [number, number][] = [];
  for (let lag = 0; lag <= lags; lag += 1) {
    measured.push([lag, procKPAcf(trace, lag)]);
    theory.push([lag, lag === 0 ? 1 : kind === 1 ? rho ** lag : 0]);
  }
  const r1 = measured[1][1];
  const failed = Math.abs(r1) > 0.1;

  return {
    series: [
      {
        name: "实测自相关 R(τ)/R(0)",
        color: "#5ad1a5",
        bold: true,
        points: measured,
      },
      {
        name: "理论：白噪声只有 R(0)=1",
        color: "#e0a45c",
        dashed: true,
        points: theory,
      },
    ],
    xLabel: "滞后（样本数）",
    yLabel: "归一化自相关",
    guides: [{ y: 0, label: "零" }],
    readouts: [
      { label: "R(0)/R(0)", value: "1.000", hint: "零点永远是自己" },
      {
        label: "R(1)/R(0)",
        value: r1.toFixed(3),
        warn: failed,
        hint: "白噪声应接近 0",
      },
      { label: "R(10)/R(0)", value: measured[10][1].toFixed(3) },
      {
        label: "本轮判据",
        value: failed ? "相邻样本还相关" : "相邻样本不相关",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `R(1)/R(0) = ${r1.toFixed(3)}，相邻两个样本还像得很：这不是白噪声，而是带宽被限住的色噪声（${PROC_KINDS[kind]}）。白噪声的谱是平的，自相关就只能是一根冲激。`
      : `R(1)/R(0) = ${r1.toFixed(3)}、R(10)/R(0) = ${measured[10][1].toFixed(3)}，除了零点几乎全塌到 0。自相关是冲激，功率谱就是常数——这就是「白」的含义：任何两个不同时刻的采样都不相关。`,
    failed,
  };
}

/** 3-filter：白噪声过一阶低通，方差被放大 1/(1−ρ²)——噪声不是原样通过的。 */
function computeProcFilter(params: Record<string, number>): CourseView {
  const basis = Math.round(params.fbasis ?? 0);
  const rho = arCoefficient(PROC_CORR_MS, PROC_FS);
  // 真正的一阶低通：y[n] = ρ·y[n−1] + w[n]，驱动 w 是方差 1 的白噪声。
  // 稳态方差 = 1/(1−ρ²)；章层那个 AR(1) 把驱动乘了 √(1−ρ²)，方差被钉在 1，不能拿来算放大倍数。
  const rng = createRng(PROC_SEED + 101);
  // 观测越长，估出来的方差越稳；10 ms 那档只有 2000 步，读数会抖。
  const filterTimeIndex = Math.min(
    PROC_TIMES_MS.length - 1,
    Math.max(0, Math.round(params.timeIndex ?? 3)),
  );
  const n = 400 * PROC_TIMES_MS[filterTimeIndex];
  let prev = rng.gauss();
  let acc = prev * prev;
  for (let i = 1; i < n; i += 1) {
    prev = rho * prev + rng.gauss();
    acc += prev * prev;
  }
  const outVar = acc / n;
  const theoryRatio = 1 / (1 - rho * rho);
  const shown = basis === 1 ? 1 : outVar;
  const curve: [number, number][] = [];
  for (let i = 0; i <= 40; i += 1) {
    const r = (i / 40) * 0.98;
    curve.push([r, 1 / (1 - r * r)]);
  }
  const failed = basis === 1 || Math.abs(outVar - theoryRatio) > 0.6;

  return {
    series: [
      {
        name: "输出方差 ÷ 输入方差（理论）",
        color: "#5ad1a5",
        bold: true,
        points: curve,
      },
      {
        name: "当前 ρ 对应的倍数",
        color: "#e0a45c",
        dashed: true,
        points: [
          [rho, theoryRatio],
          [rho, theoryRatio],
        ],
      },
    ],
    xLabel: "相关系数 ρ",
    yLabel: "方差放大倍数",
    readouts: [
      { label: "输入方差（白噪声）", value: "1.000" },
      {
        label: "输出方差（实测）",
        value: outVar.toFixed(3),
        hint: "一阶低通的输出",
      },
      {
        label: "理论倍数 1/(1−ρ²)",
        value: theoryRatio.toFixed(2),
        hint: `ρ = ${rho.toFixed(4)}`,
      },
      {
        label: "本轮用的口径",
        value:
          basis === 1
            ? "输出方差 = 输入方差"
            : "输出方差 = 输入方差 × 1/(1−ρ²)",
        warn: basis === 1,
      },
      { label: "本轮判据", value: failed ? "口径错" : "口径对", warn: failed },
    ],
    conclusion: failed
      ? `把输出方差直接当成输入方差（${shown.toFixed(3)}），就等于说「噪声过系统不掉一层」——可一阶低通把带外噪声滤掉了，带内又被放大，实测 ${outVar.toFixed(3)} 是输入的 ${(outVar / 1).toFixed(2)} 倍。`
      : `输入是方差 1 的白噪声，过一阶低通后实测方差 ${outVar.toFixed(3)}，理论 1/(1−ρ²) = ${theoryRatio.toFixed(2)}，对得上。噪声过系统不是原样通过：带宽被压窄，功率反而被放大——这正是后面算输出信噪比要乘的那一项。`,
    failed,
  };
}

/* ---------- 第 4 章的知识点模型：噪声系数、相干带宽、多普勒、路径损耗、阴影、均衡、分集、热噪声 ---------- */

const kpNfBasisParam = sigBasis(
  "nfbasis",
  "级联口径",
  "按 Friis 级联（对）",
  "各级噪声系数直接相加（错）",
);
const kpDelayParam: CourseParam = {
  key: "kpdelay",
  label: "时延展宽 τ",
  min: 0,
  max: 20,
  step: 1,
  unit: "µs",
};
const kpSymRateParam: CourseParam = {
  key: "kprate",
  label: "符号率",
  min: 8,
  max: 1024,
  step: 8,
  unit: "kBd",
};
const kpSpeedParam: CourseParam = {
  key: "kpspeed",
  label: "移动速度",
  min: 0,
  max: 150,
  step: 5,
  unit: "km/h",
};
const kpFrameParam: CourseParam = {
  key: "kpframe",
  label: "一帧时长",
  min: 1,
  max: 20,
  step: 1,
  unit: "ms",
};
const kpDistParam: CourseParam = {
  key: "kpdist",
  label: "传播距离",
  min: 1,
  max: 50,
  step: 1,
  unit: "km",
};
const kpFreqParam: CourseParam = {
  key: "kpfreq",
  label: "载波频率",
  min: 900,
  max: 2400,
  step: 100,
  unit: "MHz",
};
const kpFriisBasisParam = sigBasis(
  "frbasis",
  "距离单位",
  "按 km 代入（对）",
  "把 km 当 m 代入（错）",
);
const kpShadowSigmaParam: CourseParam = {
  key: "kpsigma",
  label: "阴影标准差 σ",
  min: 2,
  max: 10,
  step: 1,
  unit: "dB",
};
const kpMarginParam: CourseParam = {
  key: "kpmargin",
  label: "链路余量",
  min: 0,
  max: 20,
  step: 1,
  unit: "dB",
};
const kpBranchParam: CourseParam = {
  key: "kpbranch",
  label: "分集支路数",
  min: 1,
  max: 4,
  step: 1,
  unit: "路",
};
const kpNoiseBandParam: CourseParam = {
  key: "kpband",
  label: "接收带宽",
  min: 1,
  max: 10000,
  step: 1,
  unit: "kHz",
};
const kpTnBasisParam = sigBasis(
  "tnbasis",
  "噪声功率的算法",
  "含带宽项 −174 + 10lg B（对）",
  "按每赫兹 −174 dBm（错）",
);

function computeNoiseFigure(params: Record<string, number>): CourseView {
  const basis = Math.round(params.nfbasis ?? 0);
  const f1 = 10 ** (2 / 10);
  const g1 = 10 ** (20 / 10);
  const f2 = 10 ** (4 / 10);
  const cascaded = f1 + (f2 - 1) / g1;
  const cascadedDb = 10 * Math.log10(cascaded);
  const naiveDb = 6;
  const failed = basis === 1;
  const points: Array<[number, number]> = [];
  for (let gainDb = 0; gainDb <= 30; gainDb += 1) {
    const gain = 10 ** (gainDb / 10);
    points.push([gainDb, 10 * Math.log10(f1 + (f2 - 1) / gain)]);
  }
  return {
    series: [
      { name: "级联噪声系数", color: "#5ad1a5", points },
      {
        name: "当前第一级增益",
        color: "#e0a45c",
        marker: true,
        points: [[20, cascadedDb]],
      },
    ],
    xLabel: "第一级增益（dB）",
    yLabel: "级联噪声系数（dB）",
    readouts: [
      {
        label: "第一级",
        value: "2.0 dB（增益 20 dB）",
        hint: "低噪放自己也有噪声，但它的增益把后面几级的噪声按比例压了下去。",
      },
      {
        label: "第二级",
        value: "4.0 dB",
        hint: "混频与中放的噪声系数通常比第一级还差，它们靠第一级的增益托着。",
      },
      {
        label: "级联噪声系数",
        value:
          basis === 1
            ? `${naiveDb.toFixed(2)} dB`
            : `${cascadedDb.toFixed(2)} dB`,
        warn: failed,
      },
      {
        label: "与直接相加的差",
        value: `${Math.abs(naiveDb - cascadedDb).toFixed(2)} dB`,
        hint: "噪声系数是「相对输入信噪比的恶化倍数」，不是可以排队的功率，级联要走 Friis 式。",
      },
    ],
    conclusion: failed
      ? `把两级噪声系数直接加起来得到 6.00 dB，可真正的级联值是 ${cascadedDb.toFixed(2)} dB——差出来的 3.96 dB 全是「后级噪声先被前级增益除掉」的那部分。噪声系数是倍数不是功率，第一级的增益越大，后面几级越不值钱，所以链路的第一级永远该是低噪放加足够的增益。`
      : `第一级 2.0 dB 配 20 dB 增益，第二级的 4.0 dB 进到级联里只剩 (2.51−1)/100 = 0.015 倍，级联总噪声系数 ${cascadedDb.toFixed(2)} dB。整条链的噪声几乎由第一级决定，这就是低噪放必须放在最前面的量化理由。`,
    failed,
  };
}

function computeCoherenceBand(params: Record<string, number>): CourseView {
  const delay = Math.min(20, Math.max(0, params.kpdelay ?? 1));
  const rate = Math.min(1024, Math.max(8, params.kprate ?? 100));
  const bc = delay <= 0 ? 2000 : 1000 / (5 * delay);
  const failed = bc < rate;
  const points: Array<[number, number]> = [];
  for (let tau = 0.5; tau <= 20; tau += 0.5)
    points.push([tau, 1000 / (5 * tau)]);
  return {
    series: [
      { name: "相干带宽 Bc", color: "#5ad1a5", points },
      {
        name: "当前时延展宽",
        color: "#e0a45c",
        marker: true,
        points: [[delay, bc]],
      },
    ],
    xLabel: "时延展宽 τ（µs）",
    yLabel: "相干带宽（kHz）",
    readouts: [
      {
        label: "时延展宽 τ",
        value: `${delay.toFixed(0)} µs`,
        hint: "多径里最晚到的那条比最先到的晚了多久。",
      },
      {
        label: "相干带宽 Bc",
        value: `${bc.toFixed(1)} kHz`,
        hint: "经验式 Bc ≈ 1/(5τ)：τ 越大，能保持「平坦」的带宽越窄。",
      },
      {
        label: "符号率 Rs",
        value: `${rate.toFixed(0)} kBd`,
        hint: "符号率决定信号占多宽的频带。",
      },
      {
        label: "判据",
        value: failed ? "Bc < Rs：频率选择性衰落" : "Bc ≥ Rs：近似平坦",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `τ = ${delay.toFixed(0)} µs 时相干带宽只剩 ${bc.toFixed(1)} kHz，而符号率有 ${rate.toFixed(0)} kBd——信号占的频带比「信道平坦的宽度」还宽，不同频率分量被不同地衰减，这就是频率选择性衰落。代价是码元之间互相拖尾（ISI），得靠均衡或者把符号率降下来。`
      : `τ = ${delay.toFixed(0)} µs 换来的相干带宽 ${bc.toFixed(1)} kHz，比符号率 ${rate.toFixed(0)} kBd 宽，整段信号落在同一个「平坦」区间里，幅度和相位一起变、不挑频率，这就是平坦衰落。同一套链路，只要把符号率提到 Bc 以上，它立刻变成频率选择性衰落。`,
    failed,
  };
}

function computeDopplerSpread(params: Record<string, number>): CourseView {
  const speed = Math.min(150, Math.max(0, params.kpspeed ?? 10));
  const frame = Math.min(20, Math.max(1, params.kpframe ?? 10));
  const fd = ((speed / 3.6) * 2.4e9) / 3e8;
  const tc = fd <= 0 ? 1000 : (0.423 / fd) * 1000;
  const failed = tc < frame;
  const points: Array<[number, number]> = [];
  for (let v = 0; v <= 150; v += 5) {
    const f = ((v / 3.6) * 2.4e9) / 3e8;
    points.push([v, f <= 0 ? 1000 : (0.423 / f) * 1000]);
  }
  return {
    series: [
      { name: "相干时间 Tc", color: "#5ad1a5", points },
      {
        name: "当前速度",
        color: "#e0a45c",
        marker: true,
        points: [[speed, tc]],
      },
    ],
    xLabel: "移动速度（km/h）",
    yLabel: "相干时间（ms）",
    readouts: [
      {
        label: "移动速度",
        value: `${speed.toFixed(0)} km/h`,
        hint: "载波按 2.4 GHz 算，速度换算成米每秒再乘 2π/λ。",
      },
      {
        label: "多普勒频移 fd",
        value: `${fd.toFixed(1)} Hz`,
        hint: "fd = v·fc/c；它决定信道「变脸」的快慢。",
      },
      {
        label: "相干时间 Tc",
        value: `${tc.toFixed(2)} ms`,
        hint: "Tc ≈ 0.423/fd：这段时间里信道基本没变。",
      },
      {
        label: "与一帧比",
        value: failed
          ? `Tc < ${frame.toFixed(0)} ms：一帧内信道就变了`
          : `Tc ≥ ${frame.toFixed(0)} ms：一帧内信道不变`,
        warn: failed,
      },
    ],
    conclusion: failed
      ? `速度 ${speed.toFixed(0)} km/h 时多普勒频移 ${fd.toFixed(1)} Hz、相干时间只有 ${tc.toFixed(2)} ms，比一帧 ${frame.toFixed(0)} ms 还短——帧还没发完信道已经换了一副面孔，按帧估出来的信道参数到了帧尾就不作数了。这就是快衰落，导频必须插得更密。`
      : `速度 ${speed.toFixed(0)} km/h 只带来 ${fd.toFixed(1)} Hz 的多普勒，相干时间 ${tc.toFixed(2)} ms 比一帧 ${frame.toFixed(0)} ms 长，整帧里信道几乎不动，按帧头导频估一次就能用到底，这是慢衰落。速度一旦上去，同一套导频图案就不够用了。`,
    failed,
  };
}

function computeFriisLoss(params: Record<string, number>): CourseView {
  const dist = Math.min(50, Math.max(1, params.kpdist ?? 1));
  const freq = Math.min(2400, Math.max(900, params.kpfreq ?? 900));
  const basis = Math.round(params.frbasis ?? 0);
  const dTerm = 20 * Math.log10(basis === 1 ? dist * 1000 : dist);
  const loss = 32.44 + dTerm + 20 * Math.log10(freq);
  const failed = basis === 1;
  const points: Array<[number, number]> = [];
  for (let d = 1; d <= 50; d += 1)
    points.push([d, 32.44 + 20 * Math.log10(d) + 20 * Math.log10(freq)]);
  return {
    series: [
      { name: "自由空间损耗", color: "#5ad1a5", points },
      {
        name: "当前距离",
        color: "#e0a45c",
        marker: true,
        points: [[dist, loss]],
      },
    ],
    xLabel: "传播距离（km）",
    yLabel: "路径损耗（dB）",
    readouts: [
      {
        label: "传播距离",
        value: `${dist.toFixed(0)} km`,
        hint: "自由空间公式里的距离单位是 km，不是 m。",
      },
      {
        label: "载波频率",
        value: `${freq.toFixed(0)} MHz`,
        hint: "频率越高，同样距离上损耗越大。",
      },
      { label: "路径损耗", value: `${loss.toFixed(2)} dB`, warn: failed },
      {
        label: "距离翻倍多付",
        value: "6.02 dB",
        hint: "20lg2 = 6.02：距离每翻一倍，损耗加 6 dB；这是自由空间特有的斜率。",
      },
    ],
    conclusion: failed
      ? `把 ${dist.toFixed(0)} km 当成 ${(dist * 1000).toFixed(0)} m 代进公式，损耗一下多出 60 dB，等于凭空多出六个数量级的功率。自由空间公式 32.44 + 20lg d(km) + 20lg f(MHz) 里的距离是 km，单位换了公式就整体错位。`
      : `距离 ${dist.toFixed(0)} km、频率 ${freq.toFixed(0)} MHz，自由空间损耗 ${loss.toFixed(2)} dB。这条直线的斜率是 20 dB/十倍距，也就是距离翻倍多付 6.02 dB——它只跟距离和频率有关，与天线增益、发射功率都无关，所以链路预算里它总是最大的一项。`,
    failed,
  };
}

function computeShadowOutage(params: Record<string, number>): CourseView {
  const sigma = Math.min(10, Math.max(2, params.kpsigma ?? 4));
  const margin = Math.min(20, Math.max(0, params.kpmargin ?? 10));
  const outage = qFunction(margin / sigma);
  const needMargin = 2.326 * sigma;
  const failed = outage > 0.01;
  const points: Array<[number, number]> = [];
  for (let m = 0; m <= 20; m += 0.5) points.push([m, qFunction(m / sigma)]);
  return {
    series: [
      { name: "中断概率", color: "#5ad1a5", points },
      {
        name: "当前余量",
        color: "#e0a45c",
        marker: true,
        points: [[margin, outage]],
      },
    ],
    xLabel: "链路余量（dB）",
    yLabel: "中断概率",
    readouts: [
      {
        label: "链路余量",
        value: `${margin.toFixed(0)} dB`,
        hint: "设计时在平均路损之上多留的那几 dB。",
      },
      {
        label: "阴影标准差 σ",
        value: `${sigma.toFixed(0)} dB`,
        hint: "遮挡、绕射造成的慢变化，按对数正态建模。",
      },
      {
        label: "中断概率",
        value: `${(outage * 100).toFixed(2)} %`,
        warn: failed,
      },
      {
        label: "要做到 1% 中断",
        value: `≥ ${needMargin.toFixed(1)} dB`,
        hint: "Q⁻¹(0.01) = 2.326，余量至少 2.326σ 才压得住 1% 的中断。",
      },
    ],
    conclusion: failed
      ? `余量 ${margin.toFixed(0)} dB 只相当于 ${(margin / sigma).toFixed(2)} 个阴影标准差，中断概率 ${(outage * 100).toFixed(2)}%——按这个 σ 要压到 1%，余量得给到 ${needMargin.toFixed(1)} dB。阴影衰落是慢变化，天线挪几米、换条路都躲不掉，只能靠余量硬扛。`
      : `余量 ${margin.toFixed(0)} dB 相当于 ${(margin / sigma).toFixed(2)} 个标准差，中断概率 ${(outage * 100).toFixed(2)}%，已经在 1% 以下。注意这条曲线是按对数正态算的：σ 一大，同样的余量立刻不够，所以 σ 必须实测，不能拍一个「大概 6 dB」。`,
    failed,
  };
}

function computeEqualizerTaps(params: Record<string, number>): CourseView {
  const delay = Math.min(20, Math.max(0, params.kpdelay ?? 1));
  const rate = Math.min(1024, Math.max(8, params.kprate ?? 100));
  const ts = 1000 / rate;
  const spread = delay / ts;
  const taps = Math.ceil(spread) + 1;
  const failed = spread > 1;
  const points: Array<[number, number]> = [];
  for (let r = 8; r <= 1024; r += 8) points.push([r, delay / (1000 / r)]);
  return {
    series: [
      { name: "展宽的符号数", color: "#5ad1a5", points },
      {
        name: "当前符号率",
        color: "#e0a45c",
        marker: true,
        points: [[rate, spread]],
      },
    ],
    xLabel: "符号率（kBd）",
    yLabel: "时延展宽／符号周期",
    readouts: [
      {
        label: "时延展宽 τ",
        value: `${delay.toFixed(0)} µs`,
        hint: "多径造成的到达时间差。",
      },
      {
        label: "符号周期 Ts",
        value: `${ts.toFixed(3)} µs`,
        hint: "Ts = 1/Rs；符号率越高，每个符号越短。",
      },
      { label: "展宽几个符号", value: `${spread.toFixed(2)} 个`, warn: failed },
      {
        label: "最少抽头数",
        value: `${taps} 个`,
        hint: "要覆盖掉 τ 这么长的拖尾，抽头间隔取 Ts，至少 ⌈τ/Ts⌉+1 个。",
      },
    ],
    conclusion: failed
      ? `τ = ${delay.toFixed(0)} µs 抵得上 ${spread.toFixed(2)} 个符号周期，拖尾跨进了后面好几个码元，一个抽头连自己的主峰都盖不住，最少要 ${taps} 个。均衡器的长度是被 τ/Ts 逼出来的，不是拍脑袋定的。`
      : `τ = ${delay.toFixed(0)} µs 只摊到 ${spread.toFixed(2)} 个符号周期，拖尾还落在同一个码元里，${taps} 个抽头就够把主峰抓回来。把符号率往上提，τ/Ts 会一起涨，抽头数跟着涨——所以高速链路里均衡器总是最先变复杂的那块。`,
    failed,
  };
}

function computeDiversityGain(params: Record<string, number>): CourseView {
  const branches = Math.min(4, Math.max(1, Math.round(params.kpbranch ?? 2)));
  const single = 1 - Math.exp(-0.1);
  const outage = single ** branches;
  const gainDb = 10 * Math.log10(single / outage);
  const failed = outage > 0.01;
  const points: Array<[number, number]> = [];
  for (let n = 1; n <= 4; n += 1) points.push([n, single ** n * 100]);
  return {
    series: [{ name: "中断概率", color: "#5ad1a5", points }],
    xLabel: "分集支路数",
    yLabel: "中断概率（%）",
    readouts: [
      {
        label: "分集支路数",
        value: `${branches} 路`,
        hint: "相互独立的多径、极化或空间支路。",
      },
      {
        label: "单支路中断",
        value: `${(single * 100).toFixed(2)} %`,
        hint: "10 dB 余量下，瑞利衰落单支路中断 1−e^(−0.1)。",
      },
      {
        label: "合成后中断",
        value: `${(outage * 100).toFixed(3)} %`,
        warn: failed,
      },
      {
        label: "分集增益",
        value: `${gainDb.toFixed(2)} dB`,
        hint: "10lg(单支路中断/合成中断)，等价于把余量加了多少。",
      },
    ],
    conclusion: failed
      ? `只有一路时中断 ${(outage * 100).toFixed(2)}%，再怎么提发射功率也是沿着同一条瑞利曲线走。分集的价值在于把中断概率乘起来：每多一路独立的支路，就再乘一次 9.52%，两路就掉到 1% 以下。`
      : `${branches} 路独立支路把中断从 9.52% 压到 ${(outage * 100).toFixed(3)}%，等于白捡 ${gainDb.toFixed(2)} dB 的余量，而且不需要多发一瓦功率。代价是要有真正独立的支路——支路之间相关性一高，乘起来这一步就不成立了。`,
    failed,
  };
}

function computeThermalNoise(params: Record<string, number>): CourseView {
  const band = Math.min(10000, Math.max(1, params.kpband ?? 1000));
  const basis = Math.round(params.tnbasis ?? 0);
  const bw = band * 1000;
  const dbm = -174 + 10 * Math.log10(bw);
  const failed = basis === 1;
  const points: Array<[number, number]> = [];
  for (let i = 0; i <= 40; i += 1) {
    const b = 10 ** (i / 4);
    points.push([b, -174 + 10 * Math.log10(b)]);
  }
  return {
    series: [
      { name: "热噪声功率", color: "#5ad1a5", points },
      { name: "当前带宽", color: "#e0a45c", marker: true, points: [[bw, dbm]] },
    ],
    xLabel: "带宽（Hz）",
    yLabel: "噪声功率（dBm）",
    readouts: [
      {
        label: "接收带宽",
        value: `${band.toFixed(0)} kHz`,
        hint: "噪声功率正比于带宽，带宽翻十倍噪声抬 10 dB。",
      },
      {
        label: "热噪声功率",
        value: basis === 1 ? "−174.00 dBm" : `${dbm.toFixed(1)} dBm`,
        warn: failed,
      },
      {
        label: "噪声谱密度",
        value: "−174 dBm/Hz",
        hint: "k·T₀ = 4.0×10⁻²¹ W/Hz，290 K 下的底噪。",
      },
      {
        label: "与 1 Hz 相差",
        value: `${(10 * Math.log10(bw)).toFixed(1)} dB`,
        hint: "−174 只是每赫兹的值，真收到的噪声要乘上带宽。",
      },
    ],
    conclusion: failed
      ? `−174 dBm 是「每赫兹」的噪声功率，不是接收机真正收到的噪声。带宽 ${band.toFixed(0)} kHz 一乘，噪声抬到 ${dbm.toFixed(1)} dBm，差了 ${(10 * Math.log10(bw)).toFixed(1)} dB——漏掉带宽项，链路预算会凭空乐观几十 dB。`
      : `带宽 ${band.toFixed(0)} kHz 对应 ${(10 * Math.log10(bw)).toFixed(1)} dB 的「带宽增益」，热噪声从 −174 dBm/Hz 抬到 ${dbm.toFixed(1)} dBm。所以窄带系统的灵敏度天然好：同样的噪声系数，带宽每缩十倍，底噪就低 10 dB。`,
    failed,
  };
}

/* ---------- 第 5 章的知识点模型：调制度、单双边带、包络门限、卡森带宽、制度增益、预加重、门限效应、AM 与 FM ---------- */

// 第 5 章消息的最高频：两条谱线 1 kHz 与 1.5 kHz，所以 fm = 1.5 kHz。
const MOD_FM = 1.5;

const kpBandBasisParam = sigBasis(
  "dbbasis",
  "双边带与单边带的带宽",
  "DSB 2fm、SSB fm（对）",
  "SSB 也按 2fm 算（错）",
);
const kpCarsonBasisParam = sigBasis(
  "cabasis",
  "卡森带宽",
  "2(β+1)fm（对）",
  "只算 2Δf（漏掉两边）",
);
const kpGainBasisParam = sigBasis(
  "gbbasis",
  "制度增益",
  "3β²(β+1)（对）",
  "3β²（漏掉 β+1）",
);
const kpRcParam: CourseParam = {
  key: "kprc",
  label: "检波 RC",
  min: 10,
  max: 400,
  step: 10,
  unit: "µs",
};
const kpPreParam: CourseParam = {
  key: "kppre",
  label: "预加重 RC",
  min: 20,
  max: 500,
  step: 10,
  unit: "µs",
};

function computeAmIndex(params: Record<string, number>): CourseView {
  const m = params.m ?? 0.6;
  const lowest = 1 - m;
  const failed = m > 1;
  const curve: Array<[number, number]> = [];
  for (let i = 2; i <= 30; i += 1) {
    const mm = i * 0.05;
    curve.push([mm, 1 - mm]);
  }
  return {
    series: [
      { name: "包络最低点 1 − m", color: "#5ad1a5", points: curve },
      { name: "当前调制度", color: "#e0a45c", points: [[m, lowest]] },
    ],
    xLabel: "调制度 m",
    yLabel: "包络最低点 / 载波幅度",
    guides: [{ y: 0, label: "过调制分界" }],
    yRange: [-0.6, 1.1],
    readouts: [
      {
        label: "调制度",
        value: m.toFixed(2),
        hint: "m = 消息峰值 ÷ 载波幅度",
      },
      {
        label: "包络最低点",
        value: lowest.toFixed(2),
        hint: "1 − m，小于 0 就说明包络翻了",
        warn: failed,
      },
      {
        label: "峰值功率倍数",
        value: (((1 + m) * (1 + m)) / 2).toFixed(2),
        hint: "相对未调制载波，m 越大越费功率",
      },
      {
        label: "本轮判据",
        value: failed ? "m > 1：过调制" : "m ≤ 1：包络不反相",
        hint: "过调制时包络检波会把相位翻转读成一个凹口",
      },
    ],
    conclusion: failed
      ? `m = ${m.toFixed(2)}，包络最低点 1 − m = ${lowest.toFixed(2)}，已经掉到 0 以下。过调制那一段里 1 + m·x(t) 变负，包络跨过零点再翻回来，包络检波器只会把这段读成一个凹口和一段反相——听起来就是严重失真。AM 想不失真，m 必须压在 1 以内，代价是峰值功率只用到 1.5 倍载波。`
      : `m = ${m.toFixed(2)}，包络最低点 1 − m = ${lowest.toFixed(2)}，还稳稳落在 0 以上：1 + m·x(t) 始终为正，包络形状就是消息形状，二极管检波器能原样取出。调制度越接近 1，同样功率里消息占得越多；一旦超过 1，包络反相，检波就失真了。`,
    failed,
  };
}

function computeDsbSsb(params: Record<string, number>): CourseView {
  const wrong = (params.dbbasis ?? 0) === 1;
  const dsb = 2 * MOD_FM;
  const ssb = wrong ? 2 * MOD_FM : MOD_FM;
  const failed = wrong;
  return {
    series: [
      {
        name: "每种调制占的带宽",
        color: "#5ad1a5",
        points: [
          [1, dsb],
          [2, ssb],
        ],
      },
    ],
    xLabel: "1 = DSB，2 = SSB",
    yLabel: "带宽 / kHz",
    bars: true,
    xTicks: [1, 2],
    readouts: [
      {
        label: "消息最高频 fm",
        value: `${MOD_FM.toFixed(1)} kHz`,
        hint: "两条谱线 1 kHz 与 1.5 kHz",
      },
      {
        label: "DSB 带宽",
        value: `${dsb.toFixed(1)} kHz`,
        hint: "上下两个边带，各占 fm",
      },
      {
        label: "SSB 带宽",
        value: `${ssb.toFixed(1)} kHz`,
        hint: "只发一个边带",
        warn: failed,
      },
      {
        label: "本轮判据",
        value: failed ? "SSB 被算成 2fm" : "SSB = fm，正好是 DSB 的一半",
        hint: "带内容量按赫兹算，多算一倍就是白扔一半带宽",
      },
    ],
    conclusion: failed
      ? `按 2fm 给 SSB 算带宽，${dsb.toFixed(1)} kHz 里有一半是空的：单边带只发一个边带，消息的最高频还是 ${MOD_FM.toFixed(1)} kHz，谱线最高就落在载波上方 ${MOD_FM.toFixed(1)} kHz 处。多留的那一倍带宽不会多传一个比特，只是让相邻信道排得更紧。`
      : `DSB 发上下两个边带，占 2fm = ${dsb.toFixed(1)} kHz；SSB 只发其中一个，占 fm = ${ssb.toFixed(1)} kHz，正好一半。这也是 SSB 在短波通信里比 DSB 省带宽的原因——同样的消息内容，占的赫兹少一半。`,
    failed,
  };
}

function computeEnvelopeRc(params: Record<string, number>): CourseView {
  const rcMs = (params.kprc ?? 50) / 1000;
  const fc = 8;
  const lowLimit = 1 / (2 * Math.PI * fc);
  const highLimit = 1 / (2 * Math.PI * MOD_FM);
  const failed = rcMs < lowLimit || rcMs > highLimit;
  const tooBig = rcMs > highLimit;
  const cut = highLimit * 1000;
  const points: Array<[number, number]> = [];
  for (let i = 1; i <= 40; i += 1) {
    const us = i * 10;
    points.push([us, us / 1000]);
  }
  return {
    series: [
      { name: "检波 RC", color: "#5ad1a5", points },
      {
        name: "对角线切割上限",
        color: "#e0a45c",
        points: [
          [10, highLimit],
          [400, highLimit],
        ],
      },
    ],
    xLabel: "检波时间常数 RC / µs",
    yLabel: "RC / ms",
    guides: [{ y: lowLimit, label: "载波放电下限" }],
    readouts: [
      {
        label: "检波 RC",
        value: `${(params.kprc ?? 50).toFixed(0)} µs`,
        hint: "包络检波器里那个 RC",
      },
      {
        label: "放电下限",
        value: `${(lowLimit * 1000).toFixed(1)} µs`,
        hint: "1/(2πfc)，再小就跟不上载波",
      },
      {
        label: "对角线切割上限",
        value: `${cut.toFixed(1)} µs`,
        hint: "1/(2πfm)，再大就跟着包络形状跑",
        warn: failed,
      },
      {
        label: "本轮判据",
        value: failed
          ? tooBig
            ? "RC 太大：对角线切割"
            : "RC 太小：纹波没滤掉"
          : "RC 落在两个边界之间",
        hint: "包络检波要「跟得上包络、跟不上载波」",
      },
    ],
    conclusion: failed
      ? tooBig
        ? `RC = ${(params.kprc ?? 50).toFixed(0)} µs，超过了 1/(2πfm) = ${cut.toFixed(1)} µs。电容放电太慢，包络往下走的时候电压还挂在高处，检波输出走成一条斜线去追包络——这就是对角线切割失真，消息的峰被削掉，听上去发闷。`
        : `RC = ${(params.kprc ?? 50).toFixed(0)} µs，已经小于 1/(2πfc) = ${(lowLimit * 1000).toFixed(1)} µs。电容跟着载波一起充放，输出里留下大量载波纹波，包络反而被纹波盖住。`
      : `RC = ${(params.kprc ?? 50).toFixed(0)} µs，落在 ${(lowLimit * 1000).toFixed(1)}–${cut.toFixed(1)} µs 之间：比载波周期慢得多（滤掉载波纹波），又比消息最快的变化快得多（跟得上包络）。包络检波的门槛就在这两个边界上，越界就换一种失真。`,
    failed,
  };
}

function computeCarson(params: Record<string, number>): CourseView {
  const beta = params.beta ?? 2;
  const wrong = (params.cabasis ?? 0) === 1;
  const deviation = beta * MOD_FM;
  const carson = 2 * (beta + 1) * MOD_FM;
  const shown = wrong ? 2 * deviation : carson;
  const failed = wrong;
  return {
    series: [
      {
        name: "卡森带宽",
        color: "#5ad1a5",
        points: [
          [0, carson],
          [8, carson],
        ],
      },
      {
        name: "只算 2Δf",
        color: "#e0a45c",
        points: [
          [0, 2 * deviation],
          [8, 2 * deviation],
        ],
      },
    ],
    xLabel: "调频指数 β",
    yLabel: "带宽 / kHz",
    readouts: [
      {
        label: "调频指数 β",
        value: beta.toFixed(1),
        hint: "β = Δf / fm",
      },
      {
        label: "峰值频偏 Δf",
        value: `${deviation.toFixed(2)} kHz`,
        hint: "β × fm",
      },
      {
        label: "卡森带宽",
        value: `${shown.toFixed(1)} kHz`,
        hint: "2(β+1)fm，含两个边带",
        warn: failed,
      },
      {
        label: "本轮判据",
        value: failed ? "只算 2Δf，漏了边带" : "2(β+1)fm",
        hint: "漏掉的那 2fm 正是两个第一边带",
      },
    ],
    conclusion: failed
      ? `只算 2Δf = ${(2 * deviation).toFixed(1)} kHz，比卡森带宽少了 2fm = ${(2 * MOD_FM).toFixed(1)} kHz。频偏再大，瞬时频率摆动的那一段之外仍然有边带能量，收端按 ${(2 * deviation).toFixed(1)} kHz 做中频滤波，就会把这两个边带切掉，解调出来的消息带锯齿。`
      : `β = ${beta.toFixed(1)} 时峰值频偏 ${deviation.toFixed(2)} kHz，卡森带宽 2(β+1)fm = ${carson.toFixed(1)} kHz。它比「只算频偏的两倍」多出 2fm，多出来的正是瞬时频率摆动两端各一个边带——所以窄带 FM（β≪1）近似占 2fm，宽带 FM 近似占 2Δf，卡森公式把两头接了起来。`,
    failed,
  };
}

function computeFmGain(params: Record<string, number>): CourseView {
  const beta = params.beta ?? 2;
  const wrong = (params.gbbasis ?? 0) === 1;
  const gain = 3 * beta * beta * (beta + 1);
  const short = 3 * beta * beta;
  const shown = wrong ? short : gain;
  const failed = wrong;
  const toDb = (v: number) => (10 * Math.log10(v)).toFixed(2);
  return {
    series: [
      {
        name: "制度增益 3β²(β+1)",
        color: "#5ad1a5",
        points: [
          [0.5, 1.5],
          [8, 3 * 64 * 9],
        ],
      },
      {
        name: "3β²",
        color: "#e0a45c",
        points: [
          [0.5, 0.75],
          [8, 192],
        ],
      },
    ],
    xLabel: "调频指数 β",
    yLabel: "制度增益（倍数）",
    logY: true,
    readouts: [
      { label: "调频指数 β", value: beta.toFixed(1), hint: "β = Δf / fm" },
      {
        label: "制度增益",
        value: `${shown.toFixed(1)} 倍`,
        hint: "输出信噪比 ÷ 输入信噪比",
        warn: failed,
      },
      {
        label: "折成 dB",
        value: `${toDb(shown)} dB`,
        hint: "10log10(增益)",
      },
      {
        label: "本轮判据",
        value: failed ? "漏掉 (β+1)" : "3β²(β+1)",
        hint: "β 大时 β+1 ≈ β，小 β 时差得很远",
      },
    ],
    conclusion: failed
      ? `按 3β² 算只有 ${short.toFixed(1)} 倍（${toDb(short)} dB），比真值少了一截。宽带 FM 的 β 很大，(β+1) 和 β 差不多，这个错不太显眼；β 一接近 1，两部分差不多大，漏掉 (β+1) 就直接低估一半以上。`
      : `β = ${beta.toFixed(1)}，制度增益 3β²(β+1) = ${gain.toFixed(1)} 倍，折 ${toDb(gain)} dB。β 越大增益涨得越快：调频拿带宽换信噪比，这个式子就是把「多了多少带宽」换算成「多了多少 dB」。`,
    failed,
  };
}

function computePreemphasis(params: Record<string, number>): CourseView {
  const rcUs = params.kppre ?? 200;
  const corner = 159.155 / rcUs;
  const failed = corner > MOD_FM;
  return {
    series: [
      {
        name: "预加重转折频率",
        color: "#5ad1a5",
        points: [
          [20, 159.155 / 20],
          [500, 159.155 / 500],
        ],
      },
      {
        name: "消息最高频",
        color: "#e0a45c",
        points: [
          [20, MOD_FM],
          [500, MOD_FM],
        ],
      },
    ],
    xLabel: "预加重时间常数 RC / µs",
    yLabel: "频率 / kHz",
    readouts: [
      {
        label: "预加重 RC",
        value: `${rcUs.toFixed(0)} µs`,
        hint: "发端提升高频的那一阶 RC",
      },
      {
        label: "转折频率",
        value: `${corner.toFixed(2)} kHz`,
        hint: "1/(2πRC)，这以上才开始提升",
        warn: failed,
      },
      {
        label: "消息最高频",
        value: `${MOD_FM.toFixed(2)} kHz`,
        hint: "这以下全在「没提升」的区间里",
      },
      {
        label: "本轮判据",
        value: failed
          ? "转折在带外，预加重没起作用"
          : "转折落在带内，高频被抬起来",
        hint: "RC 越大，转折频率越低",
      },
    ],
    conclusion: failed
      ? `RC = ${rcUs.toFixed(0)} µs，转折频率 ${corner.toFixed(2)} kHz 已经高过消息最高频 ${MOD_FM.toFixed(2)} kHz：整个消息频带都躺在「还没开始提升」的平坦段里，预加重等于没接。收端去加重照原样压回来，信噪比一点没改善。`
      : `RC = ${rcUs.toFixed(0)} µs，转折频率 ${corner.toFixed(2)} kHz 落在消息带内（最高 ${MOD_FM.toFixed(2)} kHz）。发端把高频抬起来，收端去加重再压回去，抬起来的那部分噪声被一起压掉——调频的三角噪声在高频最凶，预加重就是专门对付它的。`,
    failed,
  };
}

function computeFmThreshold(params: Record<string, number>): CourseView {
  const beta = params.beta ?? 2;
  const snrIn = params.snrIn ?? 25;
  const knee = 10 + 3 * log2(1 + beta);
  const gainDb = 10 * Math.log10(3 * beta * beta * (beta + 1));
  const below = snrIn < knee;
  const out = below ? snrIn + gainDb - 2.5 * (knee - snrIn) : snrIn + gainDb;
  return {
    series: [
      {
        name: "输出信噪比",
        color: "#5ad1a5",
        points: [
          [0, 0 + gainDb - 2.5 * knee],
          [knee, knee + gainDb],
          [30, 30 + gainDb],
        ],
      },
      {
        name: "门限拐点",
        color: "#e0a45c",
        points: [
          [knee, 0],
          [knee, 30 + gainDb],
        ],
      },
    ],
    xLabel: "输入信噪比 / dB",
    yLabel: "输出信噪比 / dB",
    guides: [{ y: snrIn + gainDb, label: "线性段预测" }],
    readouts: [
      {
        label: "输入信噪比",
        value: `${snrIn.toFixed(0)} dB`,
        hint: "中频滤波器输出处的信噪比",
      },
      {
        label: "门限拐点",
        value: `${knee.toFixed(1)} dB`,
        hint: "10 + 3log2(1+β)，低于它开始陡降",
        warn: below,
      },
      {
        label: "制度增益",
        value: `${gainDb.toFixed(2)} dB`,
        hint: "3β²(β+1) 折 dB",
      },
      {
        label: "输出信噪比",
        value: `${out.toFixed(1)} dB`,
        hint: below ? "已越过门限，按 2.5 dB/dB 掉" : "在门限以上，线性换算",
        warn: below,
      },
    ],
    conclusion: below
      ? `输入 ${snrIn.toFixed(0)} dB 已经低于门限 ${knee.toFixed(1)} dB：鉴频器开始「捉不住」瞬时频率，输出信噪比不是 ${(snrIn + gainDb).toFixed(1)} dB 而是 ${out.toFixed(1)} dB，每再低 1 dB 输入就掉 2.5 dB 输出。调频的高增益只在门限以上成立，这也是它不能一味加大 β 的原因。`
      : `输入 ${snrIn.toFixed(0)} dB 在门限 ${knee.toFixed(1)} dB 以上，输出 = 输入 + 制度增益 = ${out.toFixed(1)} dB，曲线是斜率为 1 的直线。β 越大门限越高：增益和门限是同一条曲线的两头，想要更高的信噪比就得先保证输入够强。`,
    failed: below,
  };
}

function computeAmVsFm(params: Record<string, number>): CourseView {
  const m = params.m ?? 0.6;
  const beta = params.beta ?? 2;
  const snrIn = params.snrIn ?? 25;
  const amGain = (2 * m * m) / (2 + m * m);
  const amDb = 10 * Math.log10(amGain);
  const knee = 10 + 3 * log2(1 + beta);
  const gainDb = 10 * Math.log10(3 * beta * beta * (beta + 1));
  const fmOut =
    snrIn >= knee ? snrIn + gainDb : snrIn + gainDb - 2.5 * (knee - snrIn);
  const amOut = snrIn + amDb;
  const failed = fmOut < amOut;
  const diff = Math.abs(fmOut - amOut);
  return {
    series: [
      {
        name: "AM 输出信噪比",
        color: "#e0a45c",
        points: [
          [0, amDb],
          [30, 30 + amDb],
        ],
      },
      {
        name: "FM 输出信噪比",
        color: "#5ad1a5",
        points: [
          [0, gainDb - 2.5 * knee],
          [knee, knee + gainDb],
          [30, 30 + gainDb],
        ],
      },
    ],
    xLabel: "输入信噪比 / dB",
    yLabel: "输出信噪比 / dB",
    readouts: [
      {
        label: "输入信噪比",
        value: `${snrIn.toFixed(0)} dB`,
        hint: "两台接收机喂同一个输入",
      },
      {
        label: "AM 输出",
        value: `${amOut.toFixed(1)} dB`,
        hint: `m = ${m.toFixed(2)}，制度增益 ${amDb.toFixed(2)} dB`,
      },
      {
        label: "FM 输出",
        value: `${fmOut.toFixed(1)} dB`,
        hint: `β = ${beta.toFixed(1)}，门限 ${knee.toFixed(1)} dB`,
        warn: failed,
      },
      {
        label: "本轮判据",
        value: failed
          ? `AM 反而高 ${diff.toFixed(1)} dB`
          : `FM 高 ${diff.toFixed(1)} dB`,
        hint: "低于门限时 FM 的高增益不成立",
      },
    ],
    conclusion: failed
      ? `输入只有 ${snrIn.toFixed(0)} dB，已经掉到 FM 门限 ${knee.toFixed(1)} dB 以下：AM 输出 ${amOut.toFixed(1)} dB，FM 只剩 ${fmOut.toFixed(1)} dB，反过来被 AM 压了 ${diff.toFixed(1)} dB。「FM 抗噪好」这句话只在门限以上成立，弱信号下它比 AM 更先垮。`
      : `输入 ${snrIn.toFixed(0)} dB 在门限以上：AM 输出 ${amOut.toFixed(1)} dB（制度增益只有 ${amDb.toFixed(2)} dB），FM 输出 ${fmOut.toFixed(1)} dB，高出 ${diff.toFixed(1)} dB。这 ${diff.toFixed(1)} dB 是拿带宽换来的——FM 占的赫兹是 AM 的好几倍，抗噪优势不会白给。`,
    failed,
  };
}

/* ---------- 第 6、7 章的知识点模型：码型、奈奎斯特上限、基带抗噪声、相干与否、MFSK、QPSK ---------- */

const LINE_CODE_BITS = [
  1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0,
];

const kpLineCodeParam: CourseParam = {
  key: "lcode",
  label: "码型",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["AMI（传号交替反转）", "HDB3（连零替换）"],
};
const kpNyqBandParam: CourseParam = {
  key: "kpb",
  label: "传输带宽 B",
  min: 1,
  max: 8,
  step: 1,
  unit: "kHz",
};
const kpBaudParam: CourseParam = {
  key: "kpbaud",
  label: "符号率",
  min: 1,
  max: 16,
  step: 1,
  unit: "kBd",
};
const kpEbn0Param: CourseParam = {
  key: "kpebn0",
  label: "Eb/N0",
  min: 0,
  max: 20,
  step: 1,
  unit: "dB",
};
const kpPolarParam: CourseParam = {
  key: "kpbase",
  label: "判决门限",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["双极性（门限在 0）", "单极性（门限在 A/2）"],
};
const kpDetParam: CourseParam = {
  key: "kpdet",
  label: "判决方式",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["相干解调（要载波参考）", "非相干包络检波"],
};
const kpMfsmParam: CourseParam = {
  key: "kpm",
  label: "进制 M",
  min: 0,
  max: 3,
  step: 1,
  unit: "",
  options: ["2FSK", "4FSK", "8FSK", "16FSK"],
};
const kpBitRateParam: CourseParam = {
  key: "kpbit",
  label: "比特率",
  min: 1,
  max: 100,
  step: 1,
  unit: "kb/s",
};
const kpQpskBasisParam: CourseParam = {
  key: "kpqbasis",
  label: "每比特能量",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["同带宽下减半（对）", "当成和 2PSK 一样（错）"],
};

/** AMI：1 交替取 ±1、0 取 0，所以连零原样保留。 */
function amiLevels(bits: number[]): number[] {
  let last = 1;
  return bits.map((bit) => {
    if (bit === 0) return 0;
    last = -last;
    return last;
  });
}

/** HDB3：四个连零换成 000V 或 B00V，这里只数「最长连零」用它做对照。 */
function maxZeroRun(levels: number[]): number {
  let best = 0;
  let run = 0;
  for (const level of levels) {
    if (level === 0) {
      run += 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
  }
  return best;
}

function computeLineCode(params: Record<string, number>): CourseView {
  const hdb3 = (params.lcode ?? 0) === 1;
  const levels = amiLevels(LINE_CODE_BITS);
  const ami = maxZeroRun(levels);
  // HDB3 把四个连零替成带破坏脉冲的 000V/B00V，最长的纯 0 段只剩 3 个。
  const shown = hdb3 ? 3 : ami;
  const failed = !hdb3 && shown >= 4;
  const points = levels.map(
    (level, index) => [index + 1, level] as [number, number],
  );
  return {
    series: [{ name: "AMI 电平", color: "#5ad1a5", points }],
    xLabel: "码元序号",
    yLabel: "电平",
    guides: [
      { y: 1, label: "+1" },
      { y: -1, label: "−1" },
    ],
    yRange: [-1.4, 1.4],
    readouts: [
      {
        label: "码型",
        value: hdb3 ? "HDB3" : "AMI",
        hint: "传号交替反转 / 连零替换",
      },
      {
        label: "最长连零",
        value: `${shown} 个码元`,
        hint: "连零越长，收端越久收不到跳变",
        warn: failed,
      },
      {
        label: "直流分量",
        value: "0",
        hint: "AMI 与 HDB3 都让 +1 与 −1 交替出现",
      },
      {
        label: "本轮判据",
        value: failed
          ? "连零 ≥ 4：定时提取会失锁"
          : "连零 ≤ 3：定时提取有跳变可用",
        hint: "接收端靠电平跳变恢复位定时",
      },
    ],
    conclusion: failed
      ? `这串码里有 ${ami} 个连零，AMI 原样把它们送出去，中间一段电平一直是 0、没有任何跳变。收端的位定时是从跳变里提取的，这么长一段没有跳变，定时就会漂、判决跟着错——所以在 PCM 一次群接口上不能直接用 AMI 传长串 0。`
      : `同样这串码，HDB3 每遇到四个连零就用 000V 或 B00V 替换，最长连续 0 段压到 ${shown} 个码元。跳变密度够了，收端位定时能一直跟住，而且替换脉冲成对出现、直流仍为 0。AMI 的优点是简单无直流，缺点是怕长连零；HDB3 就是补这个缺口的。`,
    failed,
  };
}

function computeNyquistIsi(params: Record<string, number>): CourseView {
  const band = params.kpb ?? 4;
  const baud = params.kpbaud ?? 8;
  const limit = 2 * band;
  const failed = baud > limit;
  const points: Array<[number, number]> = [
    [1, 2],
    [8, 16],
  ];
  return {
    series: [
      { name: "无 ISI 上限 2B", color: "#5ad1a5", points },
      {
        name: "当前设置",
        color: "#e0a45c",
        points: [[band, baud]],
      },
    ],
    xLabel: "传输带宽 B / kHz",
    yLabel: "符号率 / kBd",
    readouts: [
      {
        label: "传输带宽",
        value: `${band.toFixed(1)} kHz`,
        hint: "理想低通（或等效的奈奎斯特带宽）",
      },
      {
        label: "无 ISI 上限",
        value: `${limit.toFixed(1)} kBd`,
        hint: "2B，每秒最多 2B 个码元",
        warn: failed,
      },
      {
        label: "当前符号率",
        value: `${baud.toFixed(1)} kBd`,
        hint: "实际要传的速率",
      },
      {
        label: "本轮判据",
        value: failed ? "Rs > 2B：必然串码" : "Rs ≤ 2B：理论上无串码",
        hint: "奈奎斯特第一准则",
      },
    ],
    conclusion: failed
      ? `带宽 ${band.toFixed(1)} kHz 的理想低通每秒最多送 2B = ${limit.toFixed(1)} 千个码元，现在要送 ${baud.toFixed(1)} kBd，差的这 ${(baud - limit).toFixed(1)} kBd 只能让相邻码元的拖尾落进采样点。sinc 拖尾在每个采样点上本该是 0，一旦挤进来就不是 0 了——这就是码间串扰，眼图会直接闭合。`
      : `带宽 ${band.toFixed(1)} kHz 对应的奈奎斯特上限是 2B = ${limit.toFixed(1)} kBd，当前 ${baud.toFixed(1)} kBd 还在上限以内：理想低通的 sinc 拖尾在其余采样点上正好过零，采样点上只有本码元。这条上限是带宽的硬边界，滚降、部分响应都是在它附近做取舍。`,
    failed,
  };
}

function computeBasebandBer(params: Record<string, number>): CourseView {
  const ebn0 = params.kpebn0 ?? 11;
  const unipolar = (params.kpbase ?? 0) === 1;
  const gamma = 10 ** (ebn0 / 10);
  const arg = Math.sqrt(unipolar ? gamma : 2 * gamma);
  const pb = qFunction(arg);
  const failed = pb > 1e-6;
  const needDb = (gammaValue: number) => 10 * Math.log10(gammaValue);
  const curve: Array<[number, number]> = [];
  for (let db = 0; db <= 20; db += 1) {
    const g = 10 ** (db / 10);
    curve.push([db, qFunction(Math.sqrt(unipolar ? g : 2 * g))]);
  }
  return {
    series: [
      {
        name: `${unipolar ? "单极性" : "双极性"}基带误码率`,
        color: "#5ad1a5",
        points: curve,
      },
    ],
    xLabel: "Eb/N0（dB）",
    yLabel: "误码率",
    logY: true,
    guides: [{ y: 1e-6, label: "1e−6" }],
    readouts: [
      {
        label: "判决门限",
        value: unipolar ? "单极性 A/2" : "双极性 0",
        hint: "门限错了等于把 0 和 1 的间距缩了一半",
      },
      {
        label: "Eb/N0",
        value: `${ebn0.toFixed(0)} dB`,
        hint: "每比特能量与噪声谱密度之比",
      },
      {
        label: "误码率",
        value: pb.toExponential(2),
        hint: unipolar ? "Q(√(Eb/N0))" : "Q(√(2Eb/N0))",
        warn: failed,
      },
      {
        label: "达到 1e−6 需要",
        value: `${needDb(unipolar ? 22.6 : 11.3).toFixed(1)} dB`,
        hint: "双极性只要 10.5 dB，单极性要 13.5 dB",
      },
    ],
    conclusion: failed
      ? `门限放在 A/2（单极性）时，1 与 0 的判决距离只有 A/2，噪声摆到一半就翻错；同样的 Eb/N0 = ${ebn0.toFixed(0)} dB 下误码率 ${pb.toExponential(2)}。双极性两个电平是 ±A，判决距离 2A，同样的比特能量下抗噪好 3 dB——这就是基带传输偏爱双极性的原因。`
      : `双极性判决门限在 0，两个电平相距 2A，误码率 Q(√(2Eb/N0))：Eb/N0 = ${ebn0.toFixed(0)} dB 时 ${pb.toExponential(2)}，要压到 1e−6 只需 ${needDb(11.3).toFixed(1)} dB。换成单极性（门限 A/2）就要 ${needDb(22.6).toFixed(1)} dB，整整差 3 dB。`,
    failed,
  };
}

function computeCoherentGap(params: Record<string, number>): CourseView {
  const ebn0 = params.kpebn0 ?? 13;
  const noncoh = (params.kpdet ?? 0) === 1;
  const gamma = 10 ** (ebn0 / 10);
  const coherentPb = qFunction(Math.sqrt(gamma));
  const noncohPb = 0.5 * Math.exp(-gamma / 2);
  const pb = noncoh ? noncohPb : coherentPb;
  const failed = pb > 1e-5;
  // 「同误码率要多花多少 dB」：二分找非相干曲线降到相干那条线时的 Eb/N0。
  let lo = 0;
  let hi = 60;
  for (let i = 0; i < 80; i += 1) {
    const mid = (lo + hi) / 2;
    if (0.5 * Math.exp(-(10 ** (mid / 10)) / 2) > coherentPb) lo = mid;
    else hi = mid;
  }
  const penaltyDb = (lo + hi) / 2 - ebn0;
  const curveCoherent: Array<[number, number]> = [];
  const curveNoncoh: Array<[number, number]> = [];
  for (let db = 0; db <= 20; db += 1) {
    const g = 10 ** (db / 10);
    curveCoherent.push([db, qFunction(Math.sqrt(g))]);
    curveNoncoh.push([db, 0.5 * Math.exp(-g / 2)]);
  }
  return {
    series: [
      { name: "相干 2FSK Q(√γ)", color: "#5ad1a5", points: curveCoherent },
      { name: "非相干 0.5e^(−γ/2)", color: "#e0a45c", points: curveNoncoh },
    ],
    xLabel: "Eb/N0（dB）",
    yLabel: "误码率",
    logY: true,
    guides: [{ y: 1e-5, label: "1e−5" }],
    readouts: [
      {
        label: "判决方式",
        value: noncoh ? "非相干包络检波" : "相干解调",
        hint: "非相干不需要恢复载波相位",
      },
      {
        label: "Eb/N0",
        value: `${ebn0.toFixed(0)} dB`,
        hint: "两种方式喂同一个输入",
      },
      {
        label: "误码率",
        value: pb.toExponential(2),
        hint: noncoh ? "0.5·e^(−γ/2)" : "Q(√γ)",
        warn: failed,
      },
      {
        label: "同误码率代价",
        value: `${penaltyDb.toFixed(2)} dB`,
        hint: "追平相干所需的额外 Eb/N0",
      },
    ],
    conclusion: failed
      ? `非相干包络检波不用恢复载波，代价是误码率 ${pb.toExponential(2)}：同误码率要多花 ${penaltyDb.toFixed(2)} dB。它的曲线在高信噪比时按指数衰减得比相干慢一点，所以「省掉载波同步」这笔账，付的是信噪比。`
      : `相干 2FSK 在 Eb/N0 = ${ebn0.toFixed(0)} dB 下误码率 ${pb.toExponential(2)}，比非相干省 ${penaltyDb.toFixed(2)} dB。差距不大是有前提的：大信噪比时包络检波与相干判决几乎重合，只有低信噪比才明显掉队。省掉载波恢复换这不到 1 dB，工程上常常划算。`,
    failed,
  };
}

function computeMfskBand(params: Record<string, number>): CourseView {
  const order = [2, 4, 8, 16][params.kpm ?? 0] ?? 2;
  const bitRate = params.kpbit ?? 10;
  const bitsPerSymbol = Math.log2(order);
  const symbolRate = bitRate / bitsPerSymbol;
  const bandwidth = (order * symbolRate) / 2;
  const base = (2 * bitRate) / 2;
  const failed = bandwidth > 1.5 * base;
  const points: Array<[number, number]> = [];
  for (const m of [2, 4, 8, 16]) {
    const rs = bitRate / Math.log2(m);
    points.push([Math.log2(m), (m * rs) / 2]);
  }
  return {
    series: [
      { name: "占用带宽", color: "#5ad1a5", points },
      {
        name: "当前进制",
        color: "#e0a45c",
        points: [[bitsPerSymbol, bandwidth]],
      },
    ],
    xLabel: "log2 M",
    yLabel: "带宽 / kHz",
    readouts: [
      {
        label: "进制 M",
        value: `${order}FSK`,
        hint: "正交 M 个频点",
      },
      {
        label: "符号率",
        value: `${symbolRate.toFixed(2)} kBd`,
        hint: `比特率 ÷ log2M = ${bitRate.toFixed(0)} / ${bitsPerSymbol}`,
      },
      {
        label: "占用带宽",
        value: `${bandwidth.toFixed(1)} kHz`,
        hint: "M·Rs/2，M 越大占得越宽",
        warn: failed,
      },
      {
        label: "相对 2FSK",
        value: `${(bandwidth / base).toFixed(2)} 倍`,
        hint: "带宽换功率的兑换率",
      },
    ],
    conclusion: failed
      ? `${order}FSK 把带宽撑到 2FSK 的 ${(bandwidth / base).toFixed(2)} 倍，才把每比特所需能量降下来。这条路在频率资源紧张时走不通：正交频点数越多，占用带宽按 M/log2M 涨，16FSK 已经是 2FSK 的两倍宽。`
      : `${order}FSK 的符号率是 ${symbolRate.toFixed(2)} kBd（每符号带 ${bitsPerSymbol} 比特），占用带宽 ${bandwidth.toFixed(1)} kHz，是 2FSK 的 ${(bandwidth / base).toFixed(2)} 倍。M 增大能省功率，代价是带宽——这条兑换曲线在 M=2 与 M=4 之间几乎是平的，到 16 才明显变陡。`,
    failed,
  };
}

function computeQpskGap(params: Record<string, number>): CourseView {
  const ebn0 = params.kpebn0 ?? 10;
  const wrong = (params.kpqbasis ?? 0) === 1;
  const gamma = 10 ** (ebn0 / 10);
  const bpskPb = qFunction(Math.sqrt(2 * gamma));
  const qpskPb = qFunction(Math.sqrt(gamma));
  const unused = wrong ? bpskPb : qpskPb;
  const failed = wrong;
  return {
    series: [
      {
        name: "2PSK（每比特能量 E）",
        color: "#5ad1a5",
        points: [
          [0, qFunction(Math.sqrt(2))],
          [20, qFunction(Math.sqrt(2 * 100))],
        ],
      },
      {
        name: "QPSK（每比特 E/2）",
        color: "#e0a45c",
        points: [
          [0, qFunction(1)],
          [20, qFunction(10)],
        ],
      },
    ],
    xLabel: "Eb/N0（dB，按 2PSK 的比特能量算）",
    yLabel: "误码率",
    logY: true,
    readouts: [
      {
        label: "同带宽比特率",
        value: "2PSK 1×，QPSK 2×",
        hint: "QPSK 每个符号带 2 比特",
      },
      {
        label: "QPSK 每比特能量",
        value: wrong ? "当成 E" : "E/2",
        hint: "总功率不变、比特翻倍，每比特就少一半",
        warn: failed,
      },
      {
        label: "QPSK 误码率",
        value: unused.toExponential(2),
        hint: wrong ? "Q(√(2Eb/N0))，按每比特满能量算" : "Q(√(Eb/N0))",
      },
      {
        label: "本轮判据",
        value: failed
          ? "漏掉了 3.01 dB 的功率代价"
          : "多出来的比特是拿 3.01 dB 换的",
        hint: "同带宽两倍速率不是白拿的",
      },
    ],
    conclusion: failed
      ? `把 QPSK 的每比特能量当成和 2PSK 一样，就得到 ${unused.toExponential(2)} 的误码率——这是没有付账的算法。同样带宽里塞两倍比特，总功率不变，每比特就只剩一半，误码率是 Q(√(Eb/N0))，比 2PSK 差 3.01 dB。`
      : `同样带宽，QPSK 传两倍比特，代价是每比特能量减半：误码率从 2PSK 的 Q(√(2Eb/N0)) 变成 Q(√(Eb/N0))，相当于 3.01 dB 的功率代价。这 3.01 dB 就是「带宽效率翻倍」的标价，多进制调制越高、标价越贵。`,
    failed,
  };
}

/* ---------- 第 8、9 章补的三条：OFDM 峰均比、频带利用率、循环前缀；判决门限、接收带宽、积分窗 ---------- */

const KP_SUBS = [8, 32, 64, 256] as const;
const KP_CP_RATIOS = [0.125, 0.25, 0.5] as const;

const kpSubsParam: CourseParam = {
  key: "subs",
  label: "子载波数",
  min: 0,
  max: 3,
  step: 1,
  unit: "",
  options: KP_SUBS.map((n) => `${n} 个`),
};
const kpCpParam: CourseParam = {
  key: "cp",
  label: "循环前缀",
  min: 0,
  max: 2,
  step: 1,
  unit: "",
  options: ["1/8", "1/4", "1/2"],
};
const kpOffParam: CourseParam = {
  key: "kpoff",
  label: "门限偏移（以噪声标准差计）",
  min: 0,
  max: 0.8,
  step: 0.1,
  unit: "σ",
};
const kpRxBandParam: CourseParam = {
  key: "kprxB",
  label: "接收滤波器带宽 / 信号带宽",
  min: 0.5,
  max: 4,
  step: 0.1,
  unit: "倍",
};
const kpWinParam: CourseParam = {
  key: "kpwin",
  label: "积分窗长度",
  min: 0.5,
  max: 1.5,
  step: 0.1,
  unit: "Ts",
};

/** N 个子载波最坏情况下的峰均比：与载波数同相叠加，上界 10lg N。 */
function computeOfdmPapr(params: Record<string, number>): CourseView {
  const index = Math.max(
    0,
    Math.min(KP_SUBS.length - 1, Math.round(params.subs ?? 0)),
  );
  const subs = KP_SUBS[index];
  const papr = 10 * Math.log10(subs);
  const budget = 12;
  const failed = papr > budget;
  const curve: [number, number][] = KP_SUBS.map((n) => [n, 10 * Math.log10(n)]);
  return {
    series: [
      { name: "最坏峰均比 10lg N", color: "#5ad1a5", points: curve },
      {
        name: `当前 ${subs} 个子载波`,
        color: "#e0a45c",
        points: [[subs, papr]],
      },
    ],
    guides: [{ y: budget, label: `功放回退 ${budget} dB` }],
    xLabel: "子载波数",
    yLabel: "峰均比（dB）",
    readouts: [
      { label: "子载波数", value: `${subs} 个`, hint: "并行传的那些正弦" },
      {
        label: "峰值比均值高",
        value: `${papr.toFixed(1)} dB`,
        hint: "同相叠加时最坏那一瞬",
      },
      {
        label: "需要的功率回退",
        value: `${papr.toFixed(1)} dB`,
        hint: "功放不能贴着饱和点用",
      },
      {
        label: "本轮判据",
        value: failed ? `超过 ${budget} dB` : `不超过 ${budget} dB`,
        hint: "回退不够就削顶，削顶就是带外辐射",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `子载波排到 ${subs} 个，最坏一瞬峰均比 ${papr.toFixed(1)} dB，比功放愿意留的 ${budget} dB 回退还高：贴饱和点用就会削顶，削出来的尖角把频谱糊到邻道去。OFDM 省带宽的代价之一，就是它天生是个高峰均比的信号。`
      : `子载波只有 ${subs} 个，最坏峰均比 ${papr.toFixed(1)} dB，功放留 ${budget} dB 回退还罩得住。子载波越多，同相叠加的那一瞬越高——峰均比是按 10lg N 长的，不是靠滤波器能压下去的东西。`,
    failed,
  };
}

/** 频带利用率 η = log2 M /(1+α)，20 MHz 里要传 40 Mb/s 就需要 η ≥ 2。 */
function computeBandEfficiency(params: Record<string, number>): CourseView {
  const mod = Math.max(
    0,
    Math.min(QAM_ORDERS.length - 1, Math.round(params.mod ?? 0)),
  );
  const order = QAM_ORDERS[mod];
  const alpha = params.alpha ?? 0.35;
  const eta = Math.log2(order) / (1 + alpha);
  const targetEta = 2;
  const failed = eta < targetEta;
  const curve: [number, number][] = [];
  for (let i = 0; i <= 20; i += 1) {
    const a = i / 20;
    curve.push([a, Math.log2(order) / (1 + a)]);
  }
  const needAlpha = Math.log2(order) / targetEta - 1;
  return {
    series: [
      {
        name: `${QAM_LABELS[mod]} 的频带利用率`,
        color: "#5ad1a5",
        points: curve,
      },
      {
        name: `当前 α = ${alpha.toFixed(2)}`,
        color: "#e0a45c",
        points: [[alpha, eta]],
      },
    ],
    guides: [
      { y: targetEta, label: `20 MHz 里传 40 Mb/s 要 η = ${targetEta}` },
    ],
    xLabel: "滚降系数 α",
    yLabel: "频带利用率（bit/s/Hz）",
    readouts: [
      {
        label: "每赫兹比特",
        value: `${eta.toFixed(2)}`,
        hint: "log2 M ÷(1+α)",
      },
      {
        label: "20 MHz 能传",
        value: `${(eta * 20).toFixed(1)} Mb/s`,
        hint: "利用率乘带宽",
      },
      {
        label: "要达标得把 α 压到",
        value: needAlpha > 0 ? needAlpha.toFixed(2) : "0 也不够",
        hint: `η = ${targetEta} 反解出来的上限`,
      },
      {
        label: "本轮判据",
        value: failed ? `低于 ${targetEta}` : `不低于 ${targetEta}`,
        hint: "同一块 20 MHz 的硬指标",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `${QAM_LABELS[mod]} 每赫兹只有 ${eta.toFixed(2)} bit，20 MHz 满打满算 ${(eta * 20).toFixed(1)} Mb/s，够不到 40 Mb/s：要么把 α 压到 ${needAlpha.toFixed(2)} 以下（滚降越小，旁瓣越难滤），要么换更高的阶数——带宽利用率是拿星座密度和滤波难度一起换的。`
      : `${QAM_LABELS[mod]} 加 ${alpha.toFixed(2)} 的滚降，每赫兹 ${eta.toFixed(2)} bit，20 MHz 里能传 ${(eta * 20).toFixed(1)} Mb/s，达标。想再省带宽只有两条路：压滚降，或者加阶数——后者每上一阶要多花信噪比。`,
    failed,
  };
}

/** 循环前缀比例 r：有效载荷 = 1/(1+r)，r 越大越抗多径、速率丢得越多。 */
function computeCpCost(params: Record<string, number>): CourseView {
  const index = Math.max(
    0,
    Math.min(KP_CP_RATIOS.length - 1, Math.round(params.cp ?? 0)),
  );
  const ratio = KP_CP_RATIOS[index];
  const payload = 1 / (1 + ratio);
  const failed = ratio > 0.25;
  const curve: [number, number][] = [];
  for (let i = 1; i <= 20; i += 1) {
    const r = i / 40;
    curve.push([r, 1 / (1 + r)]);
  }
  return {
    series: [
      { name: "有效载荷比例", color: "#5ad1a5", points: curve },
      {
        name: `当前前缀 ${(ratio * 100).toFixed(1)}%`,
        color: "#e0a45c",
        points: [[ratio, payload]],
      },
    ],
    guides: [{ y: 0.8, label: "有效载荷 80%" }],
    xLabel: "循环前缀占比",
    yLabel: "有效载荷比例",
    readouts: [
      {
        label: "循环前缀",
        value: `${(ratio * 100).toFixed(1)}%`,
        hint: "复制到符号前面的那一段",
      },
      {
        label: "有效载荷",
        value: `${(payload * 100).toFixed(1)}%`,
        hint: "1/(1+r)",
      },
      {
        label: "速率损失",
        value: `${((1 - payload) * 100).toFixed(1)}%`,
        hint: "白送出去的时间",
      },
      {
        label: "本轮判据",
        value: failed ? "前缀超过 25%" : "前缀不超过 25%",
        hint: "超过四分之一就不划算了",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `前缀占到 ${(ratio * 100).toFixed(1)}%，有效载荷只剩 ${(payload * 100).toFixed(1)}%：多径是抗住了，速率也白送了三分之一。循环前缀拿时间换抗多径的余量，不是越长越好——够覆盖时延扩展就停。`
      : `前缀 ${(ratio * 100).toFixed(1)}%，有效载荷 ${(payload * 100).toFixed(1)}%，抗多径的余量够用，代价也还划得来。前缀只要长过信道时延扩展就够，再长都是白送时间。`,
    failed,
  };
}

/** 双极性等概、门限挪 off 个标准差：BER = ½[Q((1−off)/σ) + Q((1+off)/σ)]。 */
function computeDecisionThreshold(params: Record<string, number>): CourseView {
  const off = Math.max(0, Math.min(0.8, params.kpoff ?? 0));
  const sigma = 0.2815;
  const ber =
    0.5 * (qFunction((1 - off) / sigma) + qFunction((1 + off) / sigma));
  const best = qFunction(1 / sigma);
  const ratio = best > 0 ? ber / best : 0;
  const failed = ratio > 10;
  const curve: [number, number][] = [];
  for (let i = 0; i <= 32; i += 1) {
    const v = (i / 32) * 0.8;
    curve.push([
      v,
      0.5 * (qFunction((1 - v) / sigma) + qFunction((1 + v) / sigma)),
    ]);
  }
  return {
    series: [
      { name: "误码率随门限偏移", color: "#5ad1a5", points: curve },
      {
        name: `当前偏移 ${off.toFixed(1)}σ`,
        color: "#e0a45c",
        points: [[off, ber]],
      },
    ],
    logY: true,
    xLabel: "门限偏移（σ）",
    yLabel: "误码率",
    readouts: [
      {
        label: "门限偏移",
        value: `${off.toFixed(1)} σ`,
        hint: "理论最佳点就在 0",
      },
      { label: "误码率", value: ber.toExponential(2), hint: "两个尾巴一起算" },
      {
        label: "比最佳点差",
        value: `${ratio.toFixed(1)} 倍`,
        hint: "同一个 Eb/N0 下的比较",
      },
      {
        label: "本轮判据",
        value: failed ? "差 10 倍以上" : "不到 10 倍",
        hint: "门限一歪，误的是少数派那一侧",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `门限从 0 挪到 ${off.toFixed(1)}σ，误码率从 ${best.toExponential(2)} 涨到 ${ber.toExponential(2)}，差 ${ratio.toFixed(1)} 倍：判决门限是拿两边的尾巴换来的，歪一点点，靠近门限的那一侧就成片地错。等概双极性信号的最佳门限就是 0，这个 0 不是习惯，是算出来的。`
      : `门限偏移 ${off.toFixed(1)}σ 时误码率 ${ber.toExponential(2)}，只比最佳点的 ${best.toExponential(2)} 差 ${ratio.toFixed(1)} 倍。等概双极性信号的最佳门限在 0——两个尾巴一样重，门限才落在正中间。`,
    failed,
  };
}

/** 接收滤波器带宽比 ρ：宽了多收噪声，窄了把信号一起削掉。 */
function computeRxBandwidth(params: Record<string, number>): CourseView {
  const rho = Math.max(0.5, Math.min(4, params.kprxB ?? 1));
  const lossDb = rho >= 1 ? 10 * Math.log10(rho) : -20 * Math.log10(rho);
  const failed = lossDb > 3;
  const curve: [number, number][] = [];
  for (let i = 5; i <= 40; i += 1) {
    const r = i / 10;
    curve.push([r, r >= 1 ? 10 * Math.log10(r) : -20 * Math.log10(r)]);
  }
  return {
    series: [
      { name: "相对匹配滤波的损失", color: "#5ad1a5", points: curve },
      {
        name: `当前 ρ = ${rho.toFixed(1)}`,
        color: "#e0a45c",
        points: [[rho, lossDb]],
      },
    ],
    guides: [{ y: 3, label: "3 dB 容差" }],
    xLabel: "接收带宽 / 信号带宽",
    yLabel: "信噪比损失（dB）",
    readouts: [
      {
        label: "带宽比",
        value: `×${rho.toFixed(1)}`,
        hint: "相对第一条零点带宽",
      },
      {
        label: "相对匹配滤波损失",
        value: `${lossDb.toFixed(2)} dB`,
        hint: "宽了按 10lg ρ，窄了按 20lg ρ",
      },
      { label: "最省的那一点", value: "×1.0", hint: "再宽是白收噪声" },
      {
        label: "本轮判据",
        value: failed ? "损失超过 3 dB" : "损失不到 3 dB",
        hint: "超过 3 dB 就等于半个比特白传",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `接收带宽是信号带宽的 ${rho.toFixed(1)} 倍，损失 ${lossDb.toFixed(2)} dB：${rho > 1 ? "多出来的那截带宽只收噪声、不收信号，噪声功率按带宽线性涨" : "带宽比信号还窄，信号的高频分量被一起削掉，能量先掉一半"}。匹配滤波器的意思就是「带宽刚好等于信号带宽」——宽窄都是亏。`
      : `接收带宽给到信号带宽的 ${rho.toFixed(1)} 倍，比理想匹配滤波只亏 ${lossDb.toFixed(2)} dB，在 3 dB 容差内。带宽宽了多收噪声、窄了削信号，两头都疼，正好卡在 1 倍附近最省。`,
    failed,
  };
}

/** 积分窗长度 w：收进来的能量按 min(w,1) 算，噪声功率按 w 算。 */
function computeIntegrateWindow(params: Record<string, number>): CourseView {
  const win = Math.max(0.5, Math.min(1.5, params.kpwin ?? 1));
  const energyShare = Math.min(win, 1);
  const snrRel = (energyShare * energyShare) / win;
  const lossDb = -10 * Math.log10(snrRel);
  const failed = lossDb > 1.5;
  const curve: [number, number][] = [];
  for (let i = 5; i <= 15; i += 1) {
    const w = i / 10;
    curve.push([w, Math.min(w, 1) ** 2 / w]);
  }
  return {
    series: [
      { name: "输出信噪比（相对值）", color: "#5ad1a5", points: curve },
      {
        name: `当前窗长 ${win.toFixed(1)} Ts`,
        color: "#e0a45c",
        points: [[win, snrRel]],
      },
    ],
    guides: [{ y: 1, label: "正好对齐码元" }],
    xLabel: "积分窗（Ts）",
    yLabel: "相对输出信噪比",
    readouts: [
      {
        label: "积分窗",
        value: `${win.toFixed(1)} Ts`,
        hint: "相关器积分的时间跨度",
      },
      {
        label: "收进来的能量",
        value: `${(energyShare * 100).toFixed(0)}%`,
        hint: "矩形脉冲：min(w,1)",
      },
      {
        label: "相对峰值信噪比",
        value: lossDb < 0.005 ? "0.00 dB（正好）" : `−${lossDb.toFixed(2)} dB`,
        hint: "能量平方 ÷ 噪声功率",
      },
      {
        label: "本轮判据",
        value: failed ? "损失超过 1.5 dB" : "损失不到 1.5 dB",
        hint: "窗多长都不对，只有正好一个码元对",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `积分窗拉到 ${win.toFixed(1)} 个码元，信噪比反而掉 ${lossDb.toFixed(2)} dB：${win > 1 ? "码元已经结束，多积的那段时间只有噪声" : "码元还没积完就把门关上，信号能量先少一截"}。相关器的最佳积分区间正好等于一个码元——长一寸多收噪声，短一寸漏信号。`
      : `积分窗 ${win.toFixed(1)} 个码元，跟完整的码元对齐，只亏 ${lossDb.toFixed(2)} dB。相关器的本事就在「乘完只在一个码元里积分」：多了收噪声，少了丢能量，最佳点就是码元宽度本身。`,
    failed,
  };
}

/* ---------- 第 10、11 章补的三条：量化噪声、时分复用、零阶保持；交织、码率、奇偶检错 ---------- */

const kpAmpParam: CourseParam = {
  key: "amp",
  label: "信号幅度（满量程 = 1）",
  min: 0.01,
  max: 1,
  step: 0.01,
  unit: "",
};
const kpMuxParam: CourseParam = {
  key: "mux",
  label: "复用的路数",
  min: 1,
  max: 32,
  step: 1,
  unit: "路",
};
const kpHoldParam: CourseParam = {
  key: "hold",
  label: "信号频率 / 抽样率",
  min: 0.05,
  max: 0.5,
  step: 0.05,
  unit: "",
};
const kpInterParam: CourseParam = {
  key: "inter",
  label: "交织深度",
  min: 1,
  max: 8,
  step: 1,
  unit: "路",
};
const kpBurstParam: CourseParam = {
  key: "burst",
  label: "突发错误长度",
  min: 1,
  max: 16,
  step: 1,
  unit: "位",
};
const kpErrParam: CourseParam = {
  key: "werr",
  label: "错误位数",
  min: 1,
  max: 4,
  step: 1,
  unit: "位",
};

/** 均匀量化的噪声功率与信号大小无关：σ² = Δ²/12，小信号就被它淹掉。 */
function computeQuantNoise(params: Record<string, number>): CourseView {
  const bits = Math.max(2, Math.min(12, Math.round(params.bits ?? 8)));
  const amp = Math.max(0.01, Math.min(1, params.amp ?? 1));
  const levels = 2 ** bits;
  const step = 2 / levels;
  const noise = (step * step) / 12;
  const signal = (amp * amp) / 2;
  const snr = 10 * Math.log10(signal / noise);
  const failed = snr < 20;
  const curve: [number, number][] = [];
  for (let i = 1; i <= 30; i += 1) {
    const a = i / 30;
    curve.push([a, 10 * Math.log10((a * a) / 2 / noise)]);
  }
  return {
    series: [
      {
        name: `${bits} bit 量化下信噪比随信号大小`,
        color: "#5ad1a5",
        points: curve,
      },
      {
        name: `当前幅度 ${amp.toFixed(2)}`,
        color: "#e0a45c",
        points: [[amp, snr]],
      },
    ],
    guides: [{ y: 20, label: "20 dB 底线" }],
    xLabel: "信号幅度（满量程 = 1）",
    yLabel: "量化信噪比（dB）",
    readouts: [
      { label: "量化台阶", value: step.toFixed(4), hint: "2/2^n" },
      {
        label: "量化噪声功率",
        value: noise.toExponential(2),
        hint: "Δ²/12，跟信号无关",
      },
      { label: "信号功率", value: signal.toExponential(2), hint: "A²/2" },
      {
        label: "本轮判据",
        value: failed
          ? `信噪比 ${snr.toFixed(1)} dB，低于 20 dB`
          : `信噪比 ${snr.toFixed(1)} dB`,
        hint: "台阶是死的，信号是可变的",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `信号只剩满量程的 ${(amp * 100).toFixed(0)}%，量化噪声却一点没缩：${noise.toExponential(1)} 的噪声功率是台阶宽度定死的，信噪比掉到 ${snr.toFixed(1)} dB。均匀量化的坏处就在这——大信号嫌台阶粗，小信号被噪声淹，只有压扩能把台阶按信号大小分。`
      : `幅度 ${(amp * 100).toFixed(0)}% 时信噪比 ${snr.toFixed(1)} dB，量化噪声 ${noise.toExponential(1)} 被信号压住。台阶只由位数定，信号越小信噪比越差——所以均匀量化对小信号天生不友好。`,
    failed,
  };
}

/** 时分复用：N 路各按单路码率复接，总码率与所需带宽一起翻 N 倍。 */
function computeTdmLoad(params: Record<string, number>): CourseView {
  const fs = params.fs ?? 4;
  const bits = Math.max(2, Math.min(12, Math.round(params.bits ?? 8)));
  const mux = Math.max(1, Math.min(32, Math.round(params.mux ?? 8)));
  const single = fs * 1000 * bits;
  const total = single * mux;
  const band = total / 2;
  const budget = 256e3;
  const failed = band > budget;
  const curve: [number, number][] = [];
  for (let i = 1; i <= 32; i += 1) {
    curve.push([i, (single * i) / 2 / 1000]);
  }
  return {
    series: [
      { name: "所需带宽随路数", color: "#5ad1a5", points: curve },
      {
        name: `当前 ${mux} 路`,
        color: "#e0a45c",
        points: [[mux, band / 1000]],
      },
    ],
    guides: [{ y: 256, label: "256 kHz 预算" }],
    xLabel: "复用路数",
    yLabel: "所需带宽（kHz）",
    readouts: [
      {
        label: "单路码率",
        value: `${(single / 1000).toFixed(0)} kb/s`,
        hint: "fs × 位数",
      },
      {
        label: "复接后总码率",
        value: `${(total / 1000).toFixed(0)} kb/s`,
        hint: "乘路数",
      },
      {
        label: "所需带宽",
        value: `${(band / 1000).toFixed(0)} kHz`,
        hint: "理想基带按码率一半",
      },
      {
        label: "本轮判据",
        value: failed ? "超过 256 kHz" : "不超过 256 kHz",
        hint: "路数是拿带宽换的",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `${mux} 路复接，总码率 ${(total / 1000).toFixed(0)} kb/s，带宽要 ${(band / 1000).toFixed(0)} kHz，超过 256 kHz 的预算：时分复用的每一路都是实打实占时间的，路数翻倍带宽就翻倍，省不了。`
      : `${mux} 路复接，总码率 ${(total / 1000).toFixed(0)} kb/s、带宽 ${(band / 1000).toFixed(0)} kHz，在 256 kHz 预算内。时分复用的是时间片，不是频率——路数涨多少，码率和带宽就跟着涨多少。`,
    failed,
  };
}

/** 零阶保持的孔径效应：H(f) = sinc(f/fs)，高频被压低。 */
function computeHoldAperture(params: Record<string, number>): CourseView {
  const ratio = Math.max(0.05, Math.min(0.5, params.hold ?? 0.2));
  const sinc = (x: number) =>
    x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
  const gain = Math.abs(sinc(ratio));
  const lossDb = -20 * Math.log10(gain);
  const failed = lossDb > 2;
  const curve: [number, number][] = [];
  for (let i = 1; i <= 25; i += 1) {
    const x = i / 50;
    curve.push([x, -20 * Math.log10(Math.abs(sinc(x)))]);
  }
  return {
    series: [
      { name: "零阶保持的频率响应衰减", color: "#5ad1a5", points: curve },
      {
        name: `当前 f/fs = ${ratio.toFixed(2)}`,
        color: "#e0a45c",
        points: [[ratio, lossDb]],
      },
    ],
    guides: [{ y: 2, label: "2 dB 容差" }],
    xLabel: "信号频率 / 抽样率",
    yLabel: "衰减（dB）",
    readouts: [
      {
        label: "信号频率占比",
        value: `${(ratio * 100).toFixed(0)}% fs`,
        hint: "相对抽样率",
      },
      { label: "sinc 增益", value: gain.toFixed(3), hint: "sin(πx)/(πx)" },
      {
        label: "高频衰减",
        value: `${lossDb.toFixed(2)} dB`,
        hint: "保持造成的",
      },
      {
        label: "本轮判据",
        value: failed ? "衰减超过 2 dB" : "衰减不到 2 dB",
        hint: "均衡器要补的就是这一块",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `信号跑到抽样率的 ${(ratio * 100).toFixed(0)}%，零阶保持把它压掉 ${lossDb.toFixed(2)} dB：保持电路把每个样点拉成一段平顶，频域就是 sinc，越靠近 fs/2 掉得越狠。这就是孔径效应，接收端得先用一个反 sinc 的均衡器把它补回来。`
      : `信号在抽样率的 ${(ratio * 100).toFixed(0)}%，零阶保持只压了 ${lossDb.toFixed(2)} dB，可以忽略。保持的 sinc 在低频几乎是平的，越靠近 fs/2 掉得越快——抽样率留得越宽，这一块越不用管。`,
    failed,
  };
}

/** 交织：把一条码字里的突发错误分散到多条码字，每条只分到 ceil(b/M) 个。 */
function computeInterleave(params: Record<string, number>): CourseView {
  const inter = Math.max(1, Math.min(8, Math.round(params.inter ?? 4)));
  // 码长档不是摆设：交织把突发拆开之后，能不能纠得动取决于码本身有几段冗余。
  const level = Math.max(0, Math.min(HAMMING_CODES.length - 1, Math.round(params.level ?? 0)));
  const code = HAMMING_CODES[level];
  const codeName = `(${code.n},${code.k})`;
  const burst = Math.max(1, Math.min(16, Math.round(params.burst ?? 4)));
  const perWord = Math.ceil(burst / inter);
  const correctable = 1;
  const failed = perWord > correctable;
  // 结论里带上码型：换个码长档，判据一样但读者要知道自己站在哪一档。
  const curve: [number, number][] = [];
  for (let i = 1; i <= 8; i += 1) {
    curve.push([i, Math.ceil(burst / i)]);
  }
  return {
    series: [
      { name: "每条码字分到的错误数", color: "#5ad1a5", points: curve },
      {
        name: `当前深度 ${inter}`,
        color: "#e0a45c",
        points: [[inter, perWord]],
      },
    ],
    guides: [{ y: correctable, label: "能纠 1 位" }],
    xLabel: "交织深度",
    yLabel: "每条码字分到的错位数",
    readouts: [
      { label: "突发长度", value: `${burst} 位`, hint: "连成一片的那种错" },
      {
        label: "码长档对应的码",
        value: codeName,
        hint: `n = ${code.n}、k = ${code.k}，冗余 ${code.n - code.k} 位`,
      },
      { label: "交织深度", value: `${inter} 路`, hint: "轮流搬到不同码字里" },
      { label: "每条码字分到", value: `${perWord} 位`, hint: "ceil(b/M)" },
      {
        label: "本轮判据",
        value: failed
          ? `超过能纠的 ${correctable} 位`
          : `不超过能纠的 ${correctable} 位`,
        hint: "分不到一起就纠得动",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `突发 ${burst} 位错误，交织深度只有 ${inter}，每条码字分到 ${perWord} 位，超过汉明码能纠的 1 位：交织没做够，一片错还是砸在同一条码字里。交织不增加任何冗余，它只是把错误摊开——深度至少要到突发长度才行。`
      : `突发 ${burst} 位错误被 ${inter} 路交织摊开，每条码字只分到 ${perWord} 位，正好在能纠的范围内。交织不加冗余位、也不提高码距，它干的事只是把连成一片的错误拆成一条一位。`,
    failed,
  };
}

/** 码率 R = k/n：冗余位换来纠错能力，代价是每比特能量被摊薄。 */
function computeCodeRate(params: Record<string, number>): CourseView {
  const level = Math.max(
    0,
    Math.min(HAMMING_CODES.length - 1, Math.round(params.level ?? 0)),
  );
  const code = HAMMING_CODES[level];
  const rate = code.k / code.n;
  const overhead = code.n / code.k;
  const energyLoss = -10 * Math.log10(rate);
  const failed = energyLoss > 2;
  const curve: [number, number][] = HAMMING_CODES.map((item) => [
    item.n,
    item.k / item.n,
  ]);
  return {
    series: [
      { name: "码率随码长", color: "#5ad1a5", points: curve },
      {
        name: `当前 (${code.n},${code.k})`,
        color: "#e0a45c",
        points: [[code.n, rate]],
      },
    ],
    guides: [{ y: 0.75, label: "码率 0.75" }],
    xLabel: "码长 n",
    yLabel: "码率 k/n",
    readouts: [
      { label: "码率", value: rate.toFixed(3), hint: "k/n" },
      {
        label: "冗余位",
        value: `${code.n - code.k} 位`,
        hint: "多传的那些校验位",
      },
      {
        label: "每比特能量损失",
        value: `${energyLoss.toFixed(2)} dB`,
        hint: "−10lg R",
      },
      {
        label: "本轮判据",
        value: failed ? "损失超过 2 dB" : "损失不到 2 dB",
        hint: "纠错是拿能量换的",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `(${code.n},${code.k}) 的码率只有 ${rate.toFixed(3)}，每传一个信息比特要发 ${overhead.toFixed(2)} 个码元，等效每比特能量掉 ${energyLoss.toFixed(2)} dB：纠错能力不是白来的，它是拿带宽和能量一起换的。码越短、冗余越多，这一刀切得越狠。`
      : `(${code.n},${code.k}) 码率 ${rate.toFixed(3)}，每比特能量只掉 ${energyLoss.toFixed(2)} dB，换来纠 1 位错的能力，划算。码越长冗余占比越小——汉明码的码率随 n 增大趋近 1，代价也就越来越轻。`,
    failed,
  };
}

/** 奇偶校验：错奇数位一定查得出，错偶数位一定查不出。 */
function computeParityCheck(params: Record<string, number>): CourseView {
  const errors = Math.max(1, Math.min(4, Math.round(params.werr ?? 1)));
  const odd = errors % 2 === 1;
  const failed = !odd;
  const curve: [number, number][] = [];
  for (let i = 1; i <= 4; i += 1) {
    curve.push([i, i % 2 === 1 ? 1 : 0]);
  }
  return {
    series: [
      { name: "能否检出（1 = 检出）", color: "#5ad1a5", points: curve },
      {
        name: `当前 ${errors} 位错`,
        color: "#e0a45c",
        points: [[errors, odd ? 1 : 0]],
      },
    ],
    xLabel: "错误位数",
    yLabel: "检出（1/0）",
    readouts: [
      { label: "错误位数", value: `${errors} 位`, hint: "随机错位的个数" },
      {
        label: "校验位的奇偶",
        value: odd ? "被翻成奇数" : "还是偶数",
        hint: "校验和只看奇偶",
      },
      {
        label: "能不能查出",
        value: odd ? "查得出" : "查不出",
        hint: "偶数位错互相抵消",
      },
      {
        label: "本轮判据",
        value: failed ? "漏检" : "检出",
        hint: "奇偶校验只能对付奇数位错",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `${errors} 位错同时发生，校验位的奇偶一点没变：两位一起翻，校验和照旧，接收端认为没错。奇偶校验的全部本事就是「翻奇数位必被发现」——偶数位错全漏，这也是它只能检错、不能纠错的原因。`
      : `${errors} 位错让校验位的奇偶翻转，接收端一算就知道出错了。奇偶校验只花一位冗余，能查出所有奇数位错误——但查出来也不知道错在哪，只能重传。`,
    failed,
  };
}

/* ---------- 第 11 章补的一条：CRC 的突发长度上限 ---------- */
const kCrcBitsParam: CourseParam = {
  key: "crcbits",
  label: "校验位数 r",
  min: 0,
  max: 2,
  step: 1,
  unit: "",
  options: ["4", "8", "16"],
};
const kCrcBurstParam: CourseParam = {
  key: "crcburst",
  label: "突发长度 L",
  min: 1,
  max: 16,
  step: 1,
  unit: "位",
};
const CRC_BITS = [4, 8, 16];

function computeCrcBurst(params: Record<string, number>): CourseView {
  const rIdx = Math.min(2, Math.max(0, Math.round(params.crcbits ?? 2)));
  const burst = Math.min(16, Math.max(1, Math.round(params.crcburst ?? 12)));
  const r = CRC_BITS[rIdx] ?? 16;
  const covered = burst <= r;
  const missRate = covered ? 0 : Math.pow(2, -r);
  const failed = !covered;
  const curve: [number, number][] = [];
  for (let len = 1; len <= 16; len += 1) {
    curve.push([len, len <= r ? 1 : Math.pow(2, -r)]);
  }
  return {
    series: [
      { name: "检出概率", color: "#5ad1a5", points: curve },
      {
        name: "当前突发",
        color: "#e0a45c",
        points: [
          [burst, 0],
          [burst, 1],
        ],
      },
    ],
    xLabel: "突发错误长度（位）",
    yLabel: "检出概率",
    logY: true,
    guides: [{ y: 0.5, label: "半数检出" }],
    readouts: [
      { label: "校验位数", value: `${r} 位`, hint: "生成多项式的次数" },
      {
        label: "当前突发长度",
        value: `${burst} 位`,
        hint: "连续出错的那一段",
      },
      {
        label: "能否检出",
        value: covered ? "全部检出" : "漏掉一部分",
        hint: "长度不超过 r 的突发一定能检出",
        warn: failed,
      },
      {
        label: "漏检概率",
        value: covered ? "0" : `${(missRate * 100).toFixed(3)}%`,
        hint: "长度超过 r 之后漏检率约 2⁻ʳ",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `校验位只有 ${r} 位，而突发连着错了 ${burst} 位：长度超过 r 的突发不再有整除保证，漏检率虽然还压在 2⁻ʳ = ${(missRate * 100).toFixed(3)}%，但它已经不是零了——想兜住 ${burst} 位的突发，校验位至少要加到 ${burst} 位。`
      : `校验位 ${r} 位，突发连着错 ${burst} 位：只要长度不超过 r，生成多项式就整除不了一个这么短的突发，所以一个都漏不掉。CRC 的检错能力是按「突发长度」标定的，不是按「错了几个比特」标定的——错得再密，只要连成一段且不超过 r 位，全在网里。`,
    failed,
  };
}

/* ---------- 第 12 章补的四条：初态、本原多项式、Gold 族、码分容量 ---------- */
const kSeqInitParam: CourseParam = {
  key: "seqinit",
  label: "寄存器初态",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["非零（0001）", "全零"],
};
const kSeqPolyParam: CourseParam = {
  key: "seqpoly",
  label: "反馈抽头",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["[4, 1]（本原）", "[4, 3, 2, 1]（非本原）"],
};
const kGoldOrderParam: CourseParam = {
  key: "gorder",
  label: "阶数 m",
  min: 0,
  max: 2,
  step: 1,
  unit: "",
  options: ["5", "7", "9"],
};
const kSfParam: CourseParam = {
  key: "sf",
  label: "扩频因子 N",
  min: 0,
  max: 2,
  step: 1,
  unit: "",
  options: ["64", "128", "256"],
};
const kUsersParam: CourseParam = {
  key: "users",
  label: "同时在线用户数",
  min: 1,
  max: 512,
  step: 1,
  unit: "个",
};
const GOLD_ORDERS = [5, 7, 9];
const SF_ORDERS = [64, 128, 256];

function seqPeriod(taps: number[], init: number[], maxSteps: number): number {
  const m = taps[0] ?? 4;
  let state = init.slice();
  const zero = state.every((b) => b === 0);
  if (zero) return 0;
  for (let step = 1; step <= maxSteps; step += 1) {
    let fb = 0;
    for (const tap of taps) {
      fb ^= state[(m - tap + m) % m] ?? 0;
    }
    state = [fb, ...state.slice(0, m - 1)];
    if (state.every((b, i) => b === (init[i] ?? 0))) return step;
  }
  return maxSteps;
}

function computeSeqInit(params: Record<string, number>): CourseView {
  const zero = Math.round(params.seqinit ?? 0) === 1;
  const init = zero ? [0, 0, 0, 0] : [0, 0, 0, 1];
  const period = seqPeriod([4, 1], init, 15);
  const failed = period === 0;
  const points: [number, number][] = [];
  let state = init.slice();
  for (let i = 0; i < 16; i += 1) {
    points.push([i, state[3] ?? 0]);
    const fb = (state[3] ?? 0) ^ (state[0] ?? 0);
    state = [fb, ...state.slice(0, 3)];
  }
  return {
    series: [{ name: "寄存器最低位输出", color: "#5ad1a5", points }],
    xLabel: "时钟节拍",
    yLabel: "输出比特",
    yRange: [-0.2, 1.2],
    readouts: [
      {
        label: "寄存器初态",
        value: zero ? "0000" : "0001",
        hint: "四级移位寄存器的初始值",
      },
      {
        label: "实测周期",
        value: `${period} 拍`,
        hint: "回到初态需要的节拍数",
        warn: failed,
      },
      {
        label: "满周期",
        value: "15 拍",
        hint: "四级 m 序列的最大可能周期 2⁴−1",
      },
      {
        label: "本轮判据",
        value: failed ? "周期为 0，输出恒为 0" : "跑满 15 拍",
        hint: "全零初态会把寄存器锁死",
        warn: failed,
      },
    ],
    conclusion: failed
      ? "寄存器初态全零：反馈是异或，零异或零还是零，状态永远停在 0000，输出恒为 0，周期是 0 而不是 15。m 序列发生器最怕的初态就是全零——它不是「跑得慢」，是根本不动。"
      : `初态非零（0001），四级寄存器在 15 个节拍里把除全零之外的 15 个状态各走一遍，然后回到 0001——这就是满周期 15 = 2⁴−1。m 序列的周期由寄存器级数决定，前提是初态非零、抽头是本原的。`,
    failed,
  };
}

function computeSeqPrimitive(params: Record<string, number>): CourseView {
  const poly = Math.round(params.seqpoly ?? 0) === 1;
  const taps = poly ? [4, 3, 2, 1] : [4, 1];
  const period = seqPeriod(taps, [0, 0, 0, 1], 15);
  const failed = period !== 15;
  const series = [0, 1].map((idx) => {
    const t = idx === 1 ? [4, 3, 2, 1] : [4, 1];
    const pts: [number, number][] = [];
    let state = [0, 0, 0, 1];
    for (let i = 0; i < 16; i += 1) {
      pts.push([i, state[3] ?? 0]);
      let fb = 0;
      for (const tap of t) fb ^= state[(4 - tap + 4) % 4] ?? 0;
      state = [fb, ...state.slice(0, 3)];
    }
    return {
      name: idx === 1 ? "[4,3,2,1]" : "[4,1]",
      color: idx === 1 ? "#e0a45c" : "#5ad1a5",
      points: pts,
    };
  });
  return {
    series,
    xLabel: "时钟节拍",
    yLabel: "输出比特",
    yRange: [-0.2, 1.2],
    readouts: [
      {
        label: "当前抽头",
        value: poly ? "[4, 3, 2, 1]" : "[4, 1]",
        hint: "反馈取自哪几级",
      },
      {
        label: "实测周期",
        value: `${period} 拍`,
        hint: "回到初态需要的节拍数",
        warn: failed,
      },
      { label: "满周期", value: "15 拍", hint: "四级寄存器的理论上限 2⁴−1" },
      {
        label: "本轮判据",
        value: failed ? `周期 ${period}，不满` : "跑满 15 拍",
        hint: "抽头不本原就会提前回到初态",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `抽头取 [4, 3, 2, 1]，四个状态全参与异或，看似「更随机」，实测周期只有 ${period} 拍：对应的多项式不是本原的，它能把 x⁴+1 整除，状态空间被切成几段更短的循环。抽头不是随便挑的，必须落在本原多项式上。`
      : "抽头取 [4, 1]，对应本原多项式 x⁴+x+1：15 个非零状态被排成一个环，一个不重复地走完再回来。满周期的条件有两条——初态非零、抽头本原，缺一条都跑不满。",
    failed,
  };
}

function computeGoldFamily(params: Record<string, number>): CourseView {
  const orderIdx = Math.min(2, Math.max(0, Math.round(params.gorder ?? 2)));
  const m = GOLD_ORDERS[orderIdx] ?? 9;
  const familySize = Math.pow(2, m) + 1;
  const peak = 1 + Math.pow(2, Math.ceil((m + 1) / 2));
  const ratio = peak / (Math.pow(2, m) - 1);
  const failed = ratio > 0.1;
  const curve: [number, number][] = GOLD_ORDERS.map((order) => {
    const p = 1 + Math.pow(2, Math.ceil((order + 1) / 2));
    return [order, p / (Math.pow(2, order) - 1)];
  });
  return {
    series: [
      { name: "互相关相对峰值", color: "#5ad1a5", points: curve },
      {
        name: "当前阶数",
        color: "#e0a45c",
        points: [
          [m, 0],
          [m, ratio],
        ],
      },
    ],
    xLabel: "阶数 m",
    yLabel: "相对互相关峰值",
    guides: [{ y: 0.1, label: "10% 判据线" }],
    readouts: [
      { label: "阶数", value: `m = ${m}`, hint: "两个 m 序列发生器的级数" },
      {
        label: "族大小",
        value: `${familySize} 条`,
        hint: "2^m+1，一对优选序列生成的条数",
      },
      { label: "互相关峰值", value: `${peak}`, hint: "三条取值里最大的那一档" },
      {
        label: "相对峰值",
        value: `${(ratio * 100).toFixed(1)}%`,
        hint: "峰值 ÷ 序列长度，越小越好",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `阶数只有 ${m}，Gold 族 ${familySize} 条，互相关峰值 ${peak}、相对长度 ${(ratio * 100).toFixed(1)}%——峰值占序列长度的一成以上，多用户之间互相干扰太显眼，码分多址用起来很吃力。`
      : `阶数 ${m} 时 Gold 族有 ${familySize} 条序列，互相关峰值 ${peak}，相对长度只有 ${(ratio * 100).toFixed(1)}%：三条取值、可枚举、可分配，这才是码分多址要的「正交得差不多」。阶数越高，峰值相对长度越小。`,
    failed,
  };
}

function computeCdmaCapacity(params: Record<string, number>): CourseView {
  const sfIdx = Math.min(2, Math.max(0, Math.round(params.sf ?? 1)));
  const sf = SF_ORDERS[sfIdx] ?? 128;
  const users = Math.min(512, Math.max(1, Math.round(params.users ?? 64)));
  const interference = (users - 1) / sf;
  const failed = users > sf;
  const curve: [number, number][] = [];
  for (let n = 1; n <= 512; n += 4) curve.push([n, (n - 1) / sf]);
  return {
    series: [
      { name: "多址干扰相对强度", color: "#5ad1a5", points: curve },
      {
        name: "当前用户数",
        color: "#e0a45c",
        points: [
          [users, 0],
          [users, interference],
        ],
      },
    ],
    xLabel: "同时在线用户数",
    yLabel: "干扰 / 信号",
    guides: [{ y: 1, label: "干扰等于信号" }],
    readouts: [
      {
        label: "扩频因子",
        value: `${sf}`,
        hint: "一个码片序列的长度，也是正交码的条数",
      },
      { label: "可容用户", value: `${sf} 个`, hint: "正交码最多有 N 条" },
      { label: "当前用户数", value: `${users} 个`, hint: "同时占用信道的用户" },
      {
        label: "多址干扰",
        value: `${interference.toFixed(2)} 倍`,
        hint: "其余用户漏进来的相对强度",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `${users} 个用户挤在扩频因子 ${sf} 的信道里：正交码只有 ${sf} 条，多出来的人没有码可用，只能复用码字，互相关不再是零，漏进来的干扰达到信号的 ${interference.toFixed(2)} 倍。码分多址的容量上限就是扩频因子，不是「想塞多少塞多少」。`
      : `${users} 个用户、扩频因子 ${sf}：每人分一条正交码，${users} 条互不重叠，接收端一相关就把别人滤成零，残余干扰 ${interference.toFixed(2)} 倍还在容忍范围内。容量上限是 ${sf} 个用户，也就是扩频因子本身。`,
    failed,
  };
}

/* ---------- 第 13 章补的三条：帧同步、位同步损失、载波环 ---------- */
const kSyncBitsParam: CourseParam = {
  key: "syncbits",
  label: "同步码长",
  min: 8,
  max: 16,
  step: 1,
  unit: "位",
};
const kBitErrParam: CourseParam = {
  key: "bterr",
  label: "位定时误差",
  min: 0,
  max: 0.3,
  step: 0.01,
  unit: "Ts",
};
const kLoopKindParam: CourseParam = {
  key: "loopkind",
  label: "载波环方案",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["平方环", "科斯塔斯环"],
};

function computeFrameSync(params: Record<string, number>): CourseView {
  const bits = Math.min(16, Math.max(8, Math.round(params.syncbits ?? 16)));
  const falseAlarm = Math.pow(2, -bits);
  const failed = falseAlarm > 1e-4;
  const curve: [number, number][] = [];
  for (let n = 8; n <= 16; n += 1) curve.push([n, Math.pow(2, -n)]);
  return {
    series: [
      { name: "虚警概率", color: "#5ad1a5", points: curve },
      {
        name: "当前码长",
        color: "#e0a45c",
        points: [
          [bits, 1e-8],
          [bits, 1],
        ],
      },
    ],
    xLabel: "同步码长（位）",
    yLabel: "虚警概率",
    logY: true,
    guides: [{ y: 1e-4, label: "10⁻⁴ 判据线" }],
    readouts: [
      { label: "同步码长", value: `${bits} 位`, hint: "帧头里那段已知码" },
      {
        label: "虚警概率",
        value: `${falseAlarm.toExponential(2)}`,
        hint: "随机数据撞上帧头，2⁻ⁿ",
        warn: failed,
      },
      {
        label: "平均建帧时间",
        value: `${(Math.pow(2, bits) / 2).toLocaleString("en-US")} 帧`,
        hint: "虚警的倒数的一半，越小越稳",
      },
      {
        label: "本轮判据",
        value: failed ? "虚警高于 10⁻⁴" : "虚警低于 10⁻⁴",
        hint: "帧头太短，随机数据容易冒充",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `同步码只有 ${bits} 位：随机数据撞上这 ${bits} 位的概率是 2⁻${bits} = ${falseAlarm.toExponential(2)}，每一千来帧就会误判一次帧头，接收机被假同步带着跑。帧同步码的长度是拿开销换虚警率，短一位虚警翻一倍。`
      : `同步码 ${bits} 位：随机数据撞上它的概率只有 2⁻${bits} = ${falseAlarm.toExponential(2)}，平均要等 ${(Math.pow(2, bits) / 2).toLocaleString("en-US")} 帧才碰上一次性虚警，可以忽略。帧同步的可靠度是拿帧头开销换来的。`,
    failed,
  };
}

function computeTimingLoss(params: Record<string, number>): CourseView {
  const err = Math.min(0.3, Math.max(0, params.bterr ?? 0.02));
  const factor = Math.max(0.01, 1 - 2 * err);
  const lossDb = -20 * Math.log10(factor);
  const failed = lossDb > 2;
  const curve: [number, number][] = [];
  for (let e = 0; e <= 0.3 + 1e-9; e += 0.01) {
    const f = Math.max(0.01, 1 - 2 * e);
    curve.push([Number(e.toFixed(2)), -20 * Math.log10(f)]);
  }
  return {
    series: [
      { name: "定时误差造成的损失", color: "#5ad1a5", points: curve },
      {
        name: "当前误差",
        color: "#e0a45c",
        points: [
          [Number(err.toFixed(2)), 0],
          [Number(err.toFixed(2)), lossDb],
        ],
      },
    ],
    xLabel: "位定时误差（Ts）",
    yLabel: "信噪比损失（dB）",
    guides: [{ y: 2, label: "2 dB 判据线" }],
    readouts: [
      {
        label: "定时误差",
        value: `${err.toFixed(2)} Ts`,
        hint: "采样点偏离码元中心的比例",
      },
      {
        label: "积分窗交叠",
        value: `${(factor * 100).toFixed(1)}%`,
        hint: "1 − 2ε，匹配滤波还剩多少能量",
      },
      {
        label: "信噪比损失",
        value: `${lossDb.toFixed(2)} dB`,
        hint: "−20lg(1 − 2ε)",
        warn: failed,
      },
      {
        label: "本轮判据",
        value: failed ? "损失超过 2 dB" : "损失不到 2 dB",
        hint: "位同步的精度要求就藏在这条曲线上",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `位定时偏了 ${err.toFixed(2)} 个码元：积分窗只有 ${(factor * 100).toFixed(1)}% 还压在信号上，其余部分收的是噪声，信噪比白丢 ${lossDb.toFixed(2)} dB。位同步要做的就是把 ε 压到几个百分点以内，否则再好的调制也白搭。`
      : `位定时偏 ${err.toFixed(2)} 个码元：积分窗还有 ${(factor * 100).toFixed(1)}% 压在信号上，只损失 ${lossDb.toFixed(2)} dB。这条曲线在 ε 小的时候几乎是平的，一旦超过 0.1 Ts 就陡起来——位同步的精度要求就是这么定出来的。`,
    failed,
  };
}

function computeCarrierLoop(params: Record<string, number>): CourseView {
  const square = Math.round(params.loopkind ?? 1) === 0;
  const noiseGain = square ? 2 : 1;
  const failed = square;
  const base: [number, number][] = [];
  const doubled: [number, number][] = [];
  for (let i = 0; i <= 20; i += 1) {
    const ph = (i / 20) * Math.PI * 2;
    base.push([i, Math.cos(ph)]);
    doubled.push([i, Math.cos(ph * (square ? 2 : 1))]);
  }
  return {
    series: [
      { name: "鉴相特性", color: "#5ad1a5", points: base },
      {
        name: "平方环里的相位",
        color: "#e0a45c",
        points: doubled,
      },
    ],
    xLabel: "相位（2π 归一）",
    yLabel: "鉴相输出",
    yRange: [-1.4, 1.4],
    readouts: [
      {
        label: "载波环方案",
        value: square ? "平方环" : "科斯塔斯环",
        hint: "从已调信号里直接取相位，还是先平方",
      },
      {
        label: "相位噪声放大",
        value: `${noiseGain.toFixed(2)} 倍`,
        hint: "平方一次，相位抖动跟着翻倍",
        warn: failed,
      },
      {
        label: "相位模糊",
        value: square ? "π 的整数倍" : "由差分编码解决",
        hint: "平方把 ±θ 折到一起，丢了一半信息",
        warn: failed,
      },
      {
        label: "本轮判据",
        value: failed ? "噪声翻倍且有 π 模糊" : "不放大、无模糊",
        hint: "能不能直接给出正确相位",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `平方环先把信号平方再取相位：平方等于相位乘二，噪声抖动跟着翻倍，而且 φ 与 φ+π 平方后长得一模一样——相位模糊 π，解调出来的比特可能整串反相，还得靠差分编码兜底。`
      : "科斯塔斯环用两路正交相乘直接估相位，不平方，相位噪声不放大，也没有 π 模糊——代价是要两路支路、结构比平方环复杂。载波恢复的方案选择就是在这两者之间换。",
    failed,
  };
}

/* ---------- 第 4 章的解题模块：视距覆盖、噪声温度、链路预算 ---------- */

const kpH1Param: CourseParam = {
  key: "h1",
  label: "发射天线高度",
  min: 10,
  max: 200,
  step: 5,
  unit: "m",
};
const kpH2Param: CourseParam = {
  key: "h2",
  label: "接收天线高度",
  min: 1,
  max: 50,
  step: 1,
  unit: "m",
};
const kpReqDistParam: CourseParam = {
  key: "reqd",
  label: "所需覆盖距离",
  min: 5,
  max: 80,
  step: 1,
  unit: "km",
};
const kpTwoWayParam = (
  key: string,
  label: string,
  good: string,
  bad: string,
): CourseParam => ({
  key,
  label,
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: [good, bad],
});
const kpRefrParam = kpTwoWayParam(
  "vbasis",
  "地球半径口径",
  "按 4/3 等效半径（对）",
  "当成真地球半径（错）",
);
const kpT0Param: CourseParam = {
  key: "t0",
  label: "参考温度 T₀",
  min: 200,
  max: 400,
  step: 10,
  unit: "K",
};
const kpNfDbParam: CourseParam = {
  key: "nf",
  label: "噪声系数 F",
  min: 0,
  max: 20,
  step: 1,
  unit: "dB",
};
const kpTeqBasisParam = kpTwoWayParam(
  "tebasis",
  "温度口径",
  "Tₑ = T₀(F−1)（对）",
  "把 F 的 dB 数当温度（错）",
);
const kpPtParam: CourseParam = {
  key: "pt",
  label: "发射功率",
  min: -10,
  max: 40,
  step: 1,
  unit: "dBm",
};
const kpLinkBwParam: CourseParam = {
  key: "bwm",
  label: "接收带宽",
  min: 0.1,
  max: 20,
  step: 0.1,
  unit: "MHz",
};
const kpBudgetBasisParam = kpTwoWayParam(
  "lbbasis",
  "载噪比口径",
  "噪声功率先算再相减（对）",
  "把噪声系数当增益加上去（错）",
);

/** 视距距离（km）：k = 4/3 时等价于 4.12√h，k = 1 时 3.57√h，h 以米计。 */
const radioHorizonKm = (h: number, effective: boolean): number => {
  const re = (effective ? 4 / 3 : 1) * 6371;
  return Math.sqrt(2 * re * (h / 1000));
};

function computeRadioHorizon(params: Record<string, number>): CourseView {
  const h1 = params.h1 ?? 50;
  const h2 = params.h2 ?? 10;
  const need = params.reqd ?? 40;
  const effective = (params.vbasis ?? 0) === 0;
  const d1 = radioHorizonKm(h1, effective);
  const d2 = radioHorizonKm(h2, effective);
  const reach = d1 + d2;
  const failed = reach < need;
  const points: [number, number][] = [];
  for (let h = 10; h <= 200; h += 5)
    points.push([h, radioHorizonKm(h, effective) + d2]);
  return {
    series: [{ name: "两端视距合计", color: "#5ad1a5", points }],
    xLabel: "发射天线高度 h₁（m）",
    yLabel: "可达距离（km）",
    readouts: [
      { label: "发射端视距", value: `${fixed(d1, 1)} km`, hint: "√(2kR·h₁)" },
      { label: "接收端视距", value: `${fixed(d2, 1)} km`, hint: "√(2kR·h₂)" },
      {
        label: "两端合计",
        value: `${fixed(reach, 1)} km`,
        hint: "覆盖半径",
        warn: failed,
      },
      {
        label: "所需覆盖",
        value: `${fixed(need, 0)} km`,
        hint: failed ? "够不着" : "留有余量",
      },
    ],
    guides: [{ y: need, label: "所需距离" }],
    conclusion: failed
      ? `把地球半径当成真的 ${fixed(6371, 0)} km，两端视距加起来只有 ${fixed(reach, 1)} km，够不到 ${fixed(need, 0)} km 的目标。大气折射会把射线往下压，等效地球半径要乘 4/3，系数从 3.57 变成 4.12，视距才多出两成。`
      : `按 4/3 等效地球半径算，发射端看 ${fixed(d1, 1)} km、接收端看 ${fixed(d2, 1)} km，合计 ${fixed(reach, 1)} km，覆盖 ${fixed(need, 0)} km 还留余量。这个 4/3 不是凑出来的：折射让射线沿弧线走，等效成半径更大的地球，系数就从 3.57 变成 4.12。`,
    failed,
  };
}

function computeNoiseTemperature(params: Record<string, number>): CourseView {
  const t0 = params.t0 ?? 290;
  const nf = params.nf ?? 3;
  const bwm = params.bwm ?? 1;
  const useTeq = (params.tebasis ?? 0) === 0;
  const factor = Math.pow(10, nf / 10);
  const teq = useTeq ? t0 * (factor - 1) : nf;
  const pnDbm = -174 + 10 * Math.log10(bwm * 1e6) + 10 * Math.log10(teq / 290);
  const failed = teq / t0 < 0.5;
  const points: [number, number][] = [];
  for (let f = 0; f <= 20; f += 1)
    points.push([f, t0 * (Math.pow(10, f / 10) - 1)]);
  return {
    series: [{ name: "等效噪声温度 Tₑ", color: "#e0a45c", points }],
    xLabel: "噪声系数 F（dB）",
    yLabel: "等效噪声温度（K）",
    readouts: [
      { label: "线性噪声系数", value: fixed(factor, 2), hint: "10^(F/10)" },
      {
        label: "等效噪声温度",
        value: `${fixed(teq, 1)} K`,
        hint: "T₀(F−1)",
        warn: failed,
      },
      {
        label: "噪声功率",
        value: `${fixed(pnDbm, 1)} dBm`,
        hint: "−174 + 10lg B + 10lg(Tₑ/T₀)",
      },
      {
        label: "本轮判据",
        value: failed ? "口径错" : "量级正常",
        hint: "Tₑ 应与 T₀ 同量级",
      },
    ],
    guides: [{ y: t0, label: "T₀" }],
    conclusion: failed
      ? `把 F 的 dB 数直接当成开尔文温度，Tₑ 只有 ${fixed(teq, 1)} K，比 T₀ 小了两个量级，噪声功率被算低、链路显得比实际好得多。噪声系数是功率比，必须先换成线性倍数再算 (F−1)：${nf} dB 是 ${fixed(factor, 2)} 倍，Tₑ 应为 ${fixed(t0 * (factor - 1), 1)} K。`
      : `${nf} dB 换成线性是 ${fixed(factor, 2)} 倍，等效噪声温度 Tₑ = T₀(F−1) = ${fixed(teq, 1)} K，与室温同量级。带宽 ${fixed(bwm, 1)} MHz 时噪声功率 ${fixed(pnDbm, 1)} dBm——那 −174 dBm/Hz 的来历就是：k·T₀ 在 290 K 上正好是 −174。`,
    failed,
  };
}

function computeLinkBudget(params: Record<string, number>): CourseView {
  const pt = params.pt ?? 30;
  const dist = params.kpdist ?? 5;
  const freq = params.kpfreq ?? 2400;
  const bwm = params.bwm ?? 1;
  const nf = params.nf ?? 3;
  const rightWay = (params.lbbasis ?? 0) === 0;
  const fspl = 32.44 + 20 * Math.log10(dist) + 20 * Math.log10(freq);
  const pr = pt - fspl;
  const pn = rightWay ? -174 + 10 * Math.log10(bwm * 1e6) + nf : -174 + nf;
  const cn = pr - pn;
  const failed = !rightWay || cn < 10;
  const points: [number, number][] = [];
  for (let d = 1; d <= 50; d += 1) points.push([d, -20 * Math.log10(d / dist)]);
  return {
    series: [{ name: "接收功率相对当前距离的变化", color: "#5ad1a5", points }],
    xLabel: "距离（km）",
    yLabel: "相对接收功率（dB）",
    readouts: [
      {
        label: "自由空间损耗",
        value: `${fixed(fspl, 1)} dB`,
        hint: "32.44 + 20lg d + 20lg f",
      },
      { label: "接收功率", value: `${fixed(pr, 1)} dBm`, hint: "Pₜ − 路损" },
      {
        label: "噪声功率",
        value: `${fixed(pn, 1)} dBm`,
        hint: "−174 + 10lg B + F",
      },
      {
        label: "载噪比 C/N",
        value: `${fixed(cn, 1)} dB`,
        hint: "两者相减",
        warn: failed,
      },
    ],
    guides: [{ y: 10, label: "10 dB 门限" }],
    conclusion: failed
      ? `噪声功率只按 1 Hz 算成 ${fixed(pn, 1)} dBm，忘了乘带宽，C/N 一下子变成 ${fixed(cn, 1)} dB，看着好得离谱。带宽 ${fixed(bwm, 1)} MHz 是 ${fixed(bwm * 1e6, 0)} 倍，噪声功率要加 10lg B；按真带宽算是 ${fixed(-174 + 10 * Math.log10(bwm * 1e6) + nf, 1)} dBm，真实 C/N 只有 ${fixed(pr - (-174 + 10 * Math.log10(bwm * 1e6) + nf), 1)} dB，刚好压在门限下面。`
      : `发射 ${fixed(pt, 0)} dBm 经 ${fixed(dist, 1)} km、${fixed(freq, 0)} MHz 的 ${fixed(fspl, 1)} dB 路损，收到 ${fixed(pr, 1)} dBm；${fixed(bwm, 1)} MHz 带宽、${nf} dB 噪声系数对应 ${fixed(pn, 1)} dBm 噪声。相减得 C/N = ${fixed(cn, 1)} dB，高于 10 dB 门限，链路成立。`,
    failed,
  };
}

/* ---------- 题型模块：抽样定理（对应 10-2 / 10-3 / 10-6 这一类「求最小抽样频率」） ---------- */

const kpFmaxParam: CourseParam = {
  key: "kpfmax",
  label: "信号最高频率 f_max",
  min: 1,
  max: 10,
  step: 0.5,
  unit: "kHz",
};

/* ---------- 题型模块：带宽与滚降（7-16、7-17 那一类） ---------- */

const kpBwRateParam: CourseParam = {
  key: "kpbwrb",
  label: "比特率 R_b",
  min: 600,
  max: 9600,
  step: 600,
  unit: "b/s",
};

const kpBwOrderParam: CourseParam = {
  key: "kpbwm",
  label: "调制阶数 M",
  min: 2,
  max: 16,
  step: 2,
  unit: "",
};

const kpRolloffParam: CourseParam = {
  key: "kpbwa",
  label: "滚降系数 α",
  min: 0,
  max: 1,
  step: 0.05,
  unit: "",
};

const kpChanBwParam: CourseParam = {
  key: "kpbwch",
  label: "信道带宽",
  min: 1000,
  max: 12000,
  step: 100,
  unit: "Hz",
};

/**
 * 给比特率、调制阶数与滚降系数，算这路信号到底要占多宽的频带。
 * 主瓣带宽按零点到零点算 2R_s，是 α = 0 的理论下限；真做得出来的滤波器要
 * 留过渡带，实际占用 R_s(1+α)。判红只认一件事：算出来的带宽压过手里那条信道。
 */
function computeRolloffBandwidth(params: Record<string, number>): CourseView {
  const bitRate = Math.max(600, params.kpbwrb ?? 4800);
  const order = Math.max(2, Math.round(params.kpbwm ?? 4));
  const alpha = Math.min(1, Math.max(0, params.kpbwa ?? 0.5));
  const chanBw = Math.max(1000, params.kpbwch ?? 4000);
  const bitsPerSym = Math.log2(order);
  const symRate = bitRate / bitsPerSym;
  const mainLobe = 2 * symRate;
  const usedBw = symRate * (1 + alpha);
  const efficiency = bitRate / usedBw;
  const over = usedBw - chanBw;
  const failed = over > 0.5;

  // 频谱草图：平顶占到 (1−α)R_s/2，余弦滚降在 (1+α)R_s/2 收边
  const flat = ((1 - alpha) * symRate) / 2;
  const edge = ((1 + alpha) * symRate) / 2;
  const span = Math.max(mainLobe, usedBw) * 0.62;
  const points: [number, number][] = [];
  for (let i = 0; i <= 96; i += 1) {
    const f = -span + (2 * span * i) / 96;
    const a = Math.abs(f);
    let h = 0;
    if (a <= flat) h = 1;
    else if (alpha > 0 && a <= edge) {
      h = 0.5 * (1 + Math.cos((Math.PI / (alpha * symRate)) * (a - flat)));
    }
    points.push([Number(f.toFixed(2)), Number(h.toFixed(4))]);
  }

  return {
    problem: `比特率 ${fixed(bitRate, 0)} b/s，用 M = ${order} 的 MPSK、滚降系数 α = ${fixed(alpha, 2)}，这路信号要占多宽的频带？`,
    series: [{ name: "功率谱", color: "#7fb3d5", points }],
        markerX: edge,
    markerLabel: `占用带宽 ${usedBw.toFixed(0)} Hz 的边`,
xLabel: "频率 f（Hz）",
    yLabel: "归一化幅度",
    xRange: [-span, span],
    yRange: [0, 1.12],
    readouts: [
      {
        label: "符号率 R_s",
        value: `${fixed(symRate, 0)} Bd`,
        hint: "R_s = R_b / log2 M",
      },
      {
        label: "主瓣带宽 2R_s",
        value: `${fixed(mainLobe, 0)} Hz`,
        hint: "零点到零点，α = 0 时的下限",
        answer: true,
      },
      {
        label: "实际占用带宽",
        value: `${fixed(usedBw, 0)} Hz`,
        hint: "B = R_s(1 + α)",
        answer: true,
        warn: failed,
      },
      {
        label: "频带利用率",
        value: `${fixed(efficiency, 2)} b/s/Hz`,
        hint: "R_b / B",
      },
      {
        label: "信道余量",
        value: failed ? `超 ${fixed(-over, 0)} Hz` : `剩 ${fixed(over, 0)} Hz`,
        hint: `信道只给了 ${fixed(chanBw, 0)} Hz`,
        warn: failed,
      },
    ],
    steps: [
      `log2 ${order} = ${fixed(bitsPerSym, 0)} bit/符号`,
      `R_s = ${fixed(bitRate, 0)} / ${fixed(bitsPerSym, 0)} = ${fixed(symRate, 0)} Bd`,
      `B = ${fixed(symRate, 0)} × (1 + ${fixed(alpha, 2)}) = ${fixed(usedBw, 0)} Hz`,
    ],
    conclusion: failed
      ? `α = ${fixed(alpha, 2)} 时带宽 ${fixed(usedBw, 0)} Hz，比信道 ${fixed(chanBw, 0)} Hz 多 ${fixed(over, 0)} Hz——滚降系数买的是滤波器做得出来，付的是频带，α 从 0 拉到 1 带宽整整翻一倍。`
      : `${fixed(bitRate, 0)} b/s 的 ${order} 阶信号，符号率只有 ${fixed(symRate, 0)} Bd，留 ${fixed(alpha, 2)} 的滚降后占 ${fixed(usedBw, 0)} Hz，信道 ${fixed(chanBw, 0)} Hz 还剩 ${fixed(over, 0)} Hz。主瓣零点到零点是 ${fixed(mainLobe, 0)} Hz，那是 α = 0 的理论下限。`,
    failed,
  };
}

/* ---------- 题型模块：线性分组码 / 循环码构造（对应 11-8 (7,4) 循环码那一类） ---------- */

const kpBnParam: CourseParam = {
  key: "kpbn",
  label: "码长 n",
  min: 7,
  max: 15,
  step: 1,
  unit: "位",
};

const kpBkParam: CourseParam = {
  key: "kpbk",
  label: "信息位 k",
  min: 3,
  max: 11,
  step: 1,
  unit: "位",
};

const kpBeParam: CourseParam = {
  key: "kpbe",
  label: "传输错 e 位",
  min: 0,
  max: 3,
  step: 1,
  unit: "位",
};

type CyclicCode = { n: number; k: number; g: number; name: string; gText: string };

const CYCLIC_CODES: CyclicCode[] = [
  { n: 7, k: 4, g: 0b1011, name: "(7,4) 循环码", gText: "g(x) = x³ + x + 1" },
  { n: 15, k: 11, g: 0b10011, name: "(15,11) 汉明码", gText: "g(x) = x⁴ + x + 1" },
  {
    n: 15,
    k: 7,
    g: 0b111010001,
    name: "(15,7) BCH 码",
    gText: "g(x) = x⁸ + x⁷ + x⁶ + x⁴ + 1",
  },
];

function polyMod(value: number, gen: number): number {
  const genDeg = Math.floor(Math.log2(gen));
  let cur = value;
  while (cur > 0 && Math.floor(Math.log2(cur)) >= genDeg) {
    cur ^= gen << (Math.floor(Math.log2(cur)) - genDeg);
  }
  return cur;
}

function popcount(value: number): number {
  let v = value;
  let count = 0;
  while (v > 0) {
    count += v & 1;
    v >>= 1;
  }
  return count;
}

function encodeCyclic(message: number, code: CyclicCode): number {
  const r = code.n - code.k;
  const shifted = message << r;
  return (shifted | polyMod(shifted, code.g)) & ((1 << code.n) - 1);
}

function computeBlockCyclic(params: Record<string, number>): CourseView {
  const n = Math.round(params.kpbn ?? 7);
  const k = Math.round(params.kpbk ?? 4);
  const errCount = Math.round(params.kpbe ?? 0);
  const matched = CYCLIC_CODES.find((item) => item.n === n && item.k === k);
  const code = matched ?? CYCLIC_CODES[0];
  const mismatch = !matched;

  const size = 1 << code.k;
  const words: number[] = [];
  const weights = new Map<number, number>();
  let dmin = code.n;
  for (let m = 0; m < size; m += 1) {
    const cw = encodeCyclic(m, code);
    words.push(cw);
    const w = popcount(cw);
    weights.set(w, (weights.get(w) ?? 0) + 1);
    if (w > 0 && w < dmin) dmin = w;
  }
  const t = Math.floor((dmin - 1) / 2);
  const rate = code.k / code.n;

  /* 拿第一个非零信息字当例子，翻前 e 位，再按最近码字译码 */
  const sentMsg = Math.min(1, size - 1);
  const sent = encodeCyclic(sentMsg, code);
  const pattern = (1 << Math.min(errCount, code.n)) - 1;
  const received = (sent ^ pattern) & ((1 << code.n) - 1);
  let best = words[0];
  let bestD = code.n + 1;
  for (const cw of words) {
    const d = popcount(cw ^ received);
    if (d < bestD) {
      bestD = d;
      best = cw;
    }
  }
  const corrected = best === sent;
  const failed = mismatch || !corrected;

  const series: CourseSeries[] = [];
  const topWeight = code.n;
  for (let w = 0; w <= topWeight; w += 1) {
    const count = weights.get(w) ?? 0;
    if (count === 0) continue;
    series.push({
      name: `码重 ${w}`,
      color: w === dmin ? "#e0a45c" : w === 0 ? "#7fb3d5" : "#5ad1a5",
      points: [[w, count]],
    });
  }

  return {
    series,
    markerX: dmin,
    markerLabel: `d_min = 
${dmin} 的码字最少`,
    bars: true,
    xLabel: "码重（码字里 1 的个数）",
    yLabel: "码字数",
    xTicks: Array.from({ length: code.n + 1 }, (_, index) => index),
    yRange: [0, Math.max(4, size / 2)],
    problem: `给生成多项式 ${code.gText}，写出 ${code.name} 的全部 ${size} 个码字，求最小码重与纠错能力；如果传输错了 ${errCount} 位，收端还能不能还原？`,
    steps: [
      `r = n − k = ${code.n} − ${code.k} = ${code.n - code.k} 位校验`,
      `c(x) = m(x)·x^${code.n - code.k} + [m(x)·x^${code.n - code.k} mod g(x)]，共 2^${code.k} = ${size} 个码字`,
      `最小非零码重 d_min = ${dmin}，纠错能力 t = ⌊(d_min − 1)/2⌋ = ${t} 位`,
    ],
    readouts: [
      {
        label: "码字个数",
        value: `${size} 个`,
        hint: `2^k = 2^${code.k}`,
        answer: true,
      },
      {
        label: "码率 R",
        value: `${fixed(rate, 3)}`,
        hint: `k/n = ${code.k}/${code.n}`,
        answer: true,
      },
      {
        label: "最小码重 d_min",
        value: `${dmin} 位`,
        hint: "全部码字里最轻的非零码重",
      },
      {
        label: "纠错能力 t",
        value: `${t} 位`,
        hint: "⌊(d_min − 1)/2⌋",
      },
      {
        label: "译码结果",
        value: corrected ? "还原成原码字" : "纠成了邻居码字",
        hint: `错 ${errCount} 位，${
          corrected ? "还在纠正半径内" : `超出 t = ${t} 位`
        }`,
        warn: !corrected,
      },
      {
        label: "生成多项式 g(x)",
        value: code.gText,
        hint: `deg g = n − k = ${code.n - code.k}，(${code.n}, ${code.k}) 循环码`,
        answer: true,
      },
    ],
    conclusion: mismatch
      ? `n = ${n}、k = ${k} 这套参数没有配套的生成多项式：码长与校验位要跟 g(x) 的次数对上，n − k 必须等于 deg g(x)。`
      : failed
        ? `${code.name}传错 ${errCount} 位，超出它能纠的 ${t} 位：收端按最近码字还原，会纠成另一个合法码字，错得不留痕迹。`
        : `${code.name}共 ${size} 个码字，码率 ${code.k}/${code.n} = ${fixed(rate, 3)}，最小码重 ${dmin} 给出纠正半径 t = ${t}：错 ${errCount} 位还在半径内，收端能原样还原。`,
    failed,
  };
}

const kpBitsParam: CourseParam = {
  key: "kpbw",
  label: "码元序列（16 位按位读）",
  min: 0,
  max: 65535,
  step: 1,
  unit: "",
};

const kpLenParam: CourseParam = {
  key: "kpbwl",
  label: "序列长度",
  min: 4,
  max: 16,
  step: 1,
  unit: "位",
};

const kpCodeParam: CourseParam = {
  key: "kpbc",
  label: "码型",
  min: 0,
  max: 3,
  step: 1,
  unit: "",
  options: ["AMI 码", "HDB3 码", "双相码", "差分 2DPSK"],
};

const kpDiffParam: CourseParam = {
  key: "kpbcd",
  label: "2DPSK 的编码方式",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
  options: ["差分编码", "绝对编码"],
};

const kpLineBaudParam: CourseParam = {
  key: "kpbbr",
  label: "码元速率",
  min: 500,
  max: 9600,
  step: 100,
  unit: "Bd",
};

/** 把整数按定长拆成比特，最高位在前。 */
function lwBitsOf(value: number, len: number): number[] {
  const mask = (1 << len) - 1;
  const v = Math.abs(Math.round(value)) & mask;
  const out: number[] = [];
  for (let i = len - 1; i >= 0; i -= 1) out.push((v >> i) & 1);
  return out;
}

/** 最长连零：决定 AMI 这类码还能不能从波形里抽出位定时。 */
function lwLongestZeroRun(bits: number[]): number {
  let best = 0;
  let run = 0;
  for (const bit of bits) {
    run = bit === 0 ? run + 1 : 0;
    if (run > best) best = run;
  }
  return best;
}

/** AMI：1 交替正负，0 给 0 电平。 */
function lwAmiLevels(bits: number[]): number[] {
  let sign = 1;
  return bits.map((bit) => {
    if (bit === 0) return 0;
    const level = sign;
    sign = -sign;
    return level;
  });
}

/**
 * HDB3：每 4 个连零换成 000V 或 B00V，V 与上一个脉冲同极性（破坏 AMI 的交替），
 * B 负责把直流拉回来。替换后保证任意连零不超过 3 个。
 */
function lwHdb3Levels(bits: number[]): { levels: number[]; marks: string[] } {
  const levels: number[] = [];
  const marks: string[] = [];
  let sign = 1;
  let sinceSub = 0;
  let i = 0;
  const push = (level: number, mark: string) => {
    levels.push(level);
    marks.push(mark);
  };
  while (i < bits.length) {
    if (bits[i] === 1) {
      const level = sign;
      sign = -sign;
      sinceSub += 1;
      push(level, level > 0 ? "+1" : "−1");
      i += 1;
      continue;
    }
    let run = 0;
    while (i + run < bits.length && bits[i + run] === 0) run += 1;
    if (run < 4) {
      for (let j = 0; j < run; j += 1) push(0, "0");
      i += run;
      continue;
    }
    const groups = Math.floor(run / 4);
    const rest = run % 4;
    for (let g = 0; g < groups; g += 1) {
      if (sinceSub % 2 === 0) {
        push(0, "0");
        push(0, "0");
        push(0, "0");
        const v = sign;
        push(v, v > 0 ? "+V" : "−V");
        sinceSub = 0;
      } else {
        const b = sign;
        push(b, b > 0 ? "+B" : "−B");
        push(0, "0");
        push(0, "0");
        const v = b;
        push(v, v > 0 ? "+V" : "−V");
        sinceSub = 0;
      }
      i += 4;
    }
    for (let j = 0; j < rest; j += 1) push(0, "0");
    i += rest;
  }
  return { levels, marks };
}

/** 双相码：0 画 +1→−1，1 画 −1→+1，每个码元中间必有一次跳变。 */
function lwManchesterLevels(bits: number[]): number[] {
  const out: number[] = [];
  for (const bit of bits) {
    if (bit === 0) {
      out.push(1, -1);
    } else {
      out.push(-1, 1);
    }
  }
  return out;
}

/**
 * 差分编码：b_n = a_n ⊕ b_{n−1}，b_{−1} = 0。
 * 2DPSK 传的是相位差，所以收端只看相邻码元有没有翻相，不怕整段反相。
 */
function lwDifferentialBits(bits: number[]): number[] {
  const out: number[] = [];
  let prev = 0;
  for (const bit of bits) {
    const b = bit ^ prev;
    out.push(b);
    prev = b;
  }
  return out;
}

function computeLinecodeWaveform(params: Record<string, number>): CourseView {
  const len = Math.min(16, Math.max(4, Math.round(params.kpbwl ?? 16)));
  const code = Math.min(3, Math.max(0, Math.round(params.kpbc ?? 1)));
  const diff = Math.round(params.kpbcd ?? 0);
  const baud = Math.round(params.kpbbr ?? 2400);
  const bits = lwBitsOf(params.kpbw ?? 0b1011000000000101, len);
  const bitText = bits.join("");
  const zeros = lwLongestZeroRun(bits);

  let levels: number[];
  let codeText: string;
  let name: string;
  let timing: string;

  if (code === 0) {
    levels = lwAmiLevels(bits);
    codeText = levels.map((v) => (v > 0 ? "+1" : v < 0 ? "−1" : "0")).join(" ");
    name = "AMI 码";
    timing = zeros >= 4 ? `最长连零 ${zeros} 个` : `最长连零 ${zeros} 个，跳变够密`;
  } else if (code === 1) {
    const hdb = lwHdb3Levels(bits);
    levels = hdb.levels;
    codeText = hdb.marks.join(" ");
    name = "HDB3 码";
    const longest = lwLongestZeroRun(hdb.marks.map((m) => (m === "0" ? 0 : 1)));
    timing = `替换后最长连零 ${longest} 个`;
  } else if (code === 2) {
    levels = lwManchesterLevels(bits);
    codeText = levels.map((v) => (v > 0 ? "+1" : "−1")).join(" ");
    name = "双相码";
    timing = "每个码元中间必有一次跳变";
  } else {
    const b = diff === 1 ? bits : lwDifferentialBits(bits);
    levels = b.map((bit) => (bit === 1 ? -1 : 1));
    codeText = b.join(" ");
    name = diff === 1 ? "绝对编码 2PSK" : "差分编码 2DPSK";
    timing = diff === 1 ? "载波整段反相就 0/π 全反" : "只看相邻码元有没有翻相";
  }

  const failed =
    (code === 0 && zeros >= 4) || (code === 3 && diff === 1);

  const series: CourseSeries[] = [];
  const wave: [number, number][] = [];
  const stepCount = code === 2 ? 2 : 1;
  for (let i = 0; i < levels.length; i += 1) {
    const x0 = i / stepCount;
    const x1 = (i + 1) / stepCount;
    wave.push([x0, levels[i]]);
    wave.push([x1, levels[i]]);
  }
  series.push({ name: name + " 波形", color: "#5ad1a5", points: wave, bold: true });

  const readouts: CourseReadout[] = [
    { label: "码元序列", value: bitText, hint: `${len} 位，最高位在最左` },
    { label: "编码结果", value: codeText, hint: name, warn: failed, answer: !failed },
    {
      label: "最长连零",
      value: `${zeros} 个`,
      hint: "AMI 超过 3 个就要出事",
      warn: code === 0 && zeros >= 4,
    },
    { label: "位定时", value: timing, hint: "收端从跳变里把时钟抽出来" },
    { label: "码元速率", value: `${baud} Bd`, hint: "一个码元占 1/" + baud + " 秒" },
  ];

  const steps: string[] = [
    `码元序列 ${bitText}（${len} 位）`,
    code === 1
      ? `每 4 个连零换成 000V 或 B00V，替换后最长连零 ${lwLongestZeroRun(levels.map((v) => (v === 0 ? 0 : 1)))} 个`
      : `按 ${name} 的规则逐位映射，最长连零 ${zeros} 个`,
    failed
      ? "连零或相位模糊吃掉了收端要的参考，这一档解不出来"
      : "跳变或相位差够用，收端能把时钟与相位锁回去",
  ];

  let conclusion: string;
  if (code === 0 && zeros >= 4) {
    conclusion = `AMI 碰上 ${zeros} 个连零，中间没有跳变可用，位定时会漂——这就是 HDB3 要替换 0000 的原因。`;
  } else if (code === 3 && diff === 1) {
    conclusion = `绝对编码的 2PSK 靠载波相位本身判决，收端载波一反过来 0 和 π 就分不清——改成差分编码只认相邻码元的相位差。`;
  } else if (code === 1) {
    conclusion = `HDB3 把每 4 个连零换成 000V 或 B00V，输出 ${codeText}，最长连零压到 ${lwLongestZeroRun(levels.map((v) => (v === 0 ? 0 : 1)))} 个，收端始终有跳变可用。`;
  } else if (code === 2) {
    conclusion = `双相码每个码元中间必跳一次，序列 ${bitText} 的编码结果是 ${codeText}，代价是带宽翻倍。`;
  } else {
    conclusion = `差分编码先把 ${bitText} 变成 b_n = ${codeText}，2DPSK 只传相邻码元的相位差，载波反相也不影响判决。`;
  }

  return {
    series,
    xLabel: "码元",
    yLabel: "电平",
    xRange: [0, levels.length / stepCount],
    yRange: [-1.6, 1.6],
    problem:
      code === 3
        ? "给定绝对码，写出 2DPSK 的差分码 b_n 并画出相位（电平）波形"
        : "给定 0/1 序列，按所选码型写出编码结果并画出波形",
    steps,
    readouts,
    conclusion,
    failed,
  };
}

const kpPlPtParam: CourseParam = {
  key: "kplpt",
  label: "发射功率",
  min: 0,
  max: 60,
  step: 1,
  unit: "dBm",
};

const kpPlAParam: CourseParam = {
  key: "kpla",
  label: "载波振幅",
  min: 1,
  max: 20,
  step: 1,
  unit: "V",
};

const kpPlGtParam: CourseParam = {
  key: "kplgt",
  label: "发射天线增益",
  min: 0,
  max: 40,
  step: 1,
  unit: "dBi",
};

const kpPlGrParam: CourseParam = {
  key: "kplgr",
  label: "接收天线增益",
  min: 0,
  max: 40,
  step: 1,
  unit: "dBi",
};

const kpPlFParam: CourseParam = {
  key: "kplf",
  label: "载波频率",
  min: 1,
  max: 15,
  step: 1,
  unit: "GHz",
};

const kpPlDParam: CourseParam = {
  key: "kpld",
  label: "传输距离",
  min: 10,
  max: 40000,
  step: 10,
  unit: "km",
};

const kpPlTParam: CourseParam = {
  key: "kplt",
  label: "接收端温度",
  min: 100,
  max: 1000,
  step: 10,
  unit: "K",
};

const kpPlBParam: CourseParam = {
  key: "kplb",
  label: "接收带宽",
  min: 1,
  max: 1000,
  step: 1,
  unit: "kHz",
};

const kpPlNfParam: CourseParam = {
  key: "kplnf",
  label: "接收机噪声系数",
  min: 0,
  max: 10,
  step: 1,
  unit: "dB",
};

/** 玻尔兹曼常数，单位 J/K。 */
const kBoltzmann = 1.380649e-23;

/**
 * 链路预算：发射功率经自由空间损耗掉进接收机，再跟热噪声比一次。
 *
 * 自由空间损耗用工程式 FSPL = 32.44 + 20lg f(MHz) + 20lg d(km)；
 * 噪声功率 Pn = 10lg(kTB) + NF，接收到的载噪比 = Pr − Pn，
 * 再留 10 dB 解调门限，余量为负就是这一档过不去。
 */
function computePowerLink(params: Record<string, number>): CourseView {
  const pt = Math.max(0, params.kplpt ?? 30);
  const amp = Math.max(1, params.kpla ?? 10);
  const gt = Math.max(0, params.kplgt ?? 10);
  const gr = Math.max(0, params.kplgr ?? 10);
  const freqGhz = Math.max(1, params.kplf ?? 2);
  const distKm = Math.max(1, params.kpld ?? 10);
  const temp = Math.max(100, params.kplt ?? 290);
  const bwKhz = Math.max(1, params.kplb ?? 100);
  const nf = Math.max(0, params.kplnf ?? 2);

  const freqMhz = freqGhz * 1000;
  const fspl = 32.44 + 20 * Math.log10(freqMhz) + 20 * Math.log10(distKm);
  const pr = pt + gt + gr - fspl;
  const bwHz = bwKhz * 1000;
  const noiseDbm = 10 * Math.log10(kBoltzmann * temp * bwHz * 1000);
  const pn = noiseDbm + nf;
  const snr = pr - pn;
  const required = 10;
  const margin = snr - required;

  const fsplMax = pt + gt + gr - pn - required;
  const distMaxKm = Math.pow(10, (fsplMax - 32.44 - 20 * Math.log10(freqMhz)) / 20);
  const carrier = (amp * amp) / 2;
  const failed = margin < 0;

  const series: CourseSeries[] = [
    {
      name: "发射功率 Pt",
      color: "#5ad1a5",
      points: [[0, pt]],
    },
    {
      name: "天线增益 Gt + Gr",
      color: "#7fb3d5",
      points: [[1, gt + gr]],
    },
    {
      name: "自由空间损耗 FSPL",
      color: "#e0a45c",
      points: [[2, -fspl]],
    },
    {
      name: "落在接收机的 Pr",
      color: "#f2789f",
      points: [[3, pr]],
      bold: true,
    },
  ];

  const readouts: CourseReadout[] = [
    {
      label: "接收功率 Pr",
      value: `${fixed(pr, 2)} dBm`,
      hint: "Pt + Gt + Gr − FSPL",
      answer: true,
    },
    {
      label: "噪声功率 Pn",
      value: `${fixed(pn, 2)} dBm`,
      hint: `10lg(kTB) = ${fixed(noiseDbm, 2)} dBm，再加 NF`,
    },
    {
      label: "载噪比 C/N",
      value: `${fixed(snr, 2)} dB`,
      hint: "Pr − Pn",
      warn: snr < required,
    },
    {
      label: "解调余量",
      value: `${fixed(margin, 2)} dB`,
      hint: `门限 ${required} dB，负值就是过不去`,
      warn: failed,
    },
    {
      label: `载波功率 A²/2（A = ${fixed(amp, 0)} V）`,
      value: `${fixed(carrier, 2)} W`,
      hint: "1 Ω 负载上的正弦波功率",
    },
    {
      label: "最远能传多远（余量刚好为 0）",
      value: `${fixed(distMaxKm, 1)} km`,
      hint: `FSPL 最多 ${fixed(fsplMax, 1)} dB，反解 20lg d`,
      answer: true,
      warn: distMaxKm < distKm,
    },
  ];

  const steps: string[] = [
    `自由空间损耗 = 32.44 + 20lg(${fixed(freqMhz, 0)} MHz) + 20lg(${fixed(distKm, 0)} km) = ${fixed(fspl, 2)} dB`,
    `接收功率 = ${fixed(pt, 1)} + ${fixed(gt, 1)} + ${fixed(gr, 1)} − ${fixed(fspl, 2)} = ${fixed(pr, 2)} dBm`,
    `噪声 = 10lg(k·${fixed(temp, 0)}K·${fixed(bwHz / 1000, 0)}kHz) = ${fixed(noiseDbm, 2)} dBm，加 NF ${fixed(nf, 1)} dB，载噪比 ${fixed(snr, 2)} dB`,
  ];

  const conclusion = failed
    ? `收到 ${fixed(pr, 2)} dBm，噪声 ${fixed(pn, 2)} dBm，载噪比只剩 ${fixed(snr, 2)} dB，离 10 dB 门限差 ${fixed(-margin, 2)} dB——这一档解不出来。`
    : `收到 ${fixed(pr, 2)} dBm，噪声 ${fixed(pn, 2)} dBm，载噪比 ${fixed(snr, 2)} dB，比 10 dB 门限多出 ${fixed(margin, 2)} dB 余量。`;

  return {
    series,
    xLabel: "预算项",
    yLabel: "dB",
    bars: true,
    xTicks: [0, 1, 2, 3],
    yRange: [Math.min(pr, -fspl) - 10, Math.max(pt, gt + gr) + 10],
    problem:
      "给定发射功率、天线增益、频率与距离，算接收功率、噪声功率与解调余量",
    steps,
    readouts,
    conclusion,
    failed,
  };
}

const kpRpMuParam: CourseParam = {
  key: "kprpmu",
  label: "输入均值 μ",
  min: -2,
  max: 2,
  step: 0.1,
  unit: "V",
};

const kpRpSigmaParam: CourseParam = {
  key: "kprpsg",
  label: "输入标准差 σ",
  min: 0.1,
  max: 3,
  step: 0.1,
  unit: "V",
};

const kpRpAParam: CourseParam = {
  key: "kprpa",
  label: "线性变换系数 a",
  min: 0,
  max: 4,
  step: 0.5,
  unit: "",
};

const kpRpBParam: CourseParam = {
  key: "kprpb",
  label: "直流偏置 b",
  min: -5,
  max: 5,
  step: 0.5,
  unit: "V",
};

const kpRpModeParam: CourseParam = {
  key: "kprpm",
  label: "系统类型",
  min: 0,
  max: 2,
  step: 1,
  options: ["RC 低通", "理想低通", "理想带通"],
  unit: "",
};

const kpRpRcParam: CourseParam = {
  key: "kprprc",
  label: "时间常数 RC",
  min: 0.1,
  max: 10,
  step: 0.1,
  unit: "μs",
};

const kpRpBandParam: CourseParam = {
  key: "kprpbw",
  label: "系统带宽 B",
  min: 1,
  max: 100,
  step: 1,
  unit: "kHz",
};

const kpRpN0Param: CourseParam = {
  key: "kprpn0",
  label: "白噪声谱密度 N₀",
  min: 0.1,
  max: 20,
  step: 0.1,
  unit: "nW/Hz",
};

const kpRpSParam: CourseParam = {
  key: "kprps",
  label: "信号功率 S",
  min: 0.01,
  max: 10,
  step: 0.01,
  unit: "mW",
};

/** 随机过程过系统：一阶矩、二阶矩、功率谱与输出信噪比。 */
function computeRandomProcess(params: Record<string, number>): CourseView {
  const mu = params.kprpmu ?? 0;
  const sigma = Math.max(0.1, params.kprpsg ?? 1);
  const scale = Math.max(0, params.kprpa ?? 2);
  const offset = params.kprpb ?? 0;
  const mode = Math.round(params.kprpm ?? 0);
  const rc = Math.max(0.1, params.kprprc ?? 1);
  const band = Math.max(1, params.kprpbw ?? 10);
  const n0 = Math.max(0.1, params.kprpn0 ?? 1);
  const signal = Math.max(0.01, params.kprps ?? 1);

  const outMean = scale * mu + offset;
  const outStd = Math.abs(scale) * sigma;

  const rcPowerMw = n0 / (4 * rc);
  const bandPowerMw = n0 * band * 1e-3;
  const outPower = mode === 0 ? rcPowerMw : bandPowerMw;
  const snr = outPower > 0 ? 10 * Math.log10(signal / outPower) : 99;
  const failed = scale === 0 || snr < 0;

  const spanKhz = mode === 0 ? Math.max(3 / (2 * Math.PI * rc), 1) : band * 1.6;
  const points: [number, number][] = [];
  const inputPoints: [number, number][] = [];
  for (let i = 0; i <= 80; i += 1) {
    const f = (spanKhz * i) / 80;
    let density: number;
    if (mode === 0) {
      density = n0 / (1 + (2 * Math.PI * f * rc) ** 2);
    } else if (mode === 1) {
      density = f <= band ? n0 : 0;
    } else {
      const low = band;
      const high = band * 1.6;
      density = f >= low && f <= high ? n0 : 0;
    }
    points.push([f, density]);
    inputPoints.push([f, n0]);
  }

  const series: CourseSeries[] = [
    {
      name: "输入白噪声 N₀",
      color: "#7fb3d5",
      dashed: true,
      quiet: true,
      points: inputPoints,
    },
    {
      name: "输出功率谱 S_Y(f)",
      color: "#5ad1a5",
      points,
      bold: true,
    },
  ];

  const readouts: CourseReadout[] = [
    {
      label: "输出均值 μ_Y",
      value: `${fixed(outMean, 2)} V`,
      hint: `aμ + b = ${fixed(scale, 1)} × ${fixed(mu, 1)} + ${fixed(offset, 1)}`,
      answer: true,
    },
    {
      label: "输出标准差 σ_Y",
      value: `${fixed(outStd, 2)} V`,
      hint: `|a|σ = ${fixed(Math.abs(scale), 1)} × ${fixed(sigma, 1)}`,
      warn: outStd === 0,
    },
    {
      label: "输出功率 P_Y",
      value: `${fixed(outPower, 3)} mW`,
      hint: mode === 0 ? "N₀/(4RC)" : "N₀B",
      answer: true,
    },
    {
      label: "R_Y(0)",
      value: `${fixed(outPower, 3)} mW`,
      hint: "自相关在 τ = 0 处的值就是功率",
    },
    {
      label: "输出信噪比",
      value: `${fixed(snr, 2)} dB`,
      hint: "10lg(S / P_Y)，负值就是噪声盖过信号",
      warn: failed,
    },
  ];

  const steps: string[] = [
    `输出均值 = aμ + b = ${fixed(scale, 1)} × ${fixed(mu, 1)} + ${fixed(offset, 1)} = ${fixed(outMean, 2)} V`,
    `输出标准差 = |a|σ = ${fixed(Math.abs(scale), 1)} × ${fixed(sigma, 1)} = ${fixed(outStd, 2)} V`,
    mode === 0
      ? `输出功率 = N₀/(4RC) = ${fixed(n0, 1)} / (4 × ${fixed(rc, 1)} μs) = ${fixed(outPower, 3)} mW`
      : `输出功率 = N₀B = ${fixed(n0, 1)} × ${fixed(band, 0)} kHz = ${fixed(outPower, 3)} mW`,
  ];

  const conclusion =
    scale === 0
      ? `a 取 0，输出被压成一根线，方差与功率都是 0——题目问的「随机过程」已经不成立。`
      : failed
        ? `输出功率 ${fixed(outPower, 3)} mW 比信号 ${fixed(signal, 2)} mW 还大，信噪比 ${fixed(snr, 2)} dB 落到了 0 以下，噪声盖过信号。`
        : `输出均值 ${fixed(outMean, 2)} V、标准差 ${fixed(outStd, 2)} V，功率 ${fixed(outPower, 3)} mW，信噪比 ${fixed(snr, 2)} dB，这一档过得去。`;

  return {
    series,
    xLabel: "频率 f (kHz)",
    yLabel: "谱密度 (nW/Hz)",
    yRange: [0, n0 * 1.25],
    problem:
      "输入均值 μ、标准差 σ，过线性变换 Y = aX + b 或线性系统 H(f)，求输出均值、标准差、功率、自相关与信噪比",
    steps,
    readouts,
    conclusion,
    failed,
  };
}

const kpAmTypeParam: CourseParam = {
  key: "kpamt",
  label: "调制方式",
  min: 0,
  max: 3,
  step: 1,
  unit: "",
  options: ["AM（单音）", "DSB", "SSB", "FM"],
};
const kpAmCarrierParam: CourseParam = {
  key: "kpamc",
  label: "载波幅度 A₀",
  min: 1,
  max: 20,
  step: 0.5,
  unit: "V",
};
const kpAmIndexParam: CourseParam = {
  key: "kpamm",
  label: "调制指数 m",
  min: 0,
  max: 2,
  step: 0.05,
  unit: "",
};
const kpAmAudioParam: CourseParam = {
  key: "kpama",
  label: "音频幅度 A_m",
  min: 0.5,
  max: 10,
  step: 0.5,
  unit: "V",
};
const kpAmLoadParam: CourseParam = {
  key: "kpaml",
  label: "负载 R",
  min: 10,
  max: 200,
  step: 10,
  unit: "Ω",
};
const kpAmFreqParam: CourseParam = {
  key: "kpamf",
  label: "调制频率 f_m",
  min: 0.5,
  max: 20,
  step: 0.5,
  unit: "kHz",
};
const kpAmDevParam: CourseParam = {
  key: "kpamd",
  label: "频偏 Δf",
  min: 0.5,
  max: 75,
  step: 0.5,
  unit: "kHz",
};
const kpAmNoiseParam: CourseParam = {
  key: "kpamn",
  label: "噪声谱密度 P_n",
  min: 0.001,
  max: 1,
  step: 0.001,
  unit: "nW/Hz",
};
const kpAmChanParam: CourseParam = {
  key: "kpamch",
  label: "信道带宽",
  min: 1,
  max: 200,
  step: 1,
  unit: "kHz",
};

function kpBessel(order: number, x: number): number {
  let sum = 0;
  for (let k = 0; k < 20; k += 1) {
    let factorial = 1;
    for (let j = 1; j <= order + k; j += 1) factorial *= j;
    sum += ((k % 2 === 0 ? 1 : -1) / factorial) * Math.pow(x / 2, 2 * k + order);
  }
  return sum;
}

function computeAnalogMod(params: Record<string, number>): CourseView {
  const kind = Math.round(params.kpamt ?? 0);
  const carrier = params.kpamc ?? 10;
  const index = params.kpamm ?? 0.5;
  const audio = params.kpama ?? 5;
  const load = params.kpaml ?? 50;
  const fm = params.kpamf ?? 1;
  const dev = params.kpamd ?? 5;
  const pn = params.kpamn ?? 0.01;
  const chan = params.kpamch ?? 20;

  const modeName = ["AM（单音）", "DSB（双边带）", "SSB（单边带）", "FM（调频）"][kind];

  // 已调总功率（W）：AM 含载波与两个边带，DSB/SSB 只数边带，FM 是等幅波
  const carrierPower = (carrier * carrier) / (2 * load);
  let power = 0;
  let band = 0;
  let gain = 0;
  let beta = 0;
  if (kind === 0) {
    power = carrierPower * (1 + (index * index) / 2);
    band = 2 * fm;
    gain = (2 * index * index) / (2 + index * index);
  } else if (kind === 1) {
    power = (audio * audio) / (4 * load);
    band = 2 * fm;
    gain = 2;
  } else if (kind === 2) {
    power = (audio * audio) / (8 * load);
    band = fm;
    gain = 1;
  } else {
    beta = dev / fm;
    power = carrierPower;
    band = 2 * (beta + 1) * fm;
    gain = 3 * beta * beta * (beta + 1);
  }

  // 带宽内的噪声功率（W）：P_n 以 nW/Hz 给，B 以 kHz 给
  const noisePower = pn * band * 1e-6;
  const snrOut = power / noisePower;
  const snrDb = 10 * Math.log10(Math.max(snrOut, 1e-12));
  const overMod = kind === 0 && index > 1;
  const overBand = band - chan > 1e-9;
  const failed = overMod || overBand || snrDb < 0;

  // 频谱示意：横轴 kHz、纵轴相对幅度
  const components: [number, number, string][] = [];
  if (kind === 0) {
    components.push([0, carrier, "载波"]);
    components.push([-fm, (carrier * index) / 2, "下边带"]);
    components.push([fm, (carrier * index) / 2, "上边带"]);
  } else if (kind === 1) {
    components.push([-fm, audio / 2, "下边带"]);
    components.push([fm, audio / 2, "上边带"]);
  } else if (kind === 2) {
    components.push([fm, audio / 2, "上边带"]);
  } else {
    const j0 = Math.abs(kpBessel(0, beta));
    const j1 = Math.abs(kpBessel(1, beta));
    const j2 = Math.abs(kpBessel(2, beta));
    components.push([0, carrier * j0, "载波 J₀"]);
    components.push([-fm, carrier * j1, "J₁"]);
    components.push([fm, carrier * j1, "J₁"]);
    components.push([-2 * fm, carrier * j2, "J₂"]);
    components.push([2 * fm, carrier * j2, "J₂"]);
  }

  const series: CourseSeries[] = [
    {
      name: "频谱分量",
      color: overMod || overBand ? "#e0a45c" : "#5ad1a5",
      points: components.map(([x, y]) => [x, y] as [number, number]),
    },
  ];

  const peak = Math.max(carrier, audio, ...components.map(([, y]) => y), 1);

  const tips: string[] = [];
  if (kind === 0) {
    tips.push(`P = A₀²/(2R)·(1 + m²/2) = ${fixed(carrierPower, 3)} × (1 + ${fixed((index * index) / 2, 3)}) = ${fixed(power, 3)} W`);
    tips.push(`B = 2f_m = ${fixed(band, 1)} kHz，G = 2m²/(2 + m²) = ${fixed(gain, 3)}`);
  } else if (kind === 1) {
    tips.push(`P = A_m²/(4R) = ${fixed(power, 3)} W，两个边带各分一半`);
    tips.push(`B = 2f_m = ${fixed(band, 1)} kHz，G = 2（DSB 的同步解调）`);
  } else if (kind === 2) {
    tips.push(`P = A_m²/(8R) = ${fixed(power, 3)} W，只发一个边带`);
    tips.push(`B = f_m = ${fixed(band, 1)} kHz，G = 1`);
  } else {
    tips.push(`β = Δf/f_m = ${fixed(dev, 1)}/${fixed(fm, 1)} = ${fixed(beta, 2)}`);
    tips.push(`B = 2(β + 1)f_m = ${fixed(band, 1)} kHz，G = 3β²(β + 1) = ${fixed(gain, 1)}`);
  }
  tips.push(`N = P_n·B = ${fixed(pn, 3)} nW/Hz × ${fixed(band, 1)} kHz = ${fixed(noisePower * 1e6, 3)} µW`);

  return {
    series,
    bars: true,
    xTicks: components.map(([x]) => x),
    xLabel: "频率（kHz）",
    yLabel: "幅度（V）",
    xRange: [-3 * Math.max(fm, 1), 3 * Math.max(fm, 1)],
    yRange: [0, peak * 1.25],
    problem: `按 ${modeName} 调制：A₀ = ${fixed(carrier, 1)} V、A_m = ${fixed(audio, 1)} V、R = ${fixed(load, 0)} Ω、f_m = ${fixed(fm, 1)} kHz、Δf = ${fixed(dev, 1)} kHz，求已调功率、占用带宽、制度增益与输出信噪比。`,
    steps: tips,
    readouts: [
      {
        label: "已调总功率 P",
        value: `${fixed(power, 3)} W`,
        hint: "AM 含载波加两个边带；DSB/SSB 只有边带；FM 是等幅波",
        answer: true,
        warn: overMod,
      },
      { label: "占用带宽 B", value: `${fixed(band, 1)} kHz`, warn: overBand },
      { label: "制度增益 G", value: fixed(gain, 2), hint: "输出信噪比比输入信噪比好多少倍" },
      { label: "输出信噪比", value: `${fixed(snrDb, 2)} dB`, warn: snrDb < 0 },
      { label: "带内噪声功率 N", value: `${fixed(noisePower * 1e6, 3)} µW` },
    ],
    conclusion: overMod
      ? `m = ${fixed(index, 2)} 超过 1：包络在过零点翻转，包络检波会把 ${fixed(fm, 1)} kHz 的音频听成两倍频，这叫过调制。`
      : overBand
        ? `${modeName} 要占 ${fixed(band, 1)} kHz，比 ${fixed(chan, 0)} kHz 的信道还宽 ${fixed(band - chan, 1)} kHz，得换更宽的信道或降 f_m。`
        : snrDb < 0
          ? `输出信噪比掉到 ${fixed(snrDb, 2)} dB：${fixed(noisePower * 1e6, 3)} µW 的带内噪声已经盖过 ${fixed(power, 3)} W 的信号。`
          : `${modeName}：功率 ${fixed(power, 3)} W、带宽 ${fixed(band, 1)} kHz、制度增益 ${fixed(gain, 2)}，输出信噪比 ${fixed(snrDb, 2)} dB，信道 ${fixed(chan, 0)} kHz 放得下。`,
    failed,
  };
}

const kpBarkerLenParam: CourseParam = { key: "kpblen", label: "巴克码长度 N", min: 5, max: 13, step: 1, unit: "位" };
const kpBarkerErrParam: CourseParam = { key: "kpbert", label: "允许错位数 e", min: 0, max: 3, step: 1, unit: "位" };
const kpBarkerPeParam: CourseParam = { key: "kpbpe", label: "误码率 P_e", min: 0.001, max: 0.1, step: 0.001, unit: "" };
const kpBarkerThrParam: CourseParam = { key: "kpbthr", label: "判决门限", min: 1, max: 13, step: 1, unit: "" };
const kpBarkerWinParam: CourseParam = { key: "kpbwin", label: "同步窗口数", min: 1, max: 64, step: 1, unit: "个" };

const BARKER_CODES: Record<number, number[]> = {
  5: [1, 1, 1, -1, 1],
  7: [1, 1, 1, -1, -1, 1, -1],
  11: [1, 1, 1, -1, -1, -1, 1, -1, -1, 1, -1],
  13: [1, 1, 1, 1, 1, -1, -1, 1, 1, -1, 1, -1, 1],
};

/** 把滑块上的任意长度吸到最近的巴克码长度。 */
function barkerLenOf(value: number): number {
  const lengths = [5, 7, 11, 13];
  let best = lengths[0];
  for (const n of lengths) if (Math.abs(n - value) < Math.abs(best - value)) best = n;
  return best;
}

function barkerSidelobe(seq: number[]): number {
  let worst = 0;
  for (let k = 1; k < seq.length; k += 1) {
    let sum = 0;
    for (let i = 0; i + k < seq.length; i += 1) sum += seq[i] * seq[i + k];
    worst = Math.max(worst, Math.abs(sum));
  }
  return worst;
}

function barkerBinom(n: number, k: number): number {
  let out = 1;
  for (let i = 0; i < k; i += 1) out = (out * (n - i)) / (i + 1);
  return out;
}

/** 同步概率：允许错 e 位以内都算同步。 */
function barkerSyncProb(n: number, e: number, pe: number): number {
  let sum = 0;
  for (let i = 0; i <= Math.min(e, n); i += 1) {
    sum += barkerBinom(n, i) * Math.pow(pe, i) * Math.pow(1 - pe, n - i);
  }
  return sum;
}

function barkerClamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

function computeBarkerSync(params: Record<string, number>): CourseView {
  const len = barkerLenOf(params.kpblen ?? 13);
  const seq = BARKER_CODES[len];
  const allowErr = barkerClamp(Math.round(params.kpbert ?? 1), 0, 3);
  const pe = barkerClamp(params.kpbpe ?? 0.01, 0.001, 0.1);
  const threshold = barkerClamp(Math.round(params.kpbthr ?? 6), 1, 13);
  const windows = barkerClamp(Math.round(params.kpbwin ?? 4), 1, 64);

  const peak = len;
  const side = barkerSidelobe(seq);
  const ratio = side === 0 ? Infinity : peak / side;
  const pSync = barkerSyncProb(len, allowErr, pe);
  const pSync0 = barkerSyncProb(len, 0, pe);
  const pFalse = Math.pow(0.5, len) * windows;

  const missSync = peak < threshold;
  const falseSync = pFalse > 0.01;
  const failed = missSync || falseSync;

  const series: CourseSeries[] = [];
  const acf: [number, number][] = [];
  for (let k = -(len - 1); k <= len - 1; k += 1) {
    let sum = 0;
    for (let i = 0; i < len; i += 1) {
      const j = i + k;
      if (j >= 0 && j < len) sum += seq[i] * seq[j];
    }
    acf.push([k, sum]);
  }
  series.push({ name: `长度 ${len} 巴克码的自相关 R(k)`, color: "#5ad1a5", points: acf, marker: true });
  series.push({
    name: `判决门限 ${threshold}`,
    color: "#e0a45c",
    dashed: true,
    quiet: true,
    points: [[-(len - 1), threshold], [len - 1, threshold]],
  });

  const readouts: CourseReadout[] = [
    { label: "主瓣 R(0)", value: `${peak}`, hint: "自相关在主位移处的高度，就是码长", answer: true },
    { label: "最大旁瓣", value: `${side}`, hint: "巴克码的卖点：旁瓣绝对值不超过 1" },
    { label: "峰旁比", value: ratio === Infinity ? "∞" : `${fixed(ratio, 2)} : 1`, hint: "主瓣比旁瓣高多少倍" },
    { label: "同步概率 P_s", value: `e=0：${fixed(pSync0 * 100, 2)}% ／ e=${allowErr}：${fixed(pSync * 100, 2)}%`, hint: "允许错 e 位以内都判同步" },
    { label: "假同步概率 P_f", value: fixed(pFalse, 6), hint: `(1/2)^${len} × ${windows} 个窗口`, warn: falseSync },
  ];

  const steps = [
    `自相关：R(0) = N = ${peak}，其余位移 |R(k)| ≤ ${side}`,
    `同步概率：P_s = Σ(i=0..${allowErr}) C(${len},i)·${fixed(pe, 3)}^i·(1-${fixed(pe, 3)})^(${len}-i) = ${fixed(pSync * 100, 2)}%`,
    `假同步：P_f = (1/2)^${len} × ${windows} = ${fixed(pFalse, 6)}`,
  ];

  const conclusion = missSync
    ? `主瓣只有 ${peak}，压不过门限 ${threshold}：收端根本找不到这个码，这叫漏同步。`
    : falseSync
      ? `假同步概率 ${fixed(pFalse, 6)} 偏高——${len} 位码只给出 (1/2)^${len} 的排除力，${windows} 个窗口里迟早撞上一个长得像的。`
      : `长度 ${len} 的巴克码，主瓣 ${peak}、旁瓣 ${side}，门限 ${threshold} 卡在主瓣和旁瓣之间：错 ${allowErr} 位以内仍能同步，假同步概率只有 ${fixed(pFalse, 6)}。`;

  return {
    series,
    markerX: 0,
    markerLabel: `峰值在 k = 0（主瓣 ${peak}）`,
    xLabel: "位移 k",
    yLabel: "自相关 R(k)",
    xRange: [-(len - 1), len - 1],
    yRange: [-2, len + 2],
    problem: `已知长度 N = ${len} 的巴克码、误码率 ${fixed(pe, 3)}、允许错 ${allowErr} 位、判决门限 ${threshold}、同步窗口 ${windows} 个：求自相关峰与旁瓣、同步概率、假同步概率。`,
    steps,
    readouts,
    conclusion,
    failed,
  };
}

const kpConvNParam: CourseParam = {
  key: "kpcn",
  label: "约束长度 N",
  min: 0,
  max: 4,
  step: 1,
  unit: "档",
  options: ["3", "4", "5", "7", "9"],
};
const kpConvBitsParam: CourseParam = {
  key: "kpcb",
  label: "输入比特串",
  min: 0,
  max: 4095,
  step: 1,
  unit: "",
};
const kpConvLenParam: CourseParam = {
  key: "kpcbl",
  label: "输入长度",
  min: 4,
  max: 12,
  step: 1,
  unit: "位",
};
const kpConvReqParam: CourseParam = {
  key: "kpcr",
  label: "要求的编码增益",
  min: 0,
  max: 10,
  step: 0.5,
  unit: "dB",
};

type ConvCode = { n: number; k: number; bigN: number; g1: number; g2: number; dfree: number };

const CONV_CODES: ConvCode[] = [
  { n: 2, k: 1, bigN: 3, g1: 0b111, g2: 0b101, dfree: 5 },
  { n: 2, k: 1, bigN: 4, g1: 0b1111, g2: 0b1011, dfree: 6 },
  { n: 2, k: 1, bigN: 5, g1: 0b100011, g2: 0b10111, dfree: 7 },
  { n: 2, k: 1, bigN: 7, g1: 0b1111001, g2: 0b1011011, dfree: 10 },
  { n: 2, k: 1, bigN: 9, g1: 0b111101011, g2: 0b100011001, dfree: 12 },
];

function convParity(value: number): number {
  let bits = 0;
  let rest = value;
  while (rest > 0) {
    bits += rest & 1;
    rest >>= 1;
  }
  return bits & 1;
}

function convEncode(bits: number[], code: ConvCode): string[] {
  const mask = (1 << code.bigN) - 1;
  const out: string[] = [];
  let reg = 0;
  for (const bit of bits) {
    reg = ((reg << 1) | bit) & mask;
    out.push(`${convParity(reg & code.g1)}${convParity(reg & code.g2)}`);
  }
  return out;
}

function computeConvCode(params: Record<string, number>): CourseView {
  const index = Math.max(0, Math.min(CONV_CODES.length - 1, Math.round(params.kpcn ?? 0)));
  const code = CONV_CODES[index];
  const len = Math.max(4, Math.min(12, Math.round(params.kpcbl ?? 6)));
  const value = Math.max(0, Math.min(4095, Math.round(params.kpcb ?? 45)));
  const required = Math.max(0, Math.min(10, Number(params.kpcr ?? 5)));

  const bits: number[] = [];
  for (let i = len - 1; i >= 0; i -= 1) {
    bits.push((value >> i) & 1);
  }
  const encoded = convEncode(bits, code);
  const states = 1 << (code.bigN - 1);
  const rate = code.k / code.n;
  const gain = 10 * Math.log10(rate * code.dfree);
  const failed = gain + 1e-9 < required;

  const points: [number, number][] = CONV_CODES.map((item, at) => [
    at,
    10 * Math.log10((item.k / item.n) * item.dfree),
  ]);

  return {
    problem: `(${code.n},${code.k},${code.bigN}) 卷积码，生成多项式 g1 = ${code.g1.toString(2)}、g2 = ${code.g2.toString(2)}，输入 ${bits.join("")}，要求编码增益 ≥ ${fixed(required, 1)} dB`,
    series: [
      {
        name: "编码增益",
        color: "#5ad1a5",
        points,
      },
      {
        name: "要求",
        color: "#e0a45c",
        dashed: true,
        quiet: true,
        points: [
          [0, required],
          [CONV_CODES.length - 1, required],
        ],
      },
    ],
    bars: false,
    markerX: index,
    markerLabel: `N = ${code.bigN}`,
    xTicks: [0, 1, 2, 3, 4],
    xLabel: "约束长度档位（3 / 4 / 5 / 7 / 9）",
    yLabel: "编码增益 (dB)",
    yRange: [0, 12],
    steps: [
      `状态数 = 2^(N−1) = 2^${code.bigN - 1} = ${states}`,
      `编码效率 R = k/n = ${code.k}/${code.n} = ${fixed(rate, 3)}`,
      `自由距离 d_free = ${code.dfree}，编码增益 = 10lg(R·d_free) = 10lg(${fixed(rate * code.dfree, 2)}) = ${fixed(gain, 2)} dB`,
    ],
    readouts: [
      { label: "状态数", value: `${states} 个`, answer: true },
      { label: "编码效率 R", value: `${code.k}/${code.n}` },
      { label: "自由距离 d_free", value: `${code.dfree}` },
      { label: "编码增益", value: `${fixed(gain, 2)} dB`, answer: true, warn: failed },
      { label: "输出序列", value: encoded.join(" ") },
      {
        label: "生成矩阵（每行一条多项式）",
        value: `${code.g1.toString(2).padStart(code.bigN, "0")}；${code.g2.toString(2).padStart(code.bigN, "0")}`,
        answer: true,
        hint: `k = ${code.k} 行、N = ${code.bigN} 列的二进制系数，行 1 是 g¹(D)`,
      },
    ],
    conclusion: failed
      ? `N = ${code.bigN} 的码只赚 ${fixed(gain, 2)} dB，比要求的 ${fixed(required, 1)} dB 还差 ${fixed(required - gain, 2)} dB：再加寄存器也补不上这一截。`
      : `N = ${code.bigN} 的码赚 ${fixed(gain, 2)} dB，比要求的 ${fixed(required, 1)} dB 多出 ${fixed(gain - required, 2)} dB：状态数 ${states} 个换来这一截增益。`,
    failed,
  };
}

const kpBbShapeParam: CourseParam = {
  key: "kpbbh",
  label: "传输函数 H(ω)",
  min: 0,
  max: 2,
  step: 1,
  unit: "",
  options: ["理想低通", "三角形", "升余弦"],
};
const kpBbBandParam: CourseParam = {
  key: "kpbbb",
  label: "截止频率 B",
  min: 1,
  max: 20,
  step: 0.5,
  unit: "kHz",
};
const kpBbAlphaParam: CourseParam = {
  key: "kpbba",
  label: "滚降系数 α",
  min: 0,
  max: 1,
  step: 0.05,
  unit: "",
};
const kpBbSymParam: CourseParam = {
  key: "kpbbt",
  label: "码元间隔 T",
  min: 10,
  max: 200,
  step: 5,
  unit: "μs",
};

function computeBasebandResponse(params: Record<string, number>): CourseView {
  const shape = Math.max(0, Math.min(2, Math.round(params.kpbbh ?? 0)));
  const bandKhz = Math.max(1, Math.min(20, Number(params.kpbbb ?? 10)));
  const alpha = Math.max(0, Math.min(1, Number(params.kpbba ?? 0.5)));
  const periodUs = Math.max(10, Math.min(200, Number(params.kpbbt ?? 50)));

  const bandHz = bandKhz * 1000;
  let zeroUs = 0;
  let maxBaud = 0;
  let formula = "";
  if (shape === 0) {
    zeroUs = 1e6 / (2 * bandHz);
    maxBaud = 2 * bandHz;
    formula = "h(t) = 2B·Sa(2πBt)";
  } else if (shape === 1) {
    zeroUs = 1e6 / bandHz;
    maxBaud = bandHz;
    formula = "h(t) = B·Sa²(πBt)";
  } else {
    zeroUs = (1e6 / bandHz) * (1 + alpha);
    maxBaud = (2 * bandHz) / (1 + alpha);
    formula = `h(t) = Sa(πt/T)·cos(παt/T)/(1−(2αt/T)²)，α = ${fixed(alpha, 2)}`;
  }

  const baud = 1e6 / periodUs;
  const margin = maxBaud - baud;
  const failed = baud > maxBaud + 1e-9;

  const label = shape === 0 ? "理想低通" : shape === 1 ? "三角形" : "升余弦";
  const spanUs = zeroUs * 3;
  const points: [number, number][] = [];
  for (let i = 0; i <= 120; i += 1) {
    const t = -spanUs + (2 * spanUs * i) / 120;
    let value = 0;
    if (shape === 0) {
      const x = 2 * Math.PI * bandHz * (t / 1e6);
      value = x === 0 ? 1 : Math.sin(x) / x;
    } else if (shape === 1) {
      const x = Math.PI * bandHz * (t / 1e6);
      const sa = x === 0 ? 1 : Math.sin(x) / x;
      value = sa * sa;
    } else {
      const ratio = t / zeroUs;
      const x = Math.PI * ratio;
      const sa = x === 0 ? 1 : Math.sin(x) / x;
      const denom = 1 - 4 * alpha * alpha * ratio * ratio;
      const wave = Math.abs(denom) < 1e-6 ? Math.PI / 4 : Math.cos(Math.PI * alpha * ratio) / denom;
      value = sa * wave;
    }
    points.push([Number((t / 1).toFixed(2)), Number(value.toFixed(4))]);
  }
  const zeroPoints: [number, number][] = [];
  for (let k = -3; k <= 3; k += 1) {
    if (k === 0) continue;
    zeroPoints.push([Number((k * zeroUs).toFixed(2)), 0]);
  }

  return {
    problem: `${label} H(ω)，B = ${fixed(bandKhz, 1)} kHz${shape === 2 ? `，滚降 α = ${fixed(alpha, 2)}` : ""}；给码元间隔 T = ${fixed(periodUs, 0)} μs，问最大无 ISI 码元速率与第一过零点`,
    series: [
      { name: "h(t)", color: "#5ad1a5", points },
      { name: "过零点", color: "#e0a45c", quiet: true, marker: true, points: zeroPoints },
    ],
    markerX: Math.round(zeroUs * 100) / 100,
    markerLabel: `第一过零点 ${fixed(zeroUs, 1)} μs`,
    xLabel: "t (μs)",
    yLabel: "h(t)",
    yRange: [-0.6, 1.25],
    steps: [
      `${formula}，第一过零点 t₀ = ${fixed(zeroUs, 1)} μs`,
      `无 ISI 的最大码元速率 R_B = ${fixed(maxBaud / 1000, 2)} kBd（过零点间距 2T 刚好卡住）`,
      `当前 T = ${fixed(periodUs, 0)} μs ⇒ R = 1/T = ${fixed(baud / 1000, 2)} kBd，余量 ${fixed(margin / 1000, 2)} kBd`,
    ],
    readouts: [
      { label: "第一过零点 t₀", value: `${fixed(zeroUs, 1)} μs`, answer: true },
      { label: "最大无 ISI 速率", value: `${fixed(maxBaud / 1000, 2)} kBd`, answer: true },
      { label: "当前码元速率", value: `${fixed(baud / 1000, 2)} kBd`, warn: failed },
      { label: "速率余量", value: `${fixed(margin / 1000, 2)} kBd` },
      { label: "判决", value: failed ? "过零点对不上，有 ISI" : "过零点恰好卡住，无 ISI" },
    ],
    conclusion: failed
      ? `T = ${fixed(periodUs, 0)} μs 折成 ${fixed(baud / 1000, 2)} kBd，超过这套 ${label} 撑得住的 ${fixed(maxBaud / 1000, 2)} kBd：过零点间距对不上，相邻码元互相压进采样点，这就是码间串扰。`
      : `T = ${fixed(periodUs, 0)} μs 折成 ${fixed(baud / 1000, 2)} kBd，没超过 ${fixed(maxBaud / 1000, 2)} kBd：采样点正好落在其它码元的过零点上，无码间串扰。`,
    failed,
  };
}

const kpSpecWaveParam: CourseParam = {
  key: "kpsw",
  label: "波形",
  min: 0,
  max: 2,
  step: 1,
  unit: "",
  options: ["正弦", "矩形脉冲串", "三角脉冲串"],
};

const kpSpecAmpParam: CourseParam = {
  key: "kpsa",
  label: "幅度 A",
  min: 1,
  max: 10,
  step: 0.5,
  unit: "V",
};

const kpSpecFreqParam: CourseParam = {
  key: "kpsf",
  label: "正弦频率 f0",
  min: 0.5,
  max: 5,
  step: 0.1,
  unit: "kHz",
};

const kpSpecTauParam: CourseParam = {
  key: "kpst",
  label: "脉宽 τ",
  min: 0.1,
  max: 2,
  step: 0.1,
  unit: "ms",
};

const kpSpecPeriodParam: CourseParam = {
  key: "kpsp",
  label: "周期 T",
  min: 0.5,
  max: 5,
  step: 0.1,
  unit: "ms",
};

/** 确知信号频谱：正弦只有两根线，脉冲串是 Sa 包络下面的一排谱线。 */
function computeSignalSpectrum(params: Record<string, number>): CourseView {
  const wave = Math.round(params.kpsw ?? 0);
  const amp = params.kpsa ?? 5;
  const freq = params.kpsf ?? 2;
  const tau = params.kpst ?? 0.5;
  const period = params.kpsp ?? 1;
  const spacing = 1 / period;
  const duty = tau / period;
  const series: CourseSeries[] = [];
  const readouts: CourseReadout[] = [];
  const steps: string[] = [];
  const ticks: number[] = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5];

  if (wave === 0) {
    const detune = Math.abs(freq * period - Math.round(freq * period));
    const line = amp / 2;
    series.push({
      name: `±${fixed(freq, 1)} kHz 两根线`,
      color: "#5ad1a5",
      points: [
        [-freq, line],
        [freq, line],
      ],
    });
    readouts.push({ label: "谱线位置", value: `±${fixed(freq, 1)} kHz`, hint: "正弦的谱只有这一对", answer: true });
    readouts.push({ label: "每根线幅度", value: `${fixed(line, 2)} V`, hint: "A/2，两根各占一半" });
    readouts.push({ label: "连续谱", value: "没有", hint: "只有两条 δ 线", warn: detune > 0.05 });
    readouts.push({ label: "谱线间隔（由 T 定）", value: `${fixed(spacing, 2)} kHz` });
    readouts.push({ label: "f0·T", value: `${fixed(freq * period, 2)}`, hint: "必须是整数，否则接不回一个周期", warn: detune > 0.05 });
    steps.push(`正弦 sin(2πf0t) 的傅里叶变换是 (1/2j)[δ(f−f0) − δ(f+f0)]：${fixed(freq, 1)} kHz 处两根线。`);
    steps.push(`周期 T = ${fixed(period, 1)} ms 决定谱线间隔 1/T = ${fixed(spacing, 2)} kHz，f0 必须落在它的整数倍上。`);
    const failed = detune > 0.05;
    steps.push(
      failed
        ? `这里 f0·T = ${fixed(freq * period, 2)}，不是整数：一根正弦接不回这个周期。`
        : `这里 f0·T = ${fixed(freq * period, 2)}，正好是整数：一根正弦正好接上周期 T。`,
    );
    return {
      series,
      bars: true,
      xTicks: ticks,
      xRange: [-5, 5],
      yRange: [0, amp],
    markerX: freq,
    markerLabel: `f0 = ${freq} kHz`,
      xLabel: "频率 f / kHz",
      yLabel: "谱线幅度 / V",
      problem: `已知正弦 c(t) = ${fixed(amp, 1)}·sin(2π·${fixed(freq, 1)}kHz·t)，周期 T = ${fixed(period, 1)} ms，求它的频谱。`,
      steps,
      readouts,
      conclusion: failed
        ? `f0 = ${fixed(freq, 1)} kHz 与 T = ${fixed(period, 1)} ms 对不上（f0·T = ${fixed(freq * period, 2)}）：谱线落在 1/T 的整数倍之间，这根正弦接不回一个周期。`
        : `正弦 ${fixed(freq, 1)} kHz 的谱只有 ±${fixed(freq, 1)} kHz 两根线，每根 ${fixed(line, 2)} V，没有连续谱；谱线间隔由周期定，是 ${fixed(spacing, 2)} kHz。`,
      failed,
    };
  }

  const nullFreq = wave === 1 ? 1 / tau : 2 / tau;
  const dc = wave === 1 ? amp * duty : (amp * duty) / 2;
  const lineAt = (n: number): number => {
    const x = n * duty;
    if (wave === 1) {
      const sa = Math.abs(n) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
      return Math.abs(dc * sa);
    }
    const y = x / 2;
    const sa = Math.abs(y) < 1e-9 ? 1 : Math.sin(Math.PI * y) / (Math.PI * y);
    return Math.abs(dc * sa * sa);
  };
  const envelope: Array<[number, number]> = [];
  for (let i = 0; i <= 200; i += 1) {
    const f = -5 + (10 * i) / 200;
    if (wave === 1) {
      const arg = Math.PI * f * tau;
      envelope.push([f, Math.abs(arg) < 1e-9 ? dc : Math.abs((dc * Math.sin(arg)) / arg)]);
    } else {
      const arg = (Math.PI * f * tau) / 2;
      const sa = Math.abs(arg) < 1e-9 ? 1 : Math.sin(arg) / arg;
      envelope.push([f, Math.abs(dc * sa * sa)]);
    }
  }
  const lines: Array<[number, number]> = [];
  for (let n = -30; n <= 30; n += 1) {
    const f = n * spacing;
    if (f > 5 || f < -5) continue;
    lines.push([f, lineAt(n)]);
  }
  series.push({ name: "谱线 c_n", color: "#5ad1a5", points: lines });
  series.push({ name: "包络", color: "#e0a45c", dashed: true, quiet: true, points: envelope });
  readouts.push({ label: "谱线间隔", value: `${fixed(spacing, 2)} kHz`, hint: "由周期 T 定", answer: true });
  readouts.push({ label: "包络第一零点", value: `${fixed(nullFreq, 2)} kHz`, hint: wave === 1 ? "1/τ" : "2/τ" });
  readouts.push({ label: "直流分量 c₀", value: `${fixed(dc, 2)} V`, hint: wave === 1 ? "A·τ/T" : "A·τ/(2T)" });
  readouts.push({ label: "最高谱线", value: `${fixed(lineAt(0), 2)} V` });
  readouts.push({ label: "占空比 τ/T", value: `${fixed(duty, 2)}`, warn: duty > 1 });
  steps.push(`周期信号按 c_n = (1/T)∫_T x(t)e^(−j2πnt/T)dt 展开，谱线间隔就是 1/T = ${fixed(spacing, 2)} kHz。`);
  steps.push(
    wave === 1
      ? `单个矩形脉冲的包络是 Aτ·Sa(πfτ)，第一零点 f = 1/τ = ${fixed(nullFreq, 2)} kHz。`
      : `单个三角脉冲的包络是 Sa²(πfτ/2)，第一零点 f = 2/τ = ${fixed(nullFreq, 2)} kHz。`,
  );
  const failed = tau > period;
  steps.push(
    failed
      ? `可 τ = ${fixed(tau, 1)} ms 已经大于 T = ${fixed(period, 1)} ms，占空比 ${fixed(duty, 2)} > 1。`
      : `τ = ${fixed(tau, 1)} ms、T = ${fixed(period, 1)} ms，占空比 ${fixed(duty, 2)}，这串脉冲画得出来。`,
  );
  const shape = wave === 1 ? "矩形" : "三角";
  return {
    series,
    bars: true,
    xTicks: ticks,
    xRange: [-5, 5],
    yRange: [0, amp],
    xLabel: "频率 f / kHz",
    yLabel: "谱线幅度 / V",
    problem: `已知周期 ${shape}脉冲串，幅度 ${fixed(amp, 1)} V、脉宽 ${fixed(tau, 1)} ms、周期 ${fixed(period, 1)} ms，求谱线间隔、第一零点和直流分量。`,
    steps,
    readouts,
    conclusion: failed
      ? `脉宽 ${fixed(tau, 1)} ms 比周期 ${fixed(period, 1)} ms 还长，占空比 ${fixed(duty, 2)} > 1：这串脉冲画不出来，包络公式也就不成立。`
      : `周期 ${fixed(period, 1)} ms 的${shape}脉冲串，谱线间隔 ${fixed(spacing, 2)} kHz，包络第一零点在 ${fixed(nullFreq, 2)} kHz，直流分量 ${fixed(dc, 2)} V。`,
    failed,
  };
}

const kpSyncEbn0Param: CourseParam = {
  key: "kpsebn",
  label: "Eb/N0",
  min: 0,
  max: 20,
  step: 0.5,
  unit: "dB",
};

const kpSyncEpsParam: CourseParam = {
  key: "kpseps",
  label: "定时误差 ε",
  min: 0,
  max: 20,
  step: 0.5,
  unit: "%T",
};

const kpSyncPhiParam: CourseParam = {
  key: "kpsphi",
  label: "相位误差 φ",
  min: 0,
  max: 60,
  step: 1,
  unit: "度",
};

const kpSyncAlphaParam: CourseParam = {
  key: "kpsalp",
  label: "滚降 α",
  min: 0,
  max: 1,
  step: 0.05,
  unit: "",
};

/** 标准正态尾概率 Q(x)，用 Abramowitz–Stegun 7.1.26 近似 erfc。 */
function syncQ(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  const erfc = poly * Math.exp(-z * z);
  return x >= 0 ? 0.5 * erfc : 1 - 0.5 * erfc;
}

/** 同步误差：采样点偏一点、相位偏一点，眼图开口就小一点，Eb/N0 白丢几 dB。 */
function computeSyncError(params: Record<string, number>): CourseView {
  const ebno = params.kpsebn ?? 20;
  const epsPct = params.kpseps ?? 0.5;
  const phiDeg = params.kpsphi ?? 5;
  const alpha = params.kpsalp ?? 0.35;
  const eps = epsPct / 100;
  const phi = (phiDeg * Math.PI) / 180;
  const sinc = Math.abs(eps) < 1e-9 ? 1 : Math.sin(Math.PI * eps) / (Math.PI * eps);
  const rawDenom = 1 - Math.pow(2 * alpha * eps, 2);
  const denom = Math.abs(rawDenom) < 1e-4 ? (rawDenom < 0 ? -1e-4 : 1e-4) : rawDenom;
  const rc = (sinc * Math.cos(Math.PI * alpha * eps)) / denom;
  const timingFactor = Math.min(1, Math.abs(rc));
  const phaseFactor = Math.cos(phi);
  const openEye = timingFactor * phaseFactor;
  const timingLoss = -20 * Math.log10(Math.max(timingFactor, 1e-6));
  const phaseLoss = -20 * Math.log10(Math.max(phaseFactor, 1e-6));
  const totalLoss = timingLoss + phaseLoss;
  const ebn0Linear = Math.pow(10, ebno / 10);
  const pe = syncQ(Math.sqrt(2 * ebn0Linear) * openEye);
  const failed = totalLoss >= 3 || epsPct >= 10;

  const curve: Array<[number, number]> = [];
  for (let deg = 0; deg <= 60; deg += 2) {
    const rad = (deg * Math.PI) / 180;
    const eye = Math.min(1, Math.abs(rc)) * Math.cos(rad);
    curve.push([deg, syncQ(Math.sqrt(2 * ebn0Linear) * Math.abs(eye))]);
  }

  return {
    series: [
      {
        name: "误码率随相位误差",
        color: "#5ad1a5",
        marker: true,
        points: curve,
      },
    ],
    logY: true,
    xRange: [0, 60],
    markerX: phiDeg,
    markerLabel: `当前相位 ${fixed(phiDeg, 0)} 度`,
    xLabel: "相位误差 φ / 度",
    yLabel: "误码率 Pe",
    problem: `已知 2PSK 的 Eb/N0 = ${fixed(ebno, 1)} dB、定时误差 ${fixed(epsPct, 1)}%T、相位误差 ${fixed(phiDeg, 0)} 度、滚降 α = ${fixed(alpha, 2)}，求信噪比损失与误码率。`,
    steps: [
      `相位误差直接把信号投影乘上 cos φ：cos ${fixed(phiDeg, 0)}° = ${fixed(phaseFactor, 4)}，损失 ${fixed(phaseLoss, 2)} dB。`,
      `采样点偏 ${fixed(epsPct, 1)}%T，升余弦在本该过零的位置还剩 ${fixed(timingFactor, 4)}，再损失 ${fixed(timingLoss, 2)} dB。`,
      `两项合成开眼只剩 ${fixed(openEye, 4)}，等效 Eb/N0 从 ${fixed(ebno, 1)} dB 掉到 ${fixed(ebno - totalLoss, 2)} dB。`,
    ],
    readouts: [
      { label: "相位损失", value: `${fixed(phaseLoss, 2)} dB`, answer: true },
      { label: "定时损失", value: `${fixed(timingLoss, 2)} dB` },
      { label: "合成信噪比损失", value: `${fixed(totalLoss, 2)} dB`, warn: totalLoss >= 3 },
      { label: "眼图开度", value: `${fixed(openEye, 4)}`, hint: "1.0000 是完全睁开", warn: openEye < 0.9 },
      { label: "误码率 Pe", value: pe < 1e-12 ? pe.toExponential(2) : pe.toExponential(2), hint: "Q(√(2Eb/N0)·开眼)" },
    ],
    conclusion: !failed
      ? `相位只偏 ${fixed(phiDeg, 0)} 度、采样只偏 ${fixed(epsPct, 1)}%T，损失 ${fixed(totalLoss, 2)} dB，误码率 ${pe.toExponential(2)}；同步误差在这个量级还能忽略。`
      : epsPct >= 10
        ? `采样点偏了 ${fixed(epsPct, 1)}%T，升余弦在采样点只剩 ${fixed(openEye, 3)} 的开度、定时损失 ${fixed(timingLoss, 2)} dB：眼图还没塌，可定时环一旦拉不回来，偏到 25%T 开度就掉到 0.6 以下。`
        : `相位偏 ${fixed(phiDeg, 0)} 度，cos φ 直接把信号投影削掉 ${fixed(totalLoss, 2)} dB，眼图开度只剩 ${fixed(openEye, 4)}，误码率抬到 ${pe.toExponential(2)}：载波没对准，Eb/N0 再高也补不回来。`,
    failed,
  };
}

const kpOokAmpParam: CourseParam = {
  key: "kpooka",
  label: "发「1」时的幅度 A",
  min: 0.5,
  max: 6,
  step: 0.1,
  unit: "V",
};

const kpOokSigmaParam: CourseParam = {
  key: "kpooks",
  label: "噪声均方根 σ",
  min: 0.05,
  max: 2,
  step: 0.05,
  unit: "V",
};

const kpOokPriorParam: CourseParam = {
  key: "kpookp",
  label: "发「1」的概率 P(1)",
  min: 0.05,
  max: 0.95,
  step: 0.05,
  unit: "",
};

/** OOK 相干接收：先验一变，最佳门限就从 A/2 挪开。 */
function computeOokThreshold(params: Record<string, number>): CourseView {
  const amp = params.kpooka ?? 2;
  const sigma = params.kpooks ?? 0.3;
  const p1 = Math.min(0.95, Math.max(0.05, params.kpookp ?? 0.5));
  const p0 = 1 - p1;
  const vOpt = amp / 2 + ((sigma * sigma) / amp) * Math.log(p0 / p1);
  const vHalf = amp / 2;
  const peAt = (v: number) => p1 * syncQ((amp - v) / sigma) + p0 * syncQ(v / sigma);
  const peOpt = peAt(vOpt);
  const peHalf = peAt(vHalf);
  const penalty = peHalf / Math.max(peOpt, 1e-300);
  const shift = vHalf - vOpt;
  const failed = penalty >= 1.6;
  const points: Array<[number, number]> = [];
  for (let i = 0; i <= 60; i++) {
    const v = (amp * i) / 60;
    points.push([v, peAt(v)]);
  }
  return {
    problem: `OOK 相干接收：发「1」送幅度 A = ${fixed(amp, 1)} V、发「0」送 0 V，噪声均方根 σ = ${fixed(sigma, 2)} V。先验一变，最佳门限就不再是中点。`,
    steps: [
      `让两个条件概率密度在门限处相等：V_opt = A/2 + (σ²/A)·ln[P(0)/P(1)]。`,
      `把 V_opt 代回误码率：Pe = P(1)·Q[(A − V)/σ] + P(0)·Q[V/σ]。`,
      `如果偷懒仍按 A/2 判，Pe 会涨到「硬用 A/2」那一行；涨多少倍，看「代价倍数」。`,
    ],
    series: [
      {
        name: `Pe(V)，P(1) = ${fixed(p1, 2)}`,
        color: "#2563eb",
        marker: true,
        points,
      },
    ],
    xLabel: "判决门限 V（V）",
    yLabel: "误码率 Pe",
    logY: true,
    xRange: [0, amp],
    markerX: vOpt,
    markerLabel: `最佳门限 ${fixed(vOpt, 3)} V`,
    readouts: [
      { label: "最佳门限 V_opt", value: `${fixed(vOpt, 3)} V`, answer: true },
      { label: "按 V_opt 判决的误码率", value: peOpt.toExponential(2) },
      { label: "硬用 A/2 的误码率", value: peHalf.toExponential(2), warn: failed },
      { label: "门限偏移", value: `${fixed(shift, 3)} V`, hint: "V_opt 比 A/2 低多少" },
      { label: "代价倍数", value: `${fixed(penalty, 2)} 倍`, warn: failed },
    ],
    conclusion: failed
      ? `P(1) = ${fixed(p1, 2)} 时最佳门限被先验拉到 ${fixed(vOpt, 3)} V（比中点低 ${fixed(shift, 3)} V）：仍按 A/2 判，误码率从 ${peOpt.toExponential(2)} 涨到 ${peHalf.toExponential(2)}，白付 ${fixed(penalty, 2)} 倍。`
      : `先验对半（P(1) = ${fixed(p1, 2)}），最佳门限正好落在中点 A/2 = ${fixed(vOpt, 3)} V，Pe = ${peOpt.toExponential(2)}；只有先验明显不均时才需要把门限挪开。`,
    failed,
  };
}

/* ---------- 第 7 章补的第 19 例：QPSK/QDPSK 相位映射 ---------- */

const kpPmBitsParam: CourseParam = {
  key: "kppmb",
  label: "8 位比特串（十进制）",
  min: 0,
  max: 255,
  step: 1,
  unit: "",
};

const kpPmModeParam: CourseParam = {
  key: "kppmm",
  label: "调制（0 = QPSK，1 = QDPSK）",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
};

const kpPmGrayParam: CourseParam = {
  key: "kppmg",
  label: "映射（0 = 自然，1 = 格雷）",
  min: 0,
  max: 1,
  step: 1,
  unit: "",
};

function computePhaseMap(params: Record<string, number>): CourseView {
  const value = Math.min(255, Math.max(0, Math.round(params.kppmb ?? 177)));
  const qdpsk = Math.round(params.kppmm ?? 0) === 1;
  const gray = Math.round(params.kppmg ?? 1) === 1;
  const bits = [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (value >> i) & 1);
  const table = gray ? [0, 1, 3, 2] : [0, 1, 2, 3];
  const phases: number[] = [];
  const steps: number[] = [];
  let base = 0;
  for (let i = 0; i < 4; i += 1) {
    const pair = bits[2 * i] * 2 + bits[2 * i + 1];
    const step = table[pair] * 90;
    const phase = qdpsk ? (base + step) % 360 : step;
    phases.push(phase);
    steps.push(step);
    base = phase;
  }
  const failed = !gray;
  const phaseText = phases.map((p) => `${p}°`).join(" / ");
  const stepText = steps.map((p) => `${p}°`).join(" / ");
  return {
    series: [
      {
        name: qdpsk ? "QDPSK 每个符号的相位" : "QPSK 每个符号的相位",
        color: "#5ad1a5",
        marker: true,
        points: phases.map((p, i) => [i + 1, p] as [number, number]),
      },
    ],
    bars: true,
    xLabel: "符号序号",
    yLabel: "相位（度）",
    xTicks: [1, 2, 3, 4],
    xRange: [0, 5],
    yRange: [0, 360],
    problem: `8 位比特 ${bits.join("")}，两位一个符号，${qdpsk ? "QDPSK：" : "QPSK："}按${gray ? "格雷" : "自然"}映射排相位。`,
    steps: [
      `前两位 ${bits[0]}${bits[1]} 映射成 ${steps[0]}°，后两位 ${bits[2]}${bits[3]} 映射成 ${steps[1]}°`, 
      qdpsk
        ? "QDPSK 不直接给相位，而是在上一符号的相位上加这个增量"
        : "QPSK 直接把映射值当相位（0°、90°、180°、270° 四选一）",
      `结果是 ${phaseText}`, 
    ],
    readouts: [
      {
        label: "比特串（两位一个符号）",
        value: bits.join(""),
        hint: "最高位在左边",
        answer: true,
      },
      {
        label: "四个符号的相位",
        value: phaseText,
        hint: qdpsk
          ? "QDPSK：每个符号在前一相位上加 90° 的整数倍"
          : "QPSK：四位映射值直接对应 0° / 90° / 180° / 270°",
        answer: true,
      },
      {
        label: "每符号相位增量",
        value: stepText,
        hint: qdpsk ? "差分编码看的就是这个增量" : "QPSK 的相位本身就是增量",
      },
      {
        label: "相邻符号差几位",
        value: gray ? "1 位" : "2 位",
        hint: "格雷映射让相邻相位只差一位，判错也只坏一位",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `自然映射下 10 与 11 的相位挨着，编码却差两位：只判错一位就会从 ${phases[0]}° 跳到对角，坏掉两位。换格雷映射，相邻相位差 1 位，一角出错只坏一位。`
      : `格雷映射把相邻相位排成只差一位：00→0°、01→90°、11→180°、10→270°。八个比特分成四对，相位就是 ${phaseText}。这题要画的就是这条「两位 → 一个角」的对应表。`,
    failed,
  };
}
const kpPnOrderParam: CourseParam = {
  key: "kpn",
  label: "移存器级数 n",
  min: 3,
  max: 8,
  step: 1,
  unit: "级",
};

const kpPnTapsParam: CourseParam = {
  key: "kpg",
  label: "反馈抽头掩码",
  min: 1,
  max: 127,
  step: 1,
  unit: "",
};

const kpPnInitParam: CourseParam = {
  key: "kpinit",
  label: "初态",
  min: 1,
  max: 255,
  step: 1,
  unit: "",
};

const kpPnShiftParam: CourseParam = {
  key: "kpk",
  label: "看第几个位移",
  min: 1,
  max: 16,
  step: 1,
  unit: "位",
};

function pnPolyText(mask: number, order: number): string {
  const terms: string[] = ["1"];
  for (let i = 1; i <= order; i += 1) {
    if ((mask >> (i - 1)) & 1) terms.push(i === 1 ? "x" : `x^${i}`);
  }
  return terms.join(" + ");
}

function computePnSequence(params: Record<string, number>): CourseView {
  const order = Math.round(Math.min(8, Math.max(3, params.kpn ?? 3)));
  const full = (1 << order) - 1;
  const mask = Math.round(Math.max(1, Math.min(full, params.kpg ?? 5))) & full;
  const rawInit = Math.round(Math.max(1, Math.min(full, params.kpinit ?? 4))) & full;
  const init = rawInit === 0 ? 1 : rawInit;

  const bits: number[] = [];
  let state = init;
  let period = 0;
  for (let step = 0; step < full * 2; step += 1) {
    bits.push(state & 1);
    let parity = 0;
    for (let b = 0; b < order; b += 1) {
      if ((mask >> b) & 1) parity ^= (state >> b) & 1;
    }
    state = ((state >> 1) | (parity << (order - 1))) & full;
    if (step > 0 && state === init) {
      period = step + 1;
      break;
    }
  }
  if (period === 0) period = full;

  const seq = bits.slice(0, period);
  const ones = seq.filter((bit) => bit === 1).length;
  const zeros = period - ones;
  const chips = seq.map((bit) => (bit === 1 ? 1 : -1));
  const shiftParam = Math.round(Math.max(1, Math.min(16, params.kpk ?? 1)));
  const k = Math.min(shiftParam, Math.max(1, period - 1));
  const acfAt = (offset: number): number => {
    if (offset === 0) return 1;
    let sum = 0;
    for (let i = 0; i < period; i += 1) sum += chips[i] * chips[(i + offset) % period];
    return sum / period;
  };
  const acfOne = acfAt(k);
  const primitive = period === full;
  const failed = !primitive;
  const idealOne = 1 / period;

  const ticks: number[] = [];
  const acfSeries: [number, number][] = [];
  const span = Math.min(period - 1, 15);
  for (let offset = 0; offset <= span; offset += 1) {
    ticks.push(offset);
    acfSeries.push([offset, Number(acfAt(offset).toFixed(4))]);
  }

  const polyText = pnPolyText(mask, order);
  const seqText = seq.join("");
  const stateInit = init.toString(2).padStart(order, "0");

  return {
    series: [
      {
        name: `自相关 R(k)（周期 ${period}）`,
        color: "#5ad1a5",
        marker: true,
        points: acfSeries,
      },
    ],
    bars: true,
    xTicks: ticks,
    xLabel: "位移 k（位）",
    yLabel: "R(k)",
    xRange: [0, span],
    yRange: [-0.4, 1.05],
    problem: `一个 ${order} 级线性反馈移存器，反馈抽头掩码 ${mask}，初态 ${stateInit}：求特征多项式、一个周期的长度、0 和 1 各几个、位移 ${k} 位的自相关。`,
    steps: [
      `特征多项式：按抽头写出 c(x) = 1 + c1x + … + cnx^n，得 c(x) = ${polyText}`,
      `跑一个周期：初态 ${stateInit} → 输出 ${seqText}，周期 ${period} 拍（满周期应为 ${full} 拍）`,
      `统计与自相关：1 有 ${ones} 个、0 有 ${zeros} 个；R(0) = 1，R(${k}) = ${fixed(acfOne, 4)}（理论值 ${fixed(-idealOne, 4)}）`,
    ],
    readouts: [
      { label: "特征多项式 c(x)", value: polyText, answer: true },
      { label: "一个周期的长度", value: `${period} 拍`, answer: true },
      { label: "1 / 0 的个数", value: `${ones} / ${zeros}`, answer: true },
      { label: `自相关 R(${k})`, value: fixed(acfOne, 4), answer: true },
      {
        label: `是否本原（满周期 ${full} 拍）`,
        value: primitive ? "是，本原" : "不是，周期被切短",
        warn: failed,
      },
    ],
    conclusion: primitive
      ? `${polyText} 是本原多项式：${order} 级移存器跑满 2^${order} − 1 = ${full} 拍，一个周期里 ${ones} 个 1、${zeros} 个 0，位移 ${k} 位的自相关 ${fixed(acfOne, 4)}（理论 −1/${period}）；这就是 m 序列，答案可以直接抄。`
      : `${polyText} 不是本原的：${order} 级本该跑满 ${full} 拍，实测只跑了 ${period} 拍就回到初态，1 有 ${ones} 个、0 有 ${zeros} 个——状态空间被切成几段短循环，这种序列当不了 m 序列，扩频里不能用。`,
    failed,
  };
}

const kpFsParam: CourseParam = {
  key: "kpfs",
  label: "抽样频率 f_s",
  min: 2,
  max: 24,
  step: 0.5,
  unit: "kHz",
};

function computeSampleSpec(params: Record<string, number>): CourseView {
  const fmax = params.kpfmax ?? 4;
  const fs = params.kpfs ?? 10;
  const nyquist = 2 * fmax;
  const aliased = fs < nyquist;
  const overlap = aliased ? nyquist - fs : 0;

  const series: CourseSeries[] = [];
  for (let k = -3; k <= 3; k += 1) {
    const centre = k * fs;
    if (Math.abs(centre) - fmax > 14) continue;
    const clash = k !== 0 && Math.abs(centre) < nyquist;
    series.push({
      name: k === 0 ? "原频谱" : `副本（${k > 0 ? "+" : ""}${k}·f_s）`,
      color: clash ? "#e0a45c" : k === 0 ? "#5ad1a5" : "#7fb3d5",
      points: [
        [centre - fmax, 0],
        [centre - fmax, 1],
        [centre + fmax, 1],
        [centre + fmax, 0],
      ],
    });
  }

  return {
    series,
        markerX: fmax,
    markerLabel: `最高频率 ${fixed(fmax, 1)} kHz → 抽样至少 ${fixed(nyquist, 1)} kHz`,
xLabel: "频率（kHz）",
    yLabel: "相对幅度",
    xRange: [-2.2 * nyquist - 2, 2.2 * nyquist + 2],
    yRange: [0, 1.4],
    problem: `信号的最高频率是 ${fixed(fmax, 1)} kHz，抽样频率最低要取多少？现在取 ${fixed(fs, 1)} kHz，频谱会不会重叠？`,
    steps: [
      `f_s ≥ 2 f_max = 2 × ${fixed(fmax, 1)} = ${fixed(nyquist, 1)} kHz`,
      `现取 f_s = ${fixed(fs, 1)} kHz，${aliased ? "低于下限" : "高于下限"}`,
      aliased
        ? `两套副本重叠 ${fixed(overlap, 1)} kHz：重叠区里的频率分不清是原信号还是它的副本`
        : `副本间隔 ${fixed(fs, 1)} kHz，与原频谱不挨着，搬回去能原样还原`,
    ],
    readouts: [
      {
        label: "奈奎斯特下限",
        value: `${fixed(nyquist, 1)} kHz`,
        hint: `2 f_max = 2 × ${fixed(fmax, 1)}`,
        answer: true,
      },
      {
        label: "信号最高频率",
        value: `${fixed(fmax, 1)} kHz`,
        hint: "题面给的",
      },
      {
        label: "当前抽样频率",
        value: `${fixed(fs, 1)} kHz`,
        hint: `每 ${fixed(1000 / fs, 2)} µs 抽一次`,
      },
      {
        label: "频谱重叠宽度",
        value: `${fixed(overlap, 1)} kHz`,
        hint: "下限减当前抽样率，负数当零：大于零就是混叠",
        warn: aliased,
      },
    ],
    conclusion: aliased
      ? `f_s = ${fixed(fs, 1)} kHz 低于 2 f_max = ${fixed(nyquist, 1)} kHz：副本压进原频谱 ${fixed(overlap, 1)} kHz，重叠区里分不清是谁，恢复时这些频率会变成假信号。`
      : `f_s = ${fixed(fs, 1)} kHz 高于 2 f_max = ${fixed(nyquist, 1)} kHz：副本落在原频谱之外，中间留 ${fixed(fs - nyquist, 1)} kHz 空隙，用低通把原频谱抠出来就能还原。`,
    failed: aliased,
  };
}

/* ---------- 题型模块：码距与纠检能力（对应 11-1 / 11-2） ---------- */

const kpDminParam: CourseParam = {
  key: "kpdmin",
  label: "最小码距 d_min",
  min: 2,
  max: 7,
  step: 1,
  unit: "",
};

const kpCodeErrParam: CourseParam = {
  key: "kperr",
  label: "这次错了几位 e",
  min: 0,
  max: 4,
  step: 1,
  unit: "位",
};

function computeCodeDistance(params: Record<string, number>): CourseView {
  const dmin = Math.round(params.kpdmin ?? 3);
  const err = Math.round(params.kperr ?? 1);
  const t = Math.floor((dmin - 1) / 2);
  const detect = dmin - 1;
  const corrected = err <= t;
  const caughtOnly = !corrected && err <= detect;
  const failed = !corrected;

  const bar = (name: string, color: string, value: number) => ({
    name,
    color,
    points: [
      [-0.28, 0] as [number, number],
      [-0.28, value] as [number, number],
      [0.28, value] as [number, number],
      [0.28, 0] as [number, number],
      [-0.28, 0] as [number, number],
    ],
    pointsAreBar: true,
  });

  return {
    series: [
      {
        ...bar("能纠几位", "#5ad1a5", t),
        points: bar("能纠几位", "#5ad1a5", t).points.slice(0, 4),
      },
      {
        ...bar("能检几位", "#7fb3d5", detect),
        points: bar("能检几位", "#7fb3d5", detect).points.slice(0, 4),
      },
      {
        ...bar("这次错了几位", failed ? "#e0a45c" : "#0f766e", err),
        points: bar(
          "这次错了几位",
          failed ? "#e0a45c" : "#0f766e",
          err,
        ).points.slice(0, 4),
      },
    ],
    xLabel: "",
    yLabel: "位数",
    yRange: [0, Math.max(detect, err, 1) + 1],
    problem: `两个码字最少差 ${dmin} 位时，这套码能纠几位、能检出几位？如果实际错了 ${err} 位，收端能不能还原？`,
    steps: [
      `t = ⌊(d_min − 1) / 2⌋ = ⌊(${dmin} − 1) / 2⌋ = ${t} 位`,
      `最多能检出 d_min − 1 = ${detect} 位错`,
      corrected
        ? `这次错 ${err} 位 ≤ t = ${t}：落在原码字的纠正半径里，能还原`
        : `这次错 ${err} 位 > t = ${t}：已经落进邻居码字的球里，收端会当成那个码字`,
    ],
    readouts: [
      {
        label: "可纠位数 t",
        value: `${t} 位`,
        hint: "⌊(d_min − 1) / 2⌋",
        answer: true,
      },
      {
        label: "可检位数",
        value: `${detect} 位`,
        hint: "d_min − 1",
        answer: true,
      },
      { label: "最小码距", value: `${dmin} 位`, hint: "题面给的" },
      {
        label: "这次错 e",
        value: `${err} 位`,
        hint: corrected
          ? "在纠正半径内"
          : caughtOnly
            ? "检得出但这套码纠不了"
            : "已越界，会被误纠成邻居",
        warn: failed,
      },
    ],
    conclusion: corrected
      ? `d_min = ${dmin} 给出纠正半径 t = ${t}：错 ${err} 位落在半径内，收端按最近的码字还原，不会认错。`
      : `错 ${err} 位已经超过纠正半径 t = ${t}，离邻居码字比离原码字更近，收端会把它纠成邻居——这就是「纠错反而纠错」的来历，d_min 决定这条线画在哪。`,
    failed,
  };
}

/* ---------- 题型模块：带宽与码率预算（对应 10-6 多路复合、11-5 码率那一类） ---------- */

const kpCodeRateParam: CourseParam = {
  key: "kpratec",
  label: "纠错码率 R = k/n",
  min: 0.4,
  max: 1,
  step: 0.05,
  unit: "",
};

const KP_LINK_BUDGET_KHZ = 256;

function computeRateBudget(params: Record<string, number>): CourseView {
  const fs = params.kpfs ?? 8;
  const bits = Math.round(params.bits ?? 8);
  const mux = Math.round(params.mux ?? 4);
  const rate = params.kpratec ?? 1;
  const perChannel = fs * 1000 * bits;
  const total = perChannel * mux;
  const coded = total / rate;
  const bw = coded / 2000;
  const failed = bw > KP_LINK_BUDGET_KHZ;
  const maxMux = Math.max(1, Math.floor((KP_LINK_BUDGET_KHZ * 2000 * rate) / perChannel));

  const curve: CourseSeries = {
    name: "总码率随路数",
    color: "#7fb3d5",
    points: [],
  };
  for (let n = 1; n <= 32; n += 1) {
    curve.points.push([n, (perChannel * n) / 1000 / rate]);
  }

  return {
    series: [
      curve,
      {
        name: "当前路数",
        color: failed ? "#e0a45c" : "#5ad1a5",
        points: [[mux, total / 1000 / rate]],
      },
    ],
        markerX: maxMux,
    markerLabel: `最多 ${maxMux} 路（预算 ${KP_LINK_BUDGET_KHZ} kHz）`,
xLabel: "复用路数",
    yLabel: "总码率（kb/s）",
    guides: [
      {
        y: KP_LINK_BUDGET_KHZ * 2,
        label: `预算 ${KP_LINK_BUDGET_KHZ} kHz 带宽`,
      },
    ],
    problem: `每路 ${fs} kHz 抽样、${bits} bit 量化，${mux} 路复用、码率按 ${rate.toFixed(2)} 折算，需要多宽的信道？`,
    steps: [
      `单路 = f_s × n = ${fs} × ${bits} = ${fixed(perChannel / 1000, 1)} kb/s`,
      `复用后 = ${fixed(perChannel / 1000, 1)} × ${mux} = ${fixed(total / 1000, 1)} kb/s`,
      `除以码率 = ${fixed(total / 1000, 1)} ÷ ${rate.toFixed(2)} = ${fixed(coded / 1000, 1)} kb/s`,
      `带宽 = 码率 ÷ 2 = ${fixed(bw, 1)} kHz，预算 ${KP_LINK_BUDGET_KHZ} kHz`,
    ],
    readouts: [
      {
        label: "所需带宽",
        value: `${fixed(bw, 1)} kHz`,
        hint: "码率的一半",
        answer: true,
        warn: failed,
      },
      {
        label: "总码率",
        value: `${fixed(coded / 1000, 1)} kb/s`,
        hint: "已按码率折算",
        answer: true,
      },
      {
        label: "单路码率",
        value: `${fixed(perChannel / 1000, 1)} kb/s`,
        hint: `f_s × n = ${fs} × ${bits}`,
      },
      {
        label: "预算余量",
        value: `${fixed(KP_LINK_BUDGET_KHZ - bw, 1)} kHz`,
        hint: `预算 ${KP_LINK_BUDGET_KHZ} kHz 减去所需`,
        warn: failed,
      },
      {
        label: "码元速率与信息速率",
        value: `${fixed(fs, 1)} kBd → ${fixed(perChannel / 1000, 1)} kb/s`,
        hint: `R_b = R_s × log₂M，M = 2^${bits} = ${Math.pow(2, bits)}`,
        answer: true,
      },
    ],
    conclusion: failed
      ? `要 ${fixed(bw, 1)} kHz，比预算 ${KP_LINK_BUDGET_KHZ} kHz 多 ${fixed(bw - KP_LINK_BUDGET_KHZ, 1)} kHz：要么减路数、要么降位深、要么换码率更高的纠错码。`
      : `要 ${fixed(bw, 1)} kHz，预算 ${KP_LINK_BUDGET_KHZ} kHz 还余 ${fixed(KP_LINK_BUDGET_KHZ - bw, 1)} kHz：这套参数塞得进给定信道。`,
    failed,
  };
}

function qFunctionInv(p: number): number {
  const target = Math.min(Math.max(p, 1e-12), 0.5);
  let lo = 0;
  let hi = 40;
  for (let i = 0; i < 80; i += 1) {
    const mid = (lo + hi) / 2;
    if (qFunction(mid) > target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/* ---------- 题型模块：误码率与所需 Eb/N0（对应 7 章、9 章那一类「给 Eb/N0 求 Pe」） ---------- */

const kpTargetParam: CourseParam = {
  key: "kptarget",
  label: "目标误码率（10 的幂）",
  min: -8,
  max: -2,
  step: 1,
  unit: "",
};

function computeBerAnswer(params: Record<string, number>): CourseView {
  const ebn0 = params.kpebn0 ?? 10;
  const target = Math.pow(10, params.kptarget ?? -5);
  const gamma = Math.pow(10, ebn0 / 10);
  const pe = qFunction(Math.sqrt(2 * gamma));
  const needGamma = Math.pow(qFunctionInv(target), 2) / 2;
  const needDb = 10 * Math.log10(needGamma);
  const margin = ebn0 - needDb;
  const failed = pe > target;

  const curve: [number, number][] = [];
  for (let db = 0; db <= 12; db += 0.5) {
    const g = Math.pow(10, db / 10);
    curve.push([db, Math.log10(Math.max(qFunction(Math.sqrt(2 * g)), 1e-12))]);
  }

  return {
    series: [
      { name: "2PSK 理论误码率", color: "#7fb3d5", points: curve },
      {
        name: "当前工作点",
        color: failed ? "#e0a45c" : "#5ad1a5",
        points: [[ebn0, Math.log10(Math.max(pe, 1e-12))]],
      },
    ],
    markerX: ebn0,
    markerLabel: `当前 Eb/N0 = ${ebn0.toFixed(1)} dB`,
    xLabel: "每比特信噪比 Eb/N0（dB）",
    yLabel: "log10 误码率",
    guides: [
      { y: Math.log10(target), label: `目标 ${target.toExponential(0)}` },
    ],
    problem: `给定 Eb/N0 = ${fixed(ebn0, 1)} dB，2PSK 的理论误码率是多少？离目标 ${target.toExponential(0)} 还差多少 dB？`,
    steps: [
      `γ = 10^(${fixed(ebn0, 1)}/10) = ${fixed(gamma, 2)}`,
      `Pe = Q(√(2γ)) = Q(${fixed(Math.sqrt(2 * gamma), 3)}) = ${pe.toExponential(2)}`,
      `反解 Q⁻¹(${target.toExponential(0)}) = ${fixed(qFunctionInv(target), 4)} → γ = ${fixed(needGamma, 2)}`,
      `所需 Eb/N0 = 10lg γ = ${fixed(needDb, 2)} dB，余量 ${fixed(margin, 2)} dB`,
    ],
    readouts: [
      {
        label: "理论误码率",
        value: pe.toExponential(2),
        hint: "2PSK，Q(√(2γ))",
        answer: true,
        warn: failed,
      },
      {
        label: "达到目标所需",
        value: `${fixed(needDb, 2)} dB`,
        hint: `反解 Q⁻¹(${target.toExponential(0)})`,
        answer: true,
      },
      {
        label: "当前 Eb/N0",
        value: `${fixed(ebn0, 1)} dB`,
        hint: "题面给的每比特信噪比",
      },
      {
        label: "余量",
        value: `${fixed(margin, 2)} dB`,
        hint: "当前减所需",
        warn: failed,
      },
    ],
    conclusion: failed
      ? `实测 ${pe.toExponential(2)} 比目标 ${target.toExponential(0)} 差，还差 ${fixed(-margin, 2)} dB 才能达标——要么加功率，要么换更省比特的方案。`
      : `${pe.toExponential(2)} 已经压到目标 ${target.toExponential(0)} 之下，还剩 ${fixed(margin, 2)} dB 余量。`,
    failed,
  };
}

export type KnowledgeModelKind =
  | "nf-cascade"
  | "coherence-band"
  | "doppler-spread"
  | "friis-loss"
  | "shadow-outage"
  | "equalizer-taps"
  | "diversity-gain"
  | "thermal-noise"
  | "proc-sigma"
  | "proc-ensemble"
  | "proc-drift"
  | "proc-acf"
  | "proc-gauss"
  | "proc-rayleigh"
  | "proc-white"
  | "proc-filter"
  | "walsh-orth"
  | "pll-noise"
  | "pll-detect"
  | "costas-ambiguity"
  | "spectrum"
  | "equalizer"
  | "partial-response"
  | "band-width"
  | "band-ask"
  | "band-gain"
  | "band-dpsk"
  | "qam-bandwidth"
  | "qam-penalty"
  | "qam-mc"
  | "match-wave"
  | "match-rho"
  | "match-filter"
  | "match-ber"
  | "quant-step"
  | "compand-gain"
  | "pcm-rate"
  | "dpcm-gain"
  | "ham-bucket"
  | "ham-miscorrect"
  | "ham-silent"
  | "info-sample"
  | "entropy-peak"
  | "bsc-mutual"
  | "nyquist-band"
  | "snr-unit"
  | "quant-ceiling"
  | "shannon-limit"
  | "rate-ber"
  | "quant-noise"
  | "tdm-load"
  | "hold-aperture"
  | "ham-interleave"
  | "ham-rate"
  | "parity-check"
  | "ofdm-papr"
  | "band-efficiency"
  | "cp-cost"
  | "decide-threshold"
  | "rx-bandwidth"
  | "integrate-window"
  | "am-index"
  | "dsb-ssb"
  | "envelope-rc"
  | "carson"
  | "fm-gain"
  | "preemphasis"
  | "fm-threshold"
  | "am-vs-fm"
  | "line-code"
  | "nyquist-isi"
  | "baseband-ber"
  | "coherent-gap"
  | "mfsk-band"
  | "qpsk-gap"
  | "sig-energy"
  | "sig-power"
  | "sig-psd"
  | "sig-auto"
  | "sig-narrow"
  | "sig-sidelobe"
  | "sig-line"
  | "sig-conv"
  | "crc-burst"
  | "seq-init"
  | "seq-primitive"
  | "gold-family"
  | "cdma-capacity"
  | "frame-sync"
  | "timing-loss"
  | "carrier-loop"
  | "radio-horizon"
  | "noise-temp"
  | "link-budget"
  | "sample-spec"
  | "code-distance"
  | "rate-budget"
  | "ber-answer"
  | "block-cyclic"
  | "linecode-waveform"
  | "power-link"
  | "random-process"
  | "analog-mod"
  | "barker-sync"
  | "convolutional-code"
  | "baseband-response"
  | "signal-spectrum"
  | "phase-map"
  | "sync-error"
  | "pn-sequence"
  | "ook-threshold"
  | "bw-rolloff";

/** 十四类知识点各自要显示的滑块：不出现在章参数表里，只在这些入口出现。 */
export const KNOWLEDGE_CONTROLS: Record<KnowledgeModelKind, CourseParam[]> = {
  "block-cyclic": [kpBnParam, kpBkParam, kpBeParam],
  "linecode-waveform": [kpBitsParam, kpLenParam, kpCodeParam, kpDiffParam, kpLineBaudParam],
  "power-link": [kpPlPtParam, kpPlAParam, kpPlGtParam, kpPlGrParam, kpPlFParam, kpPlDParam, kpPlTParam, kpPlBParam, kpPlNfParam],
  "random-process": [kpRpMuParam, kpRpSigmaParam, kpRpAParam, kpRpBParam, kpRpModeParam, kpRpRcParam, kpRpBandParam, kpRpN0Param, kpRpSParam],
  "analog-mod": [kpAmTypeParam, kpAmCarrierParam, kpAmIndexParam, kpAmAudioParam, kpAmLoadParam, kpAmFreqParam, kpAmDevParam, kpAmNoiseParam, kpAmChanParam],
  "barker-sync": [kpBarkerLenParam, kpBarkerErrParam, kpBarkerPeParam, kpBarkerThrParam, kpBarkerWinParam],
  "convolutional-code": [kpConvNParam, kpConvBitsParam, kpConvLenParam, kpConvReqParam],
  "baseband-response": [kpBbShapeParam, kpBbBandParam, kpBbAlphaParam, kpBbSymParam],
  "bw-rolloff": [kpBwRateParam, kpBwOrderParam, kpRolloffParam, kpChanBwParam],
  "signal-spectrum": [kpSpecWaveParam, kpSpecAmpParam, kpSpecFreqParam, kpSpecTauParam, kpSpecPeriodParam],
  "sync-error": [kpSyncEbn0Param, kpSyncEpsParam, kpSyncPhiParam, kpSyncAlphaParam],
  "pn-sequence": [kpPnOrderParam, kpPnTapsParam, kpPnInitParam, kpPnShiftParam],
  "nf-cascade": [kpNfBasisParam],
  "coherence-band": [kpDelayParam, kpSymRateParam],
  "doppler-spread": [kpSpeedParam, kpFrameParam],
  "friis-loss": [kpDistParam, kpFreqParam, kpFriisBasisParam],
  "shadow-outage": [kpShadowSigmaParam, kpMarginParam],
  "equalizer-taps": [kpDelayParam, kpSymRateParam],
  "diversity-gain": [kpBranchParam],
  "thermal-noise": [kpNoiseBandParam, kpTnBasisParam],
  spectrum: [symbolRateParam, alphaParam],
  equalizer: [echoParam, tapsParam],
  "partial-response": [responseParam, eyeSnrParam],
  "band-width": [bandSchemeParam, bandSymbolRateParam],
  "band-ask": [bandEbn0Param, bandThresholdParam],
  "band-gain": [bandSchemeParam, bandEbn0Param],
  "band-dpsk": [bandEbn0Param],
  "qam-bandwidth": [qamAlphaParam],
  "qam-penalty": [qamModParam],
  "qam-mc": [qamEbn0Param, qamModParam],
  "match-wave": [matchWaveParam, matchEbn0Param],
  "match-rho": [matchWaveParam, matchDtParam],
  "match-filter": [matchWaveParam, matchFilterParam],
  "match-ber": [matchEbn0Param],
  "quant-step": [bitsParam],
  "compand-gain": [compandParam, bitsParam],
  "pcm-rate": [fsParam, bitsParam],
  "dpcm-gain": [spcParam, bitsParam],
  "ham-bucket": [hamLevelParam, hamErrorsParam],
  "ham-miscorrect": [hamLevelParam, hamErrorsParam],
  "ham-silent": [hamLevelParam, hamErrorsParam],
  "walsh-orth": [worderParam, wcodeParam],
  "pll-noise": [pllGainParam, noiseWideParam],
  "pll-detect": [pllGainParam, pllNoiseParam],
  "costas-ambiguity": [costasKParam, pllThetaParam],
  "info-sample": [infoProbParam, infoSampleParam, infoBasisParam],
  "entropy-peak": [kpSymParam, infoProbParam],
  "bsc-mutual": [kpQParam],
  "nyquist-band": [kpRateParam, kpBwParam],
  "snr-unit": [kpSnrParam, kpBwParam, kpRateParam, kpUnitParam],
  "quant-ceiling": [bitsParam],
  "shannon-limit": [kpBwParam, kpSnrParam, kpRateParam],
  "rate-ber": [kpSnrParam, kpBwParam, kpRateParam],
  "quant-noise": [bitsParam, kpAmpParam],
  "tdm-load": [fsParam, bitsParam, kpMuxParam],
  "hold-aperture": [kpHoldParam],
  "ham-interleave": [hamLevelParam, kpInterParam, kpBurstParam],
  "ham-rate": [hamLevelParam],
  "parity-check": [kpErrParam],
  "ofdm-papr": [kpSubsParam],
  "band-efficiency": [qamModParam, alphaParam],
  "cp-cost": [kpCpParam],
  "decide-threshold": [kpOffParam],
  "rx-bandwidth": [kpRxBandParam],
  "integrate-window": [kpWinParam],
  "am-index": [mParam],
  "dsb-ssb": [kpBandBasisParam],
  "envelope-rc": [kpRcParam],
  carson: [betaParam, kpCarsonBasisParam],
  "fm-gain": [betaParam, kpGainBasisParam],
  preemphasis: [kpPreParam],
  "fm-threshold": [betaParam, snrParam],
  "am-vs-fm": [mParam, betaParam, snrParam],
  "line-code": [kpLineCodeParam],
  "nyquist-isi": [kpNyqBandParam, kpBaudParam],
  "baseband-ber": [kpEbn0Param, kpPolarParam],
  "coherent-gap": [kpEbn0Param, kpDetParam],
  "mfsk-band": [kpMfsmParam, kpBitRateParam],
  "qpsk-gap": [kpEbn0Param, kpQpskBasisParam],
  "sig-energy": [kpEnergyBasisParam, tauParam, shapeParam],
  "sig-power": [kpPowerBasisParam, tauParam, shapeParam],
  "sig-psd": [kpPsdBasisParam, tauParam, shapeParam],
  "sig-auto": [kpAutoBasisParam, tauParam, shapeParam],
  "sig-narrow": [tauParam, shapeParam],
  "sig-sidelobe": [shapeParam, tauParam],
  "sig-line": [kpLineBasisParam, tauParam],
  "sig-conv": [kpConvBasisParam, tauParam, shapeParam],
  "proc-sigma": [procKindParam, procTimeParam, procCountParam],
  "proc-ensemble": [procKindParam, procTimeParam, procCountParam],
  "proc-drift": [procKindParam, procTimeParam],
  "proc-acf": [procKindParam, procTimeParam],
  "proc-gauss": [procKindParam, procTimeParam],
  "proc-rayleigh": [rayleighBasisParam],
  "proc-white": [procKindParam, procTimeParam],
  "proc-filter": [filterBasisParam, procTimeParam],
  "crc-burst": [kCrcBitsParam, kCrcBurstParam],
  "seq-init": [kSeqInitParam],
  "seq-primitive": [kSeqPolyParam],
  "gold-family": [kGoldOrderParam],
  "cdma-capacity": [kSfParam, kUsersParam],
  "frame-sync": [kSyncBitsParam],
  "timing-loss": [kBitErrParam],
  "carrier-loop": [kLoopKindParam],
  "radio-horizon": [kpH1Param, kpH2Param, kpReqDistParam, kpRefrParam],
  "noise-temp": [kpT0Param, kpNfDbParam, kpLinkBwParam, kpTeqBasisParam],
  "link-budget": [
    kpPtParam,
    kpDistParam,
    kpFreqParam,
    kpLinkBwParam,
    kpNfDbParam,
    kpBudgetBasisParam,
  ],
  "sample-spec": [kpFmaxParam, kpFsParam],
  "code-distance": [kpDminParam, kpCodeErrParam],
  "rate-budget": [kpFsParam, bitsParam, kpMuxParam, kpCodeRateParam],
  "ber-answer": [kpEbn0Param, kpTargetParam],
  "ook-threshold": [kpOokAmpParam, kpOokSigmaParam, kpOokPriorParam],
  "phase-map": [kpPmBitsParam, kpPmModeParam, kpPmGrayParam],
};

/**
 * 十四个知识点模型的入口（第 6 章三条、第 7 章四条、第 8 章三条、第 9 章四条）。
 *
 * 章那层（第 6 章）仍是 4 个参数 + `computeEye`，一条都没动；这里的三个模型是
 * 「同一章里更细的一屏」——参数由知识点自己带（`controls`），读数与反例由这里出。
 */
function missingModelView(kind: string): CourseView {
  return {
    series: [{ name: "没有模型", color: "#94a3b8", points: [[0, 0]] }],
    xLabel: "—",
    yLabel: "—",
    readouts: [{ label: "题型", value: kind, hint: "注册表里有这个 model，但 computeKnowledgePoint 不认识它" }],
    conclusion: `题型「${kind}」还没有对应的计算模型：这是注册表或分支写错了，不是这一页本来就这样。`,
    failed: true,
  };
}

export function computeKnowledgePoint(
  kind: KnowledgeModelKind,
  params: Record<string, number>,
): CourseView {
  if (kind === "spectrum") return computeSpectrum(params);
  if (kind === "equalizer") return computeEqualizer(params);
  if (kind === "partial-response") return computePartialResponse(params);
  if (kind === "band-width") return computeBandWidth(params);
  if (kind === "band-ask") return computeAskGain(params);
  if (kind === "band-gain") return computeBandGain(params);
  if (kind === "band-dpsk") return computeDpsk(params);
  if (kind === "qam-bandwidth") return computeRolloffBw(params);
  if (kind === "qam-penalty") return computeQamPenalty(params);
  if (kind === "qam-mc") return computeQamMonteCarlo(params);
  if (kind === "match-wave") return computeMatchWave(params);
  if (kind === "match-rho") return computeMatchRho(params);
  if (kind === "match-filter") return computeMatchFilter(params);
  if (kind === "match-ber") return computeMatchBer(params);
  if (kind === "quant-step") return computeQuantStep(params);
  if (kind === "compand-gain") return computeCompandGain(params);
  if (kind === "pcm-rate") return computePcmRate(params);
  if (kind === "dpcm-gain") return computeDpcmGain(params);
  if (kind === "ham-bucket") return computeHamBucket(params);
  if (kind === "ham-miscorrect") return computeHamMiscorrect(params);
  if (kind === "ham-silent") return computeHamSilent(params);
  if (kind === "pll-noise") return computePllNoise(params);
  if (kind === "pll-detect") return computePllDetect(params);
  if (kind === "costas-ambiguity") return computeCostasAmbiguity(params);
  if (kind === "info-sample") return computeInfoSample(params);
  if (kind === "entropy-peak") return computeEntropyPeak(params);
  if (kind === "bsc-mutual") return computeBscMutual(params);
  if (kind === "nyquist-band") return computeNyquistBand(params);
  if (kind === "snr-unit") return computeSnrUnit(params);
  if (kind === "quant-ceiling") return computeQuantCeiling(params);
  if (kind === "shannon-limit") return computeShannonLimit(params);
  if (kind === "rate-ber") return computeRateReliability(params);
  if (kind === "quant-noise") return computeQuantNoise(params);
  if (kind === "tdm-load") return computeTdmLoad(params);
  if (kind === "hold-aperture") return computeHoldAperture(params);
  if (kind === "ham-interleave") return computeInterleave(params);
  if (kind === "ham-rate") return computeCodeRate(params);
  if (kind === "parity-check") return computeParityCheck(params);
  if (kind === "ofdm-papr") return computeOfdmPapr(params);
  if (kind === "band-efficiency") return computeBandEfficiency(params);
  if (kind === "cp-cost") return computeCpCost(params);
  if (kind === "decide-threshold") return computeDecisionThreshold(params);
  if (kind === "rx-bandwidth") return computeRxBandwidth(params);
  if (kind === "integrate-window") return computeIntegrateWindow(params);
  if (kind === "am-index") return computeAmIndex(params);
  if (kind === "dsb-ssb") return computeDsbSsb(params);
  if (kind === "envelope-rc") return computeEnvelopeRc(params);
  if (kind === "carson") return computeCarson(params);
  if (kind === "fm-gain") return computeFmGain(params);
  if (kind === "preemphasis") return computePreemphasis(params);
  if (kind === "fm-threshold") return computeFmThreshold(params);
  if (kind === "am-vs-fm") return computeAmVsFm(params);
  if (kind === "line-code") return computeLineCode(params);
  if (kind === "nyquist-isi") return computeNyquistIsi(params);
  if (kind === "baseband-ber") return computeBasebandBer(params);
  if (kind === "coherent-gap") return computeCoherentGap(params);
  if (kind === "mfsk-band") return computeMfskBand(params);
  if (kind === "qpsk-gap") return computeQpskGap(params);
  if (kind === "sig-energy") return computeSigEnergy(params);
  if (kind === "sig-power") return computeSigPower(params);
  if (kind === "sig-psd") return computeSigPsd(params);
  if (kind === "sig-auto") return computeSigAuto(params);
  if (kind === "sig-narrow") return computeSigNarrow(params);
  if (kind === "sig-sidelobe") return computeSigSidelobe(params);
  if (kind === "sig-line") return computeSigLine(params);
  if (kind === "sig-conv") return computeSigConv(params);
  if (kind === "proc-sigma") return computeProcSigma(params);
  if (kind === "proc-ensemble") return computeProcEnsemble(params);
  if (kind === "proc-drift") return computeProcDrift(params);
  if (kind === "proc-acf") return computeProcAcf(params);
  if (kind === "proc-gauss") return computeProcGauss(params);
  if (kind === "proc-rayleigh") return computeProcRayleigh(params);
  if (kind === "proc-white") return computeProcWhite(params);
  if (kind === "proc-filter") return computeProcFilter(params);

  if (kind === "nf-cascade") return computeNoiseFigure(params);
  if (kind === "coherence-band") return computeCoherenceBand(params);
  if (kind === "doppler-spread") return computeDopplerSpread(params);
  if (kind === "friis-loss") return computeFriisLoss(params);
  if (kind === "shadow-outage") return computeShadowOutage(params);
  if (kind === "equalizer-taps") return computeEqualizerTaps(params);
  if (kind === "diversity-gain") return computeDiversityGain(params);
  if (kind === "thermal-noise") return computeThermalNoise(params);
  if (kind === "crc-burst") return computeCrcBurst(params);
  if (kind === "seq-init") return computeSeqInit(params);
  if (kind === "seq-primitive") return computeSeqPrimitive(params);
  if (kind === "gold-family") return computeGoldFamily(params);
  if (kind === "cdma-capacity") return computeCdmaCapacity(params);
  if (kind === "frame-sync") return computeFrameSync(params);
  if (kind === "timing-loss") return computeTimingLoss(params);
  if (kind === "carrier-loop") return computeCarrierLoop(params);
  if (kind === "radio-horizon") return computeRadioHorizon(params);
  if (kind === "noise-temp") return computeNoiseTemperature(params);
  if (kind === "link-budget") return computeLinkBudget(params);
  if (kind === "sample-spec") return computeSampleSpec(params);
  if (kind === "code-distance") return computeCodeDistance(params);
  if (kind === "rate-budget") return computeRateBudget(params);
  if (kind === "ber-answer") return computeBerAnswer(params);
  if (kind === "block-cyclic") return computeBlockCyclic(params);
  if (kind === "linecode-waveform") return computeLinecodeWaveform(params);
  if (kind === "power-link") return computePowerLink(params);
  if (kind === "random-process") return computeRandomProcess(params);
  if (kind === "analog-mod") return computeAnalogMod(params);
  if (kind === "barker-sync") return computeBarkerSync(params);
  if (kind === "convolutional-code") return computeConvCode(params);
  if (kind === "baseband-response") return computeBasebandResponse(params);
  if (kind === "sync-error") return computeSyncError(params);
  if (kind === "ook-threshold") return computeOokThreshold(params);
  if (kind === "phase-map") return computePhaseMap(params);
  if (kind === "pn-sequence") return computePnSequence(params);
  if (kind === "signal-spectrum") return computeSignalSpectrum(params);
  if (kind === "bw-rolloff") return computeRolloffBandwidth(params);
  if (kind === "walsh-orth") return computeWalshOrth(params);
  return missingModelView(kind);
}

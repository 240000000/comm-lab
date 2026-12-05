import { orderLabel } from "../core/qam.ts";

/**
 * 「这一屏」的现场：课程页把当前章、知识点、滑块与读数登记进来，
 * 助教问模型时带上它们，讲解才落在用户眼前这张图上，而不是一段通用的定义。
 *
 * 只存一份、只在内存里：课程页卸载（换页）就清空，避免把上一屏的数字
 * 当成这一屏的。没有这一屏（首页、题库、实验台）时读到 null，提示词退回原样。
 */

export type ScreenParam = {
  label: string;
  /** 已经格式化的值：离散档位是选项文字，连续量带单位。 */
  value: string;
};

export type ScreenReadout = {
  label: string;
  value: string;
};

/** 这一屏那张图长什么样：横纵轴和曲线名，讲解时能指着图说。 */
export type ScreenFigure = {
  xLabel: string;
  yLabel: string;
  series: string[];
};

export type ScreenContext = {
  no: number;
  title: string;
  params: ScreenParam[];
  readouts: ScreenReadout[];
  /** 这一屏的结论句；课程页会随参数重算，换来的是「对着图说的那句话」。 */
  conclusion?: string;
  /** 这一屏的图；没有图（比如纯表格页）时省略。 */
  figure?: ScreenFigure;
};

let current: ScreenContext | null = null;

export function setScreenContext(context: ScreenContext | null): void {
  current = context;
}

export function getScreenContext(): ScreenContext | null {
  return current;
}

/** QAM 实验台登记：滑块是阶数、信噪比和样本量，读数是两条误码率。 */
export function qamScreenContext(
  order: number,
  snrDb: number,
  sampleBits: number,
  ber: string,
  ser: string,
  figure?: ScreenFigure,
): ScreenContext {
  return {
    no: 0,
    title: "QAM 星座实验台",
    params: [
      { label: "调制阶数", value: orderLabel(order) },
      { label: "信噪比", value: `${snrDb} dB` },
      { label: "比对的比特数", value: sampleBits.toLocaleString("en-US") },
    ],
    readouts: [
      { label: "误码率", value: ber },
      { label: "误符号率", value: ser },
    ],
    figure,
  };
}

/**
 * 通用实验台登记：哪一屏、哪些控件、哪几条读数。
 * 实验台没有章节号，no 统一记 0，标题就是页面标题。
 */
export function labScreenContext(
  title: string,
  params: ScreenParam[],
  readouts: ScreenReadout[],
  figure?: ScreenFigure,
): ScreenContext {
  return { no: 0, title, params, readouts, figure };
}

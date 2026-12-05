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

export type ScreenContext = {
  no: number;
  title: string;
  params: ScreenParam[];
  readouts: ScreenReadout[];
  /** 这一屏的结论句；课程页会随参数重算，换来的是「对着图说的那句话」。 */
  conclusion?: string;
};

let current: ScreenContext | null = null;

export function setScreenContext(context: ScreenContext | null): void {
  current = context;
}

export function getScreenContext(): ScreenContext | null {
  return current;
}

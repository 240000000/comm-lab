import type { PackParam, PackPoint } from "./schema.ts";

export type InteractionKind = "drag-marker" | "matrix-probe" | "bit-flip" | "compare" | "sweep";

export interface PointInteraction {
  kind: InteractionKind;
  /** drag-marker 时，竖线绑定的参数。 */
  param?: string;
  /** 这一屏自己的操作提示；同一类交互也按内容写不同的话。 */
  hint: string;
  /** 顶部那枚标签，例如「拖标记线」「并排对照」。 */
  label: string;
  /** compare 类：这一屏默认是否展开对照档。 */
  compareDefault?: boolean;
}

export function snapParam(param: PackParam, value: number): number {
  const steps = Math.round((value - param.min) / param.step);
  const snapped = param.min + steps * param.step;
  const clamped = Math.min(param.max, Math.max(param.min, snapped));
  return Number(clamped.toFixed(6));
}

function short(text: string, limit = 42): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > limit ? `${clean.slice(0, limit)}…` : clean;
}

export function interactionOf(point: PackPoint, packId = ""): PointInteraction {
  if (point.figure.matrix) {
    return {
      kind: "matrix-probe",
      hint: `点表格里的格子：看「${point.title}」这一格属于哪一行、哪一列，以及格里的数。`,
      label: "矩阵探针",
    };
  }

  if ((point.figure.sequences ?? []).length > 0) {
    return {
      kind: "bit-flip",
      hint: `点下面任意一位：先看它是 0 还是 1；再改初态或抽头，看整条「${short(point.title)}」怎么变。`,
      label: "点比特",
    };
  }

  const marker = point.figure.markerX;
  const param = marker ? point.params.find((one) => one.key === marker) : undefined;
  if (param) {
    const answer = point.readouts.find((one) => one.answer)?.label ?? point.readouts[0]?.label ?? "读数";
    return {
      kind: "drag-marker",
      param: param.key,
      hint: `在图上左右拖竖线，直接改「${param.label}」；看「${short(point.title, 18)}」里的「${answer}」怎么变。`,
      label: "拖标记线",
    };
  }

  if (point.fail && point.params.length >= 2) {
    const where =
      packId === "image"
        ? "把「原图」和「处理坏了」的结果并排看"
        : packId === "circuit"
          ? "把正常工作和「工作点拖坏」的波形并排看"
          : "把默认档和「让它失效」档并排看";
    return {
      kind: "compare",
      hint: `${where}：${short(point.fail.note)}`,
      label: "并排对照",
      compareDefault: point.no % 2 === 0,
    };
  }

  const first = point.params[0];
  return {
    kind: "sweep",
    hint: first
      ? `点「扫一遍」，让「${first.label}」从最小走到最大，看第 ${point.no} 屏「${short(point.title, 18)}」的读数怎么走。`
      : `点「扫一遍」，看这一屏从最小到最大时曲线怎么走。`,
    label: "自动扫一遍",
  };
}

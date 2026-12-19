/**
 * 课堂模式：把一屏知识点派生为一节可播放的短课（纯函数，不碰 DOM）。
 *
 * 借鉴 OpenMAIC 的课堂节拍（读题 → 动手 → 反例 → 结论 → 理论 → 同学一问），
 * 但不接任何模型：每一步的旁白与参数都来自内容包已有字段（question / handsOn /
 * fail / conclusion / theory / hardware），读数由引擎现算。任何按交换格式导入的
 * 包，只要字段合法，就能直接「开讲」——通用性不用另做一套。
 */
import { defaultsOf, failPresetOf, viewOfPoint } from "../content/engine.ts";
import type { PackPoint } from "../content/schema.ts";
import type { CourseView } from "../core/course.ts";
import { peerAskOf, type PeerAsk } from "./peerAsk.ts";

export type LessonStepKind = "question" | "hint" | "counterexample" | "conclusion" | "theory" | "ask";

export type LessonChange = {
  key: string;
  label: string;
  from: number;
  to: number;
};

export type LessonStep = {
  kind: LessonStepKind;
  /** 步骤条上的短标题（两个字）。 */
  title: string;
  /** 旁白 / 正文：这一步要说的话。 */
  speech: string;
  /** 这一步把参数切到哪一档（完整参数组）。 */
  params: Record<string, number>;
  /** 这一步是否处于反例（判据报红）档。 */
  failed: boolean;
  /** 这一步顺手指出的一条读数（`标签 = 值`），没有就不指。 */
  readout?: string;
  /** 这一步改了哪些参数（反例步才有）。 */
  changes?: LessonChange[];
  /** 同学一问（只挂在 kind = ask 的步骤上）。 */
  ask?: PeerAsk | null;
};

/** 挑一条读数当「此刻盯这里」：反例步优先 warn，否则优先 answer。 */
function pickReadout(view: CourseView, preferWarn: boolean): string | undefined {
  const pool = preferWarn ? view.readouts.filter((one) => one.warn) : view.readouts;
  const target = pool.find((one) => one.answer) ?? pool[0];
  return target ? `${target.label} = ${target.value}` : undefined;
}

/**
 * 一屏的课堂脚本：4–6 步。
 *
 * 1. 读题（question）
 * 2. 动手（handsOn 第一条，没有就给一句通用提示）
 * 3. 反例（有 fail 才有：切到 failPreset，读数报红，说明为什么坏）
 * 4. 结论（回默认档，念 conclusion；读数已换成当前值）
 * 5. 理论（有 theory 才出：定义 / 公式 / 量级 / 硬件约束）
 * 6. 同学一问（peerAskOf 有才出）
 */
export function lessonSteps(point: PackPoint): LessonStep[] {
  const base = defaultsOf(point);
  const baseView = viewOfPoint(point, base);
  const steps: LessonStep[] = [];

  steps.push({
    kind: "question",
    title: "读题",
    speech: point.question,
    params: base,
    failed: baseView.failed,
    readout: pickReadout(baseView, false),
  });

  const hint = point.handsOn?.[0]?.trim();
  steps.push({
    kind: "hint",
    title: "动手",
    speech: hint ? `先动手看一眼：${hint}` : "先拖一下右边的参数，盯住读数怎么变。",
    params: base,
    failed: baseView.failed,
    readout: pickReadout(baseView, false),
  });

  if (point.fail) {
    const failParams = failPresetOf(point);
    const failView = viewOfPoint(point, failParams);
    const changes: LessonChange[] = [];
    for (const param of point.params) {
      const from = base[param.key] ?? param.default;
      const to = failParams[param.key] ?? from;
      if (to !== from) changes.push({ key: param.key, label: param.label, from, to });
    }
    const move = changes.map((one) => `「${one.label}」从 ${one.from} 调到 ${one.to}`).join("、");
    const failReadout = pickReadout(failView, true);
    steps.push({
      kind: "counterexample",
      title: "反例",
      speech: `${move ? `把${move}，` : "把它拧到失效那一档，"}这一屏就会变红：${point.fail.note}${
        failReadout ? `此时 ${failReadout}。` : ""
      }`,
      params: failParams,
      failed: failView.failed,
      readout: failReadout,
      changes,
    });
  }

  steps.push({
    kind: "conclusion",
    title: "结论",
    speech: baseView.conclusion,
    params: base,
    failed: baseView.failed,
    readout: pickReadout(baseView, false),
  });

  if (point.theory) {
    const tidy = (text: string) => text.trim().replace(/[。；;]+$/u, "");
    const parts: string[] = [];
    if (point.theory.definition?.trim()) parts.push(`定义：${tidy(point.theory.definition)}`);
    if (point.theory.formula?.trim()) parts.push(`公式：${tidy(point.theory.formula)}`);
    if (point.theory.magnitude?.trim()) parts.push(`量级：${tidy(point.theory.magnitude)}`);
    if (point.hardware?.constraint?.trim()) parts.push(`硬件：${tidy(point.hardware.constraint)}`);
    if (parts.length > 0) {
      steps.push({
        kind: "theory",
        title: "理论",
        speech: `${parts.join("；")}。`,
        params: base,
        failed: baseView.failed,
      });
    }
  }

  const ask = peerAskOf(point);
  if (ask) {
    steps.push({
      kind: "ask",
      title: "同学问",
      speech: ask.question,
      params: base,
      failed: baseView.failed,
      ask,
    });
  }

  return steps;
}

/** 一节短课里所有要念的字（导出/复制讲稿用）。 */
export function lessonScript(point: PackPoint): string {
  return lessonSteps(point)
    .map((step, index) => `${index + 1}. 【${step.title}】${step.speech}`)
    .join("\n");
}

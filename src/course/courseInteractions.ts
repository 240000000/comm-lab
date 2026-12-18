import type { CourseChapter, CourseView } from "../core/course.ts";
import type { KnowledgePoint } from "./knowledge.ts";

export type CourseInteractionKind = "drag-marker" | "compare" | "sweep";

export interface CourseInteraction {
  kind: CourseInteractionKind;
  param?: string;
  label: string;
  hint: string;
  compareDefault?: boolean;
}

const DRAG_PARAM: Record<number, string> = { 11: "errors", 12: "tau" };
const SWEEP_CHAPTERS = new Set([1, 2, 3, 10]);

export function snapCourseParam(
  param: { min: number; max: number; step: number },
  value: number,
): number {
  const steps = Math.round((value - param.min) / param.step);
  const snapped = param.min + steps * param.step;
  return Number(Math.min(param.max, Math.max(param.min, snapped)).toFixed(6));
}

function short(text: string, limit = 36): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > limit ? `${clean.slice(0, limit)}…` : clean;
}

export function courseInteractionOf(
  chapter: CourseChapter,
  point: KnowledgePoint | null,
  view: CourseView | null,
): CourseInteraction {
  const title = point?.title ?? chapter.title;
  const controls = point?.controls ?? chapter.params;
  const dragKey = DRAG_PARAM[chapter.no];
  if (dragKey && view?.markerX !== undefined) {
    const param = controls.find((one) => one.key === dragKey);
    if (param) {
      return {
        kind: "drag-marker",
        param: dragKey,
        label: "拖标记线",
        hint: `在图上左右拖竖线，直接改「${param.label}」；看「${short(title, 18)}」的读数怎么变。`,
      };
    }
  }

  if (!SWEEP_CHAPTERS.has(chapter.no)) {
    return {
      kind: "compare",
      label: "并排对照",
      hint: `把「${short(title, 18)}」的默认档和失效档并排看：${short(point?.failNote ?? "把前提拆掉，读数会变红。")}`,
      compareDefault: chapter.no % 2 === 0,
    };
  }

  const first = controls[0];
  return {
    kind: "sweep",
    label: "自动扫一遍",
    hint: first
      ? `点「扫一遍」，让「${first.label}」从最小走到最大，看「${short(title, 18)}」怎么变。`
      : `点「扫一遍」，看「${short(title, 18)}」从最小到最大时怎么变。`,
  };
}

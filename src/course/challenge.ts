/** 章节/课包挑战题：直接考核内容包里标了 answer 的读数，题目从当前 JSON 现算。 */

import type { CoursePack, PackPoint } from "../content/schema.ts";
import { viewOfPoint } from "../content/engine.ts";
import { hintText } from "../core/course.ts";

export type ChallengeQuestion = {
  pointId: string;
  title: string;
  question: string;
  label: string;
  valueText: string;
  unit: string;
  value: number;
  tolerance: number;
  hint?: string;
  conclusion: string;
};

const NUMBER = /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/i;

/** 读数的值串形如 "1.125 W" / "50.0 μs" / "2.5e-4 s"；拆出数字和单位。 */
export function splitReadoutValue(valueText: string): { value: number; unit: string } | null {
  const match = NUMBER.exec(valueText.trim());
  if (!match || match.index !== 0) return null;
  const value = Number(match[0]);
  if (!Number.isFinite(value)) return null;
  return { value, unit: valueText.trim().slice(match[0].length).trim() };
}

export function judgeChallenge(question: ChallengeQuestion, input: string): "empty" | "right" | "wrong" {
  const text = input.trim().replace(/,/g, "");
  if (!text) return "empty";
  const value = Number(text);
  if (!Number.isFinite(value)) return "wrong";
  return Math.abs(value - question.value) <= question.tolerance ? "right" : "wrong";
}

function questionOf(point: PackPoint): ChallengeQuestion | null {
  let view;
  try {
    view = viewOfPoint(point);
  } catch {
    return null;
  }
  for (const readout of view.readouts) {
    if (!readout.answer) continue;
    const parts = splitReadoutValue(readout.value);
    if (!parts) continue;
    const question: ChallengeQuestion = {
      pointId: point.id,
      title: point.title,
      question: point.question,
      label: readout.label,
      valueText: readout.value,
      unit: parts.unit,
      value: parts.value,
      tolerance: Math.max(Math.abs(parts.value) * 0.02, 1e-9),
      conclusion: view.conclusion,
    };
    const hint = hintText(readout.hint);
    if (hint) question.hint = hint;
    return question;
  }
  return null;
}

/**
 * 从一个课包里挑 count 道挑战题：每个知识点最多一题，默认取它的 answer 读数。
 * 顺序由传入的 random 决定，测试里给固定随机数就能复现。
 */
export function challengeQuestions(
  pack: CoursePack,
  count = 5,
  random: (() => number) | null = Math.random,
): ChallengeQuestion[] {
  const pool: ChallengeQuestion[] = [];
  for (const point of pack.points) {
    const one = questionOf(point);
    if (one) pool.push(one);
  }
  const pick = random ?? (() => 0.5);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(pick() * (i + 1));
    const swap = pool[i];
    pool[i] = pool[j];
    pool[j] = swap;
  }
  return pool.slice(0, Math.max(0, count));
}

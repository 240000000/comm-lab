/**
 * 同学一问：从这一屏的反例档派生一句同伴提问，不接任何模型。
 *
 * 借鉴 OpenMAIC 的「AI 同学」角色，但做成确定性的：题干只挪一个参数
 * （默认档 → 失效档），三个选项里只有一个是这一屏真会发生的（判据报红），
 * 对错由这一屏自己的 `fail.when` 说了算，不靠模型打分。
 */
import { defaultsOf, failPresetOf } from "../content/engine.ts";
import type { PackPoint } from "../content/schema.ts";

export type PeerAsk = {
  question: string;
  /** 三个选项：一个是这一屏真的会发生的，两个是常见错觉。 */
  choices: string[];
  /** 正确选项下标。 */
  answer: number;
  /** 答完给的那句原由（取自 fail.note）。 */
  explain: string;
};

/** 数字写法：整数不带小数点，小数最多三位，免得「0.35000000000000003」。 */
function numText(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)));
}

/** 把 fail.note 压到 42 字以内，放进选项里不撑破一行。 */
function shortNote(note: string): string {
  const clean = note.trim().replace(/\s+/g, " ");
  return clean.length > 42 ? `${clean.slice(0, 41)}…` : clean;
}

/**
 * 给一屏生成「同学一问」；没写反例或找不到被改动的参数时返回 null。
 *
 * 正确选项的位置按 id 的字符和旋转（同一屏永远同一位置，不同屏不总在 A）。
 */
export function peerAskOf(point: PackPoint): PeerAsk | null {
  const fail = point.fail;
  if (!fail) return null;
  const base = defaultsOf(point);
  const failParams = failPresetOf(point);
  const changed =
    point.params.find((param) => (failParams[param.key] ?? base[param.key]) !== base[param.key]) ??
    point.params.find((param) => param.key in fail.params);
  if (!changed) return null;
  const from = base[changed.key] ?? changed.default;
  const to = failParams[changed.key] ?? from;
  const unit = changed.unit ?? "";
  const question = `同学问：如果把「${changed.label}」从 ${numText(from)}${unit} 调到 ${numText(to)}${unit}，这一屏会怎么样？`;

  const right = `读数报红：${shortNote(fail.note)}`;
  const wrongs = ["读数照常，只是数值小一点", "曲线会整个消失，界面变空白"];
  let slot = 0;
  for (const char of point.id) slot = (slot * 31 + (char.codePointAt(0) ?? 0)) % 3;
  const choices = [...wrongs];
  choices.splice(slot, 0, right);
  return { question, choices, answer: slot, explain: fail.note };
}

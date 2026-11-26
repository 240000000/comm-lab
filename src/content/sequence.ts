import { evaluateExpr } from "./expr.ts";

/** 序列画法：把「码表/比特流」变成一条 0/1（或 ±1）的曲线，纯 JSON 可声明。 */
export type SequenceKind = "bits" | "lfsr" | "walsh";

export interface PackSequence {
  label: string;
  kind: SequenceKind;
  /** kind=bits：字面比特串，只允许 0/1，长度 1..64 */
  bits?: string;
  /** kind=lfsr：反馈抽头掩码（表达式），位宽决定阶数 */
  taps?: string;
  /** kind=lfsr：初态（表达式），0 会被当成 1 */
  seed?: string;
  /** kind=lfsr：输出多少位（表达式，缺省 2^阶数−1） */
  length?: string;
  /** kind=walsh：2 的幂次（表达式，1..6） */
  order?: string;
  /** kind=walsh：取第几行（表达式，对 2^order 取模） */
  row?: string;
  levels?: "binary" | "bipolar";
  color?: string;
  dashed?: boolean;
}

export const SEQUENCE_MAX_LEN = 128;

function clampLength(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(SEQUENCE_MAX_LEN, Math.trunc(value)));
}

function bitsOf(text: string): number[] {
  const clean = text.replace(/\s+/g, "");
  const out: number[] = [];
  for (const one of clean) out.push(one === "1" ? 1 : 0);
  return out;
}

/** 线性反馈移位寄存器：taps 是抽头掩码，逐位取最低位输出后移位。 */
export function lfsrBits(order: number, taps: number, seed: number, length: number): number[] {
  const mask = (1 << order) - 1;
  const safeTaps = taps & mask;
  let state = seed & mask;
  if (state === 0) state = 1;
  const out: number[] = [];
  for (let index = 0; index < length; index += 1) {
    out.push(state & 1);
    let parity = 0;
    let rest = state & safeTaps;
    while (rest !== 0) {
      parity ^= rest & 1;
      rest >>= 1;
    }
    state = ((state >> 1) | (parity << (order - 1))) & mask;
  }
  return out;
}

/** 自然序 Hadamard 的第 row 行：H[i][j] = (−1)^popcount(i&j)。 */
export function walshRow(order: number, row: number): number[] {
  const size = 1 << order;
  const safeRow = ((row % size) + size) % size;
  const out: number[] = [];
  for (let index = 0; index < size; index += 1) {
    let bits = safeRow & index;
    let parity = 0;
    while (bits !== 0) {
      parity ^= bits & 1;
      bits >>= 1;
    }
    out.push(parity === 0 ? 1 : -1);
  }
  return out;
}

export function sequenceValues(sequence: PackSequence, params: Record<string, number>): number[] {
  if (sequence.kind === "bits") {
    const raw = bitsOf(sequence.bits ?? "");
    const clipped = raw.slice(0, SEQUENCE_MAX_LEN);
    return sequence.levels === "bipolar" ? clipped.map((one) => (one ? 1 : -1)) : clipped;
  }
  if (sequence.kind === "lfsr") {
    const taps = Math.max(1, Math.trunc(evaluateExpr(sequence.taps ?? "3", params)));
    const order = Math.max(2, Math.min(10, 32 - Math.clz32(taps)));
    const seed = Math.trunc(evaluateExpr(sequence.seed ?? "1", params));
    const fallback = (1 << order) - 1;
    const length = clampLength(sequence.length ? evaluateExpr(sequence.length, params) : fallback);
    const raw = lfsrBits(order, taps, seed, length);
    return sequence.levels === "bipolar" ? raw.map((one) => (one ? 1 : -1)) : raw;
  }
  const order = Math.max(1, Math.min(6, Math.trunc(evaluateExpr(sequence.order ?? "3", params))));
  const row = Math.trunc(evaluateExpr(sequence.row ?? "0", params));
  return walshRow(order, row);
}

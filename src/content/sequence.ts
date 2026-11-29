import { evaluateExpr } from "./expr.ts";

/** 序列画法：把「码表/比特流」变成一条 0/1（或 ±1）的曲线，纯 JSON 可声明。 */
export type SequenceKind =
  | "bits"
  | "lfsr"
  | "walsh"
  | "barker"
  | "linecode"
  | "codewords"
  | "gold"
  | "conv";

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
  /** 读数里用「名字.量」取引擎算出来的统计，例如 `barker.peak`、`linecode.zeroRun` */
  name?: string;
  /** kind=barker：把第几片翻相（表达式，0 表示不翻） */
  flip?: string;
  /** kind=linecode：1 单极性 2 AMI 3 HDB3（表达式，缺省 2） */
  code?: string;
  /** kind=codewords：(n,k) 循环码的信息位个数 */
  k?: number | string;
  /** kind=codewords：生成多项式的八进制写法，如 13 = 1011 */
  gen?: string;
  /** kind=conv：第一路生成多项式的掩码，如 7 = 111 */
  g1?: number | string;
  /** kind=conv：第二路生成多项式的掩码，如 5 = 101 */
  g2?: number | string;
  /** kind=conv：约束长度（寄存器级数 K），默认 3 */
  depth?: number | string;
  /** kind=gold：第二路 m 序列的抽头掩码 */
  taps2?: number | string;
  /** kind=gold：第二路 m 序列的初态 */
  seed2?: number | string;
  /** kind=gold：第二路相对第一路循环移位的位数 */
  shift?: number | string;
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

/** 巴克码只有这几种长度，码字按 1/0 存。 */
export const BARKER_CODES: Record<number, string> = {
  2: "11",
  3: "110",
  4: "1101",
  5: "11101",
  7: "1110010",
  11: "11100010010",
  13: "1111100110101",
};

function barkerChips(length: number, flip: number): number[] {
  const text = BARKER_CODES[length] ?? BARKER_CODES[13]!;
  const chips: number[] = [...text].map((one) => (one === "1" ? 1 : -1));
  const at = Math.trunc(flip);
  if (at >= 1 && at <= chips.length) chips[at - 1] = -chips[at - 1]!;
  return chips;
}

/** 非周期自相关的最大副峰（绝对值）。巴克码副峰只到 1，翻一片就破。 */
export function peakSidelobe(chips: number[]): number {
  let peak = 0;
  for (let lag = 1; lag < chips.length; lag += 1) {
    let sum = 0;
    for (let i = 0; i + lag < chips.length; i += 1) sum += chips[i]! * chips[i + lag]!;
    peak = Math.max(peak, Math.abs(sum));
  }
  return peak;
}

/** AMI：传号交替反转，零仍为零。 */
export function amiLevels(bits: number[]): number[] {
  const out: number[] = [];
  let last = 0;
  for (const one of bits) {
    if (!one) {
      out.push(0);
      continue;
    }
    last = last === 0 ? 1 : -last;
    out.push(last);
  }
  return out;
}

/** HDB3：每 4 个连零换成 000V 或 B00V，破坏点与上一个脉冲同极性。 */
export function hdb3Levels(bits: number[]): number[] {
  const out: number[] = [];
  let last = 0;
  let sinceV = 0;
  let i = 0;
  while (i < bits.length) {
    if (bits[i]) {
      last = last === 0 ? 1 : -last;
      sinceV += 1;
      out.push(last);
      i += 1;
      continue;
    }
    let run = 0;
    while (i + run < bits.length && bits[i + run] === 0) run += 1;
    if (run >= 4) {
      const sign = last === 0 ? 1 : last;
      if (sinceV % 2 === 1) {
        out.push(0, 0, 0, sign);
      } else {
        out.push(-sign, 0, 0, sign);
      }
      last = sign;
      sinceV = 0;
      i += 4;
      continue;
    }
    out.push(0);
    i += 1;
  }
  return out;
}

/** 电平里最长的连零个数——线路码「够不够定时」就看它。 */
export function longestZeroRun(levels: number[]): number {
  let best = 0;
  let run = 0;
  for (const one of levels) {
    if (one === 0) {
      run += 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
  }
  return best;
}

function numberValue(input: string | number | undefined, params: Record<string, number>, fallback: string): number {
  if (typeof input === "number") return input;
  return evaluateExpr(input ?? fallback, params);
}

/** 从第 0 位起找最小周期（只看到一半长度，找不到返回长度）。 */
export function periodOf(values: number[]): number {
  const size = values.length;
  for (let step = 1; step * 2 <= size; step += 1) {
    let ok = true;
    for (let index = 0; index + step < size; index += 1) {
      if (values[index] !== values[index + step]) {
        ok = false;
        break;
      }
    }
    if (ok) return step;
  }
  return size;
}

/** 归一化自相关最大旁瓣：把 0/1 映成 ±1，lag 从 1 数起，除以长度。 */
export function autocorrPeak(values: number[]): number {
  const size = values.length;
  if (size < 2) return 0;
  const signed = values.map((one) => (one > 0 ? 1 : -1));
  let peak = 0;
  for (let lag = 1; lag < size; lag += 1) {
    let sum = 0;
    for (let index = 0; index + lag < size; index += 1) sum += signed[index] * signed[index + lag];
    peak = Math.max(peak, Math.abs(sum) / size);
  }
  return peak;
}


/** 黄金码：两路 m 序列逐位异或，第二路相对第一路循环移 shift 位 */
export function goldBits(
  order: number,
  tapsA: number,
  seedA: number,
  tapsB: number,
  seedB: number,
  shift: number,
  length: number,
): number[] {
  const a = lfsrBits(order, tapsA, seedA, length);
  const b = lfsrBits(order, tapsB, seedB, length);
  const spin = ((Math.trunc(shift) % length) + length) % length;
  return a.map((one, index) => one ^ b[(index + spin) % length]);
}
/** 卷积码：K 级寄存器，两路模二和交替输出，速率 1/2。 */
export function convBits(bits: number[], g1: number, g2: number, depth: number): number[] {
  const K = Math.max(2, Math.min(6, Math.trunc(depth)));
  const mask = (1 << K) - 1;
  const m1 = g1 & mask;
  const m2 = g2 & mask;
  let state = 0;
  const out: number[] = [];
  for (const raw of bits) {
    const bit = raw > 0 ? 1 : 0;
    const reg = (bit << (K - 1)) | state;
    let p1 = 0;
    let p2 = 0;
    for (let i = 0; i < K; i += 1) {
      if (((reg >> i) & 1) === 0) continue;
      if (((m1 >> i) & 1) === 1) p1 ^= 1;
      if (((m2 >> i) & 1) === 1) p2 ^= 1;
    }
    out.push(p1, p2);
    state = reg >> 1;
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
    const taps = Math.max(1, Math.trunc(numberValue(sequence.taps, params, "3")));
    const order = sequence.order !== undefined
      ? Math.max(2, Math.min(10, Math.trunc(numberValue(sequence.order, params, "3"))))
      : Math.max(2, Math.min(10, 32 - Math.clz32(taps)));
    const seed = Math.trunc(numberValue(sequence.seed, params, "1"));
    const fallback = (1 << order) - 1;
    const length = clampLength(numberValue(sequence.length, params, String(fallback)));
    const raw = lfsrBits(order, taps, seed, length);
    return sequence.levels === "bipolar" ? raw.map((one) => (one ? 1 : -1)) : raw;
  }
  if (sequence.kind === "barker") {
    const length = Math.trunc(numberValue(sequence.length, params, "13"));
    const flip = Math.trunc(numberValue(sequence.flip, params, "0"));
    return barkerChips(length, flip);
  }
  if (sequence.kind === "linecode") {
    const raw = bitsOf(sequence.bits ?? "").slice(0, SEQUENCE_MAX_LEN);
    const code = Math.trunc(numberValue(sequence.code, params, "2"));
    if (code === 3) return hdb3Levels(raw);
    if (code === 2) return amiLevels(raw);
    return raw;
  }
  if (sequence.kind === "codewords") {
    return cyclicCodewords(
      Math.trunc(numberValue(sequence.k, params, "4")),
      sequence.gen ?? "13",
    );
  }
  if (sequence.kind === "conv") {
    const g1 = Math.trunc(numberValue(sequence.g1, params, "7"));
    const g2 = Math.trunc(numberValue(sequence.g2, params, "5"));
    const depth = Math.trunc(numberValue(sequence.depth, params, "3"));
    const raw = bitsOf(sequence.bits ?? "1011").slice(0, SEQUENCE_MAX_LEN >> 1);
    return convBits(raw, g1, g2, depth);
  }
  if (sequence.kind === "gold") {
    const taps = Math.max(1, Math.trunc(numberValue(sequence.taps, params, "5")));
    const taps2 = Math.max(1, Math.trunc(numberValue(sequence.taps2, params, "6")));
    const order = sequence.order !== undefined
      ? Math.max(2, Math.min(10, Math.trunc(numberValue(sequence.order, params, "3"))))
      : Math.max(2, Math.min(10, 32 - Math.clz32(taps | taps2)));
    const seed = Math.trunc(numberValue(sequence.seed, params, "1"));
    const seed2 = Math.trunc(numberValue(sequence.seed2, params, "1"));
    const fallback = (1 << order) - 1;
    const length = clampLength(numberValue(sequence.length, params, String(fallback)));
    const shift = Math.trunc(numberValue(sequence.shift, params, "0"));
    return goldBits(order, taps, seed, taps2, seed2, shift, length);
  }
  const order = Math.max(1, Math.min(6, Math.trunc(evaluateExpr(sequence.order ?? "3", params))));
  const row = Math.trunc(evaluateExpr(sequence.row ?? "0", params));
  return walshRow(order, row);
}

/** 序列算出来的标量，供读数/判据用「名字.量」读。 */
export function sequenceStats(sequence: PackSequence, params: Record<string, number>): Record<string, number> {
  const values = sequenceValues(sequence, params);
  const stats: Record<string, number> = {
    length: values.length,
    period: periodOf(values),
    acf: autocorrPeak(values),
  };
  if (sequence.kind === "codewords") {
    const k = Math.max(1, Math.min(10, Math.trunc(numberValue(sequence.k, params, "4"))));
    const gen = parseInt(sequence.gen ?? "13", 8);
    const deg = Number.isFinite(gen) && gen > 0 ? 31 - Math.clz32(gen) : 0;
    const positive = values.filter((one) => one > 0);
    stats.words = values.length;
    stats.dmin = positive.length === 0 ? 0 : Math.min(...positive);
    stats.maxWeight = values.length === 0 ? 0 : Math.max(...values);
    stats.rate = k / (k + deg);
    stats.ones = values.reduce((a, b) => a + b, 0);
  } else if (sequence.kind === "barker") {
    const main = values.length;
    stats.main = main;
    stats.peak = peakSidelobe(values);
    stats.ratio = main === 0 ? 0 : peakSidelobe(values) / main;
  } else if (sequence.kind === "conv") {
    const depth = Math.max(2, Math.min(6, Math.trunc(numberValue(sequence.depth, params, "3"))));
    const bits = values.map((one) => (one > 0 ? 1 : 0));
    stats.states = Math.pow(2, depth - 1);
    stats.ones = bits.filter((one) => one === 1).length;
    stats.rate = 0.5;
  } else if (sequence.kind === "linecode") {
    stats.zeroRun = longestZeroRun(values);
    stats.pulses = values.filter((one) => one !== 0).length;
  } else if (sequence.kind === "bits" || sequence.kind === "lfsr" || sequence.kind === "gold") {
    const bits = values.map((one) => (one > 0 ? 1 : 0));
    stats.ones = bits.filter((one) => one === 1).length;
    stats.balance = bits.length === 0 ? 0 : (2 * stats.ones! - bits.length) / bits.length;
  } else {
    let sum = 0;
    for (const one of values) sum += one;
    stats.sum = sum;
  }
  return stats;
}

/** 把每个有名字的序列的统计并成一份作用域，键是「名字.量」。 */
export function sequenceStatsAll(sequences: PackSequence[], params: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const sequence of sequences) {
    if (!sequence.name) continue;
    const stats = sequenceStats(sequence, params);
    for (const [key, value] of Object.entries(stats)) out[`${sequence.name}.${key}`] = value;
  }
  return out;
}

/** (n,k) 循环码：把 2^k 条码字全部枚举出来，返回每条的码重（kind=codewords 的画法） */
export function cyclicCodewords(k: number, gen: string): number[] {
  const kk = Math.max(1, Math.min(10, Math.trunc(k)));
  const g = parseInt(gen, 8);
  if (!Number.isFinite(g) || g <= 0) return [];
  const words = Math.min(1 << kk, SEQUENCE_MAX_LEN);
  const out: number[] = [];
  for (let message = 0; message < words; message += 1) {
    let codeword = 0;
    for (let i = 0; i < kk; i += 1) if ((message >> i) & 1) codeword ^= g << i;
    let weight = 0;
    for (let v = codeword; v > 0; v >>= 1) weight += v & 1;
    out.push(weight);
  }
  return out;
}

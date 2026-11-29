import assert from "node:assert/strict";
import test from "node:test";
import { convBits, goldBits, lfsrBits, sequenceStats, sequenceStatsAll, sequenceValues, walshRow } from "../src/content/sequence.ts";

test("序列原语：3 级寄存器抽头 s0⊕s1 跑满 7 位", () => {
  const bits = lfsrBits(3, 3, 1, 14);
  assert.deepEqual(bits.slice(0, 7), bits.slice(7, 14));
  const seen = new Set<string>();
  for (let index = 0; index < 7; index += 1) seen.add(bits.slice(index, index + 3).join(""));
  assert.equal(seen.size, 7, "一个周期里每个 3 位状态都要出现一次");
});

test("序列原语：抽头 s0⊕s1⊕s2 掉进短循环", () => {
  const bits = lfsrBits(3, 7, 1, 14).join("");
  assert.notEqual(bits.slice(0, 7), bits.slice(7, 14), "不该跑满 7 位");
});

test("序列原语：显式 order 压过掩码位宽，没写才按位宽定阶", () => {
  const pinned = sequenceValues({ label: "x", kind: "lfsr", taps: "taps", seed: "1", length: "7", order: "3" }, { taps: 3 });
  assert.deepEqual(pinned, lfsrBits(3, 3, 1, 7), "写了 order 就按 order 算");
  assert.equal(pinned.filter((one) => one === 1).length, 4);
  const free = sequenceValues({ label: "x", kind: "lfsr", taps: "taps", seed: "1", length: "7" }, { taps: 3 });
  assert.deepEqual(free, lfsrBits(2, 3, 1, 7), "没写 order 时抽头 3 只占两位，退化靠这条保底");
});

test("序列原语：黄金码的 mix 也认显式 order", () => {
  const params = {};
  const base = { label: "mix", kind: "gold", taps: "3", taps2: "2", seed: "1", seed2: "1", shift: "0", length: "7" };
  const pinned = sequenceValues({ ...base, order: "3" }, params);
  assert.deepEqual(pinned, goldBits(3, 3, 1, 2, 1, 0, 7), "写了 order 就按 order 算");
  assert.notDeepEqual(pinned, goldBits(2, 3, 1, 2, 1, 0, 7));
  const free = sequenceValues(base, params);
  assert.deepEqual(free, goldBits(2, 3, 1, 2, 1, 0, 7), "没写 order 时抽头只用两位");
});

test("序列原语：字面比特串与 ±1 电平", () => {
  assert.deepEqual(sequenceValues({ label: "x", kind: "bits", bits: "1011" }, {}), [1, 0, 1, 1]);
  assert.deepEqual(sequenceValues({ label: "x", kind: "bits", bits: "1011", levels: "bipolar" }, {}), [1, -1, 1, 1]);
});

test("序列原语：Hadamard 行两两正交，第一行全 +1", () => {
  const row0 = walshRow(3, 0);
  const row1 = walshRow(3, 1);
  assert.equal(row0.length, 8);
  assert.ok(row0.every((one) => one === 1));
  const dot = row0.reduce((sum, one, index) => sum + one * row1[index], 0);
  assert.equal(dot, 0);
  assert.deepEqual(walshRow(2, 3), [1, -1, -1, 1]);
});

test("序列原语：滑块绑到序列，拖滑块序列跟着变", () => {
  const short = sequenceValues({ label: "x", kind: "lfsr", taps: "taps", seed: "seed", length: "len" }, { taps: 3, seed: 1, len: 7 });
  const long = sequenceValues({ label: "x", kind: "lfsr", taps: "taps", seed: "seed", length: "len" }, { taps: 3, seed: 1, len: 63 });
  assert.equal(short.length, 7);
  assert.equal(long.length, 63);
});

test("序列原语：巴克码 11 位副峰只有 1，翻两片就压不住", () => {
  const clean = sequenceStats({ label: "b", kind: "barker", name: "barker", length: "len", flip: "flip" }, { len: 11, flip: 0 });
  assert.equal(clean.main, 11);
  assert.equal(clean.peak, 1);
  const broken = sequenceStats({ label: "b", kind: "barker", name: "barker", length: "len", flip: "flip" }, { len: 11, flip: 2 });
  assert.ok(broken.peak > 1, "翻相后副峰要涨上去");
});

test("序列原语：同一串比特，AMI 连零 4、HDB3 连零 3", () => {
  const sequence = { label: "l", kind: "linecode", name: "linecode", bits: "1000010000110000", code: "code" } as const;
  assert.equal(sequenceStats(sequence, { code: 2 }).zeroRun, 4);
  assert.equal(sequenceStats(sequence, { code: 3 }).zeroRun, 3);
});

test("序列原语：统计量按 name 并进作用域", () => {
  const stats = sequenceStatsAll([{ label: "b", kind: "barker", name: "barker", length: 7 }], {});
  assert.ok(Object.prototype.hasOwnProperty.call(stats, "barker.peak"));
  assert.equal(stats["barker.main"], 7);
});

test("序列原语：本原抽头跑满 7 位，坏抽头周期只有 3", () => {
  const good = sequenceStats({ label: "x", kind: "lfsr", name: "m", taps: "taps", seed: "1", length: "63" }, { taps: 5 });
  const bad = sequenceStats({ label: "x", kind: "lfsr", name: "m", taps: "taps", seed: "1", length: "63" }, { taps: 3 });
  assert.equal(good.period, 7);
  assert.equal(bad.period, 3);
});

test("序列原语：自相关旁瓣不超过 1，周期序列的旁瓣明显偏高", () => {
  const noise = sequenceStats({ label: "x", kind: "bits", name: "b", bits: "10110010" }, {});
  assert.ok(noise.acf! <= 1);
  const periodic = sequenceStats({ label: "x", kind: "bits", name: "b", bits: "1010101010" }, {});
  assert.ok(periodic.acf! > noise.acf!, "周期越长旁瓣越高");
});

test("序列原语：循环码枚举 2^k 条码字，最小码重就是 d_min", () => {
  const seven = sequenceStats({ label: "c", kind: "codewords", k: "4", gen: "13", name: "code" }, {});
  assert.equal(seven.words, 16);
  assert.equal(seven.dmin, 3);
  assert.equal(seven.maxWeight, 7);
  assert.ok(Math.abs(seven.rate! - 4 / 7) < 1e-9);
  const half = sequenceStats({ label: "c", kind: "codewords", k: "3", gen: "13", name: "code" }, {});
  assert.equal(half.words, 8, "信息位少一位，码字清单就少一半");
});

test("序列原语：全零初态把寄存器锁死，输出全 0", () => {
  const bits = lfsrBits(3, 5, 0, 7);
  assert.deepEqual(bits, [0, 0, 0, 0, 0, 0, 0]);
});

test("序列原语：黄金码是两路 m 序列逐位异或，移位改变重合位数", () => {
  const a = lfsrBits(3, 5, 1, 7);
  const b = lfsrBits(3, 6, 1, 7);
  const same = goldBits(3, 5, 1, 6, 1, 0, 7);
  assert.deepEqual(same, a.map((one, index) => one ^ b[index]));
  const spun = goldBits(3, 5, 1, 6, 1, 2, 7);
  assert.notDeepEqual(spun, same, "错开两位，逐位异或的结果就变了");
  assert.equal(same.length, 7);
});

test("序列原语：黄金码的统计量与 m 序列同口径", () => {
  const stats = sequenceStats(
    { label: "mix", kind: "gold", taps: "5", taps2: "5", seed: "1", seed2: "1", shift: "0", length: "7", name: "mix" },
    {},
  );
  assert.equal(stats.length, 7);
  assert.equal(stats.ones, 0, "两路同多项式时异或全 0");
  assert.equal(stats.balance, -1);
});

test("序列原语：卷积码把 1011 编成 11100001", () => {
  const bits = [1, 0, 1, 1];
  assert.deepEqual(convBits(bits, 7, 5, 3), [1, 1, 1, 0, 0, 0, 0, 1]);
});

test("序列原语：两路同多项式时输出成对相同", () => {
  const out = convBits([1, 0, 1, 1], 7, 7, 3);
  assert.equal(out.length, 8);
  assert.deepEqual(
    out.filter((_, index) => index % 2 === 0),
    out.filter((_, index) => index % 2 === 1),
  );
  const stats = sequenceStats({ label: "conv", kind: "conv", g1: "7", g2: "5", depth: "3", bits: "1011", name: "conv" }, {});
  assert.equal(stats.states, 4);
  assert.equal(stats.ones, 4);
});

test("lfsr 的阶数：写着 order 就按它算，不写才由抽头位宽推", () => {
  const served = { label: "b", kind: "lfsr" as const, taps: "3", seed: "1", length: "7", order: "3" };
  const wide = sequenceValues(served, {});
  assert.equal(wide.reduce((sum, one) => sum + one, 0), 4, "3 级本原多项式一个周期里应有 4 个 1");
  const narrow = sequenceValues({ ...served, order: undefined }, {});
  assert.notDeepEqual(narrow, wide, "不写 order 时 3 只占两位，寄存器被压成 2 级");
});

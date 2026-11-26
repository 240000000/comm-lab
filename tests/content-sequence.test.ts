import assert from "node:assert/strict";
import test from "node:test";
import { lfsrBits, sequenceValues, walshRow } from "../src/content/sequence.ts";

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

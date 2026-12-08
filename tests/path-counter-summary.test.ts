import assert from "node:assert/strict";
import test from "node:test";
import { counterSummary } from "../src/content/counterexamples.ts";
import type { CoursePack, PackPoint } from "../src/content/schema.ts";

const base = {
  question: "这一屏问什么？",
  params: [{ key: "k", label: "参数", min: 0, max: 10, step: 1, default: 1 }],
  figure: { xLabel: "x", yLabel: "y", from: "0", to: "1", curves: [{ label: "a", expr: "x" }] },
  conclusion: "结论。",
};

const point = (over: Partial<PackPoint>): PackPoint => ({
  id: "sig-a",
  no: 1,
  title: "一屏",
  readouts: [{ label: "读数一", expr: "k * x" }],
  fail: { params: { k: 10 }, when: "k >= 10", note: "拖到上限时失效。" },
  ...base,
  ...over,
});

const pack: CoursePack = {
  schema: 1,
  id: "comm",
  title: "包",
  course: "通信原理",
  points: [
    point({ id: "red", no: 1 }),
    point({ id: "curve", no: 2, fail: { params: { z: 1 }, when: "z >= 1", note: "只推曲线。" } }),
    point({ id: "blank", no: 3, readouts: [] }),
    point({ id: "nofail", no: 4, fail: undefined }),
  ],
};

test("一份包的体检读数分成三档：真红、只推曲线、没有读数", () => {
  const [summary] = counterSummary([pack]);
  assert.deepEqual(summary, { pack: "comm", red: 1, curveOnly: 1, noReadout: 1 });
});

test("真红与只推曲线两档合计等于「有反例且有读数」的屏数", () => {
  const [summary] = counterSummary([pack]);
  const both = pack.points.filter(
    (one) => one.fail && (one.readouts ?? []).length > 0,
  ).length;
  assert.equal(summary.red + summary.curveOnly, both);
});

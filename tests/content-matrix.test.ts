import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { failPresetOf, viewOfPoint } from "../src/content/engine.ts";
import type { CoursePack } from "../src/content/schema.ts";
import { validatePack } from "../src/content/schema.ts";

const pack = JSON.parse(readFileSync("public/content/comm/course.json", "utf8")) as CoursePack;
const point = pack.points.find((one) => one.id === "11-matrix");
assert.ok(point, "通信原理包里应有 11-matrix");

test("表格图：按列读出时，单元格编号就是读出的先后", () => {
  const byColumn = viewOfPoint(point, { order: 1 });
  assert.ok(byColumn.matrix, "应算出表格");
  assert.equal(byColumn.matrix.xLabels.length, 4);
  assert.equal(byColumn.matrix.yLabels.length, 4);
  assert.equal(byColumn.matrix.cells.length, 16);
  // 第 1 行：按列读出时依次是 1、5、9、13。
  assert.deepEqual(byColumn.matrix.cells.slice(0, 4), [1, 5, 9, 13]);
});

test("表格图：按行读出等于没交织，编号回到 1..4", () => {
  const byRow = viewOfPoint({ ...point, fail: undefined }, { order: 0 });
  assert.deepEqual(byRow.matrix?.cells.slice(0, 4), [1, 2, 3, 4]);
  assert.equal(byRow.failed, false);
});

test("表格图：格数对不上的包要报错", () => {
  const broken = structuredClone(pack);
  const target = broken.points.find((one) => one.id === "11-matrix");
  assert.ok(target?.figure.matrix);
  // 整表表达式是合法写法，坏包要显式给成「少一个格」的数组。
  target.figure.matrix.cells = Array.from({ length: 15 }, () => "1");
  const problems = validatePack(broken);
  assert.ok(
    problems.some((one) => one.includes("单元格数量")),
    problems.join("\n"),
  );
});

test("表格图：超过 12×12 的包要报错", () => {
  const broken = structuredClone(pack);
  const target = broken.points.find((one) => one.id === "11-matrix");
  assert.ok(target?.figure.matrix);
  target.figure.matrix.xLabels = Array.from({ length: 13 }, (_, i) => `c${i}`);
  target.figure.matrix.yLabels = Array.from({ length: 13 }, (_, i) => `r${i}`);
  target.figure.matrix.cells = Array.from({ length: 169 }, () => "1");
  const problems = validatePack(broken);
  assert.ok(
    problems.some((one) => one.includes("最多 12×12")),
    problems.join("\n"),
  );
});

const statePoint = pack.points.find((one) => one.id === "12-state");
assert.ok(statePoint, "通信原理包里应有 12-state");

test("状态转移表：K=3 时次态号不超过 3", () => {
  const view = viewOfPoint(statePoint, { depth: 3 });
  assert.deepEqual(view.matrix?.cells, [0, 2, 0, 2, 1, 3, 1, 3]);
  assert.equal(view.failed, false);
});

test("状态转移表：K 加到 4，次态号就顶出行数", () => {
  const view = viewOfPoint(statePoint, { depth: 4 });
  assert.equal(view.failed, true);
  assert.ok(
    (view.matrix?.cells ?? []).some((cell) => cell > 3),
    "应有次态号超过 3，说明 4 行装不下",
  );
});

test("表格图：整表表达式里 r/c 就是行列下标", () => {
  const broken = structuredClone(pack);
  const target = broken.points.find((one) => one.id === "11-matrix");
  assert.ok(target?.figure.matrix);
  target.figure.matrix.cells = "10*r + c";
  const problems = validatePack(broken);
  assert.deepEqual(problems, []);
  const view = viewOfPoint(target, { order: 1 });
  assert.deepEqual(view.matrix?.cells.slice(0, 5), [0, 1, 2, 3, 10]);
});

test("状态转移表：整表表达式写出来的格子与手写一致", () => {
  const view = viewOfPoint(statePoint, { depth: 3 });
  const expected = [0, 2, 0, 2, 1, 3, 1, 3];
  assert.deepEqual(view.matrix?.cells, expected);
});

const hamming = pack.points.find((one) => one.id === "11-hamming");
assert.ok(hamming, "通信原理包里应有 11-hamming");

test("校验矩阵：第 j 列就是 j 的二进制，标准列序下定位得到", () => {
  const view = viewOfPoint(hamming, { order: 0 });
  assert.equal(view.failed, false);
  const cells = view.matrix?.cells ?? [];
  assert.equal(cells.length, 21);
  const column = (j: number) => [cells[j], cells[7 + j], cells[14 + j]];
  assert.deepEqual(column(0), [1, 0, 0]);
  assert.deepEqual(column(2), [1, 1, 0]);
  assert.deepEqual(column(6), [1, 1, 1]);
});

test("校验矩阵：列序倒过来，第 1 列存的地址就变成 7", () => {
  const view = viewOfPoint(hamming, { order: 1 });
  assert.equal(view.failed, true);
  const cells = view.matrix?.cells ?? [];
  assert.deepEqual([cells[0], cells[7], cells[14]], [1, 1, 1]);
  assert.deepEqual([cells[6], cells[13], cells[20]], [1, 0, 0]);
});

const genmat = pack.points.find((one) => one.id === "11-genmat");
assert.ok(genmat, "通信原理包里应有 11-genmat");

test("分块矩阵：左边是单位阵，分隔线落在第 k 列", () => {
  const view = viewOfPoint(genmat, { k: 4 });
  assert.equal(view.failed, false);
  assert.deepEqual(view.matrix?.blocks?.cols, [4]);
  const cells = view.matrix?.cells ?? [];
  const row = (r: number) => cells.slice(r * 7, r * 7 + 4);
  assert.deepEqual(row(0), [1, 0, 0, 0]);
  assert.deepEqual(row(1), [0, 1, 0, 0]);
  assert.deepEqual(row(2), [0, 0, 1, 0]);
  assert.deepEqual(row(3), [0, 0, 0, 1]);
});

test("分块矩阵：k 调小，单位阵就少一列，分隔线跟着左移", () => {
  const view = viewOfPoint(genmat, { k: 3 });
  assert.equal(view.failed, true);
  assert.deepEqual(view.matrix?.blocks?.cols, [3]);
  const cells = view.matrix?.cells ?? [];
  assert.deepEqual(cells.slice(0, 3), [1, 0, 0]);
  // 第 4 列不再属于单位阵：第 3 行第 4 格被校验位占成 1。
  assert.equal(cells[2 * 7 + 3], 1);
});

test("blocks 只认 8 条以内的表达式，算不了的会报出来", () => {
  const bad = {
    ...pack,
    points: pack.points.map((one) =>
      one.id === "11-genmat" && one.figure.matrix
        ? { ...one, figure: { ...one.figure, matrix: { ...one.figure.matrix, blocks: { cols: ["nope("] } } } }
        : one,
    ),
  };
  const problems = validatePack(bad);
  assert.ok(problems.some((text) => text.includes("blocks.cols")), problems.join("\n"));
});

test("同一屏：11-map 同时有曲线和表格", () => {
  const one = pack.points.find((item) => item.id === "11-map");
  assert.ok(one, "通信原理包里应有 11-map");
  const both = viewOfPoint(one);
  assert.equal(both.failed, false);
  assert.equal(both.series.length, 1, "应该还有一条曲线");
  assert.equal(both.series[0].points.length, 8);
  assert.ok(both.matrix, "也应该有表格");
  assert.deepEqual(both.matrix.cells.slice(0, 3), [1, 2, 3]);
  assert.equal(both.matrix.yLabels.length, 8);
});

test("11-map 少一位校验，校正子就不够分", () => {
  const one = pack.points.find((item) => item.id === "11-map");
  assert.ok(one?.fail, "11-map 要有反例");
  const bad = viewOfPoint(one, one.fail.params);
  assert.equal(bad.failed, true);
  assert.ok(bad.readouts.some((readout) => readout.warn), "反例档应有标红读数");
test("7-channel：4×4 信道矩阵的行和恒为 1，p 一过 0.5 就判红", () => {
  const channel = pack.points.find((item) => item.id === "7-channel");
  assert.ok(channel, "通信原理包里应有 7-channel");
  const normal = viewOfPoint(channel);
  assert.equal(normal.failed, false);
  assert.equal(normal.matrix?.cells[0].toFixed(2), "0.90");
  assert.equal(normal.matrix?.cells[1].toFixed(2), "0.03");
  assert.deepEqual(normal.matrix?.blocks, { rows: [2], cols: [2] });
  const fail = viewOfPoint(channel, failPresetOf(channel));
  assert.equal(fail.failed, true);
  assert.ok(fail.readouts.some((readout) => readout.warn));
});

});

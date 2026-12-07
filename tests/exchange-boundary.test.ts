import assert from "node:assert/strict";
import test from "node:test";
import {
  POINTS_FORMAT,
  POINTS_MAX,
  POINTS_VERSION,
  parsePointsExchange,
  planPointImport,
} from "../src/content/exchange-points.ts";
import type { CoursePack, PackPoint } from "../src/content/schema.ts";

const point = (id: string, no = 1): PackPoint => ({
  id,
  no,
  title: "同一个标题",
  question: "这一屏问什么？",
  params: [{ key: "k", label: "参数", min: 0, max: 10, step: 1, default: 1 }],
  figure: { xLabel: "x", yLabel: "y", from: "0", to: "1", curves: [{ label: "a", expr: "x" }] },
  readouts: [{ label: "读数", expr: "x" }],
  conclusion: "结论。",
  fail: { params: { k: 10 }, when: "k >= 10", note: "拖到上限时这一屏失红。" },
});

const pack = (id: string, points: PackPoint[]): CoursePack => ({
  schema: 1,
  id,
  title: `包 ${id}`,
  course: "通信原理",
  points,
});

const bundle = (source: string, points: PackPoint[]) =>
  JSON.stringify({
    format: POINTS_FORMAT,
    version: POINTS_VERSION,
    exportedAt: "2026-12-08T00:00:00.000Z",
    source: { packId: source },
    points,
  });

test("空包与重复 id：读不进来，目标不动", () => {
  assert.throws(() => parsePointsExchange(bundle("sig", [])), /points 必须是非空数组/);
  assert.throws(
    () => parsePointsExchange(bundle("sig", [point("sig-a"), point("sig-a", 2)])),
    /id 重复/,
  );
});

test("点太多：在逐点校验之前就拒绝", () => {
  const many = Array.from({ length: POINTS_MAX + 1 }, () => ({}));
  assert.throws(
    () => parsePointsExchange(bundle("sig", many as unknown as PackPoint[])),
    new RegExp(`一次最多导入 ${POINTS_MAX} 个点`),
  );
});

test("改过名的点回导：按来源认出来，不另立副本", () => {
  const incoming = point("sig-renamed");
  const local: PackPoint = {
    ...point("sig-original"),
    importedFrom: { packId: "sig", pointId: "sig-renamed", at: "2026-12-07T00:00:00.000Z" },
  };
  const target = pack("signals", [local]);
  const parsed = parsePointsExchange(bundle("sig", [incoming])).bundle;
  const plan = planPointImport(target, parsed);
  assert.equal(plan.added, 0);
  assert.equal(plan.unchanged, 1);
  assert.equal(plan.pack.points[0].id, "sig-original");
});

test("两位作者同名不同源：各立，同一份再导算未变", () => {
  const target = pack("dsp", [point("dsp-base")]);
  const alphaPoint = point("sig-rms");
  alphaPoint.title = "甲外的点";
  const betaPoint = point("sig-rms");
  betaPoint.title = "乙外的点";
  const alpha = parsePointsExchange(bundle("alpha", [alphaPoint])).bundle;
  const beta = parsePointsExchange(bundle("beta", [betaPoint])).bundle;
  const first = planPointImport(target, alpha);
  assert.equal(first.added, 1);
  const second = planPointImport(first.pack, beta);
  assert.equal(second.added, 1);
  const ids = second.pack.points.map((one) => one.id);
  assert.equal(new Set(ids).size, ids.length);
  const again = planPointImport(second.pack, beta);
  assert.equal(again.added, 0);
  assert.equal(again.unchanged, 1);
});

test("连续 --force 用同一份：序号与 id 不漂", () => {
  const target = pack("signals", [point("sig-a", 1), point("sig-b", 2)]);
  const edited = point("sig-a", 9);
  edited.title = "改过的标题";
  const parsed = parsePointsExchange(bundle("signals", [edited])).bundle;
  const first = planPointImport(target, parsed, { force: true });
  const second = planPointImport(first.pack, parsed, { force: true });
  assert.equal(second.replaced, 0);
  assert.equal(second.unchanged, 1);
  assert.deepEqual(
    second.pack.points.map((one) => [one.id, one.no]),
    [
      ["sig-a", 1],
      ["sig-b", 2],
    ],
  );
});

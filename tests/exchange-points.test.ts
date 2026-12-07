import assert from "node:assert/strict";
import test from "node:test";
import {
  POINTS_FORMAT,
  POINTS_VERSION,
  parsePointsExchange,
  planPointImport,
  pointsExchangeJson,
  toPointsExchange,
} from "../src/content/exchange-points.ts";
import type { CoursePack, PackPoint } from "../src/content/schema.ts";

const point = (id: string, no = 1): PackPoint => ({
  id,
  no,
  title: `点 ${id}`,
  question: "这一屏问什么？",
  params: [{ key: "k", label: "参数", min: 0, max: 10, step: 1, default: 1 }],
  figure: { xLabel: "x", yLabel: "y", from: "0", to: "1", curves: [{ label: "a", expr: "x" }] },
  readouts: [{ label: "读数", expr: "x" }],
  conclusion: "结论。",
  fail: { params: { k: 10 }, when: "k >= 10", note: "拖到上限时这一屏失灵。" },
});

const pack = (id: string, points: PackPoint[]): CoursePack => ({
  schema: 1,
  id,
  title: `包 ${id}`,
  course: "通信原理",
  points,
});

test("导出再读回：点、序号、来源都还在", () => {
  const source = pack("sig", [point("sig-a", 1), point("sig-b", 2)]);
  const text = pointsExchangeJson(source, "all", "2026-12-07T00:00:00.000Z");
  const back = parsePointsExchange(text).bundle;
  assert.equal(back.format, POINTS_FORMAT);
  assert.equal(back.version, POINTS_VERSION);
  assert.equal(back.exportedAt, "2026-12-07T00:00:00.000Z");
  assert.equal(back.source.packId, "sig");
  assert.deepEqual(
    back.points.map((one) => [one.id, one.no]),
    [
      ["sig-a", 1],
      ["sig-b", 2],
    ],
  );
});

test("只带指定的点；要的点不在包里就报错", () => {
  const source = pack("sig", [point("sig-a", 1), point("sig-b", 2)]);
  assert.equal(toPointsExchange(source, ["sig-b"]).points.length, 1);
  assert.throws(() => toPointsExchange(source, ["sig-c"]), /没有这个点/);
});

test("格式不对的交换文件读不进来", () => {
  assert.throws(() => parsePointsExchange("不是 JSON"), /不是合法 JSON/);
  assert.throws(() => parsePointsExchange(JSON.stringify({ format: "x" })), /format 必须是/);
  assert.throws(
    () => parsePointsExchange(JSON.stringify({ format: POINTS_FORMAT, version: 9, source: { packId: "a" }, points: [] })),
    /比工具新/,
  );
  assert.throws(
    () => parsePointsExchange(JSON.stringify({ format: POINTS_FORMAT, version: 1, points: [point("a")] })),
    /source\.packId/,
  );
  const dup = JSON.stringify({
    format: POINTS_FORMAT,
    version: 1,
    source: { packId: "a" },
    points: [point("a-1"), point("a-1")],
  });
  assert.throws(() => parsePointsExchange(dup), /id 重复/);
});

test("同包导入：新点追加、序号接着排、写上出处", () => {
  const target = pack("sig", [point("sig-a", 1)]);
  const bundle = toPointsExchange(pack("sig", [point("sig-b", 3)]), "all", "2026-12-07T00:00:00.000Z");
  const plan = planPointImport(target, bundle, { at: "2026-12-07T00:00:00.000Z" });
  assert.equal(plan.added, 1);
  assert.equal(plan.pack.points.length, 2);
  const added = plan.pack.points[1];
  assert.equal(added.id, "sig-b");
  assert.equal(added.no, 3);
  assert.deepEqual(added.importedFrom, { packId: "sig", pointId: "sig-b", at: "2026-12-07T00:00:00.000Z" });
  assert.equal(target.points.length, 1, "算计划不能改入参");
});

test("跨包导入：id 前缀改成目标包的", () => {
  const target = pack("dsp", [point("dsp-a", 1)]);
  const bundle = toPointsExchange(pack("sig", [point("sig-b", 2)]), "all");
  const plan = planPointImport(target, bundle);
  assert.equal(plan.added, 1);
  assert.equal(plan.pack.points[1].id, "dsp-b");
  assert.equal(plan.pack.points[1].no, 2);
  assert.equal(plan.pack.points[1].importedFrom?.packId, "sig");
  assert.equal(plan.pack.points[1].importedFrom?.pointId, "sig-b");
});

test("id 撞了但内容不同：另立数字后缀，两根都留着", () => {
  const target = pack("sig", [point("sig-a", 1)]);
  const other = { ...point("sig-a", 1), title: "另一版" };
  const bundle = toPointsExchange(pack("sig", [other]), "all");
  const plan = planPointImport(target, bundle);
  assert.equal(plan.added, 1);
  assert.equal(plan.replaced, 0);
  assert.deepEqual(
    plan.pack.points.map((one) => one.id),
    ["sig-a", "sig-a-2"],
  );
  assert.equal(plan.pack.points[1].title, "另一版");
});

test("id 与内容都一样：什么都不做", () => {
  const target = pack("sig", [point("sig-a", 1)]);
  const bundle = toPointsExchange(pack("sig", [point("sig-a", 1)]), "all");
  const plan = planPointImport(target, bundle);
  assert.equal(plan.unchanged, 1);
  assert.equal(plan.added, 0);
  assert.equal(plan.pack.points.length, 1);
});

test("--force 语义（overwrite）：同 id 覆盖原位置", () => {
  const target = pack("sig", [point("sig-a", 1), point("sig-z", 2)]);
  const other = { ...point("sig-a", 1), title: "改过的一版" };
  const plan = planPointImport(target, toPointsExchange(pack("sig", [other]), "all"), { overwrite: true, force: true });
  assert.equal(plan.replaced, 1);
  assert.equal(plan.pack.points.length, 2);
  assert.equal(plan.pack.points[0].title, "改过的一版");
  assert.equal(plan.pack.points[1].id, "sig-z");
});

test("序号被占：新点排到最后一位的后面", () => {
  const target = pack("sig", [point("sig-a", 5)]);
  const plan = planPointImport(target, toPointsExchange(pack("sig", [point("sig-b", 5)]), "all"));
  assert.equal(plan.pack.points[1].no, 6);
});

test("覆盖必须 --force：不给就拒绝，并说清会覆盖几个", () => {
  const target = pack("sig", [point("sig-a", 1)]);
  const other = { ...point("sig-a", 1), title: "改过的一版" };
  assert.throws(
    () => planPointImport(target, toPointsExchange(pack("sig", [other]), "all"), { overwrite: true }),
    /--force/,
  );
});

test("覆盖时 incoming.no 撞到别的点：重排序号，不留重号", () => {
  const target = pack("sig", [point("sig-a", 1), point("sig-z", 2)]);
  const other = { ...point("sig-a", 2), title: "改过的一版" };
  const plan = planPointImport(target, toPointsExchange(pack("sig", [other]), "all"), { overwrite: true, force: true });
  const numbers = plan.pack.points.map((one) => one.no);
  assert.equal(new Set(numbers).size, numbers.length);
  assert.equal(plan.pack.points[0].id, "sig-a");
});

test("坏点整包校验：缺 params 的点被挡在门外，错误说得清", () => {
  const target = pack("sig", [point("sig-a", 1)]);
  const bad = { ...point("sig-b", 2), params: [] };
  assert.throws(
    () => planPointImport(target, toPointsExchange(pack("sig", [bad]), "all")),
    /整包校验不通过.*没有 params/,
  );
});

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

test("同一点改了内容：不带 --force 拦下，带 --force 原位替换、不另立", () => {
  const target = pack("sig", [point("sig-a", 1)]);
  const other = { ...point("sig-a", 1), title: "另一版" };
  const bundle = toPointsExchange(pack("sig", [other]), "all");
  assert.throws(() => planPointImport(target, bundle), /--force/);
  const plan = planPointImport(target, bundle, { force: true });
  assert.equal(plan.added, 0);
  assert.equal(plan.replaced, 1);
  assert.deepEqual(
    plan.pack.points.map((one) => one.id),
    ["sig-a"],
  );
  assert.equal(plan.pack.points[0].title, "另一版");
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

const basePoint = (id: string, title: string): PackPoint => ({
  id,
  no: 1,
  title,
  question: "调一下？",
  params: [{ key: "a", label: "a", min: 1, max: 3, step: 1, default: 1 }],
  figure: { xLabel: "x", yLabel: "y", from: "0", to: "1", curves: [{ label: "y", expr: "a*x" }] },
  readouts: [{ label: "a", expr: "a" }],
  conclusion: "看读数。",
  fail: { when: "a < 1", note: "a 低于 1 时这条曲线不成立。" },
});

const bundleOf = (packId: string, point: PackPoint) => ({
  format: POINTS_FORMAT,
  version: POINTS_VERSION,
  exportedAt: "2026-12-08T00:00:00.000Z",
  source: { packId },
  warnings: [],
  points: [point],
});

test("导入：不同来源的同名 id 用来源标签消歧，不再用 -2", () => {
  const target = pack("tgt", [basePoint("tgt-dup", "本地")]);
  const first = planPointImport(target, bundleOf("alpha", basePoint("dup", "甲的")));
  assert.equal(first.entries[0].id, "tgt-dup-alpha");
  const second = planPointImport(first.pack, bundleOf("beta", basePoint("dup", "乙的")));
  assert.equal(second.entries[0].id, "tgt-dup-beta");
  assert.ok(!second.pack.points.some((point) => point.id === "tgt-dup-2"));
});

test("导入：importedFrom.at 落成 ISO 字符串", () => {
  const at = "2026-12-08T00:00:00.000Z";
  const plan = planPointImport(pack("tgt", [basePoint("tgt-p1", "本地")]), bundleOf("alpha", basePoint("dup", "甲")), { at });
  assert.equal(plan.pack.points.at(-1)?.importedFrom?.at, at);
  assert.equal(plan.pack.points.at(-1)?.importedFrom?.packId, "alpha");
});

test("导入：坏点由整包体检拦下，不写到半截", () => {
  const bad = { ...basePoint("dup", "甲"), title: "" };
  assert.throws(
    () => planPointImport(pack("tgt", [basePoint("tgt-p1", "本地")]), bundleOf("alpha", bad)),
    /校验不通过/,
  );
});

test("导入：覆盖本地改过的点要先 --force", () => {
  const local = basePoint("tgt-dup", "本地改过");
  local.importedFrom = { packId: "local", pointId: "x", at: "2026-12-07T00:00:00.000Z" };
  const target = pack("tgt", [local]);
  const bundle = bundleOf("alpha", basePoint("tgt-dup", "甲的"));
  assert.throws(() => planPointImport(target, bundle, { overwrite: true }), /--force/);
  const plan = planPointImport(target, bundle, { overwrite: true, force: true });
  assert.equal(plan.replaced, 1);
});

test("导入：同一份文件连导两次不添乱，也不再刷时间", () => {
  const bundle = bundleOf("alpha", basePoint("dup", "甲的"));
  const first = planPointImport(pack("tgt", [basePoint("tgt-p1", "本地")]), bundle, {
    at: "2026-12-08T00:00:00.000Z",
  });
  const second = planPointImport(first.pack, bundle, { at: "2026-12-09T00:00:00.000Z" });
  assert.equal(second.added, 0);
  assert.equal(second.unchanged, 1);
  assert.equal(second.pack.points.length, first.pack.points.length);
  assert.equal(second.pack.points.at(-1)?.importedFrom?.at, "2026-12-08T00:00:00.000Z");
});

test("导入：外部作者只是重排了键，仍算「没改」", () => {
  const bundle = bundleOf("alpha", basePoint("dup", "甲的"));
  const first = planPointImport(pack("tgt", []), bundle);
  const one = bundle.points[0] as unknown as Record<string, unknown>;
  const reordered = {
    warnings: [],
    points: [
      Object.fromEntries(Object.keys(one).reverse().map((key) => [key, one[key]])),
    ],
    exportedAt: bundle.exportedAt,
    source: { packId: "alpha" },
    version: bundle.version,
    format: bundle.format,
  };
  const second = planPointImport(first.pack, parsePointsExchange(JSON.stringify(reordered)).bundle);
  assert.equal(second.unchanged, 1);
  assert.equal(second.added, 0);
});

test("导入：带 --force 连导两次，位置与序号不动、标题跟到最后", () => {
  const target = pack("tgt", [
    { ...basePoint("tgt-a", "甲"), no: 1 },
    { ...basePoint("tgt-b", "乙"), no: 2 },
  ]);
  let state = target;
  for (const title of ["甲改一", "甲改二"]) {
    const incoming = { ...basePoint("tgt-a", title), no: 2 };
    const plan = planPointImport(state, bundleOf("alpha", incoming), { overwrite: true, force: true });
    state = plan.pack;
    assert.equal(plan.replaced, 1);
    assert.equal(state.points[0].id, "tgt-a");
    assert.equal(state.points[0].no, 1);
    assert.equal(state.points[0].title, title);
  }
  assert.deepEqual(
    state.points.map((one) => one.no),
    [1, 2],
  );
});

test("导入：包 id 或点 id 想带路径，读入阶段就被挡下", () => {
  assert.throws(
    () => parsePointsExchange(JSON.stringify(bundleOf("../content/dsp", basePoint("dup", "甲")))),
    /source\.packId 不合法/,
  );
  const bad = bundleOf("alpha", basePoint("dup", "甲"));
  bad.points[0].id = "../../x";
  assert.throws(() => parsePointsExchange(JSON.stringify(bad)), /id 不合法/);
});

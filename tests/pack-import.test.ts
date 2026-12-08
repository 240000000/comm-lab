import assert from "node:assert/strict";
import test from "node:test";
import {
  importPointsBundle,
  packFromBundle,
  pointsBundleOf,
} from "../src/content/pack-import.ts";
import { POINTS_FORMAT, POINTS_VERSION } from "../src/content/exchange-points.ts";
import type { ExchangePoints } from "../src/content/exchange-points.ts";
import type { CoursePack, PackPoint } from "../src/content/schema.ts";

const point = (id: string, no = 1, title = "一个点"): PackPoint => ({
  id,
  no,
  title,
  question: "这一屏问什么？",
  params: [{ key: "k", label: "参数", min: 0, max: 10, step: 1, default: 1 }],
  figure: { xLabel: "x", yLabel: "y", from: "0", to: "1", curves: [{ label: "a", expr: "x" }] },
  readouts: [{ label: "读数", expr: "x" }],
  conclusion: "结论。",
  fail: { params: { k: 10 }, when: "k >= 10", note: "拖到上限时这一屏失红。" },
});

const bundle = (points: PackPoint[], source: Partial<ExchangePoints["source"]> = {}): ExchangePoints => ({
  format: POINTS_FORMAT,
  version: POINTS_VERSION,
  exportedAt: "2026-12-08T00:00:00.000Z",
  source: { packId: "sig", ...source },
  points,
});

const pack = (id: string, points: PackPoint[]): CoursePack => ({
  schema: 1,
  id,
  title: `包 ${id}`,
  course: "通信原理",
  points,
});

test("只认知识点包：别的格式和坏 JSON 都还给上层", () => {
  assert.equal(pointsBundleOf("不是 JSON"), null);
  assert.equal(pointsBundleOf(JSON.stringify({ format: "commlab-pack", version: 1 })), null);
  const parsed = pointsBundleOf(JSON.stringify(bundle([point("sig-a")])));
  assert.ok(parsed);
  assert.equal(parsed.points.length, 1);
  assert.equal(parsed.source.packId, "sig");
});

test("没有同名包时整份成一本，来源字段能带就带", () => {
  const one = bundle([point("sig-a"), point("sig-b", 2)], {
    packTitle: "信号与系统（交换）",
    course: "信号与系统",
    textbook: "奥本海姆",
  });
  const { pack: made, plan } = importPointsBundle(one, null);
  assert.equal(plan, undefined);
  assert.equal(made.id, "sig");
  assert.equal(made.title, "信号与系统（交换）");
  assert.equal(made.course, "信号与系统");
  assert.equal(made.textbook, "奥本海姆");
  assert.deepEqual(
    made.points.map((value) => [value.id, value.no]),
    [
      ["sig-a", 1],
      ["sig-b", 2],
    ],
  );
});

test("没有外壳信息时，标题与课程名各有退路", () => {
  const made = packFromBundle(bundle([point("sig-a")]));
  assert.equal(made.title, "sig 的知识点");
  assert.equal(made.course, "交换包");
});

test("同名包：同一点被本地改过，浏览器这层不替人覆盖，直接停下", () => {
  const target = pack("sig", [point("sig-a", 1, "本地点")]);
  const incoming = bundle([point("sig-a", 1, "外面传来的")]);
  assert.throws(() => importPointsBundle(incoming, target), /--force/);
});

test("同名包：同一个点导两次，第二次原样算未变", () => {
  const target = pack("sig", [point("sig-a", 1)]);
  const first = importPointsBundle(bundle([point("sig-a", 1)]), target);
  assert.equal(first.plan?.unchanged, 1);
  assert.equal(first.pack.points.length, 1);
  const second = importPointsBundle(bundle([point("sig-a", 1)]), first.pack);
  assert.equal(second.plan?.unchanged, 1);
  assert.equal(second.pack.points.length, 1);
});

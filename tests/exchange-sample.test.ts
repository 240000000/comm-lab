import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parsePointsExchange, planPointImport, pointsExchangeJson } from "../src/content/exchange-points.ts";
import { validatePack } from "../src/content/schema.ts";
import type { CoursePack } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const sample = root + "docs/exchange-samples/signals-two-points.commlab-points.json";
const signals = root + "public/content/signals/course.json";

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

test("交换格式：仓库里的样例必须能解析，点必须过整包体检", () => {
  assert.ok(existsSync(sample), "样例文件不在：docs/exchange-samples/signals-two-points.commlab-points.json");
  const { bundle, warnings } = parsePointsExchange(readFileSync(sample, "utf8"));
  assert.equal(bundle.format, "commlab-points");
  assert.equal(bundle.version, 1);
  assert.equal(bundle.source.packId, "signals");
  assert.ok(bundle.points.length >= 2, "样例至少两点");
  assert.deepEqual(warnings, [], "样例不该有解析警告");
  for (const point of bundle.points) {
    assert.ok(point.id.startsWith("sig-"), `样例的 id 应该带 sig- 前缀：${point.id}`);
  }

  // 用自己的点装回自己的包，走一遍整包体检：样例坏没坏，这里说话。
  const pack = readJson<CoursePack>(signals);
  assert.deepEqual(validatePack({ ...pack, points: bundle.points }), []);
});

test("交换格式：导出再导回，自己的点一个不少、一个不改", () => {
  const pack = readJson<CoursePack>(signals);
  const ids = ["sig-zoh", "sig-parseval"];
  const text = pointsExchangeJson(pack, ids, "2026-12-08T00:00:00.000Z");
  const { bundle, warnings } = parsePointsExchange(text);
  assert.deepEqual(warnings, []);
  assert.deepEqual(bundle.points.map((point) => point.id), ids);

  const plan = planPointImport(pack, bundle, { at: "2026-12-08T00:00:00.000Z" });
  assert.equal(plan.added, 0, "同包同点不该新增");
  assert.equal(plan.replaced, 0, "同包同点不该替换");
  assert.equal(plan.unchanged, ids.length, "同包同点应逐条判为未变");
  assert.deepEqual(plan.pack.points, pack.points, "往返一圈，包内容不能有变化");
});

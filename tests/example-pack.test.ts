import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validatePack } from "../src/content/schema.ts";

test("第三方样例包是合法的 v1 交换包", () => {
  const raw = JSON.parse(
    readFileSync(new URL("../examples/third-party/probability.commlab.json", import.meta.url), "utf8"),
  ) as { format?: string; version?: number; pack?: unknown };
  assert.equal(raw.format, "commlab-pack");
  assert.equal(raw.version, 1);
  const pack = raw.pack as { id: string; course: string; points: unknown[] };
  assert.equal(pack.id, "probability");
  assert.equal(pack.course, "概率论与数理统计");
  assert.equal(pack.points.length, 5);
  assert.deepEqual(validatePack(pack as never), []);
});

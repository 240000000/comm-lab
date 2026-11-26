import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { auditPacks, renderAudit } from "../src/content/audit.ts";
import type { CoursePack, PackManifestEntry } from "../src/content/schema.ts";

const ROOT = new URL("../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, ROOT), "utf8");

function loadPacks(): CoursePack[] {
  const manifest = JSON.parse(read("public/content/index.json")) as { packs: PackManifestEntry[] };
  return manifest.packs.map(
    (entry) => JSON.parse(read(`public/content/${entry.path}`)) as CoursePack,
  );
}

test("每个知识点：默认档不红、反例档必红、反例档至少一条读数标红", () => {
  const rows = auditPacks(loadPacks());
  assert.ok(rows.length > 0, "一个知识点都没读到");
  const bad = rows.filter((row) => row.problems.length > 0);
  const detail = bad.map((row) => `${row.pack}/${row.id}：${row.problems.join("；")}`).join("\n");
  assert.equal(bad.length, 0, `反例体检不合格：\n${detail}`);
});

test("体检报告与代码一致，不能手改", () => {
  const packs = loadPacks();
  const rows = auditPacks(packs);
  const text = read("docs/criteria/R298-反例体检.md");
  assert.equal(text, renderAudit(rows, packs), "报告过期：跑 node scripts/gen-counter-audit.ts 重生成");
});

test("每个包都至少有一个知识点带 fail 预设", () => {
  for (const pack of loadPacks()) {
    assert.ok(pack.points.length > 0, `${pack.id} 没有知识点`);
    for (const point of pack.points) {
      assert.ok(point.fail, `${pack.id}/${point.id} 没有 fail`);
    }
  }
});

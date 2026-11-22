import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  MIGRATION_NOTE,
  renderLedger,
  summarize,
} from "../src/content/migration.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function inputs(): { knowledgeIds: string[]; packIds: string[] } {
  const knowledge = readFileSync(join(root, "src", "course", "knowledge.ts"), "utf8");
  const pack = JSON.parse(
    readFileSync(join(root, "public", "content", "comm", "course.json"), "utf8"),
  ) as { points: Array<{ id: string }> };
  const knowledgeIds: string[] = [];
  const pattern = /id: "([0-9]+-[a-z0-9]+)"/g;
  let hit = pattern.exec(knowledge);
  while (hit) {
    knowledgeIds.push(hit[1] as string);
    hit = pattern.exec(knowledge);
  }
  return { knowledgeIds, packIds: pack.points.map((point) => point.id) };
}

test("迁移进度：账本和代码现算的一致", () => {
  const { knowledgeIds, packIds } = inputs();
  const summary = summarize(knowledgeIds, packIds);
  const old = new Set(knowledgeIds);
  const extra = packIds.filter((id) => !old.has(id));
  const expected = renderLedger(summary, extra, MIGRATION_NOTE);
  const actual = readFileSync(join(root, "docs", "criteria", "R275-迁移进度.md"), "utf8");
  assert.equal(
    actual,
    expected,
    "账本过期了：跑 node scripts/gen-migration-ledger.ts 重新生成",
  );
});

test("迁移进度：每条老知识点要么已迁、要么没迁，不重不漏", () => {
  const { knowledgeIds, packIds } = inputs();
  const summary = summarize(knowledgeIds, packIds);
  assert.equal(summary.total, 136);
  assert.equal(summary.migrated + summary.rest, summary.total);
  const seen = new Set([...summary.migratedIds, ...summary.restIds]);
  assert.equal(seen.size, summary.total);
  const chapterTotal = summary.chapters.reduce(
    (sum, one) => sum + one.migrated + one.rest,
    0,
  );
  assert.equal(chapterTotal, summary.total);
  const chapterMigrated = summary.chapters.reduce((sum, one) => sum + one.migrated, 0);
  assert.equal(chapterMigrated, summary.migrated);
});

test("迁移进度：老 id 与内容包 id 一旦重合，账本里的条数就对得上", () => {
  const { knowledgeIds, packIds } = inputs();
  const summary = summarize(knowledgeIds, packIds);
  const body = readFileSync(join(root, "docs", "criteria", "R275-迁移进度.md"), "utf8");
  assert.match(body, new RegExp(`\\| 已迁进内容包 \\| ${summary.migrated} \\|`));
  assert.match(body, new RegExp(`\\| 还没迁 \\| ${summary.rest} \\|`));
});

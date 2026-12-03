/**
 * 生成 `docs/criteria/R275-迁移进度.md`：把老课程 136 条与内容包里已有的对账。
 *
 *   node scripts/gen-migration-ledger.ts           # 写文件
 *   node scripts/gen-migration-ledger.ts --check   # 只核对，过期就退出码 1
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { MIGRATION_NOTE, renderLedger, summarize } from "../src/content/migration.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "docs", "criteria", "R275-迁移进度.md");

export function readMigrationInput(): { knowledgeIds: string[]; packIds: string[] } {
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

export function buildLedger(): string {
  const { knowledgeIds, packIds } = readMigrationInput();
  const summary = summarize(knowledgeIds, packIds);
  const old = new Set(knowledgeIds);
  const extraIds = packIds.filter((id) => !old.has(id));
  return renderLedger(summary, extraIds, MIGRATION_NOTE);
}

const invokedDirectly = process.argv[1]?.endsWith("gen-migration-ledger.ts") ?? false;
if (invokedDirectly) {
const check = process.argv.includes("--check");
const next = buildLedger();
let current = "";
try {
  current = readFileSync(OUT, "utf8");
} catch {
  current = "";
}
if (current.split("\r\n").join("\n") === next) {
  console.log("迁移进度账本是最新的");
} else if (check) {
  console.error("迁移进度账本过期了，跑 node scripts/gen-migration-ledger.ts");
  process.exit(1);
} else {
  writeFileSync(OUT, next, "utf8");
  console.log(`已写 ${OUT.replace(root + "\\", "")}`);
}
}

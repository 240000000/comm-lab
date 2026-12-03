/**
 * 生成 `docs/criteria/R298-反例体检.md`。
 *
 *   node scripts/gen-counter-audit.ts           # 写文件
 *   node scripts/gen-counter-audit.ts --check   # 只核对，过期就退出码 1
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { auditPacks, renderAudit } from "../src/content/audit.ts";
import type { CoursePack, PackManifestEntry } from "../src/content/schema.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "docs", "criteria", "R298-反例体检.md");

export function loadPacks(): CoursePack[] {
  const manifest = JSON.parse(
    readFileSync(join(root, "public", "content", "index.json"), "utf8"),
  ) as { packs: PackManifestEntry[] };
  return manifest.packs.map(
    (entry) =>
      JSON.parse(readFileSync(join(root, "public", "content", entry.path), "utf8")) as CoursePack,
  );
}

export function buildReport(): { text: string; bad: number } {
  const packs = loadPacks();
  const rows = auditPacks(packs);
  return { text: renderAudit(rows, packs), bad: rows.filter((r) => r.problems.length > 0).length };
}

const invokedDirectly = process.argv[1]?.endsWith("gen-counter-audit.ts") ?? false;
if (invokedDirectly) {
  const { text, bad } = buildReport();
  if (process.argv.includes("--check")) {
    const current = readFileSync(OUT, "utf8");
    if (current.split("\r\n").join("\n") !== text) {
      console.error("反例体检报告过期：跑 node scripts/gen-counter-audit.ts 重生成");
      process.exit(1);
    }
    console.log(`反例体检：报告最新，不合格 ${bad} 条`);
  } else {
    writeFileSync(OUT, text);
    console.log(`反例体检：已写 ${OUT}，不合格 ${bad} 条`);
  }
}

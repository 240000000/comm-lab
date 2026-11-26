/**
 * 内容包体检：逐条核对「默认不红、反例红、有读数标红」。
 * 只读数据，不碰页面；`scripts/gen-counter-audit.ts` 与 `tests/counter-audit.test.ts` 共用。
 */
import type { CoursePack, PackPoint } from "./schema.ts";
import { viewOfPoint } from "./engine.ts";

export interface CounterRow {
  pack: string;
  id: string;
  defaultFailed: boolean;
  failFailed: boolean;
  redCount: number;
  problems: string[];
}

export function auditPoint(pack: string, point: PackPoint): CounterRow {
  const base = viewOfPoint(point, {});
  const fail = viewOfPoint(point, point.fail?.params ?? {});
  const red = fail.readouts.filter((readout) => readout.warn === true).length;
  const problems: string[] = [];
  if (base.failed) problems.push("默认就红了");
  if (!fail.failed) problems.push("反例不红");
  if (red === 0) problems.push("反例红了却没有标红的读数");
  return {
    pack,
    id: point.id,
    defaultFailed: base.failed,
    failFailed: fail.failed,
    redCount: red,
    problems,
  };
}

export function auditPacks(packs: CoursePack[]): CounterRow[] {
  return packs.flatMap((pack) => pack.points.map((point) => auditPoint(pack.id, point)));
}

export function renderAudit(rows: CounterRow[], packs: CoursePack[]): string {
  const bad = rows.filter((row) => row.problems.length > 0);
  const lines: string[] = [
    `# R298 · 反例体检（${rows.length} 个知识点逐条跑）`,
    "",
    "由 `node scripts/gen-counter-audit.ts` 生成，`--check` 只核对不写盘。",
    "",
    "判据三件事：默认档不红、反例档必红、反例档至少一条读数标红。",
    "",
    "## 总账",
    "",
    `- 包数 **${packs.length}**，知识点 **${rows.length}** 条。`,
    `- 合格 **${rows.length - bad.length}** 条，不合格 **${bad.length}** 条。`,
    "",
    "| 包 | 知识点 | 合格 | 不合格 |",
    "| --- | --- | --- | --- |",
  ];
  for (const pack of packs) {
    const own = rows.filter((row) => row.pack === pack.id);
    const ownBad = own.filter((row) => row.problems.length > 0).length;
    lines.push(`| \`${pack.id}\` | ${own.length} | ${own.length - ownBad} | ${ownBad} |`);
  }
  if (bad.length > 0) {
    lines.push("", "## 不合格清单", "", "| 包 | 知识点 | 原因 |", "| --- | --- | --- |");
    for (const row of bad) {
      lines.push(`| \`${row.pack}\` | \`${row.id}\` | ${row.problems.join("；")} |`);
    }
  }
  lines.push("");
  return lines.join("\n");
}

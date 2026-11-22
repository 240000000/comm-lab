/**
 * 迁移进度账本：把「老课程里的 136 条知识点」与「内容包里已经有的」对起来。
 *
 * 只做算术，不读文件——读文件在 `scripts/gen-migration-ledger.ts` 里，
 * 这样单测可以直接喂两个数组进来验算。
 */

export interface ChapterCount {
  chapter: number;
  migrated: number;
  rest: number;
}

export interface MigrationSummary {
  total: number;
  migrated: number;
  rest: number;
  migratedIds: string[];
  restIds: string[];
  chapters: ChapterCount[];
}

/** 老知识点 id 的前缀就是章号（`10-quant` 属于第 10 章）。 */
export function chapterOf(id: string): number {
  const head = id.split("-")[0] ?? "";
  const value = Number(head);
  return Number.isInteger(value) && value > 0 ? value : 0;
}

export function summarize(knowledgeIds: string[], packIds: string[]): MigrationSummary {
  const old = Array.from(new Set(knowledgeIds));
  const packed = new Set(packIds);
  const migratedIds = old.filter((id) => packed.has(id));
  const restIds = old.filter((id) => !packed.has(id));
  const chapters: ChapterCount[] = [];
  const seen = new Set<number>();
  for (const id of old) {
    const chapter = chapterOf(id);
    if (seen.has(chapter)) continue;
    seen.add(chapter);
    const mine = old.filter((one) => chapterOf(one) === chapter);
    const done = mine.filter((one) => packed.has(one));
    chapters.push({ chapter, migrated: done.length, rest: mine.length - done.length });
  }
  chapters.sort((left, right) => left.chapter - right.chapter);
  return {
    total: old.length,
    migrated: migratedIds.length,
    rest: restIds.length,
    migratedIds,
    restIds,
    chapters,
  };
}

const LINE = "---";

/** 账本里那句口径说明：生成脚本与单测共用，避免两处各写一份。 */
export const MIGRATION_NOTE =
  "老知识点跑在 `src/core/course.ts` 里的老引擎上，内容包跑在 `src/content/engine.ts` 上；" +
  "两边都能拖、能判红，迁一条就少一条硬编码。";

function wrap(ids: string[], perLine = 6): string[] {
  const lines: string[] = [];
  for (let index = 0; index < ids.length; index += perLine) {
    lines.push(ids.slice(index, index + perLine).join("、"));
  }
  return lines;
}

export function renderLedger(summary: MigrationSummary, extraIds: string[], note: string): string {
  const lines: string[] = [];
  lines.push("# 迁移进度：136 条老知识点 → 内容包");
  lines.push("");
  lines.push("> 这份文件由 `node scripts/gen-migration-ledger.ts` 生成，`--check` 会核对是否过期；");
  lines.push("> 不要手改数字（`tests/migration-ledger.test.ts` 会拿代码现算一遍对账）。");
  lines.push("");
  lines.push("## 总账");
  lines.push("");
  lines.push(LINE);
  lines.push("");
  lines.push("| 项 | 条数 |");
  lines.push("| --- | --- |");
  lines.push(`| 老课程知识点 | ${summary.total} |`);
  lines.push(`| 已迁进内容包 | ${summary.migrated} |`);
  lines.push(`| 还没迁 | ${summary.rest} |`);
  lines.push(`| 内容包里另有手写题 | ${extraIds.length} |`);
  lines.push("");
  lines.push(note);
  lines.push("");
  lines.push("## 分章");
  lines.push("");
  lines.push(LINE);
  lines.push("");
  lines.push("| 章 | 已迁 | 没迁 | 合计 |");
  lines.push("| --- | --- | --- | --- |");
  for (const one of summary.chapters) {
    lines.push(`| 第 ${one.chapter} 章 | ${one.migrated} | ${one.rest} | ${one.migrated + one.rest} |`);
  }
  lines.push("");
  lines.push("## 已迁（按章）");
  lines.push("");
  lines.push(LINE);
  lines.push("");
  for (const one of summary.chapters) {
    const mine = summary.migratedIds.filter((id) => chapterOf(id) === one.chapter);
    if (mine.length === 0) continue;
    lines.push(`### 第 ${one.chapter} 章 · ${mine.length} 条`);
    lines.push("");
    for (const line of wrap(mine)) lines.push(`- ${line}`);
    lines.push("");
  }
  lines.push("## 还没迁（按章）");
  lines.push("");
  lines.push(LINE);
  lines.push("");
  for (const one of summary.chapters) {
    const mine = summary.restIds.filter((id) => chapterOf(id) === one.chapter);
    if (mine.length === 0) continue;
    lines.push(`### 第 ${one.chapter} 章 · ${mine.length} 条`);
    lines.push("");
    for (const line of wrap(mine)) lines.push(`- ${line}`);
    lines.push("");
  }
  if (extraIds.length > 0) {
    lines.push("## 内容包里手写的题");
    lines.push("");
    lines.push(LINE);
    lines.push("");
    lines.push("这些不是从老课程搬来的，是照着教材另写的（没有对应的老 id）：");
    lines.push("");
    for (const line of wrap(extraIds)) lines.push(`- ${line}`);
    lines.push("");
  }
  return lines.join("\n");
}

import type { CoursePack, PackPoint } from "./schema.ts";
import { SEMESTER_WEEKS, weekLabel } from "./semester.ts";

export interface CounterexampleRow {
  pack: string;
  packTitle: string;
  point: string;
  no: number;
  title: string;
  premise: string;
  note: string;
  red: string[];
  week?: string;
  homework?: string;
}

const mentions = (expr: string, key: string): boolean =>
  new RegExp(`(^|[^A-Za-z0-9_])${key}($|[^A-Za-z0-9_])`).test(expr);

/**
 * 拖到反例档时，哪几行读数会变红。
 * 判据只有一条：这行读数的表达式里出现了反例参数。
 * 参数只推曲线、读数不变时，如实写「曲线（读数不变）」，不假装有红行。
 */
export const redLines = (point: PackPoint): string[] => {
  const keys = Object.keys(point.fail?.params ?? {});
  const hit = (point.readouts ?? [])
    .filter((line) => keys.some((key) => mentions(line.expr, key)))
    .map((line) => line.label);
  if (hit.length > 0) return hit;
  return (point.readouts ?? []).length > 0 ? ["曲线（读数不变）"] : [];
};

/** 屏 → 排课周次与课后交什么；只对进过 16 周表的屏有值。 */
const weekIndex = (): Map<string, { week: string; homework: string }> => {
  const index = new Map<string, { week: string; homework: string }>();
  for (const week of SEMESTER_WEEKS) {
    for (const screen of week.screens) {
      const key = `${screen.pack}#${screen.id}`;
      // 同一屏在学期里出现两次时，记「先出现的那周」——首次讲到它才算它的位置。
      if (!index.has(key)) {
        index.set(key, { week: weekLabel(week), homework: week.homework });
      }
    }
  }
  return index;
};

/** 全部反例行，按包顺序 + 屏序号排列。 */
export const counterexamples = (packs: CoursePack[]): CounterexampleRow[] => {
  const weeks = weekIndex();
  return packs.flatMap((pack) =>
    [...pack.points]
      .sort((a, b) => a.no - b.no)
      .filter((point) => point.fail)
      .map((point) => {
        const week = weeks.get(`${pack.id}#${point.id}`);
        return {
          pack: pack.id,
          packTitle: pack.title,
          point: point.id,
          no: point.no,
          title: point.title,
          premise: point.fail?.when ?? "",
          note: point.fail?.note ?? "",
          red: redLines(point),
          week: week?.week,
          homework: week?.homework,
        };
      }),
  );
};

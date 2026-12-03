/**
 * 参数体检：把所有能拨的东西都拨一遍，看页面变不变。
 *
 * 三类参数各查一遍：
 *   滑块     —— 知识点上的数值参数（拨 min / mid / max）；
 *   下拉     —— 知识点上的选项参数（逐档全拨，不跳档）；
 *   章节参数 —— 课程页每章的默认参数（知识点没单独覆盖时，页面上用的就是它）。
 *
 * 判据分三档：
 *   有效     —— 默认档下单独拨动它，读数/结论/曲线/判据至少有一处变化；
 *   条件有效 —— 默认档下拨了不动，但把某个别的参数拨到另一档之后就动了（记下是哪一个）；
 *   真死     —— 怎么拨都不动，等于页面上的摆设。
 *
 * 用法：
 *   node scripts/gen-control-audit.ts          重新生成 docs/criteria/R247-滑块体检.md
 *   node scripts/gen-control-audit.ts --check  只核一遍，对不上退出 1
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  KNOWLEDGE_POINTS,
  pointParams,
} from "../src/course/knowledge.ts";
import {
  computeKnowledgePoint,
  chapterByNo,
  COURSE_CHAPTERS,
  KNOWLEDGE_CONTROLS,
  type CourseParam,
  type CourseView,
} from "../src/core/course.ts";

const OUT = new URL("../docs/criteria/R247-滑块体检.md", import.meta.url);

const signature = (view: CourseView): string =>
  JSON.stringify({
    readouts: view.readouts,
    conclusion: view.conclusion,
    series: view.series,
    failed: view.failed,
  });

const isChoice = (param: CourseParam): boolean => Boolean(param.options?.length);

/** 这个参数要试哪些档位：下拉逐档全试，滑块试 min / mid / max。 */
const valuesOf = (param: CourseParam): number[] => {
  if (param.options?.length) return param.options.map((_, index) => index);
  const mid = Math.round((param.min + param.max) / 2 / param.step) * param.step;
  return [param.min, Number(mid.toFixed(6)), param.max];
};

type Dead = { where: string; key: string; label: string; kind: string };

const conditional: Array<{ where: string; key: string; label: string; trigger: string }> = [];
const dead: Dead[] = [];

let sliderCount = 0;
let choiceCount = 0;
let aliveCount = 0;
let choiceAlive = 0;
let conditionalSlider = 0;
let conditionalChoice = 0;

for (const point of KNOWLEDGE_POINTS) {
  if (point.status !== "ready" || !point.model) continue;
  const chapter = chapterByNo(point.no);
  if (!chapter) continue;
  const controls =
    point.controls ?? KNOWLEDGE_CONTROLS[point.model] ?? chapter.params;
  const base: Record<string, number> = {
    ...chapter.defaults,
    ...pointParams(point.no, point),
  };
  const where = `${point.no} ${point.id}`;

  for (const param of controls) {
    const isSlider = !isChoice(param);
    const values = valuesOf(param);
    const alone = new Set<string>();
    for (const value of values) {
      alone.add(signature(computeKnowledgePoint(point.model, { ...base, [param.key]: value })));
    }
    if (isSlider) sliderCount += 1;
    else choiceCount += 1;
    if (alone.size > 1) {
      if (isSlider) aliveCount += 1;
      else choiceAlive += 1;
      continue;
    }

    // 单独拨不动：看是不是要别的参数先拨到某档。
    let trigger: string | null = null;
    outer: for (const other of controls) {
      if (other.key === param.key) continue;
      for (const otherValue of valuesOf(other)) {
        const moved = new Set<string>();
        for (const value of values) {
          moved.add(
            signature(
              computeKnowledgePoint(point.model, {
                ...base,
                [other.key]: otherValue,
                [param.key]: value,
              }),
            ),
          );
        }
        if (moved.size > 1) {
          const label = other.options
            ? `「${other.label}」拨到「${other.options[otherValue] ?? otherValue}」`
            : `「${other.label}」拨到 ${otherValue}`;
          trigger = label;
          break outer;
        }
      }
    }

    if (trigger) {
      if (isSlider) conditionalSlider += 1;
      else conditionalChoice += 1;
      conditional.push({ where, key: param.key, label: param.label, trigger });
    } else {
      dead.push({
        where,
        key: param.key,
        label: param.label,
        kind: isChoice ? `下拉 ${param.options?.length ?? 0} 档` : `滑块 ${param.min}–${param.max}`,
      });
    }
  }
}

// 章节级参数：知识点没覆盖到的章默认值，页面上照样是可拨的。
let chapterParamCount = 0;
let chapterDead = 0;
const chapterDeadRows: Dead[] = [];
for (const chapter of COURSE_CHAPTERS) {
  const base: Record<string, number> = { ...chapter.defaults };
  for (const param of chapter.params) {
    chapterParamCount += 1;
    const seen = new Set<string>();
    for (const value of valuesOf(param)) {
      seen.add(signature(chapter.compute({ ...base, [param.key]: value })));
    }
    if (seen.size < 2) {
      chapterDead += 1;
      chapterDeadRows.push({
        where: `${chapter.no} ${chapter.title}`,
        key: param.key,
        label: param.label,
        kind: isChoice(param) ? `下拉 ${param.options?.length ?? 0} 档` : `滑块 ${param.min}–${param.max}`,
      });
    }
  }
}

const lines: string[] = [];
lines.push("# R247 · 参数体检：拨了到底有没有反应");
lines.push("");
lines.push(
  `一共 ${sliderCount} 个滑块、${choiceCount} 个下拉、${chapterParamCount} 个章节级参数，逐个拨一遍，看读数、结论、曲线、判据这四样里有没有变化。`,
);
lines.push("");
lines.push(
  `滑块：有效 ${aliveCount}、条件有效 ${conditionalSlider}、真死 ${dead.length}；下拉：逐档全拨，有效 ${choiceAlive}、默认档下不动 ${choiceCount - choiceAlive}（见下表）；章节级参数：真死 ${chapterDead} 个。`,
);
lines.push("");
lines.push("## 一、条件有效的参数");
lines.push("");
if (conditional.length === 0) {
  lines.push("一个都没有：每个参数单独拨都动。");
} else {
  lines.push("这些参数本身没问题，但默认档下拨它不动——要先把它依赖的那个参数拨到指定档才生效。");
  lines.push("");
  lines.push("| 知识点 | 参数 | 标签 | 先动哪个 |");
  lines.push("| --- | --- | --- | --- |");
  for (const row of conditional) {
    lines.push(`| ${row.where} | \`${row.key}\` | ${row.label} | ${row.trigger} |`);
  }
}
lines.push("");
lines.push("## 二、真死的参数");
lines.push("");
if (dead.length === 0) {
  lines.push("一个都没有：所有滑块的每一档都能让页面变化。");
} else {
  lines.push("| 知识点 | 参数 | 标签 | 形态 |");
  lines.push("| --- | --- | --- | --- |");
  for (const row of dead) {
    lines.push(`| ${row.where} | \`${row.key}\` | ${row.label} | ${row.kind} |`);
  }
}
lines.push("");
lines.push("## 三、章节级参数");
lines.push("");
lines.push(
  `课程页每章还有一组默认参数（知识点没覆盖时就是它在起作用），共 ${chapterParamCount} 个，拨不动的 ${chapterDead} 个。`,
);
lines.push("");
if (chapterDeadRows.length > 0) {
  lines.push("| 章 | 参数 | 标签 | 形态 |");
  lines.push("| --- | --- | --- | --- |");
  for (const row of chapterDeadRows) {
    lines.push(`| ${row.where} | \`${row.key}\` | ${row.label} | ${row.kind} |`);
  }
  lines.push("");
}
lines.push("## 四、怎么复查");
lines.push("");
lines.push("```bash");
lines.push("node scripts/gen-control-audit.ts --check   # 表与代码算的对不上就退出 1，并报出第几行");
lines.push("node --test tests/controls-alive.test.ts   # 真死必须为 0，表里的数字与现算一致");
lines.push("```");
lines.push("");

const text = lines.join("\n");

if (process.argv.includes("--check")) {
  const onDisk = readFileSync(OUT, "utf8");
  if (onDisk.split("\r\n").join("\n") === text) {
    console.log(
      `参数体检表已是最新：${sliderCount} 个滑块，${choiceCount} 个下拉，${chapterParamCount} 个章节级参数，真死 ${dead.length + chapterDead} 个`,
    );
    process.exit(0);
  }
  const a = onDisk.split(/\r?\n/);
  const b = text.split("\n");
  const at = a.findIndex((line, index) => line !== b[index]);
  console.error(`参数体检表与代码算的对不上：第 ${at + 1} 行`);
  console.error(`  文档：${a[at] ?? "（没有这一行）"}`);
  console.error(`  实算：${b[at] ?? "（没有这一行）"}`);
  console.error("改法：node scripts/gen-control-audit.ts 重新生成，再看 diff 确认只变了该变的。");
  process.exit(1);
}

writeFileSync(OUT, text, "utf8");
console.log(
  `参数体检表已写：${sliderCount} 个滑块，${choiceCount} 个下拉，${chapterParamCount} 个章节级参数，真死 ${dead.length + chapterDead} 个`,
);

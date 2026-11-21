/**
 * 滑块体检：逐个知识点、逐个滑块，拨一拨看页面变不变。
 *
 * 判据分三档：
 *   有效     —— 默认档下单独拨动它，读数/结论/曲线至少有一处变化；
 *   条件有效 —— 默认档下拨了不动，但把某个别的滑块拨到另一档之后就动了（记下是哪一个）；
 *   真死     —— 怎么拨都不动，等于页面上的摆设。
 *
 * 用法：
 *   node scripts/gen-control-audit.ts          重新生成 docs/criteria/R247-滑块体检.md
 *   node scripts/gen-control-audit.ts --check  只核一遍，对不上退出 1
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  KNOWLEDGE_POINTS,
  pointParams,
} from "../src/course/knowledge.ts";
import {
  computeKnowledgePoint,
  chapterByNo,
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

const valuesOf = (param: CourseParam): number[] => {
  const mid = Math.round((param.min + param.max) / 2 / param.step) * param.step;
  return [param.min, Number(mid.toFixed(6)), param.max];
};

type Verdict = "有效" | "条件有效" | "真死";

interface Row {
  point: string;
  model: string;
  key: string;
  label: string;
  verdict: Verdict;
  trigger: string;
}

const rows: Row[] = [];

for (const point of KNOWLEDGE_POINTS) {
  if (!point.model || point.status !== "ready") continue;
  const chapter = chapterByNo(point.no);
  if (!chapter) continue;
  const controls: CourseParam[] =
    point.controls ?? KNOWLEDGE_CONTROLS[point.model] ?? chapter.params;
  const base = { ...chapter.defaults, ...pointParams(point.no, point) };

  for (const control of controls) {
    const alone = new Set(
      valuesOf(control).map((value) =>
        signature(computeKnowledgePoint(point.model, { ...base, [control.key]: value })),
      ),
    );
    if (alone.size > 1) {
      rows.push({
        point: `${point.no} ${point.id}`,
        model: point.model,
        key: control.key,
        label: control.label,
        verdict: "有效",
        trigger: "—",
      });
      continue;
    }

    let trigger = "";
    for (const other of controls.filter((item) => item.key !== control.key)) {
      for (const value of valuesOf(other)) {
        const probed = { ...base, [other.key]: value };
        const seen = new Set(
          valuesOf(control).map((v) =>
            signature(computeKnowledgePoint(point.model, { ...probed, [control.key]: v })),
          ),
        );
        if (seen.size > 1) {
          trigger = `${other.key} = ${value}`;
          break;
        }
      }
      if (trigger) break;
    }

    rows.push({
      point: `${point.no} ${point.id}`,
      model: point.model,
      key: control.key,
      label: control.label,
      verdict: trigger ? "条件有效" : "真死",
      trigger: trigger || "—",
    });
  }
}

const count = (verdict: Verdict): number => rows.filter((r) => r.verdict === verdict).length;
const lines: string[] = [];
lines.push("# R247 滑块体检：拨了到底有没有反应");
lines.push("");
lines.push(
  `逐个知识点、逐个滑块地拨一遍：默认档下单独拨，读数、结论、曲线三者至少有一处变，算「有效」；默认档下不动、但把某个别的滑块拨到另一档之后就动，算「条件有效」；怎么拨都不动，算「真死」。`,
);
lines.push("");
lines.push(
  `一共 ${rows.length} 个滑块：有效 ${count("有效")}、条件有效 ${count("条件有效")}、真死 ${count("真死")}。`,
);
lines.push("");
lines.push("## 一、条件有效的滑块");
lines.push("");
lines.push("默认档下拨了没反应，是因为它们只在另一个档位下才有意义。表里写出「先动哪个滑块才有效」，也就是用户会遇到的「这个滑块怎么拖都不动」的真实原因。");
lines.push("");
lines.push("| 知识点 | 滑块 | 标签 | 先动哪个 |");
lines.push("| --- | --- | --- | --- |");
for (const row of rows.filter((r) => r.verdict === "条件有效")) {
  lines.push(`| ${row.point} | \`${row.key}\` | ${row.label} | \`${row.trigger}\` |`);
}
lines.push("");
lines.push("## 二、真死的滑块");
lines.push("");
if (count("真死") === 0) {
  lines.push("一个都没有。");
} else {
  lines.push("| 知识点 | 滑块 | 标签 |");
  lines.push("| --- | --- | --- |");
  for (const row of rows.filter((r) => r.verdict === "真死")) {
    lines.push(`| ${row.point} | \`${row.key}\` | ${row.label} |`);
  }
}
lines.push("");
lines.push("## 三、怎么复查");
lines.push("");
lines.push("```bash");
lines.push("node scripts/gen-control-audit.ts --check");
lines.push("node --test tests/controls-alive.test.ts");
lines.push("```");
lines.push("");
lines.push("这张表是从代码现算的：`tests/controls-alive.test.ts` 会跑同一个函数，真死的滑块出现一个，用例就红。");
lines.push("");

const text = lines.join("\r\n");
if (process.argv.includes("--check")) {
  const onDisk = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
  if (onDisk !== text) {
    const a = onDisk.split(/\r?\n/);
    const b = text.split("\r\n");
    const index = a.findIndex((line, i) => line !== b[i]);
    console.error(`滑块体检表与代码算的对不上：第 ${index + 1} 行`);
    console.error(`  文档：${a[index] ?? "（没有这一行）"}`);
    console.error(`  实算：${b[index] ?? "（没有这一行）"}`);
    console.error("改完跑一遍 node scripts/gen-control-audit.ts");
    process.exit(1);
  }
  console.log(`滑块体检表已是最新：${rows.length} 个滑块，真死 ${count("真死")} 个`);
  process.exit(0);
}

writeFileSync(OUT, text, "utf8");
console.log(
  `滑块体检表已写：${rows.length} 个滑块，有效 ${count("有效")}、条件有效 ${count("条件有效")}、真死 ${count("真死")}`,
);
void execFileSync;

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { KNOWLEDGE_POINTS, pointParams } from "../src/course/knowledge.ts";
import {
  COURSE_CHAPTERS,
  KNOWLEDGE_CONTROLS,
  chapterByNo,
  computeKnowledgePoint,
  type CourseParam,
  type CourseView,
} from "../src/core/course.ts";

const root = new URL("../", import.meta.url);
const cwd = root.pathname.replace(/^\/([A-Za-z]:)/, "$1");
const DOC = new URL("../docs/criteria/R247-滑块体检.md", import.meta.url);

const doc = readFileSync(DOC, "utf8");
const lines = doc.split(/\r?\n/);

const signature = (view: CourseView): string =>
  JSON.stringify({
    readouts: view.readouts,
    conclusion: view.conclusion,
    series: view.series,
    failed: view.failed,
  });

const isChoice = (param: CourseParam): boolean => Boolean(param.options?.length);

/** 与 scripts/gen-control-audit.ts 同一套：下拉逐档全拨，滑块试 min / mid / max。 */
const valuesOf = (param: CourseParam): number[] => {
  if (param.options?.length) return param.options.map((_, index) => index);
  const mid = Math.round((param.min + param.max) / 2 / param.step) * param.step;
  return [param.min, Number(mid.toFixed(6)), param.max];
};

/** 真死 = 单独拨不动、配合别的参数也不动。 */
function deadControls(): string[] {
  const dead: string[] = [];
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
      if (alone.size > 1) continue;
      let alive = false;
      for (const other of controls.filter((item) => item.key !== control.key)) {
        for (const value of valuesOf(other)) {
          const probed = { ...base, [other.key]: value };
          const seen = new Set(
            valuesOf(control).map((v) =>
              signature(computeKnowledgePoint(point.model, { ...probed, [control.key]: v })),
            ),
          );
          if (seen.size > 1) {
            alive = true;
            break;
          }
        }
        if (alive) break;
      }
      if (!alive) dead.push(`${point.no} ${point.id} · ${control.key}（${control.label}）`);
    }
  }
  return dead;
}

test("没有真死的参数：每个滑块 / 下拉要么自己动，要么配合别的参数能动", () => {
  const dead = deadControls();
  assert.deepEqual(dead, [], `这些参数怎么拨都不动：${dead.join("、")}`);
});

test("体检表的表头数字与代码现算的一致", () => {
  let sliders = 0;
  let choices = 0;
  let alive = 0;
  let choiceAlive = 0;
  for (const point of KNOWLEDGE_POINTS) {
    if (!point.model || point.status !== "ready") continue;
    const chapter = chapterByNo(point.no);
    if (!chapter) continue;
    const controls: CourseParam[] =
      point.controls ?? KNOWLEDGE_CONTROLS[point.model] ?? chapter.params;
    const base = { ...chapter.defaults, ...pointParams(point.no, point) };
    for (const control of controls) {
      const seen = new Set(
        valuesOf(control).map((value) =>
          signature(computeKnowledgePoint(point.model, { ...base, [control.key]: value })),
        ),
      );
      if (isChoice(control)) {
        choices += 1;
        if (seen.size > 1) choiceAlive += 1;
      } else {
        sliders += 1;
        if (seen.size > 1) alive += 1;
      }
    }
  }

  let chapterParams = 0;
  let chapterDead = 0;
  for (const chapter of COURSE_CHAPTERS) {
    for (const param of chapter.params) {
      chapterParams += 1;
      const seen = new Set(
        valuesOf(param).map((value) =>
          signature(chapter.compute({ ...chapter.defaults, [param.key]: value })),
        ),
      );
      if (seen.size < 2) chapterDead += 1;
    }
  }

  const header = `一共 ${sliders} 个滑块、${choices} 个下拉、${chapterParams} 个章节级参数`;
  assert.ok(
    doc.includes(header),
    `体检表里应写「${header}」，实际那行是：${lines.find((line) => line.startsWith("一共"))}`,
  );

  const dead = deadControls().length;
  const conditionalSliders = sliders - alive - dead;
  const summary = `滑块：有效 ${alive}、条件有效 ${conditionalSliders}、真死 ${dead}；下拉：逐档全拨，有效 ${choiceAlive}、默认档下不动 ${choices - choiceAlive}（见下表）；章节级参数：真死 ${chapterDead} 个。`;
  assert.ok(doc.includes(summary), `体检表的汇总行应是「${summary}」`);
});

test("条件有效的参数逐条对得上，且「先动哪个」真是那个知识点自己的参数", () => {
  const rows = lines
    .filter((line) => /^\| \d+ \d+-[\w-]+ \| `/.test(line))
    .map((line) => line.split("|").map((cell) => cell.trim()))
    .map((cells) => ({
      point: cells[1],
      key: cells[2].replace(/`/g, ""),
      trigger: cells[4],
    }));

  assert.ok(rows.length >= 10, `条件有效的参数应该有一批，实际只解析到 ${rows.length} 行`);

  for (const row of rows) {
    const point = KNOWLEDGE_POINTS.find((item) => `${item.no} ${item.id}` === row.point);
    assert.ok(point, `体检表里的知识点在注册表里找不到：${row.point}`);
    const chapter = chapterByNo(point.no);
    assert.ok(chapter);
    const controls: CourseParam[] =
      point.controls ?? KNOWLEDGE_CONTROLS[point.model!] ?? chapter.params;
    const keys = controls.map((item) => item.key);
    assert.ok(keys.includes(row.key), `${row.point} 没有名为 ${row.key} 的参数`);

    const triggerKey = row.trigger.match(/「(.+?)」拨到/)?.[1];
    assert.ok(triggerKey, `${row.point} 的「先动哪个」写法读不出参数名：${row.trigger}`);
    const trigger = controls.find((item) => item.label === triggerKey);
    assert.ok(
      trigger,
      `${row.point} 的「先动哪个」写了「${triggerKey}」，但这个知识点没有这个标签的参数`,
    );
    assert.notEqual(trigger.key, row.key, `${row.point} 的「先动哪个」不该是自己`);
  }
});

test("默认档下不动的那一个就是下拉：写进了表里，不是漏了", () => {
  const rows = lines
    .filter((line) => /^\| \d+ \d+-[\w-]+ \| `/.test(line))
    .map((line) => line.split("|").map((cell) => cell.trim()));
  const kpbcd = rows.find((cells) => cells[1] === "6 6-longzero" && cells[2] === "`kpbcd`");
  assert.ok(kpbcd, "6-longzero 的差分编码下拉默认档下不动，应该出现在表里");
  assert.match(kpbcd[4], /「码型」拨到「差分 2DPSK」/, "它的「先动哪个」应该是把码型拨到「差分 2DPSK」");
});

test("章节级参数和下拉都过一遍：真死为 0 且表里写明了", () => {
  assert.match(doc, /章节级参数：真死 0 个/, "体检表应写明章节级参数真死 0 个");
  assert.match(doc, /## 三、章节级参数/, "体检表应有章节级参数一节");
});

test("体检表跟代码对得上：生成脚本 --check 退出 0", () => {
  const out = execFileSync(process.execPath, ["scripts/gen-control-audit.ts", "--check"], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
  assert.match(out, /参数体检表已是最新/);
});

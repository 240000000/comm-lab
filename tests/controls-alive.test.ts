import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { KNOWLEDGE_POINTS, pointParams } from "../src/course/knowledge.ts";
import {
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

const valuesOf = (param: CourseParam): number[] => {
  const mid = Math.round((param.min + param.max) / 2 / param.step) * param.step;
  return [param.min, Number(mid.toFixed(6)), param.max];
};

/** 与 scripts/gen-control-audit.ts 同一套判据：真死 = 单独拨不动、配合别的滑块也不动。 */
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

test("没有真死的滑块：每个滑块要么自己动，要么配合另一个滑块能动", () => {
  const dead = deadControls();
  assert.deepEqual(dead, [], `这些滑块怎么拨都不动：${dead.join("、")}`);
});

test("体检表的表头数字与代码现算的一致", () => {
  let total = 0;
  let alive = 0;
  for (const point of KNOWLEDGE_POINTS) {
    if (!point.model || point.status !== "ready") continue;
    const chapter = chapterByNo(point.no);
    if (!chapter) continue;
    const controls: CourseParam[] =
      point.controls ?? KNOWLEDGE_CONTROLS[point.model] ?? chapter.params;
    const base = { ...chapter.defaults, ...pointParams(point.no, point) };
    for (const control of controls) {
      total += 1;
      const seen = new Set(
        valuesOf(control).map((value) =>
          signature(computeKnowledgePoint(point.model, { ...base, [control.key]: value })),
        ),
      );
      if (seen.size > 1) alive += 1;
    }
  }
  const dead = deadControls().length;
  const conditional = total - alive - dead;
  const summary = `一共 ${total} 个滑块：有效 ${alive}、条件有效 ${conditional}、真死 ${dead}。`;
  assert.ok(doc.includes(summary), `体检表里应写「${summary}」，实际那行是：${lines.find((l) => l.startsWith("一共"))}`);
});

test("条件有效的滑块逐条对得上，且「先动哪个」真是那个知识点自己的滑块", () => {
  const rows = lines
    .filter((line) => /^\| \d+ \d+-[\w-]+ \| `/.test(line))
    .map((line) => line.split("|").map((cell) => cell.trim()))
    .map((cells) => ({ point: cells[1], key: cells[2].replace(/`/g, ""), trigger: cells[4].replace(/`/g, "") }));

  assert.ok(rows.length >= 10, `条件有效的滑块应该有一批，实际只解析到 ${rows.length} 行`);

  for (const row of rows) {
    const point = KNOWLEDGE_POINTS.find((item) => `${item.no} ${item.id}` === row.point);
    assert.ok(point, `体检表里的知识点在注册表里找不到：${row.point}`);
    const chapter = chapterByNo(point.no);
    assert.ok(chapter);
    const controls: CourseParam[] =
      point.controls ?? KNOWLEDGE_CONTROLS[point.model!] ?? chapter.params;
    const keys = controls.map((item) => item.key);
    assert.ok(keys.includes(row.key), `${row.point} 没有名为 ${row.key} 的滑块`);
    const triggerKey = row.trigger.split(" = ")[0];
    assert.ok(
      keys.includes(triggerKey),
      `${row.point} 的「先动哪个」写了 ${triggerKey}，但这个知识点没有这个滑块`,
    );
    assert.notEqual(triggerKey, row.key, `${row.point} 的「先动哪个」不该是自己`);
  }
});

test("体检表跟代码对得上：生成脚本 --check 退出 0", () => {
  const out = execFileSync(process.execPath, ["scripts/gen-control-audit.ts", "--check"], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
  assert.match(out, /滑块体检表已是最新/);
});

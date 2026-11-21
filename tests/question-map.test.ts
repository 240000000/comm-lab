import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/**
 * R194 的题型映射必须与 R185 的习题表同源：每道习题恰好归一个族。
 * 这条断言的作用是拦住「以后往 R185 加了题、忘了在映射里归类」的漂移。
 */

const R185 = "docs/criteria/R185-习题覆盖.md";
const R194 = "docs/criteria/R194-题型映射.md";

/** 从 markdown 表格行里切出单元格（去掉首尾空串）。 */
function cellsOf(line: string): string[] {
  return line.split("|").slice(1, -1).map((s) => s.trim());
}

function exercisesFromR185(): string[] {
  const ids: string[] = [];
  for (const line of readFileSync(R185, "utf8").split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = cellsOf(line);
    if (cells.length < 4) continue;
    const [, no, kind] = cells;
    if (kind !== "习题") continue;
    if (!/^\d+-\d+$/.test(no)) continue;
    ids.push(no);
  }
  return ids;
}

function anchorsFromR194(): string[] {
  const ids: string[] = [];
  for (const line of readFileSync(R194, "utf8").split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = cellsOf(line);
    if (cells.length < 4) continue;
    const anchor = cells[2];
    if (!/\d+-\d+/.test(anchor)) continue;
    ids.push(...(anchor.match(/\d+-\d+/g) ?? []));
  }
  return ids;
}

test("题型映射：每道习题恰好归一个族，不漏不重", () => {
  const ex = exercisesFromR185();
  const anchors = anchorsFromR194();
  assert.ok(ex.length > 0, "R185 里没读到习题行，表格格式可能变了");

  const dup = anchors.filter((id, i) => anchors.indexOf(id) !== i);
  assert.deepEqual(dup, [], "同一个题号在映射表里被归了多次");

  const missing = ex.filter((id) => !anchors.includes(id));
  assert.deepEqual(missing, [], "这些习题在映射表里没有归属");

  const extra = anchors.filter((id) => !ex.includes(id));
  assert.deepEqual(extra, [], "映射表里出现了不是「习题」的题号");

  assert.equal(anchors.length, ex.length, "映射表锚点数与习题数不一致");
});

test("题型映射：模块清单与知识点层的现有模块对得上", () => {
  const map = readFileSync(R194, "utf8");
  // 四个现成模块必须在映射表里出现，防止文档与代码各说各话。
  for (const id of ["sample-spec", "code-distance", "rate-budget", "ber-answer"]) {
    assert.ok(map.includes(`\`${id}\``), `映射表没提现成模块 ${id}`);
  }
  // 缺口族必须点名「缺模块」，不能含糊成「暂无」。
  const gaps = map.split("\n").filter((l) => l.startsWith("|") && l.includes("缺模块"));
  assert.ok(gaps.length >= 8, `缺口族少于 8 行（实读 ${gaps.length} 行）`);
});

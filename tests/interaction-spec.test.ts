import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { interactionOf, snapParam } from "../src/content/interactions.ts";
import { valueFromX } from "../src/labs/chartPick.ts";
import type { CoursePack } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../public/content/", import.meta.url));

function allPacks(): Array<{ id: string; pack: CoursePack }> {
  const index = JSON.parse(readFileSync(root + "index.json", "utf8")) as {
    packs: Array<{ id: string; path: string }>;
  };
  return index.packs.map((entry) => ({
    id: entry.id,
    pack: JSON.parse(readFileSync(root + entry.path, "utf8")) as CoursePack,
  }));
}

test("全站 767 个知识点都有自己的交互规格", () => {
  let total = 0;
  const kinds = new Set<string>();
  for (const { id, pack } of allPacks()) {
    for (const point of pack.points) {
      total += 1;
      const spec = interactionOf(point, id);
      kinds.add(spec.kind);
      assert.ok(spec.hint.trim().length > 0, `${id}/${point.id} 没有交互提示`);
      assert.ok(spec.label.trim().length > 0, `${id}/${point.id} 没有交互标签`);
      assert.ok(
        ["drag-marker", "matrix-probe", "bit-flip", "compare", "sweep"].includes(spec.kind),
        `${id}/${point.id} 的交互类型不认识：${spec.kind}`,
      );
      if (spec.kind === "drag-marker") {
        assert.ok(
          point.params.some((param) => param.key === spec.param),
          `${id}/${point.id} 的拖拽参数 ${spec.param} 不在 params 里`,
        );
      }
      if (spec.kind === "matrix-probe") assert.ok(point.figure.matrix, `${id}/${point.id} 不是矩阵`);
      if (spec.kind === "compare") {
        assert.equal(spec.compareDefault, true, `${id}/${point.id} 的对照档没有默认打开`);
      }
      if (spec.kind === "bit-flip") {
        assert.ok((point.figure.sequences ?? []).length > 0, `${id}/${point.id} 不是序列`);
      }
    }
  }
  assert.equal(total, 767, `全站应 767 个点，实际 ${total}`);
  assert.ok(kinds.size >= 5, `交互类型只有 ${[...kinds].join("、")}`);
});

test("横轴取点：线性和对数都落在给定范围里", () => {
  const rect = { left: 0, width: 200 };
  assert.ok(Math.abs(valueFromX(64, rect, [0, 10], false) - 0) < 1e-9);
  assert.ok(Math.abs(valueFromX(180, rect, [0, 10], false) - 10) < 1e-9);
  assert.ok(Math.abs(valueFromX(122, rect, [0, 10], false) - 5) < 1e-9);
  assert.ok(Math.abs(valueFromX(122, rect, [1, 100], true) - 10) < 1e-9);
});

test("扫参吸附到档位，且不越过上下限", () => {
  const param = { key: "x", label: "x", min: 0, max: 2, step: 0.25, default: 0, unit: "" };
  assert.equal(snapParam(param, 0.37), 0.25);
  assert.equal(snapParam(param, -10), 0);
  assert.equal(snapParam(param, 99), 2);
});

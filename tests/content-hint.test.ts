import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { hintText } from "../src/core/course.ts";
import type { CoursePack } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../public/content/", import.meta.url));

function allPacks(): CoursePack[] {
  const index = JSON.parse(readFileSync(root + "index.json", "utf8")) as { packs: Array<{ path: string }> };
  return index.packs.map((entry) => JSON.parse(readFileSync(root + entry.path, "utf8")) as CoursePack);
}

test("读数提示：字符串原样返回，公式对象收成一句话", () => {
  assert.equal(hintText("脉宽 1.5 ms"), "脉宽 1.5 ms");
  assert.equal(hintText({ formula: "a+b", when: "a>0" }), "公式：a+b；适用：a>0");
  assert.equal(hintText({ formula: "a+b" }), "公式：a+b");
  assert.equal(hintText(undefined), undefined);
});

test("全站知识点的读数提示都能渲染成非空文本", () => {
  let points = 0;
  let hints = 0;
  for (const pack of allPacks()) {
    for (const point of pack.points) {
      points += 1;
      for (const readout of point.readouts) {
        if (readout.hint === undefined) continue;
        hints += 1;
        const text = hintText(readout.hint);
        assert.ok(text && text.trim().length > 0, `${pack.id}/${point.id}/${readout.label} 的 hint 渲染为空`);
        assert.ok(!text.includes("[object Object]"), `${pack.id}/${point.id}/${readout.label} 的 hint 被渲染成对象`);
      }
    }
  }
  assert.ok(points > 0, "一个知识点都没读到");
  assert.ok(hints > 0, "一条读数提示都没读到");
});

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runDemo } from "../scripts/demo-exchange.ts";

const transcript = new URL("../docs/archive/R516-交换包四场景.txt", import.meta.url);

test("交换包四场景：坏点拦下、同一点覆盖要 --force、两位作者各立标签、往返不漂", () => {
  const demo = runDemo();
  assert.equal(demo.ok, true, "某个场景没按预期走");
  assert.equal(demo.text, readFileSync(transcript, "utf8"), "仓库里的记录和现场跑出来的不一致，改完记得重跑脚本");
});

test("记录里四件事都留了名", () => {
  const text = readFileSync(transcript, "utf8");
  for (const key of ["坏点", "不带 --force 不覆盖", "各立标签", "再导一次", "未变 2", "替换 1、未变 1"]) {
    assert.ok(text.includes(key), `记录里缺「${key}」`);
  }
});

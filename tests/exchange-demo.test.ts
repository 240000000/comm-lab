import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runDemo } from "../scripts/demo-exchange.ts";

const transcript = new URL("../docs/archive/R502-交换包三场景.txt", import.meta.url);

test("交换包三场景：坏点拦下、覆盖要 --force、撞号改名", () => {
  const demo = runDemo();
  assert.equal(demo.ok, true, "某个场景没按预期走");
  assert.equal(demo.text, readFileSync(transcript, "utf8"), "仓库里的记录和现场跑出来的不一致，改完记得重跑脚本");
});

test("记录里三件事都留了名", () => {
  const text = readFileSync(transcript, "utf8");
  for (const key of ["坏点", "不带 --force 不覆盖", "另立的", "id 撞车", "一个字节没动"]) {
    assert.ok(text.includes(key), `记录里缺「${key}」`);
  }
});

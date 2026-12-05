import { test } from "node:test";
import assert from "node:assert/strict";

import {
  buildScreenPrompt,
  explainScreen,
  screenExplainLine,
  EXPLAIN_SYSTEM_PROMPT,
} from "../src/course/assistantExplain.ts";
import type { ScreenContext } from "../src/course/screen.ts";

const SCREEN: ScreenContext = {
  no: 0,
  title: "QAM 星座实验台",
  params: [
    { label: "调制阶数", value: "16QAM" },
    { label: "信噪比", value: "12 dB" },
  ],
  readouts: [
    { label: "误码率", value: "1.25e-3" },
    { label: "误符号率", value: "2.5e-3" },
  ],
};

test("实验台提示词：标题、滑块、读数、问题按顺序带上", () => {
  const prompt = buildScreenPrompt(SCREEN, "为什么这图糊了");
  const lines = prompt.split("\n");
  assert.equal(lines[0], "用户在「QAM 星座实验台」这一页提问。");
  assert.ok(lines.includes("眼前的滑块：调制阶数=16QAM；信噪比=12 dB"));
  assert.ok(lines.includes("眼前的读数：误码率 = 1.25e-3；误符号率 = 2.5e-3"));
  assert.ok(lines.includes("用户问：为什么这图糊了"));
});

test("没有登记这一屏时直接算没有第二层，不调用模型", async () => {
  let called = false;
  const reply = await explainScreen("为什么", async () => {
    called = true;
    return { status: "ok", content: "不该被调用" };
  }, null);
  assert.equal(reply.status, "offline");
  assert.equal(called, false);
});

test("实验台讲解：成功时去掉首尾空白并带上系统提示", async () => {
  let system = "";
  const reply = await explainScreen("为什么会糊", async (_prompt, hint) => {
    system = hint;
    return { status: "ok", content: "  噪声把星座点推过了判决边界。  " };
  }, SCREEN);
  assert.deepEqual(reply, { status: "ok", text: "噪声把星座点推过了判决边界。" });
  assert.equal(system, EXPLAIN_SYSTEM_PROMPT);
});

test("实验台讲解：抛异常与空回话都只是没有第二层", async () => {
  const thrown = await explainScreen("为什么", async () => {
    throw new Error("network down");
  }, SCREEN);
  assert.equal(thrown.status, "error");
  const empty = await explainScreen("为什么", async () => ({ status: "ok", content: "   " }), SCREEN);
  assert.equal(empty.status, "error");
  assert.equal(screenExplainLine("噪声大了"), "讲解（这一屏）：噪声大了");
});

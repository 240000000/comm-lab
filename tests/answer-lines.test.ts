import test from "node:test";
import assert from "node:assert/strict";
import { answerLines } from "../src/answer/answerLines.ts";

function ok(over: Partial<{ headline: string; steps: string[]; caveat: string }> = {}) {
  return {
    status: "ok" as const,
    headline: over.headline ?? "这张图是 16QAM 星座图",
    steps: over.steps ?? ["横轴是同相分量", "纵轴是正交分量"],
    params: [],
    caveat: over.caveat,
    meta: { model: "deepseek-flash" },
  };
}

test("识图回执：头行 + 步骤 + 注意，空行丢掉", () => {
  const lines = answerLines(ok({ steps: ["第一步", " ", "第二步"], caveat: "噪声把点糊开了" }));
  assert.deepEqual(lines, ["这张图是 16QAM 星座图", "第一步", "第二步", "注意：噪声把点糊开了"]);
});

test("识图回执：步骤最多留六条", () => {
  const steps = Array.from({ length: 9 }, (_, i) => `第 ${i + 1} 步`);
  const lines = answerLines(ok({ steps }));
  assert.equal(lines.length, 7);
  assert.equal(lines.at(-1), "第 6 步");
});

test("识图回执：只有头行时也能显示", () => {
  assert.deepEqual(answerLines(ok({ steps: [] })), ["这张图是 16QAM 星座图"]);
});

test("识图回执：离线与报错各给一句人话", () => {
  assert.deepEqual(answerLines({ status: "offline" }), ["识图没走通：这台机器没配模型端点，配好再试。"]);
  assert.deepEqual(answerLines({ status: "error", message: "端点返回 502" }), ["识图没走通：端点返回 502"]);
});

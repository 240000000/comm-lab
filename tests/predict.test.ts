import test from "node:test";
import assert from "node:assert/strict";
import {
  directionOf,
  judgeGuess,
  numberIn,
  predictPrompt,
  verdictText,
} from "../src/labs/predict.ts";

test("预测：读数文本里能取出第一个数字，负号与全角减号都认", () => {
  assert.equal(numberIn("−32.7 dB"), -32.7);
  assert.equal(numberIn("1.50 V"), 1.5);
  assert.equal(numberIn("1200"), 1200);
  assert.equal(numberIn("1.2e3 个"), 1200);
  assert.equal(numberIn("没有数"), null);
  assert.equal(numberIn(undefined), null);
});

test("预测：拖动前后比大小，差得太小当作没动", () => {
  assert.equal(directionOf(1, 2), "up");
  assert.equal(directionOf(2, 1), "down");
  assert.equal(directionOf(1, 1 + 1e-12), "flat");
  assert.equal(directionOf(null, 2), "flat");
  assert.equal(directionOf(Number.NaN, 2), "flat");
});

test("预测：猜的方向与实测一致算对，不一致算反", () => {
  assert.equal(judgeGuess("up", 1, 3), "right");
  assert.equal(judgeGuess("down", 1, 3), "wrong");
  assert.equal(judgeGuess("up", 3, 1), "wrong");
  assert.equal(judgeGuess("down", 2, 2), "flat");
});

test("预测：问句里带读数名，结果文案把实际方向说清楚", () => {
  assert.match(predictPrompt("阻带衰减"), /「阻带衰减」/);
  assert.equal(verdictText("right", 1, 2), "猜对了。");
  assert.equal(verdictText("flat", 1, 1), "这次读数没动，换一档再试。");
  assert.equal(verdictText("wrong", 1, 3), "猜反了：实际是变大。");
  assert.equal(verdictText("wrong", 3, 1), "猜反了：实际是变小。");
});

// 桌宠的走动是纯数学，放在 node 里测：夹取不能越界、下一站不能原地打转、
// 逐帧靠拢不能越过目标。浏览器里只剩「把它画出来」和「接指针」两件事。
import { test } from "node:test";
import assert from "node:assert/strict";
import { PET_WIDTH, clampX, pickTarget, restDelay, stepToward } from "../src/labs/petPath.ts";

test("clampX: 两边留 12 px，窄视口也不越界", () => {
  assert.equal(clampX(-50, 1200), 12);
  assert.equal(clampX(5000, 1200), 1200 - PET_WIDTH - 12);
  assert.equal(clampX(300.4, 1200), 300);
  // 视口比小人还窄时，退化成左边留 12。
  assert.equal(clampX(80, 40), 12);
});

test("pickTarget: 取到的点离原地至少一个身位，且总在视口内", () => {
  let seed = 0;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 50; i += 1) {
    const target = pickTarget(600, 1440, rand, 140);
    assert.ok(target >= 12 && target <= 1440 - PET_WIDTH - 12, `越界：${target}`);
    assert.ok(Math.abs(target - 600) >= 140, `太近：${target}`);
  }
});

test("pickTarget: 视口窄到放不下两个身位时，走到另一头而不是原地不动", () => {
  const target = pickTarget(100, 200, () => 0.5, 140);
  assert.ok(target >= 12 && target <= 200 - PET_WIDTH - 12);
  assert.notEqual(target, 100);
});

test("stepToward: 一步不超过 maxStep，最后一步正好落到目标", () => {
  const half = stepToward(0, 100, 12);
  assert.deepEqual(half, { x: 12, done: false });
  const last = stepToward(96, 100, 12);
  assert.deepEqual(last, { x: 100, done: true });
  const back = stepToward(100, 0, 12);
  assert.deepEqual(back, { x: 88, done: false });
});

test("restDelay: 停下 6 到 16 秒之间", () => {
  assert.equal(restDelay(() => 0), 6000);
  assert.equal(restDelay(() => 1), 16000);
  assert.equal(restDelay(() => 0.5), 11000);
});

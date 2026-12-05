import test from "node:test";
import assert from "node:assert/strict";
import { getScreenContext, qamScreenContext, setScreenContext } from "../src/course/screen.ts";

test("QAM 实验台登记：三个滑块与两条读数都带上", () => {
  const screen = qamScreenContext(16, 12, 48000, "1.25e-3", "2.5e-3");
  assert.equal(screen.title, "QAM 星座实验台");
  assert.deepEqual(
    screen.params.map((param) => param.label),
    ["调制阶数", "信噪比", "比对的比特数"],
  );
  assert.equal(screen.params[0].value, "16QAM");
  assert.equal(screen.params[1].value, "12 dB");
  assert.equal(screen.params[2].value, "48,000");
  assert.deepEqual(
    screen.readouts.map((readout) => readout.value),
    ["1.25e-3", "2.5e-3"],
  );
});

test("换页清空：清空之后助教拿不到上一屏", () => {
  setScreenContext(qamScreenContext(4, 6, 1200, "这次没出错", "这次没出错"));
  assert.ok(getScreenContext());
  setScreenContext(null);
  assert.equal(getScreenContext(), null);
});

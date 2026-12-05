import test from "node:test";
import assert from "node:assert/strict";
import {
  getScreenContext,
  labScreenContext,
  qamScreenContext,
  setScreenContext,
} from "../src/course/screen.ts";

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

test("通用实验台登记：没有章节号，标题与读数原样带上", () => {
  const screen = labScreenContext(
    "OFDM 时频链路",
    [
      { label: "循环前缀", value: "16 个采样" },
      { label: "延时径", value: "20 个采样" },
    ],
    [
      { label: "有 CP 的误符号率", value: "0" },
      { label: "没有 CP 的误符号率", value: "3.10e-2" },
    ],
  );
  assert.equal(screen.no, 0);
  assert.equal(screen.title, "OFDM 时频链路");
  assert.deepEqual(
    screen.params.map((param) => `${param.label}=${param.value}`),
    ["循环前缀=16 个采样", "延时径=20 个采样"],
  );
  assert.deepEqual(
    screen.readouts.map((readout) => `${readout.label}=${readout.value}`),
    ["有 CP 的误符号率=0", "没有 CP 的误符号率=3.10e-2"],
  );
});

import test from "node:test";
import assert from "node:assert/strict";
import { resultCsv, stackLayout } from "../src/course/resultExport.ts";

test("结果导出：CSV 带表头，普通值一行一项", () => {
  const csv = resultCsv([
    { label: "调制", value: "16QAM" },
    { label: "误码率 BER", value: "1.19e-3" },
  ]);
  assert.equal(csv, "项目,值\n调制,16QAM\n误码率 BER,1.19e-3\n");
});

test("结果导出：逗号、引号与换行按 RFC 4180 转义", () => {
  const csv = resultCsv([{ label: '读数,含"引号"', value: "第一行\n第二行" }]);
  assert.equal(csv, '项目,值\n"读数,含""引号""","第一行\n第二行"\n');
});

test("结果导出：空表只留表头", () => {
  assert.equal(resultCsv([]), "项目,值\n");
});

test("结果导出：多张画布竖拼——等宽居中、上下留白、图间留缝", () => {
  const layout = stackLayout([{ width: 520, height: 260 }, { width: 300, height: 100 }], 16, 16);
  assert.equal(layout.width, 552);
  assert.equal(layout.height, 408);
  assert.deepEqual(layout.rects, [
    { x: 16, y: 16, width: 520, height: 260 },
    { x: 126, y: 292, width: 300, height: 100 },
  ]);
  assert.deepEqual(stackLayout([]), { width: 32, height: 32, rects: [] });
});

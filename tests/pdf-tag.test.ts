import assert from "node:assert/strict";
import test from "node:test";
import { judgePdfTags, pdfTagOf } from "../scripts/pdf-tag.mjs";

test("作品包：技术报告页首的锚点认得出 tag", () => {
  const text = "第 1 页 / 共 28 页\n通信原理交互实验室\n对应提交 2bdb7bf（tag R149）  日期 2026-11-17";
  assert.equal(pdfTagOf(text), "R149");
});

test("作品包：作品介绍把 tag 写在反引号里也认得出", () => {
  assert.equal(pdfTagOf("本文件对应仓库 tag `R140`，体例与正文见 docs/。"), "R140");
});

test("作品包：页首没有锚点就是 null，不猜", () => {
  assert.equal(pdfTagOf("第 1 页 / 共 9 页\n作品介绍"), null);
  assert.equal(pdfTagOf(undefined), null);
});

test("作品包：两份 PDF 的锚点都对得上当前 tag 时没有意见", () => {
  assert.deepEqual(judgePdfTags({ report: "R313", intro: "R313" }, "R313"), []);
});

test("作品包：锚点过期要说清是哪份、对的是哪一版", () => {
  const problems = judgePdfTags({ report: "R149", intro: "R140" }, "R313");
  assert.equal(problems.length, 2);
  assert.match(problems[0], /技术报告对应 R149/);
  assert.match(problems[1], /作品介绍对应 R140/);
});

test("作品包：缺锚点算问题，不当作通过", () => {
  const problems = judgePdfTags({ report: "R313", intro: null }, "R313");
  assert.equal(problems.length, 1);
  assert.match(problems[0], /没有 tag 标记/);
});

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  bookNameFromDir,
  isIngestSource,
  isUnderDir,
  outlineFromMarkdown,
  outlineFromPdfPages,
  outlineFromPdfPagesJson,
} from "../src/content/ingest.ts";

test("文件夹导入：默认书名取文件夹名，不跟着每份文件各成一本书", () => {
  assert.equal(bookNameFromDir("D:/books/信号与系统"), "信号与系统");
  assert.equal(bookNameFromDir("D:\\books\\信号与系统\\"), "信号与系统");
  assert.equal(bookNameFromDir("D:/books/信号与系统///"), "信号与系统");
  assert.equal(bookNameFromDir("D:/"), undefined);
  assert.equal(bookNameFromDir(""), undefined);
});

test("文件夹导入：只捡能导入的来源，目录 JSON 与不认识的扩展名不算", () => {
  assert.equal(isIngestSource("D:/book/ch1.md"), true);
  assert.equal(isIngestSource("D:/book/ch1.MARKDOWN"), true);
  assert.equal(isIngestSource("D:/book/lecture.srt"), true);
  assert.equal(isIngestSource("D:/book/slides.pptx"), true);
  assert.equal(isIngestSource("D:/book/paper.pdf"), true);
  assert.equal(isIngestSource("D:/book/talk.mp4"), true);
  assert.equal(isIngestSource("D:/book/chapter.outline.json"), false);
  assert.equal(isIngestSource("D:/book/notes.json"), false);
  assert.equal(isIngestSource("D:/book/photo.png"), false);
});

test("导入草稿目录：发布目录里不许落草稿，相邻目录不算", () => {
  assert.equal(isUnderDir("D:/repo/public", "D:/repo/public/content"), true);
  assert.equal(isUnderDir("D:/repo/public", "D:/repo/public"), true);
  assert.equal(isUnderDir("D:\\repo\\public\\", "d:/REPO/public/content/sig"), true);
  assert.equal(isUnderDir("D:/repo/public", "D:/repo/publicity"), false);
  assert.equal(isUnderDir("D:/repo/public", "D:/repo/docs/drafts"), false);
  assert.equal(isUnderDir("", "D:/anything"), true);
});

test("Markdown 导入：小节跟着候选点走，导草稿时能填进出处", () => {
  const outline = outlineFromMarkdown(
    [
      "# 第 1 章 信号",
      "",
      "## 1.1 连续时间",
      "",
      "- 冲激信号",
      "- 阶跃信号",
      "",
      "## 1.2 离散时间",
      "",
      "- 单位脉冲",
    ].join("\n"),
  );
  assert.equal(outline.chapters.length, 1);
  const points = outline.chapters[0].points;
  assert.deepEqual(
    points.map((point) => point.title),
    ["冲激信号", "阶跃信号", "单位脉冲"],
  );
  assert.deepEqual(
    points.map((point) => point.section),
    ["1.1 连续时间", "1.1 连续时间", "1.2 离散时间"],
  );
});

test("PDF 导入：候选点记下来源页码", () => {
  const outline = outlineFromPdfPages([
    "第 1 章 信号\n冲激信号的面积等于 1，这是它的定义。",
    "阶跃信号在 t=0 处跳到 1，用来表示开关。",
  ]);
  assert.equal(outline.chapters.length, 1);
  const points = outline.chapters[0].points;
  assert.deepEqual(
    points.map((point) => point.page),
    [1, 2],
  );
  assert.equal(points[0].title.includes("冲激"), true);
});

test("PDF 逐页 JSON：lines 结构与 text 结构都能读，页码按页序", () => {
  const outline = outlineFromPdfPagesJson(
    JSON.stringify({
      pages: [
        { lines: ["第 1 章 信号", "冲激信号的面积等于 1，这是它的定义。"] },
        { text: "阶跃信号在 t=0 处跳到 1，用来表示开关。" },
      ],
    }),
  );
  const points = outline.chapters[0].points;
  assert.deepEqual(
    points.map((point) => point.page),
    [1, 2],
  );
  assert.equal(points[0].title.includes("冲激"), true);
});

test("PDF 逐页 JSON：空页跳过，页码仍按原始页序", () => {
  const outline = outlineFromPdfPagesJson(
    JSON.stringify({
      pages: [
        { text: "" },
        { lines: ["   ", ""] },
        { text: "第 3 章 采样\n采样定理要求采样率至少是带宽的 2 倍，否则会混叠。" },
      ],
    }),
  );
  const points = outline.chapters[0].points;
  assert.deepEqual(
    points.map((point) => point.page),
    [3],
  );
});

test("PDF 逐页 JSON：格式不对时给出能照着改的报错", () => {
  assert.throws(() => outlineFromPdfPagesJson("{oops"), /不是合法的 JSON/);
  assert.throws(() => outlineFromPdfPagesJson('{"pages": "x"}'), /pages JSON 应为/);
  assert.throws(() => outlineFromPdfPagesJson('{"pages": [42]}'), /pages JSON 应为/);
});

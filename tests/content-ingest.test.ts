import assert from "node:assert/strict";
import { test } from "node:test";

import {
  isIngestSource,
  isUnderDir,
  outlineFromMarkdown,
  outlineFromPdfPages,
} from "../src/content/ingest.ts";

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

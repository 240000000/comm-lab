import assert from "node:assert/strict";
import { test } from "node:test";

import { isIngestSource, isUnderDir } from "../src/content/ingest.ts";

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

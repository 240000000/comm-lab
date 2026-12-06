import assert from "node:assert/strict";
import { test } from "node:test";

import { isUnderDir } from "../src/content/ingest.ts";

test("导入草稿目录：发布目录里不许落草稿，相邻目录不算", () => {
  assert.equal(isUnderDir("D:/repo/public", "D:/repo/public/content"), true);
  assert.equal(isUnderDir("D:/repo/public", "D:/repo/public"), true);
  assert.equal(isUnderDir("D:\\repo\\public\\", "d:/REPO/public/content/sig"), true);
  assert.equal(isUnderDir("D:/repo/public", "D:/repo/publicity"), false);
  assert.equal(isUnderDir("D:/repo/public", "D:/repo/docs/drafts"), false);
  assert.equal(isUnderDir("", "D:/anything"), true);
});

/**
 * 首页书架导入的失败口径（R?：页码书签反例）。
 *
 * 只钉两件事：认不出章名时不能静默成功，且给的话必须给出下一步；
 * 面板上的教材提示要与实际链路一致——书架导入不跑 OCR，OCR 在课程视图右上角。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { NO_CHAPTER_MESSAGE, NO_OUTLINE_MESSAGE } from "../src/labs/bookImport.ts";
import { importPlan } from "../src/content/import-kind.ts";

test("没读出目录、只有页码书签：两种失败都要给下一步，不说「导入失败」了事", () => {
  for (const message of [NO_OUTLINE_MESSAGE, NO_CHAPTER_MESSAGE]) {
    assert.match(message, /课程视图/);
    assert.match(message, /OCR|手动粘目录/);
    assert.doesNotMatch(message, /导入失败/);
  }
  assert.match(NO_CHAPTER_MESSAGE, /页码/);
});

test("教材提示与实现一致：扫描件的 OCR 指向课程视图右上角那个入口", () => {
  const hint = importPlan("教材.pdf").hint;
  assert.match(hint, /课程视图/);
  assert.match(hint, /OCR/);
  assert.doesNotMatch(hint, /会先跑一遍本机 OCR/);
});

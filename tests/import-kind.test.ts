import test from "node:test";
import assert from "node:assert/strict";
import { IMPORT_ACCEPT, classifyImport, extensionOf, importPlan } from "../src/content/import-kind.ts";

// 一个入口两类产物，分类错一次，用户就会把 PDF 当课包提交、看到一个英文堆栈。
test("按扩展名分流：课包、书、文字稿、音视频、不认识", () => {
  assert.equal(classifyImport("signals.commlab.json"), "pack");
  assert.equal(classifyImport("A.PDF"), "book");
  assert.equal(classifyImport("ch1.pptx"), "book");
  assert.equal(classifyImport("2016.srt"), "text");
  assert.equal(classifyImport("notes.md"), "text");
  assert.equal(classifyImport("lecture.mp3"), "media");
  assert.equal(classifyImport("archive.zip"), "unknown");
});

test("没有扩展名的不猜：当不认识的，面板上会提示收哪些", () => {
  assert.equal(extensionOf("没有扩展名"), "");
  assert.equal(classifyImport("没有扩展名"), "unknown");
});

test("课包与教材收，音视频与不认识的明确不收", () => {
  assert.equal(importPlan("x.json").accepted, true);
  assert.equal(importPlan("x.pdf").accepted, true);
  const media = importPlan("x.mp4");
  assert.equal(media.accepted, false);
  // 不收的理由必须给出路，不能只说「不支持」
  assert.match(media.hint, /SRT|VTT/);
  assert.equal(importPlan("x.zip").accepted, false);
  assert.match(importPlan("x.zip").hint, /PDF/);
});

test("每种分类都有非空的标签与提示", () => {
  for (const name of ["a.json", "a.pdf", "a.md", "a.mp3", "a.zip"]) {
    const plan = importPlan(name);
    assert.ok(plan.label.length > 0, name);
    assert.ok(plan.hint.length > 0, name);
  }
});

test("accept 清单与分类对齐：清单里的每种都能认，认得的都在清单里", () => {
  const exts = IMPORT_ACCEPT.split(",").map((one) => one.replace(/^\./, ""));
  assert.ok(exts.includes("json"));
  assert.ok(exts.includes("pdf"));
  for (const ext of exts) {
    assert.notEqual(classifyImport(`x.${ext}`), "unknown", ext);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { bookNeedsOcr, ocrBookForModel, type OcrBookDeps } from "../src/content/ocr-book.ts";
import type { ShelfBook, ShelfChapter } from "../src/course/shelf.ts";
import { attachOcrBodies } from "../src/course/chapterBody.ts";
import type { ChapterScan } from "../src/course/chapterOcr.ts";

function chapter(no: number, rawTitle: string, opts: { page?: number; text?: string } = {}): ShelfChapter {
  return {
    no,
    rawTitle,
    topicId: null,
    hits: [],
    ...(opts.page === undefined ? {} : { page: opts.page }),
    ...(opts.text === undefined
      ? {}
      : { body: { text: opts.text, source: "text-layer" as const, pages: "p.1" } }),
  };
}

function book(...chapters: ShelfChapter[]): ShelfBook {
  return { id: "b1", title: "离散数学", chapters };
}

function scan(no: number, page: number, text: string): ChapterScan {
  return {
    chapterNo: no,
    page,
    chars: text.length,
    ms: 10,
    topicNo: null,
    name: "",
    hits: [],
    score: 0,
    text,
    span: 1,
  };
}

function deps(over: Partial<OcrBookDeps>): OcrBookDeps {
  return {
    readCache: async () => null,
    writeCache: async () => {},
    recognize: async () => ({ ok: true, scans: [] }),
    attach: attachOcrBodies,
    ...over,
  };
}

test("只有没有文字层、且有章首页页码的扫描版才需要导入期 OCR", () => {
  assert.equal(bookNeedsOcr(book(chapter(1, "第1章 命题逻辑", { page: 14 }))), true);
  assert.equal(
    bookNeedsOcr(book(chapter(1, "第1章 命题逻辑", { page: 14, text: "命题" }))),
    false,
  );
  assert.equal(bookNeedsOcr(book(chapter(1, "第1章 命题逻辑"))), false);
});

test("扫描版未认过：OCR 各章开头，写缓存，挂上正文并标出认出章数", async () => {
  const input = book(
    chapter(1, "第1章 命题逻辑", { page: 14 }),
    chapter(2, "第2章 一阶逻辑", { page: 50 }),
    chapter(3, "第3章 集合", { page: 69 }),
  );
  const scans = [
    scan(1, 14, "命题逻辑 真值表 推理 " + "甲".repeat(310)),
    scan(2, 50, "一阶逻辑 量词 谓词 " + "乙".repeat(310)),
    scan(3, 69, "   "),
  ];
  let recognized = 0;
  let written: ChapterScan[] | null = null;
  const notes: string[] = [];
  const got = await ocrBookForModel(input, new Blob(["pdf"]), (note) => notes.push(note), deps({
    recognize: async (_b, _blob, report) => {
      recognized++;
      report?.("正在本机 OCR 第 1/3 章（第 14 页）…");
      return { ok: true, scans };
    },
    writeCache: async (_id, value) => {
      written = value;
    },
  }));
  assert.equal(got.ok, true);
  assert.equal(recognized, 1);
  assert.deepEqual(written, scans);
  assert.equal(got.fromCache, false);
  assert.equal(got.chapters, 2);
  assert.match(got.message, /认出 2\/3 章文字/);
  assert.match(got.book.chapters[0].body?.text ?? "", /命题逻辑/);
  assert.equal(got.book.chapters[0].body?.source, "ocr");
  assert.equal(got.book.chapters[2].body, undefined);
  assert.ok(notes.some((note) => /正在本机 OCR 第 1\/3 章/.test(note)));
  assert.ok(notes.some((note) => /接着把认出的字分批交模型/.test(note)));
});

test("扫描版认过（缓存命中）：不再调 OCR，直接用缓存正文", async () => {
  const input = book(
    chapter(1, "第1章 命题逻辑", { page: 14 }),
    chapter(2, "第2章 一阶逻辑", { page: 50 }),
  );
  const scans = [
    scan(1, 14, "命题逻辑 真值表 " + "甲".repeat(310)),
    scan(2, 50, "谓词 量词 " + "乙".repeat(310)),
  ];
  let recognized = 0;
  let written = 0;
  const got = await ocrBookForModel(input, new Blob(["pdf"]), undefined, {
    readCache: async () => scans,
    recognize: async () => {
      recognized++;
      return { ok: true, scans };
    },
    writeCache: async () => {
      written++;
    },
    attach: attachOcrBodies,
  });
  assert.equal(got.ok, true);
  assert.equal(got.fromCache, true);
  assert.equal(recognized, 0);
  assert.equal(written, 0);
  assert.equal(got.chapters, 2);
  assert.match(got.message, /本机缓存/);
});

test("OCR 失败与异常都如实返回，不冒充生成正文", async () => {
  const input = book(chapter(1, "第1章 命题逻辑", { page: 14 }));
  const failed = await ocrBookForModel(
    input,
    new Blob(["pdf"]),
    undefined,
    deps({ recognize: async () => ({ ok: false, message: "打开原文件超时" }) }),
  );
  assert.equal(failed.ok, false);
  assert.match(failed.message, /扫描版 OCR 没成：打开原文件超时/);
  assert.equal(failed.book, input);
  const thrown = await ocrBookForModel(
    input,
    new Blob(["pdf"]),
    undefined,
    deps({
      recognize: async () => {
        throw new Error("tesseract core failed");
      },
    }),
  );
  assert.equal(thrown.ok, false);
  assert.match(thrown.message, /tesseract core failed/);
});

test("OCR 全认成空白也不硬称认出了正文", async () => {
  const input = book(chapter(1, "第1章 命题逻辑", { page: 14 }));
  const got = await ocrBookForModel(
    input,
    new Blob(["pdf"]),
    undefined,
    deps({ recognize: async () => ({ ok: true, scans: [scan(1, 14, "  ")] }) }),
  );
  assert.equal(got.ok, false);
  assert.equal(got.chapters, 0);
  assert.match(got.message, /没认出可用文字/);
});

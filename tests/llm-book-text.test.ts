import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { bookSectionsForModel, bookTextForModel, LLM_BOOK_TEXT_LIMIT } from "../src/content/draftFromBook.ts";
import type { ShelfBook, ShelfChapter } from "../src/course/shelf.ts";

function chapter(no: number, rawTitle: string, text?: string): ShelfChapter {
  return {
    no,
    rawTitle,
    topicId: null,
    hits: [],
    ...(text === undefined
      ? {}
      : { body: { text, source: "text-layer" as const, pages: "p.1–2" } }),
  };
}

function book(...chapters: ShelfChapter[]): ShelfBook {
  return { id: "b1", title: "通信原理", chapters };
}

test("没有正文字层的书（纯目录 / 扫描件）返回 null，不硬凑模型输入", () => {
  assert.equal(bookTextForModel(book(chapter(1, "第一章 绪论"))), null);
  assert.equal(bookTextForModel(book(chapter(1, "第一章 绪论", "   "))), null);
});

test("有正文的章逐章带上标题，空正文的章不进模型", () => {
  const result = bookTextForModel(
    book(chapter(1, "绪论", "信道容量"), chapter(2, "空章"), chapter(3, "调制", "AM 与 FM")),
  );
  assert.ok(result);
  assert.deepEqual(result.chapters, ["绪论", "调制"]);
  assert.match(result.text, /【绪论】\n信道容量/);
  assert.match(result.text, /【调制】\nAM 与 FM/);
  assert.doesNotMatch(result.text, /空章/);
  assert.equal(result.totalChapters, 2);
  assert.equal(result.truncated, false);
  assert.equal(result.chars, result.text.length);
});

test("超过上限只送前面的字，并如实标 truncated", () => {
  const result = bookTextForModel(
    book(chapter(1, "绪论", "甲".repeat(80)), chapter(2, "调制", "乙".repeat(80))),
    50,
  );
  assert.ok(result);
  assert.equal(result.truncated, true);
  assert.ok(result.chars <= 50);
  assert.equal(result.chapters.length, 1);
  assert.equal(result.totalChapters, 2);
});

test("上限默认值对得上面板文案里的 6 万", () => {
  assert.equal(LLM_BOOK_TEXT_LIMIT, 60_000);
});

test("接线：课本分支也走 bookSectionsForModel，导入期间挡并发", () => {
  const app = readFileSync(fileURLToPath(new URL("../src/App.tsx", import.meta.url)), "utf8");
  assert.match(app, /bookSectionsForModel\(currentBook\)/);
  assert.match(app, /if \(llmBusyRef\.current\) return/);
  const panel = readFileSync(fileURLToPath(new URL("../src/labs/ShelfPanel.tsx", import.meta.url)), "utf8");
  assert.match(panel, /disabled=\{llmBusy\}/);
});

test("R735：扫描版先本机 OCR 再走模型；书架把模型屏计入可玩", () => {
  const app = readFileSync(fileURLToPath(new URL("../src/App.tsx", import.meta.url)), "utf8");
  assert.match(app, /bookNeedsOcr\(currentBook\) && bookSectionsForModel\(currentBook\) === null/);
  assert.match(app, /ocrBookForModel\(currentBook, file/);
  assert.match(app, /importBook\(currentBook\)/);
  assert.match(app, /扫描版 OCR 没认出正文/);
  const panel = readFileSync(fileURLToPath(new URL("../src/labs/ShelfPanel.tsx", import.meta.url)), "utf8");
  assert.match(panel, /listLocalPacks\(\)/);
  assert.match(panel, /bookLocalPackIds\(book\.id\)\[1\]/);
  assert.match(panel, /bill\.playable \+ model/);
  assert.match(panel, /看模型屏/);
});

test("R733：有正文的章抽成小节，空章跳过，超限截断并标 truncated", () => {
  const got = bookSectionsForModel(
    book(chapter(1, "绪论", "信道容量"), chapter(2, "空章"), chapter(3, "调制", "甲".repeat(80))),
    40,
  );
  assert.ok(got);
  assert.deepEqual(got.sections.map((section) => section.title), ["绪论", "调制"]);
  assert.equal(got.sections[0].text, "信道容量");
  assert.equal(got.sections[1].text.length, 26);
  assert.equal(got.truncated, true);
  assert.equal(got.totalChapters, 2);
  assert.equal(bookSectionsForModel(book(chapter(1, "空章"))), null);
});

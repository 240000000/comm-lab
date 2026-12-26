// R727：导入课本按章生成可拖草稿——纯函数判据、与真包同款的五项体检、以及接线文案。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  DRAFT_MARK,
  DRAFT_PACK_PREFIX,
  TODO_MARK,
  chapterTitleOf,
  draftPackFromBook,
  draftPackId,
  draftPointOf,
} from "../src/content/draftFromBook.ts";
import { checkPassed, checkPoint } from "../src/content/checkpoint.ts";
import { validatePack } from "../src/content/schema.ts";
import type { CoursePack, PackManifest } from "../src/content/schema.ts";
import type { ShelfBook } from "../src/course/shelf.ts";

const contentRoot = fileURLToPath(new URL("../public/content/", import.meta.url));
const readJson = <T>(rel: string): T => JSON.parse(readFileSync(contentRoot + rel, "utf8")) as T;

const book = (chapters: ShelfBook["chapters"]): ShelfBook => ({
  id: "imported-9",
  title: "某本教材",
  chapters,
});
const chapter = (no: number | null, rawTitle: string): ShelfBook["chapters"][number] => ({
  no,
  rawTitle,
  topicId: null,
  hits: [],
});

const sampleBook = book([
  chapter(1, "第一章 数字逻辑基础"),
  chapter(2, "第二章 逻辑门电路"),
  chapter(3, "第三章 组合逻辑电路"),
]);

test("草稿包 id：书架 id 规整成合法包名，且统一带 draft- 前缀", () => {
  assert.equal(draftPackId("imported-9"), "draft-imported-9");
  assert.equal(draftPackId("Book_3.中文"), "draft-book-3");
  assert.equal(draftPackId(""), "draft-imported");
  assert.match(draftPackId("x"), new RegExp(`^${DRAFT_PACK_PREFIX}[a-z0-9-]+$`));
});

test("没有章就不生成草稿包：宁可没有，也不给空壳", () => {
  assert.equal(draftPackFromBook(book([])), null);
});

test("生成的草稿包过 validatePack：字段合法，不是只能看的假数据", () => {
  const draft = draftPackFromBook(sampleBook)!;
  assert.deepEqual(validatePack(draft), []);
  assert.equal(draft.points.length, 3);
  assert.equal(draft.course, "某本教材");
  assert.match(draft.title, /草稿/);
  assert.match(draft.subtitle ?? "", /3 章 → 3 屏/);
});

test("一章一屏：no 递增、id 全包唯一、标题带草稿标记", () => {
  const draft = draftPackFromBook(sampleBook)!;
  assert.deepEqual(draft.points.map((p) => p.no), [1, 2, 3]);
  assert.equal(new Set(draft.points.map((p) => p.id)).size, 3);
  for (const point of draft.points) {
    assert.ok(point.id.startsWith(draft.id));
    assert.match(point.title, new RegExp(DRAFT_MARK));
    assert.match(point.question, /[？?]$/);
  }
});

test("出处写回教材：书名、章名都不丢；读不出章名就退回章号", () => {
  const draft = draftPackFromBook(sampleBook)!;
  assert.equal(draft.points[0].origin?.book, "某本教材");
  assert.equal(draft.points[0].origin?.chapter, "第一章 数字逻辑基础");
  assert.equal(chapterTitleOf(chapter(4, "")), "第 4 章");
  assert.equal(chapterTitleOf(chapter(null, "  ")), "未命名章");
  const long = draftPointOf(chapter(1, "一个特别特别长的章节标题".repeat(4)), 1, "draft-x", "书");
  assert.ok(long.title.length < 40, "过长的章名要截断，免得撑破屏");
});

test("公式/结论/反例都明写 TODO：草稿不假装读懂了教材", () => {
  const draft = draftPackFromBook(sampleBook)!;
  for (const point of draft.points) {
    assert.match(point.conclusion, new RegExp(TODO_MARK));
    assert.match(point.theory?.definition ?? "", new RegExp(TODO_MARK));
    assert.match(point.fail?.note ?? "", new RegExp(TODO_MARK));
    assert.match(point.theory?.formula ?? "", new RegExp(TODO_MARK));
  }
});

test("草稿点过同一份五项体检：默认不红、反例红、滑块真的牵动画布", () => {
  const draft = draftPackFromBook(sampleBook)!;
  const manifest = readJson<PackManifest>("index.json");
  const packs = manifest.packs.map((entry) => readJson<CoursePack>(entry.path));
  for (const point of draft.points) {
    // 目标包传空点版本：checkPoint 自己把草稿拼进去做结构检查，也自己查全站 id 唯一。
    const check = checkPoint(point, draft.id, [...packs, { ...draft, points: [] }]);
    assert.ok(checkPassed(check), `${point.id} 没过体检：${check.issues.map((i) => i.text).join("；")}`);
    assert.equal(check.defaultFailed, false);
    assert.equal(check.failFailed, true);
    assert.ok(check.failRedReadouts > 0);
    assert.ok(check.params.every((one) => one.movedAtMin || one.movedAtMax));
  }
});

test("接线没丢：导入成功后写本机内容包，面板提示也说清生成了草稿", () => {
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /draftPackFromBook\(result\.book\)/);
  assert.match(app, /saveLocalPack\(draft\)/);
  assert.match(app, /可拖草稿/);
  const hint = readFileSync(new URL("../src/content/import-kind.ts", import.meta.url), "utf8");
  assert.match(hint, /按章生成一份能拖的交互草稿/);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  REVIEW_INTERVALS,
  REVIEW_KEY,
  dueReviews,
  nextReview,
  readReviews,
  reviewLabel,
  upsertReview,
  writeReviews,
  type ReviewRecord,
  type ReviewStore,
} from "../src/course/review.ts";

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

function memoryStore(initial: Record<string, string> = {}): ReviewStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

test("复习：第一次押对，隔一天再来", () => {
  const record = nextReview(undefined, true, 1000, "circ-rc");
  assert.equal(record.id, "circ-rc");
  assert.equal(record.streak, 1);
  assert.equal(record.due, 1000 + DAY);
  assert.equal(record.lastHit, true);
});

test("复习：押错一次就回到 10 分钟档，连对清零", () => {
  const record = nextReview({ id: "a", due: 0, streak: 3, lastHit: true }, false, 1000);
  assert.equal(record.streak, 0);
  assert.equal(record.due, 1000 + REVIEW_INTERVALS[0]);
  assert.equal(record.lastHit, false);
});

test("复习：连对封顶在 30 天档，不会越滚越大", () => {
  let record: ReviewRecord | undefined;
  let now = 0;
  for (let time = 0; time < 10; time += 1) {
    record = nextReview(record, true, now, "a");
    now = record.due;
  }
  assert.equal(record?.streak, REVIEW_INTERVALS.length - 1);
  assert.equal(record?.due, now);
});

test("复习：同 id 覆盖、不同 id 追加", () => {
  const first: ReviewRecord = { id: "a", due: 1, streak: 1, lastHit: true };
  const second: ReviewRecord = { id: "b", due: 2, streak: 0, lastHit: false };
  const next: ReviewRecord = { id: "a", due: 9, streak: 2, lastHit: true };
  const merged = upsertReview(upsertReview([], first), second);
  const replaced = upsertReview(merged, next);
  assert.equal(replaced.length, 2);
  assert.deepEqual(
    replaced.find((item) => item.id === "a"),
    next,
  );
});

test("复习：只回到期的，最早到期的排前面", () => {
  const records: ReviewRecord[] = [
    { id: "late", due: 500, streak: 0, lastHit: false },
    { id: "soon", due: 100, streak: 0, lastHit: false },
    { id: "future", due: 9999, streak: 0, lastHit: false },
  ];
  assert.deepEqual(
    dueReviews(records, 600).map((item) => item.id),
    ["soon", "late"],
  );
});

test("复习：坏 JSON、坏记录都当没记过，不炸页面", () => {
  assert.deepEqual(readReviews(memoryStore({ [REVIEW_KEY]: "not json" })), []);
  assert.deepEqual(readReviews(memoryStore({ [REVIEW_KEY]: '{"a":1}' })), []);
  const badRecord = JSON.stringify([{ id: "a", due: "明天", streak: 0, lastHit: true }]);
  assert.deepEqual(readReviews(memoryStore({ [REVIEW_KEY]: badRecord })), []);
});

test("复习：写进去能原样读回来", () => {
  const store = memoryStore();
  const records: ReviewRecord[] = [{ id: "a", due: 42, streak: 2, lastHit: true }];
  writeReviews(store, records);
  assert.deepEqual(readReviews(store), records);
});

test("复习：倒计时说人话", () => {
  assert.equal(reviewLabel(0, 0), "现在");
  assert.equal(reviewLabel(30 * MIN, 0), "30 分钟后");
  assert.equal(reviewLabel(2 * 60 * MIN, 0), "2 小时后");
  assert.equal(reviewLabel(30 * 60 * MIN, 0), "明天");
  assert.equal(reviewLabel(5 * DAY, 0), "5 天后");
});

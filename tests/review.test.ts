import test from "node:test";
import assert from "node:assert/strict";
import {
  REVIEW_INTERVALS,
  REVIEW_KEY,
  altByPack,
  altStale,
  altPresses,
  assignPack,
  dueByPack,
  dueReviews,
  exportReviews,
  importSkips,
  masteryOf,
  pressedOn,
  startOfLocalDay,
  mergeReviews,
  parseReviews,
  missedLastTime,
  planReason,
  nextReview,
  nextAlt,
  planAltCount,
  PROGRESS_KEY,
  readProgress,
  writeProgress,
  packProgress,
  firstSkipOnly,
  settleOf,
  planOf,
  popSkip,
  pushSkip,
  readSkips,
  skippedFrom,
  previewMerge,
  readReviews,
  recentActivity,
  reviewLabel,
  summarizeMerge,
  upsertReview,
  writeReviews,
  writeSkips,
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

test("复习：记录带上课程与标题，队列按课程分组", () => {
  const first = nextReview(undefined, true, 1000, "a", "circuit", "RC 电路");
  assert.equal(first.pack, "circuit");
  assert.equal(first.label, "RC 电路");
  const again = nextReview(first, false, 2000);
  assert.equal(again.pack, "circuit", "再押一次仍记得是哪门课");
  assert.equal(again.label, "RC 电路");
  assert.equal(again.streak, 0);

  const records: ReviewRecord[] = [
    { id: "a", due: 100, streak: 1, lastHit: true, pack: "circuit", label: "RC 电路" },
    { id: "b", due: 50, streak: 0, lastHit: false, pack: "dsp", label: "谱线" },
    { id: "c", due: 60, streak: 0, lastHit: true },
  ];
  const groups = dueByPack(records, 1000);
  assert.deepEqual(
    groups.map((group) => group.pack),
    ["dsp", "circuit"],
  );
  assert.deepEqual(
    groups.map((group) => group.records.length),
    [1, 1],
  );
});

test("复习：老记录没有归属时，打开包就补上", () => {
  const records: ReviewRecord[] = [{ id: "a", due: 100, streak: 0, lastHit: false }];
  const titles = new Map([["a", "RC 电路"]]);
  const filled = assignPack(records, "circuit", titles);
  assert.equal(filled[0].pack, "circuit");
  assert.equal(filled[0].label, "RC 电路");
  assert.equal(assignPack(filled, "circuit", titles), filled, "没有可补的就原样返回");
});

test("复习：切到「按连对少」时，连对少的排前面", () => {
  const records: ReviewRecord[] = [
    { id: "a", due: 100, streak: 4, lastHit: true, pack: "circuit", label: "RC" },
    { id: "b", due: 50, streak: 0, lastHit: false, pack: "dsp", label: "谱线" },
    { id: "c", due: 60, streak: 1, lastHit: true, pack: "circuit", label: "分压" },
  ];
  const groups = dueByPack(records, 1000, "streak");
  assert.deepEqual(
    groups.map((group) => group.pack),
    ["dsp", "circuit"],
    "组间也按第一名的连对数排",
  );
  assert.deepEqual(
    groups[1].records.map((record) => record.id),
    ["c", "a"],
    "组内连对少的在前",
  );
});

test("复习：掌握度分三档，到期单独计", () => {
  const now = 1000;
  const goal = REVIEW_INTERVALS.length - 1;
  const records: ReviewRecord[] = [
    { id: "a", due: now - 1, streak: 0, lastHit: false, pack: "circuit" },
    { id: "b", due: now + 1, streak: 1, lastHit: true, pack: "circuit" },
    { id: "c", due: now + 1, streak: goal, lastHit: true, pack: "dsp" },
    { id: "d", due: now + 5, streak: goal + 3, lastHit: true, pack: "dsp" },
  ];
  assert.deepEqual(masteryOf(records, now), { due: 1, learning: 1, mastered: 2 });
  assert.deepEqual(masteryOf([], now), { due: 0, learning: 0, mastered: 0 });
});

test("复习：今天就做这三屏，到点的按到期先后排前面", () => {
  const now = 1000;
  const records: ReviewRecord[] = [
    { id: "later", due: now - 100, streak: 2, lastHit: true, pack: "circuit" },
    { id: "early", due: now - 500, streak: 0, lastHit: false, pack: "dsp" },
    { id: "future", due: now + 5000, streak: 0, lastHit: false, pack: "circuit" },
  ];
  assert.deepEqual(
    planOf(records, now).map((record) => record.id),
    ["early", "later", "future"],
    "先到点的、再补还没到点的",
  );
  assert.deepEqual(planOf([], now), []);
  assert.deepEqual(
    planOf(records, now, 2).map((record) => record.id),
    ["early", "later"],
    "limit 能砍到两屏",
  );
});

test("复习：不够三屏时，补连对最少的那几屏", () => {
  const now = 1000;
  const records: ReviewRecord[] = [
    { id: "steady", due: now + 5, streak: 3, lastHit: true, pack: "circuit" },
    { id: "shaky", due: now + 50, streak: 0, lastHit: false, pack: "dsp" },
    { id: "mid", due: now + 20, streak: 1, lastHit: true, pack: "image" },
    { id: "orphan", due: now - 1, streak: 0, lastHit: false },
  ];
  assert.deepEqual(
    planOf(records, now).map((record) => record.id),
    ["shaky", "mid", "steady"],
    "没有归属的记录不进计划",
  );
});

test("复习：今天已经押过的屏，不再排进今天先做这几屏", () => {
  const morning = new Date(2026, 11, 6, 9, 30).getTime();
  const now = new Date(2026, 11, 6, 14, 0).getTime();
  const records: ReviewRecord[] = [
    { id: "done", due: now - 1, streak: 0, lastHit: true, lastAt: morning, pack: "dsp" },
    {
      id: "stale",
      due: now + 10,
      streak: 0,
      lastHit: true,
      lastAt: new Date(2026, 11, 5, 20, 0).getTime(),
      pack: "image",
    },
  ];
  assert.deepEqual(
    planOf(records, now).map((record) => record.id),
    ["stale"],
    "今天押过的不再推荐，昨天的照常排",
  );
  assert.deepEqual(planOf(records.slice(0, 1), now), [], "今天全做完了就是空计划");
});

test("计划里的标记：押错是「上次押错」，押对不是", () => {
  const now = Date.UTC(2026, 0, 10)
  const missed = nextReview(null, false, now, "circuit-rc", "circuit", "一阶 RC")
  const hit = nextReview(null, true, now, "circuit-rl", "circuit", "RL 一阶")
  assert.equal(missedLastTime(missed), true)
  assert.equal(missedLastTime(hit), false)
})

test("计划的理由：到点了、上次押错、补最不熟、保持手感", () => {
  const now = Date.UTC(2026, 0, 10)
  const due = { ...nextReview(null, true, now, "a", "p", "A"), due: now - 1 }
  assert.equal(planReason(due, now), "到点了")

  const missed = nextReview(null, false, now, "b", "p", "B")
  assert.equal(planReason(missed, now), "上次押错，重来")

  const learning = nextReview(null, true, now, "c", "p", "C")
  assert.equal(planReason(learning, now), "补最不熟的")

  const master = { ...learning, streak: REVIEW_INTERVALS.length - 1, due: now + 24 * 60 * MIN }
  assert.equal(planReason(master, now), "保持手感")
})

test("进度备份：导出再导入，记录一条不少", () => {
  const now = 1_700_000_000_000
  const records = [
    nextReview(null, true, now, "a", "p", "A"),
    nextReview(null, false, now, "b", "p", "B"),
  ]
  const text = exportReviews(records, now)
  const back = parseReviews(text)
  assert.ok(back)
  assert.equal(back.length, 2)
  assert.deepEqual(back.map((record) => record.id).sort(), ["a", "b"])
})

test("进度备份：合并时同一个点留练得更多的那份，归属缺的互相补上", () => {
  const now = 1_700_000_000_000
  const mine = { ...nextReview(null, true, now, "a"), streak: 1 }
  const theirs = { ...nextReview(null, true, now, "a", "p", "A"), streak: 3 }
  const merged = mergeReviews([mine], [theirs])
  assert.equal(merged.length, 1)
  assert.equal(merged[0].streak, 3)
  assert.equal(merged[0].pack, "p")
  assert.equal(merged[0].label, "A")
})

test("进度备份：坏文件当没发生，不动现有进度", () => {
  assert.equal(parseReviews("not json"), null)
  assert.equal(parseReviews('{"records":[{"id":1}]}'), null)
  assert.deepEqual(mergeReviews([], []), [])
})

test("进度备份：合并前会算清新增、更新、保留各几条", () => {
  const now = 1_700_000_000_000
  const mine = [
    { ...nextReview(null, true, now, "a", "p", "A"), streak: 1 },
    { ...nextReview(null, true, now, "b", "p", "B"), streak: 2 },
  ]
  const theirs = [
    { ...nextReview(null, true, now, "a", "p", "A"), streak: 3 },
    nextReview(null, true, now, "c", "p", "C"),
  ]
  assert.deepEqual(summarizeMerge(mine, theirs), { added: 1, updated: 1, kept: 0 })
})

test("进度备份：导入方更弱时不动现有记录", () => {
  const now = 1_700_000_000_000
  const mine = { ...nextReview(null, true, now, "a", "p", "A"), streak: 3 }
  const theirs = { ...nextReview(null, true, now, "a"), streak: 0 }
  assert.deepEqual(summarizeMerge([mine], [theirs]), { added: 0, updated: 0, kept: 1 })
})

test("导入预览：新增、更新、保留各是什么连对", () => {
  const now = 1_700_000_000_000
  const mine = [
    { ...nextReview(null, true, now, "a", "p", "A"), streak: 1 },
    { ...nextReview(null, true, now, "b", "p", "B"), streak: 4 },
  ]
  const theirs = [
    { ...nextReview(null, true, now, "a", "p", "A"), streak: 3 },
    { ...nextReview(null, true, now, "b", "p", "B"), streak: 2 },
    nextReview(null, true, now, "c", "p", "C"),
  ]
  const rows = previewMerge(mine, theirs)
  assert.deepEqual(
    rows.map((row) => [row.id, row.action, row.before, row.after]),
    [
      ["a", "update", 1, 3],
      ["b", "keep", 4, 4],
      ["c", "add", null, 1],
    ],
  )
})

test("导入预览：标题与课程从任一方补齐", () => {
  const now = 1_700_000_000_000
  const mine = { ...nextReview(null, true, now, "a"), streak: 1 }
  const theirs = { ...nextReview(null, true, now, "a", "p", "A"), streak: 2 }
  const [row] = previewMerge([mine], [theirs])
  assert.equal(row.label, "A")
  assert.equal(row.pack, "p")
})

test("学习报告：每个包分稳、在学、到点三档", () => {
  const now = 1_700_000_000_000
  const records = [
    { id: "a", due: now, streak: 5, lastHit: true, pack: "p1" },
    { id: "b", due: now - 1_000, streak: 1, lastHit: true, pack: "p1" },
    { id: "c", due: now + 1_000_000, streak: 1, lastHit: true, pack: "p1" },
    { id: "d", due: now - 1_000, streak: 1, lastHit: false, pack: "p2" },
    { id: "e", due: now, streak: 5, lastHit: true },
  ]
  const rows = packProgress(records, now)
  assert.deepEqual(rows.map((row) => row.pack), ["p1", "p2"])
  assert.deepEqual(rows[0], { pack: "p1", mastered: 1, learning: 1, due: 1, total: 3 })
  assert.deepEqual(rows[1], { pack: "p2", mastered: 0, learning: 0, due: 1, total: 1 })
})

test("复习记录：每次押都往时间线里追加，最多留 60 条", () => {
  const now = 1_700_000_000_000
  const first = nextReview(null, true, now, "a")
  assert.deepEqual(first.history, [now])
  const second = nextReview(first, false, now + MIN, "a")
  assert.deepEqual(second.history, [now, now + MIN])
  const crowded: ReviewRecord = {
    id: "a",
    due: now,
    streak: 1,
    lastHit: true,
    history: Array.from({ length: 60 }, (_, index) => now + index),
  }
  const next = nextReview(crowded, true, now + 1000, "a")
  assert.equal(next.history?.length, 60)
  assert.equal(next.history?.[59], now + 1000)
})

test("近 7 天：按本地日期数押的次数，今天在最后一格", () => {
  const now = new Date(2026, 11, 6, 12, 0, 0).getTime()
  const records: ReviewRecord[] = [
    {
      id: "a",
      due: now,
      streak: 1,
      lastHit: true,
      history: [now, now - DAY, now - 3 * DAY],
    },
  ]
  assert.deepEqual(recentActivity(records, now), [0, 0, 0, 1, 0, 1, 1])
  assert.deepEqual(recentActivity([], now), [0, 0, 0, 0, 0, 0, 0])
})

test("合并：两条记录的时间线取并集，重复只留一份", () => {
  const now = 1_700_000_000_000
  const mine: ReviewRecord = { ...nextReview(null, true, now, "a"), history: [now - 1000] }
  const theirs: ReviewRecord = { ...nextReview(null, true, now, "a"), history: [now - 1000, now] }
  const [merged] = mergeReviews([mine], [theirs])
  assert.deepEqual(merged.history, [now - 1000, now])
})

test("按下哪一天：同一天押两次算两次，跨天不串", () => {
  const base = startOfLocalDay(new Date(2026, 11, 6, 10, 0, 0).getTime())
  const day = 24 * 60 * 60 * 1000
  const rows = pressedOn(
    [
      { id: "p1", due: base + day, streak: 1, lastHit: true, history: [base, base + 3_600_000] },
      { id: "p2", due: base + day, streak: 0, lastHit: true, history: [base - day] },
    ],
    base,
    base + day,
  )
  assert.equal(rows.length, 1)
  assert.equal(rows[0].id, "p1")
  assert.equal(rows[0].count, 2)
})

test("按下哪一天：钻取链接记得住讲法编号", () => {
  const base = startOfLocalDay(new Date(2026, 11, 6, 10, 0, 0).getTime())
  const day = 24 * 60 * 60 * 1000
  const rows = pressedOn(
    [
      { id: "p1", due: base + day, streak: 1, lastHit: true, history: [base], alt: 2 },
      { id: "p2", due: base + day, streak: 0, lastHit: true, history: [base] },
    ],
    base,
    base + day,
  )
  assert.equal(rows.find((row) => row.id === "p1")?.alt, 2)
  assert.equal(rows.find((row) => row.id === "p2")?.alt, undefined)
})

test("按下哪一天：次数多的排前面，同次数按 id", () => {
  const base = startOfLocalDay(new Date(2026, 11, 6, 9, 0, 0).getTime())
  const day = 24 * 60 * 60 * 1000
  const rows = pressedOn(
    [
      { id: "b", due: base, streak: 0, lastHit: true, history: [base] },
      { id: "a", due: base, streak: 0, lastHit: true, history: [base] },
      { id: "c", due: base, streak: 0, lastHit: true, history: [base, base + 1000] },
    ],
    base,
    base + day,
  )
  assert.deepEqual(rows.map((row) => row.id), ["c", "a", "b"])
})

test("换一把：跳过的三屏不再排进今天先做这三屏", () => {
  const now = 1_700_000_000_000
  const records: ReviewRecord[] = [
    { id: "a", due: now - 3, streak: 0, lastHit: true, pack: "comm" },
    { id: "b", due: now - 2, streak: 0, lastHit: true, pack: "comm" },
    { id: "c", due: now - 1, streak: 0, lastHit: true, pack: "comm" },
    { id: "d", due: now + 1, streak: 0, lastHit: true, pack: "comm" },
  ]
  assert.deepEqual(
    planOf(records, now, 3, ["a", "b"]).map((record) => record.id),
    ["c", "d"],
    "跳过两屏，剩下两屏补上",
  )
  assert.deepEqual(planOf(records, now, 3, ["a", "b", "c", "d"]), [], "全跳过就是空计划")
})

test("换回来：跳过分批压栈，回退一批就还回原来的三屏", () => {
  const first = pushSkip([], ["a", "b", "c"])
  const second = pushSkip(first, ["d", "e"])
  assert.deepEqual(skippedFrom(second), ["a", "b", "c", "d", "e"])
  assert.deepEqual(skippedFrom(popSkip(second)), ["a", "b", "c"], "退一批只还回最后那批")
  assert.deepEqual(popSkip([]), [], "空栈回退还是空")
  assert.deepEqual(pushSkip([], []), [], "没有要跳的就别压空批")
})

test("换回来：同一屏被先后跳两次，只记一次", () => {
  const stack = pushSkip(pushSkip([], ["a", "b"]), ["b", "c"])
  assert.deepEqual(skippedFrom(stack), ["a", "b", "c"])
})

test("回到最早那批：只留第一次跳过的那三屏", () => {
  const stack = pushSkip(pushSkip(pushSkip([], ["a"]), ["b"]), ["c"])
  assert.deepEqual(firstSkipOnly(stack), [["a"]], "只留最早一批")
  assert.deepEqual(firstSkipOnly([["a"]]), [["a"]], "一层不动")
  assert.deepEqual(firstSkipOnly([]), [], "空栈还是空")
})

test("换一把的批次按天落盘：今天读回来，跨天清空", () => {
  const store = memoryStore();
  const noon = new Date(2026, 11, 6, 12, 0, 0).getTime();
  writeSkips(store, noon, [["a", "b"], ["c"]]);
  assert.deepEqual(readSkips(store, noon + 60 * MIN), [["a", "b"], ["c"]], "同一天读回来");
  assert.deepEqual(readSkips(store, noon + DAY), [], "跨天清空");
});

test("换一把的批次按天落盘：坏数据当空，不锁死按钮", () => {
  const store = memoryStore({ "commlab.skips.v1": "{坏了" });
  assert.deepEqual(readSkips(store, Date.UTC(2026, 11, 6, 4, 0, 0)), []);
});

test("过一阵再说：今天押错一次是一天，连错三天封顶三天", () => {
  const now = new Date(2026, 11, 6, 12, 0, 0).getTime();
  const today = startOfLocalDay(now);
  const base = { id: "a", due: now, streak: 0, lastHit: false, pack: "circuit" };
  const once = settleOf({ ...base, history: [now - 2 * MIN] }, now);
  assert.equal(once?.days, 1);
  assert.equal(once?.when, today + DAY + 9 * 60 * MIN, "顺延到明天 9 点");
  const three = settleOf(
    { ...base, history: [today - 2 * DAY + 10 * 60 * MIN, today - DAY + 10 * 60 * MIN, now - 2 * MIN] },
    now,
  );
  assert.equal(three?.days, 3, "连错三天封顶三天");
  const broken = settleOf(
    { ...base, history: [today - 5 * DAY, today - DAY + 10 * 60 * MIN, now - 2 * MIN] },
    now,
  );
  assert.equal(broken?.days, 2, "中间断了一天就只算两连");
});

test("过一阵再说：押对、没记录、昨天押错，都不出现", () => {
  const now = new Date(2026, 11, 6, 12, 0, 0).getTime();
  const today = startOfLocalDay(now);
  assert.equal(settleOf({ id: "a", due: now, streak: 1, lastHit: true, history: [now] }, now), null);
  assert.equal(settleOf({ id: "a", due: now, streak: 0, lastHit: false }, now), null);
  assert.equal(
    settleOf({ id: "a", due: now, streak: 0, lastHit: false, history: [today - 2 * MIN] }, now),
    null,
    "昨天押错是上次的事",
  );
});

test("导出带今天的跳过批次，导入认；隔天的不认", () => {
  const now = new Date(2026, 11, 6, 10, 0).getTime();
  const records = [{ id: "a", due: now, streak: 1, lastHit: true, pack: "p" as const }];
  const text = exportReviews(records, now, [["a", "b"], ["c"]]);
  assert.deepEqual(importSkips(text, now), [["a", "b"], ["c"]]);
  const tomorrow = now + 24 * 60 * 60 * 1000;
  assert.equal(importSkips(text, tomorrow), null, "隔天带来的跳过批次不收");
});

test("坏文件或空批次：返回 null，不动现有队列", () => {
  const now = Date.now();
  assert.equal(importSkips("不是 json", now), null);
  assert.equal(importSkips(JSON.stringify({ version: 1, exported: now, records: [] }), now), null);
  assert.equal(importSkips(JSON.stringify({ version: 1, exported: now, skips: [["a"], []] }), now), null);
});

test("复习记录记得住上次看的是第几种讲法", () => {
  const first = nextReview(undefined, true, 1000, "a", "comm", "IQ 两路合成", 2, 3);
  assert.equal(first.alt, 2, "押完记下当时用的第二种讲法");
  assert.equal(first.altCount, 3, "也记下这一屏一共几种讲法");
  const again = nextReview(first, false, 2000);
  assert.equal(again.alt, 2, "再押一次仍记得用的是哪种讲法");
  assert.equal(again.altCount, 3, "再押一次仍记得共几种讲法");
  const main = nextReview(again, true, 3000, "a", "comm", "IQ 两路合成", 0);
  assert.equal(main.alt, 0, "回到主视图后记 0");
  const legacy = nextReview({ id: "b", due: 0, streak: 1, lastHit: true }, true, 4000);
  assert.equal(legacy.alt, undefined, "老记录没有讲法就留空，不硬编");
  assert.equal(legacy.altCount, undefined, "老记录没写共几种讲法，也不硬编");
});

test("复习板只认正经的讲法编号", () => {
  const good = { id: "a", due: 100, streak: 1, lastHit: true, alt: 2 };
  const store = memoryStore({
    [REVIEW_KEY]: JSON.stringify([
      good,
      { ...good, id: "b", alt: -1 },
      { ...good, id: "c", alt: 1.5 },
      { ...good, id: "d", alt: "2" },
      { ...good, id: "e", alt: undefined },
      { ...good, id: "f", altCount: -1 },
      { ...good, id: "g", altCount: 1.5 },
      { ...good, id: "h", altCount: "3" },
    ]),
  });
  const records = readReviews(store);
  assert.deepEqual(
    records.map((record) => record.id),
    ["a", "e"],
    "负号、小数、字符串的讲法编号整条丢掉（共几种讲法同样只认非负整数）",
  );
  assert.equal(records[0].alt, 2);
});

test("导出再导入：讲法编号跟着记录走", () => {
  const now = new Date(2026, 11, 6, 9, 0).getTime();
  const records = [
    { id: "a", due: now, streak: 1, lastHit: false, pack: "comm" as const, alt: 3, altCount: 4 },
  ];
  const back = parseReviews(exportReviews(records, now));
  assert.deepEqual(back, records, "导出导入不丢讲法编号和共几种讲法");
});

test("近 7 天换讲法的次数只数落在窗口里的记录", () => {
  const now = new Date(2026, 11, 6, 9, 0).getTime();
  const day = 24 * 60 * 60 * 1000;
  const records = [
    { id: "a", due: now, streak: 1, lastHit: true, alt: 2, history: [now - day, now - 8 * day] },
    { id: "b", due: now, streak: 1, lastHit: true, history: [now - 2 * day] },
    { id: "c", due: now, streak: 1, lastHit: true, alt: 1, history: [now - day] },
  ];
  const week = altPresses(records, now - 7 * day, now + day);
  assert.deepEqual(week, { total: 3, alternate: 2 }, "8 天前那次不算，主视图不算换讲法");
});

test("近 7 天换讲法的次数：坏时间戳跳过，右端不含", () => {
  const now = new Date(2026, 11, 6, 9, 0).getTime();
  const day = 24 * 60 * 60 * 1000;
  const records = [
    { id: "a", due: now, streak: 1, lastHit: true, alt: 1, history: [now + day, Number.NaN] },
  ];
  assert.deepEqual(altPresses(records, now, now + day), { total: 0, alternate: 0 }, "右端那一刻归下一天");
  assert.deepEqual(altPresses([], now, now + day), { total: 0, alternate: 0 }, "没有记录时是零");
});

test("按包分：换讲法的次数分开数，多的排前面", () => {
  const now = new Date(2026, 11, 6, 9, 0).getTime();
  const day = 24 * 60 * 60 * 1000;
  const records = [
    { id: "a", due: now, streak: 1, lastHit: true, pack: "comm" as const, alt: 2, history: [now - day, now - 8 * day] },
    { id: "b", due: now, streak: 1, lastHit: true, pack: "comm" as const, alt: 1, history: [now - day] },
    { id: "c", due: now, streak: 1, lastHit: true, pack: "signals" as const, history: [now - day] },
  ];
  const rows = altByPack(records, now - 7 * day, now + day);
  assert.deepEqual(rows, [
    { pack: "comm", total: 2, alternate: 2 },
    { pack: "signals", total: 1, alternate: 0 },
  ], "8 天前那次不算，按换讲法次数降序");
});

test("按包分：空记录是空表，没写包的归空串", () => {
  const now = new Date(2026, 11, 6, 9, 0).getTime();
  const day = 24 * 60 * 60 * 1000;
  assert.deepEqual(altByPack([], now, now + day), [], "没有记录就是空表");
  assert.deepEqual(
    altByPack([{ id: "a", due: now, streak: 1, lastHit: true, history: [now] }], now, now + day),
    [{ pack: "", total: 1, alternate: 0 }],
    "老记录没有包名也不丢",
  );
});

test("下次换哪种讲法：主视图→第一种，末种回主视图，没讲法不变", () => {
  assert.equal(nextAlt(undefined, 2), 1, "老记录没写讲法，下次先换第一种");
  assert.equal(nextAlt(0, 2), 1, "主视图之后换第一种");
  assert.equal(nextAlt(1, 2), 2, "第一种之后换第二种");
  assert.equal(nextAlt(2, 2), 0, "末种之后回主视图");
  assert.equal(nextAlt(9, 2), 0, "记录里的讲法过期也不越界");
  assert.equal(nextAlt(1, 0), 0, "只有一种讲法就留在主视图");
});

test("算下次换几种：记录里有就用记录，跨包也算得出", () => {
  const asked: string[] = [];
  const alternatesOf = (id: string): number => {
    asked.push(id);
    return 2;
  };
  assert.equal(
    planAltCount({ id: "iq", pack: "comm", altCount: 3 }, "signals", alternatesOf),
    3,
    "记录里存过「共几种」，换到别的包也直接用",
  );
  assert.equal(asked.length, 0, "存过就不必现查");
  assert.equal(
    planAltCount({ id: "iq", pack: "signals" }, "comm", alternatesOf),
    0,
    "老记录又不在当前包：不知道，不乱猜",
  );
  assert.deepEqual(asked, [], "跨包连现查都不做");
  assert.equal(
    planAltCount({ id: "iq", pack: "comm" }, "comm", alternatesOf),
    2,
    "老记录在本包：现查得到",
  );
  assert.deepEqual(asked, ["iq"], "只在同包时现查一次");
  assert.equal(planAltCount({ id: "iq", altCount: -3 }, "comm", alternatesOf), 0, "坏值夹到 0");
});

test("很久没换讲法：有别的讲法却一直看主视图，排队时先推它", () => {
  assert.equal(altStale({ id: "a", due: 0, streak: 0, lastHit: true, pack: "comm", altCount: 2 }), true, "两种讲法、一直看主视图");
  assert.equal(altStale({ id: "a", due: 0, streak: 0, lastHit: true, pack: "comm", altCount: 2, alt: 1 }), false, "换过就不算");
  assert.equal(altStale({ id: "a", due: 0, streak: 0, lastHit: true, pack: "comm", altCount: 1 }), false, "只有一种讲法不算");
  assert.equal(altStale({ id: "a", due: 0, streak: 0, lastHit: true, pack: "comm" }), false, "老记录不知道就算不推");

  const now = 1000;
  const records: ReviewRecord[] = [
    { id: "older-main", due: now - 900, streak: 0, lastHit: true, pack: "comm", altCount: 2 },
    { id: "newer-main", due: now - 100, streak: 0, lastHit: true, pack: "comm", altCount: 1 },
  ];
  assert.deepEqual(
    planOf(records, now).map((record) => record.id),
    ["older-main", "newer-main"],
    "到点里，没换过讲法的先推；只有一种的不抢",
  );
  assert.equal(planReason(records[0], now), "到点了，换个讲法看", "理由说清楚为什么先推它");
});

test("上次看到哪一屏：写进去能读回来，坏数据当没记过", () => {
  const store = memoryStore();
  assert.equal(readProgress(store), null);
  assert.equal(readProgress(null), null);

  writeProgress(store, { pack: "comm", id: "1-baud", title: "码元速率", at: 1_000 });
  assert.deepEqual(readProgress(store), {
    pack: "comm",
    id: "1-baud",
    title: "码元速率",
    at: 1_000,
  });

  store.setItem(PROGRESS_KEY, "{坏 JSON");
  assert.equal(readProgress(store), null);
  store.setItem(PROGRESS_KEY, JSON.stringify({ pack: "comm", id: "x", title: "y", at: -1 }));
  assert.equal(readProgress(store), null);
  store.setItem(PROGRESS_KEY, JSON.stringify({ pack: "", id: "x", title: "y", at: 1 }));
  assert.equal(readProgress(store), null);
  store.setItem(PROGRESS_KEY, JSON.stringify({ pack: "comm", id: "x", title: "y" }));
  assert.equal(readProgress(store), null);

  // 滑块与讲法一起记：接着看要能回到当时的参数。
  writeProgress(store, {
    pack: "comm",
    id: "11-conv",
    title: "卷积码",
    at: 2_000,
    params: { g1: 3, depth: 4 },
    alt: 2,
  });
  assert.deepEqual(readProgress(store), {
    pack: "comm",
    id: "11-conv",
    title: "卷积码",
    at: 2_000,
    params: { g1: 3, depth: 4 },
    alt: 2,
  });

  store.setItem(PROGRESS_KEY, JSON.stringify({ pack: "comm", id: "x", title: "y", at: 1, params: { a: "x" } }));
  assert.equal(readProgress(store), null);
  store.setItem(PROGRESS_KEY, JSON.stringify({ pack: "comm", id: "x", title: "y", at: 1, params: [1] }));
  assert.equal(readProgress(store), null);
  store.setItem(PROGRESS_KEY, JSON.stringify({ pack: "comm", id: "x", title: "y", at: 1, alt: -1 }));
  assert.equal(readProgress(store), null);
  store.setItem(PROGRESS_KEY, JSON.stringify({ pack: "comm", id: "x", title: "y", at: 1, alt: 1.5 }));
  assert.equal(readProgress(store), null);
  store.setItem(PROGRESS_KEY, JSON.stringify({ pack: "comm", id: "x", title: "y", at: 1, params: {}, alt: 0 }));
  assert.deepEqual(readProgress(store), { pack: "comm", id: "x", title: "y", at: 1, params: {}, alt: 0 });

  writeProgress(null, { pack: "comm", id: "x", title: "y", at: 1 });
});

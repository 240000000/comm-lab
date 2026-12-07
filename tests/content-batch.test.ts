import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { isDraftFile, parsePick, selectDrafts } from "../src/content/batch.ts";

test("递归批量：只认草稿 .json，目录 JSON 与别的文件都滤掉", () => {
  assert.equal(isDraftFile("a.json"), true);
  assert.equal(isDraftFile("sub/b.JSON"), true);
  assert.equal(isDraftFile("ch1.outline.json"), false);
  assert.equal(isDraftFile("ch1.outline.JSON"), false);
  assert.equal(isDraftFile("readme.md"), false);
});

test("--pick 的解析：去空白、去空串、去重复，顺序不变", () => {
  assert.deepEqual(parsePick(undefined), []);
  assert.deepEqual(parsePick("  "), []);
  assert.deepEqual(parsePick("a, b ,,a,  c"), ["a", "b", "c"]);
});

test("--pick 的匹配：id 优先，其次标题子串；说不清或找不到都报出来", () => {
  const drafts = [
    { id: "td-fir-01", title: "FIR 的第一课" },
    { id: "td-fir-02", title: "FIR 的第一课（下）" },
    { id: "td-iir", title: "IIR 的极点" },
  ];

  // id 精确命中压过标题（两个标题都含 FIR，但给的是 id）。
  const byId = selectDrafts(drafts, ["td-iir"]);
  assert.deepEqual(
    byId.selected.map((draft) => draft.id),
    ["td-iir"],
  );
  assert.deepEqual(byId.missing, []);
  assert.deepEqual(byId.ambiguous, []);

  // 标题子串不区分大小写；只命中一份才收。
  const byTitle = selectDrafts(drafts, ["极点"]);
  assert.deepEqual(
    byTitle.selected.map((draft) => draft.id),
    ["td-iir"],
  );

  // 命中多份：不替人挑，报候选 id。
  const ambiguous = selectDrafts(drafts, ["FIR 的第一课"]);
  assert.deepEqual(ambiguous.selected, []);
  assert.deepEqual(ambiguous.ambiguous, [
    {
      token: "FIR 的第一课",
      ids: ["td-fir-01", "td-fir-02"],
      candidates: [
        { id: "td-fir-01", title: "FIR 的第一课", no: undefined },
        { id: "td-fir-02", title: "FIR 的第一课（下）", no: undefined },
      ],
    },
  ]);

  // 找不到：进 missing，不静默。
  const missing = selectDrafts(drafts, ["不存在的屏"]);
  assert.deepEqual(missing.missing, ["不存在的屏"]);
  assert.deepEqual(missing.selected, []);

  // 多 token 混用：命中的按原顺序去重返回。
  const mixed = selectDrafts(drafts, ["极点", "td-fir-01", "td-fir-01"]);
  assert.deepEqual(
    mixed.selected.map((draft) => draft.id),
    ["td-fir-01", "td-iir"],
  );
});

test("--pick 的编号与宽通配：3 认编号，3-* 认前缀，说不清照样报", () => {
  const drafts = [
    { id: "sig-3-1", title: "采样定理", no: 3 },
    { id: "sig-3-2", title: "混叠", no: 3 },
    { id: "sig-4-1", title: "量化", no: 4 },
  ];

  // 纯数字按编号；同一编号有多屏就算说不清，不替人挑。
  const byNo = selectDrafts(drafts, ["4"]);
  assert.deepEqual(
    byNo.selected.map((draft) => draft.id),
    ["sig-4-1"],
  );
  const noConflict = selectDrafts(drafts, ["3"]);
  assert.deepEqual(noConflict.ambiguous, [
    {
      token: "3",
      ids: ["sig-3-1", "sig-3-2"],
      candidates: [
        { id: "sig-3-1", title: "采样定理", no: 3 },
        { id: "sig-3-2", title: "混叠", no: 3 },
      ],
    },
  ]);
  assert.deepEqual(selectDrafts(drafts, ["9"]).missing, ["9"]);

  // 宽通配：只命中一份才收，两份报候选。
  assert.deepEqual(
    selectDrafts(drafts, ["sig-4-*"]).selected.map((draft) => draft.id),
    ["sig-4-1"],
  );
  assert.deepEqual(selectDrafts(drafts, ["sig-3-*"]).ambiguous, [
    {
      token: "sig-3-*",
      ids: ["sig-3-1", "sig-3-2"],
      candidates: [
        { id: "sig-3-1", title: "采样定理", no: 3 },
        { id: "sig-3-2", title: "混叠", no: 3 },
      ],
    },
  ]);
  // `*` 也能匹配标题，通配没命中就是找不到，不再退回标题子串。
  assert.deepEqual(
    selectDrafts(drafts, ["*量化*"]).selected.map((draft) => draft.id),
    ["sig-4-1"],
  );
  assert.deepEqual(selectDrafts(drafts, ["*不存在*"]).missing, ["*不存在*"]);
});

test("--pick 的解析真的能啃 JSON 数组吗：草稿里的 id 是字符串", () => {
  // 防止以后有人把 --pick 改成吃 JSON 数组：它是逗号分隔的。
  const drafts = [
    { id: "a-1", title: "甲" },
    { id: "a-2", title: "乙" },
  ];
  const text = drafts.map((draft) => draft.id).join(",");
  assert.deepEqual(parsePick(text), ["a-1", "a-2"]);
});

test("batch.ts 不 import 任何脚本：筛选逻辑是纯的", () => {
  const source = readFileSync(new URL("../src/content/batch.ts", import.meta.url), "utf8");
  assert.equal(source.includes("node:child_process"), false);
  assert.equal(source.includes("process.exit"), false);

  const files = readdirSync(new URL("../src/content", import.meta.url)).filter((name) =>
    name.endsWith(".ts"),
  );
  assert.ok(files.includes("batch.ts"));
});

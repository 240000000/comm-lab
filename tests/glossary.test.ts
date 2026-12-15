// 术语/符号表：校验器、检索排序与覆盖范围（每个内容包至少一条、课名与清单一致）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { searchGlossary, validateGlossary, type GlossaryEntry } from "../src/course/glossary.ts";

const readJson = (rel: string): unknown =>
  JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8"));

const file = readJson("../public/content/glossary.json");
const entries: GlossaryEntry[] = validateGlossary(file);

test("仓库里的术语表能通过校验，并且非空", () => {
  assert.ok(file && typeof file === "object");
  assert.ok(entries.length >= 60, `术语表只有 ${entries.length} 条`);
});

test("七个内容包每包至少一条，course 与 index.json 对齐", () => {
  const index = readJson("../public/content/index.json") as {
    packs: Array<{ id: string; course: string }>;
  };
  for (const pack of index.packs) {
    const mine = entries.filter((entry) => entry.pack === pack.id);
    assert.ok(mine.length >= 1, `术语表里没有 ${pack.id} 的条目`);
    for (const entry of mine) {
      assert.equal(entry.course, pack.course, `${entry.term} 的 course 与清单不一致`);
    }
  }
});

test("validateGlossary 坏数据直接抛错，不静默跳过", () => {
  assert.throws(() => validateGlossary(null), /不是对象/);
  assert.throws(() => validateGlossary({ schema: 2, entries: [] }), /schema/);
  assert.throws(() => validateGlossary({ schema: 1, entries: "x" }), /entries/);
  assert.throws(() => validateGlossary({ schema: 1, entries: [{ term: "甲", course: "课", pack: "p" }] }), /缺 def/);
  assert.throws(
    () =>
      validateGlossary({
        schema: 1,
        entries: [
          { term: "甲", course: "课", pack: "p", def: "a" },
          { term: "甲", course: "课", pack: "p", def: "b" },
        ],
      }),
    /重复/,
  );
});

test("searchGlossary：精确 > 前缀 > 包含，英文名、符号与定义兜底都能命中", () => {
  const sample: GlossaryEntry[] = [
    { term: "卷积", en: "Convolution", course: "信号与系统", pack: "signals", def: "翻转相乘积分" },
    { term: "卷积定理", en: "Convolution Theorem", course: "信号与系统", pack: "signals", def: "时域卷积等于频域相乘" },
    { term: "香农公式", symbol: "C = B log2(1+S/N)", course: "通信原理", pack: "comm", def: "信道容量上限" },
  ];
  assert.equal(searchGlossary(sample, "卷积")[0]?.term, "卷积");
  assert.equal(searchGlossary(sample, "香农")[0]?.term, "香农公式");
  assert.equal(searchGlossary(sample, "convolution")[0]?.term, "卷积");
  assert.equal(searchGlossary(sample, "log2")[0]?.term, "香农公式");
  assert.equal(searchGlossary(sample, "频域相乘")[0]?.term, "卷积定理");
  assert.deepEqual(searchGlossary(sample, "  "), []);
  assert.deepEqual(searchGlossary(sample, "不存在"), []);
  assert.equal(searchGlossary(sample, "卷积", 1).length, 1);
});

test("仓库词表能按术语、英文名与符号查到条目", () => {
  for (const entry of entries) {
    assert.equal(searchGlossary(entries, entry.term)[0]?.term, entry.term, `查不到 ${entry.term}`);
  }
  const withEnglish = entries.find((entry) => entry.en);
  assert.ok(withEnglish?.en);
  assert.ok(searchGlossary(entries, withEnglish.en).some((entry) => entry.term === withEnglish.term));
  const withSymbol = entries.find((entry) => entry.symbol && entry.symbol.length >= 2);
  assert.ok(withSymbol?.symbol);
  assert.ok(searchGlossary(entries, withSymbol.symbol).some((entry) => entry.term === withSymbol.term));
});

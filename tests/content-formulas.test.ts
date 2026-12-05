import test from "node:test";
import assert from "node:assert/strict";
import {
  extractFormulaSections,
  extractFormulas,
  sectionsToOutline,
} from "../src/content/formulas.ts";

test("公式抽取：按出现顺序去重，首尾空白去掉", () => {
  const text = "先看 \\( x^2 + y^2 = r^2 \\)，再看 \\( \\frac{a}{b} \\)，最后又是 \\( x^2 + y^2 = r^2 \\)。";
  assert.deepEqual(extractFormulas(text), ["x^2 + y^2 = r^2", "\\frac{a}{b}"]);
});

test("公式抽取：跨行也算一条，括号按深度配对", () => {
  const text = "推导：\\( \\int_0^1 f(x)\\,dx \\)\n下一行。嵌套：\\( a + \\( b \\) \\)。";
  assert.deepEqual(extractFormulas(text), ["\\int_0^1 f(x)\\,dx", "a + \\( b \\)"]);
});

test("公式抽取：没配对的、太短的都跳过", () => {
  const text = "缺右括号 \\( x + 1 到这里就断了；太短 \\( x \\) 不算。";
  assert.deepEqual(extractFormulas(text), []);
});

test("公式抽取：最多只返回 50 条", () => {
  const text = Array.from({ length: 60 }, (_, index) => `\\( f_${index} \\)`).join(" ");
  assert.equal(extractFormulas(text).length, 50);
});

test("公式归章：按最近的标题分组，未归章放空章", () => {
  const text = [
    "开头 \\( a+b \\)",
    "# 第一章 绪论",
    "这里 \\( c+d \\)",
    "## 1.1 小节",
    "这里 \\( e+f \\) 和 \\( c+d \\)",
  ].join("\n");
  assert.deepEqual(extractFormulaSections(text), [
    { chapter: "", formulas: ["a+b"] },
    { chapter: "第一章 绪论", formulas: ["c+d"] },
    { chapter: "1.1 小节", formulas: ["e+f", "c+d"] },
  ]);
});

test("公式归章：认「第 2 节」这类编号标题，同一章内去重", () => {
  const text = "第 2 节 采样\n公式 \\( x[n] \\)，又是 \\( x[n] \\)\n第3章 重建\n公式 \\( y[n] \\)";
  assert.deepEqual(extractFormulaSections(text), [
    { chapter: "第 2 节 采样", formulas: ["x[n]"] },
    { chapter: "第3章 重建", formulas: ["y[n]"] },
  ]);
});

test("公式骨架：每个非空章一组点，未归章有名字", () => {
  const sections = [
    { chapter: "", formulas: ["a+b"] },
    { chapter: "第一章 绪论", formulas: ["c+d", "e+f"] },
    { chapter: "空章", formulas: [] },
  ];
  assert.deepEqual(sectionsToOutline(sections), {
    chapters: [
      { title: "未归章公式", points: [{ title: "公式：a+b" }] },
      { title: "第一章 绪论", points: [{ title: "公式：c+d" }, { title: "公式：e+f" }] },
    ],
  });
});

test("公式骨架：每章可限条数，限到 1 也至少留 1 条", () => {
  const sections = [{ chapter: "多", formulas: ["a1", "a2", "a3"] }];
  assert.deepEqual(sectionsToOutline(sections, 2).chapters[0].points, [
    { title: "公式：a1" },
    { title: "公式：a2" },
  ]);
  assert.equal(sectionsToOutline(sections, 0).chapters[0].points.length, 1);
});

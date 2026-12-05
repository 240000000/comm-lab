import test from "node:test";
import assert from "node:assert/strict";
import { extractFormulas } from "../src/content/formulas.ts";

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

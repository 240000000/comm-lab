import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateCondition,
  evaluateExpr,
  checkExpr,
  clearExprCache,
} from "../src/content/expr.ts";

function near(actual: number, expected: number, tolerance = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${actual} 与 ${expected} 差得太多`,
  );
}

test("表达式：四则与幂，幂右结合", () => {
  near(evaluateExpr("1 + 2 * 3", {}), 7);
  near(evaluateExpr("2 ^ 3 ^ 2", {}), 512);
  near(evaluateExpr("(1 + 2) * 3", {}), 9);
  near(evaluateExpr("-3 ^ 2", {}), -9);
  near(evaluateExpr("1e-3 * 2", {}), 0.002);
  clearExprCache();
});

test("表达式：参数、常量与函数", () => {
  near(evaluateExpr("A * sin(pi / 2)", { A: 2 }), 2);
  near(evaluateExpr("max(1, min(3, 2))", {}), 2);
  near(evaluateExpr("round(2.5)", {}), 3);
  near(evaluateExpr("sqrt(16) + abs(-2)", {}), 6);
  near(evaluateExpr("log2(8) + log10(100) + ln(e)", {}), 6);
  // q(0) = 0.5，q(x) 用 A&S 7.1.26 近似，误差在 1.5e-7 以内
  near(evaluateExpr("q(0)", {}), 0.5, 1e-7);
  near(evaluateExpr("q(1)", {}), 0.158655, 1e-5);
});

test("判据：比较和逻辑连得上", () => {
  assert.equal(evaluateCondition("fs < 2 * f0", { fs: 6, f0: 5 }), true);
  assert.equal(evaluateCondition("fs < 2 * f0", { fs: 20, f0: 5 }), false);
  assert.equal(evaluateCondition("a > 1 && b < 2", { a: 2, b: 1 }), true);
  assert.equal(evaluateCondition("a > 1 || b < 0", { a: 0, b: 1 }), false);
  assert.equal(evaluateCondition("!(a > 1)", { a: 0 }), true);
});

test("表达式：不认识的标识符和函数一律报错，绝不悄悄当 0", () => {
  assert.throws(() => evaluateExpr("constructor", {}), /没有值|不是数值/);
  assert.throws(() => evaluateExpr("window", {}), /没有值/);
  assert.throws(() => evaluateExpr("alert(1)", {}), /没有这个函数/);
  assert.throws(() => evaluateExpr("1 / 0", {}), /有限/);
  assert.throws(() => evaluateExpr("sqrt(-1)", {}), /有限/);
  assert.throws(() => evaluateExpr("1 +", {}), /表达式/);
});

test("checkExpr：能拿允许名单提前查错", () => {
  const allowed = new Set(["a", "b", "x"]);
  assert.equal(checkExpr("a + b * x", allowed), null);
  assert.match(checkExpr("a + c", allowed) ?? "", /c/);
  assert.match(checkExpr("a +", allowed) ?? "", /表达式|结束/);
});

test("R733：checkExpr 探针不把 1/(m-1)、log(1) 这类正常公式当错，真正的病式仍报", () => {
  assert.equal(checkExpr("sqrt(6/(m-1))", new Set(["m"])), null);
  assert.equal(checkExpr("10*log10(ln(x))", new Set(["x"])), null);
  assert.match(checkExpr("sqrt(-1)", new Set(["x"])) ?? "", /有限/);
  assert.match(checkExpr("1 / (m - 1) + 1 / (m - 2)", new Set(["m"])) ?? "", /有限/);
  assert.match(checkExpr("m + nope", new Set(["m"])) ?? "", /nope/);
});

/**
 * 内容包用的极小表达式求值器。
 *
 * 只用白名单里的函数与常量，手写词法 + 递归下降，**绝不 eval / new Function**：
 * 内容包是数据，将来可能由使用者自己写，能执行任意代码就等于把页面交出去。
 *
 * 支持：
 *   - 四则、乘方 `^`（右结合）、一元正负
 *   - 关系运算 `< <= > >= == !=`（返回 1 / 0）
 *   - 逻辑 `&&` `||` `!`（非零为真，返回 1 / 0）
 *   - 常量 `pi` `e`，参数变量，白名单函数
 *
 * 布尔判据（反例条件）就写成 `ebn0 < 4 && rate > 1e6` 这样的表达式，顶层非零即「坏了」。
 */

export type Scope = Record<string, number>;

class ExprError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExprError";
  }
}

type Fn = (...args: number[]) => number;

const FUNCS: Record<string, Fn> = {
  abs: (a) => Math.abs(a),
  sqrt: (a) => Math.sqrt(a),
  exp: (a) => Math.exp(a),
  ln: (a) => Math.log(a),
  log10: (a) => Math.log10(a),
  log2: (a) => Math.log2(a),
  sin: (a) => Math.sin(a),
  cos: (a) => Math.cos(a),
  tan: (a) => Math.tan(a),
  asin: (a) => Math.asin(a),
  acos: (a) => Math.acos(a),
  atan: (a) => Math.atan(a),
  sinh: (a) => Math.sinh(a),
  cosh: (a) => Math.cosh(a),
  tanh: (a) => Math.tanh(a),
  floor: (a) => Math.floor(a),
  ceil: (a) => Math.ceil(a),
  round: (a) => Math.round(a),
  sign: (a) => Math.sign(a),
  pow: (a, b) => Math.pow(a, b),
  min: (...xs) => Math.min(...xs),
  max: (...xs) => Math.max(...xs),
  hypot: (...xs) => Math.hypot(...xs),
  /** 标准正态尾概率 Q(x)，A&S 7.1.26 近似，内容包里算误码率够用。 */
  q: (x) => {
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * z);
    const poly =
      t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    const erfc = poly * Math.exp(-z * z);
    return x >= 0 ? erfc / 2 : 1 - erfc / 2;
  },
};

const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E };

/** 白名单里的函数名与常量名：导入映射层用它把「变量」与「已知标识符」分开。 */
export const EXPR_IDENTIFIERS: ReadonlySet<string> = new Set([...Object.keys(FUNCS), ...Object.keys(CONSTS)]);

const FUNC_NAMES = Object.keys(FUNCS).join("、");

interface Token {
  kind: "num" | "id" | "op";
  text: string;
  pos: number;
}

function tokenize(source: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i]!;
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const start = i;
      while (i < source.length && /[0-9.]/.test(source[i]!)) i += 1;
      if (source[i] === "e" || source[i] === "E") {
        const save = i;
        i += 1;
        if (source[i] === "+" || source[i] === "-") i += 1;
        if (/[0-9]/.test(source[i] ?? "")) {
          while (i < source.length && /[0-9]/.test(source[i]!)) i += 1;
        } else {
          i = save;
        }
      }
      const text = source.slice(start, i);
      if (!/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) {
        throw new ExprError(`不是合法数字：${text}（第 ${start + 1} 个字符）`);
      }
      out.push({ kind: "num", text, pos: start });
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const start = i;
      while (i < source.length && /[A-Za-z0-9_]/.test(source[i]!)) i += 1;
      // 带点的名字（如 `barker.peak`）用来读序列算出来的量
      while (source[i] === "." && /[A-Za-z_]/.test(source[i + 1] ?? "")) {
        i += 1;
        while (i < source.length && /[A-Za-z0-9_]/.test(source[i]!)) i += 1;
      }
      out.push({ kind: "id", text: source.slice(start, i), pos: start });
      continue;
    }
    const two = source.slice(i, i + 2);
    if (["<=", ">=", "==", "!=", "&&", "||"].includes(two)) {
      out.push({ kind: "op", text: two, pos: i });
      i += 2;
      continue;
    }
    if ("+-*/^<>!(),".includes(c)) {
      out.push({ kind: "op", text: c, pos: i });
      i += 1;
      continue;
    }
    throw new ExprError(`不认识的字符「${c}」（第 ${i + 1} 个字符）`);
  }
  return out;
}

type Node = (s: Scope) => number;

let cache = new Map<string, Node>();

export function parseExpr(source: string): Node {
  const hit = cache.get(source);
  if (hit) return hit;

  const tokens = tokenize(source);
  if (tokens.length === 0) throw new ExprError("表达式是空的");
  let at = 0;

  const peek = (): Token | undefined => tokens[at];
  const next = (): Token => {
    const t = tokens[at];
    if (!t) throw new ExprError("表达式没写完");
    at += 1;
    return t;
  };
  const isOp = (text: string): boolean => peek()?.kind === "op" && peek()?.text === text;
  const expectOp = (text: string): void => {
    if (!isOp(text)) {
      const t = peek();
      throw new ExprError(`这里要的是「${text}」，实际是${t ? `「${t.text}」` : "结尾"}`);
    }
    at += 1;
  };

  // or := and ('||' and)*
  const parseOr = (): Node => {
    let left = parseAnd();
    while (isOp("||")) {
      at += 1;
      const right = parseAnd();
      const l = left;
      left = (s) => (l(s) !== 0 || right(s) !== 0 ? 1 : 0);
    }
    return left;
  };

  // and := cmp ('&&' cmp)*
  const parseAnd = (): Node => {
    let left = parseCmp();
    while (isOp("&&")) {
      at += 1;
      const right = parseCmp();
      const l = left;
      left = (s) => (l(s) !== 0 && right(s) !== 0 ? 1 : 0);
    }
    return left;
  };

  // cmp := add (('<'|'<='|'>'|'>='|'=='|'!=') add)?
  const parseCmp = (): Node => {
    const left = parseAdd();
    const t = peek();
    if (t?.kind !== "op") return left;
    const ops = ["<", "<=", ">", ">=", "==", "!="];
    if (!ops.includes(t.text)) return left;
    at += 1;
    const right = parseAdd();
    switch (t.text) {
      case "<":
        return (s) => (left(s) < right(s) ? 1 : 0);
      case "<=":
        return (s) => (left(s) <= right(s) ? 1 : 0);
      case ">":
        return (s) => (left(s) > right(s) ? 1 : 0);
      case ">=":
        return (s) => (left(s) >= right(s) ? 1 : 0);
      case "==":
        return (s) => (left(s) === right(s) ? 1 : 0);
      default:
        return (s) => (left(s) !== right(s) ? 1 : 0);
    }
  };

  const parseAdd = (): Node => {
    let left = parseMul();
    for (;;) {
      if (isOp("+")) {
        at += 1;
        const right = parseMul();
        const l = left;
        left = (s) => l(s) + right(s);
      } else if (isOp("-")) {
        at += 1;
        const right = parseMul();
        const l = left;
        left = (s) => l(s) - right(s);
      } else {
        return left;
      }
    }
  };

  const parseMul = (): Node => {
    let left = parseUnary();
    for (;;) {
      if (isOp("*")) {
        at += 1;
        const right = parseUnary();
        const l = left;
        left = (s) => l(s) * right(s);
      } else if (isOp("/")) {
        at += 1;
        const right = parseUnary();
        const l = left;
        left = (s) => l(s) / right(s);
      } else {
        return left;
      }
    }
  };

  const parseUnary = (): Node => {
    if (isOp("-")) {
      at += 1;
      const inner = parseUnary();
      return (s) => -inner(s);
    }
    if (isOp("+")) {
      at += 1;
      return parseUnary();
    }
    if (isOp("!")) {
      at += 1;
      const inner = parseUnary();
      return (s) => (inner(s) === 0 ? 1 : 0);
    }
    return parsePower();
  };

  // power := atom ('^' unary)?  —— 右结合：2^3^2 = 2^(3^2)
  const parsePower = (): Node => {
    const base = parseAtom();
    if (isOp("^")) {
      at += 1;
      const expo = parseUnary();
      return (s) => Math.pow(base(s), expo(s));
    }
    return base;
  };

  const parseAtom = (): Node => {
    const t = next();
    if (t.kind === "num") {
      const value = Number(t.text);
      return () => value;
    }
    if (t.kind === "id") {
      if (isOp("(")) {
        at += 1;
        const fn = FUNCS[t.text];
        if (!fn) {
          throw new ExprError(`没有这个函数「${t.text}」，能用的是：${FUNC_NAMES}`);
        }
        const args: Node[] = [];
        if (!isOp(")")) {
          args.push(parseOr());
          while (isOp(",")) {
            at += 1;
            args.push(parseOr());
          }
        }
        expectOp(")");
        return (s) => fn(...args.map((a) => a(s)));
      }
      const name = t.text;
      return (s) => {
        // 只认 scope 自己的键：`constructor` / `__proto__` 这类原型链上的名字
        // 绝不能顺手取到函数或对象，否则内容包就能碰到宿主环境的原型。
        const own = Object.prototype.hasOwnProperty.call(s, name);
        if (own) {
          const value = s[name];
          if (typeof value !== "number") {
            throw new ExprError(`表达式里的「${name}」不是数值`);
          }
          return value;
        }
        if (Object.prototype.hasOwnProperty.call(CONSTS, name)) return CONSTS[name]!;
        throw new ExprError(`表达式里的「${name}」没有值：它既不是参数，也不是 pi / e`);
      };
    }
    if (t.text === "(") {
      const inner = parseOr();
      expectOp(")");
      return inner;
    }
    throw new ExprError(`这里不该出现「${t.text}」`);
  };

  const ast = parseOr();
  if (at !== tokens.length) {
    throw new ExprError(`表达式多出了「${tokens[at]!.text}」`);
  }
  cache.set(source, ast);
  return ast;
}

export function evaluateExpr(source: string, scope: Scope): number {
  const value = parseExpr(source)(scope);
  if (!Number.isFinite(value)) {
    throw new ExprError(`「${source}」算出来不是有限数（${value}），检查是否除以 0 或超出范围`);
  }
  return value;
}

/** 判据表达式：非零即真。 */
export function evaluateCondition(source: string, scope: Scope): boolean {
  return evaluateExpr(source, scope) !== 0;
}

/** 只做语法检查（内容包加载时用），不要求变量有值。 */
export function checkExpr(source: string, allowed: Set<string>): string | null {
  try {
    parseExpr(source);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  // 变量名是否都在允许集合里：靠一次试算，缺值会被 parseExpr 的闭包抛出来
  const probe: Scope = {};
  for (const name of allowed) probe[name] = 1;
  probe.x = 1;
  try {
    evaluateExpr(source, probe);
  } catch {
    // 探针值取 1 会撞上公式自己的奇点（1/(m-1)、log(1) 都是正常公式）。换一个探针 2 再算：
    // 两次都算不出有限数（或名字不在允许集合）才算表达式有问题。
    const retry: Scope = {};
    for (const name of allowed) retry[name] = 2;
    retry.x = 2;
    try {
      evaluateExpr(source, retry);
    } catch (retryError) {
      return retryError instanceof Error ? retryError.message : String(retryError);
    }
  }
  return null;
}

/** 测试里用来清缓存，避免同名表达式跨用例串味。 */
export function clearExprCache(): void {
  cache = new Map();
}

/**
 * 答题模式的端口白名单：页面开在哪个端口、中转层放行哪个端口，这两处必须对得上。
 *
 * 起因（R240）：本机按文档用 4175 预览，答题模式每一题都「答不上来」——
 * 中转层只放行 4173/5173，403「不允许的来源」被页面当成模型故障显示。
 * 页面能开、题目能点，只是答案一条都出不来，最难查的一类。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const worker = readFileSync(new URL("worker/answer-proxy.js", root), "utf8");
const smoke = readFileSync(new URL("scripts/smoke-pages.mjs", root), "utf8");
const provider = readFileSync(new URL("src/answer/provider.ts", root), "utf8");
const smokeTest = readFileSync(new URL("tests/smoke-script.test.ts", root), "utf8");

/** 白名单里的来源，按 origin 取出来。 */
function allowedOrigins(): string[] {
  const block = worker.slice(worker.indexOf("const ALLOWED_ORIGINS"));
  const end = block.indexOf("]");
  return [...block.slice(0, end).matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

/** 冒烟脚本默认打的地址。 */
function smokeBase(): string {
  const m = smoke.match(/opt\("base",\s*"([^"]+)"\)/);
  assert.ok(m, "scripts/smoke-pages.mjs 里找不到默认 BASE");
  return m[1];
}

test("冒烟脚本默认打的那个端口，中转层必须放行", () => {
  const base = smokeBase();
  const origin = new URL(base).origin;
  const allowed = allowedOrigins();
  assert.ok(
    allowed.includes(origin),
    `冒烟默认打 ${base}，但 worker/answer-proxy.js 的 ALLOWED_ORIGINS 里没有 ${origin}：` +
      `照这条命令跑真页，答题模式会全体 403。白名单现在是 ${allowed.join("、")}`
  );
});

test("文档里让人用的预览端口，中转层也要放行", () => {
  const checklist = readFileSync(new URL("docs/round-checklist.md", root), "utf8");
  const smokeDoc = readFileSync(new URL("docs/criteria/R220-真页冒烟.md", root), "utf8");
  const ports = new Set<string>();
  for (const text of [checklist, smokeDoc]) {
    for (const m of text.matchAll(/--port (\d{4})/g)) ports.add(m[1]);
  }
  assert.ok(ports.size > 0, "两份文档里都没有 --port：端口约定丢了");
  const allowed = allowedOrigins().join(" ");
  for (const port of ports) {
    assert.ok(
      allowed.includes(`:${port}`),
      `文档让人用 ${port} 端口预览，但 HTTP 白名单里没有它（${allowed}）：` +
        `页面能开，答题模式会 403`
    );
  }
});

test("冒烟那条测试断言的端口，和白名单是同一个", () => {
  const m = smokeTest.match(/(?:localhost|127\.0\.0\.1):(\d{4})/);
  assert.ok(m, "tests/smoke-script.test.ts 里没写端口");
  const port = m[1];
  assert.ok(
    allowedOrigins().some((o) => o.endsWith(`:${port}`)),
    `tests/smoke-script.test.ts 断言的是 ${port}，白名单里没有它`
  );
  assert.equal(
    new URL(smokeBase()).port,
    port,
    "冒烟脚本的默认端口和那条测试断言的端口不一致"
  );
});

test("403 不允许的来源，要说出「换回 4173」而不是原样抛给用户", () => {
  assert.ok(
    provider.includes("不允许的来源"),
    "provider 里没有针对 403「不允许的来源」的专门提示"
  );
  const block = provider.slice(provider.indexOf("不允许的来源") - 400, provider.indexOf("不允许的来源") + 400);
  assert.ok(/4173/.test(block), "403 的提示里没给出可用的端口（4173）");
  assert.ok(
    /ALLOWED_ORIGINS/.test(block),
    "403 的提示里没指向 worker/answer-proxy.js 的 ALLOWED_ORIGINS，换端口的人不知道去哪改"
  );
});

test("403 归成 origin 类错误：界面能分辨「地址不对」和「模型答不上来」", () => {
  assert.ok(
    /AnswerErrorKind = 'timeout' \| 'http' \| 'parse' \| 'origin' \| 'network'/.test(provider),
    "AnswerErrorKind 里没有 origin，界面没法把 403 和模型故障分开"
  );
  const block = provider.slice(
    provider.indexOf("不允许的来源") - 200,
    provider.indexOf("不允许的来源") + 300
  );
  assert.ok(/errorKind: 'origin'/.test(block), "403 分支没标成 origin");
});

test("端点不认这个地址时，样题仍给内置答案（演示模式），不卡在报错", () => {
  const solve = readFileSync(new URL("src/labs/SolvePage.tsx", root), "utf8");
  const bank = readFileSync(new URL("src/answer/bank.ts", root), "utf8");
  assert.ok(
    solve.includes(
      "reply.status === 'error' && (reply.errorKind === 'origin' || reply.errorKind === 'network')"
    ),
    "SolvePage 没接住 origin：换端口打开就还是只报错，样题也答不出来"
  );
  assert.ok(
    solve.includes("handled === 'origin' && known"),
    "origin 降级时没把题库条目直接用上"
  );
  assert.ok(
    solve.includes("readImage(await response.blob(), item.title, item)"),
    "loadSample 没把题库条目带进 readImage，样本在 403 端口上仍然出不来答案"
  );
  assert.ok(bank.includes("ORIGIN_BLOCKED_HINT"), "bank 里没有 403 的界面说明");
  assert.ok(solve.includes("{ORIGIN_BLOCKED_HINT}"), "SolvePage 没把 403 说明渲染出来");
});

test("浏览器预检就拦掉（Failed to fetch）时也归成 network，界面照样降级", () => {
  assert.ok(
    /errorKind: 'network'/.test(provider),
    "fetch 直接抛出时没给 errorKind，界面只会显示「失败」，看不出是这条路不通"
  );
  const bank = readFileSync(new URL("src/answer/bank.ts", root), "utf8");
  assert.ok(
    /Failed to fetch/.test(bank),
    "界面提示里没解释 Failed to fetch，用户不知道这是端口白名单问题"
  );
  assert.ok(
    /errorKind === 'network'/.test(readFileSync(new URL("src/labs/SolvePage.tsx", root), "utf8")),
    "SolvePage 没把 network 当降级信号"
  );
});

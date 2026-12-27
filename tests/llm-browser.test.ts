// R730：玩家侧一键全自动——本机包 id、请求体、浏览器 transport 的四类状态、
// 放行点组包，以及没配端点时如实离线、面板把「正文会外发」说清。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  LLM_BATCH_CHARS,
  LLM_BATCH_POINTS,
  browserLlmTransport,
  buildBrowserRequest,
  buildLlmBatches,
  emptyPackFor,
  generateFromText,
  localPackIdOf,
  packOfAccepted,
} from "../src/content/llm-browser.ts";
import { LLM_REVIEW_MARK, reviewPoint } from "../src/content/llm-derive.ts";
import { importPlan } from "../src/content/import-kind.ts";
import { validatePack } from "../src/content/schema.ts";
import type { PackPoint } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const readText = (p: string): string => readFileSync(root + p, "utf8");
const fixture = JSON.parse(readText("tests/fixtures/llm-reply.json")) as { points: PackPoint[] };

test("本机包 id：规整成小写字母开头，中文与下划线都吃掉", () => {
  assert.equal(localPackIdOf("Book_3.中文"), "llm-book-3");
  assert.equal(localPackIdOf("my-book"), "llm-my-book");
  assert.match(localPackIdOf("中文"), /^llm-[a-z0-9-]+$/);
});

test("空壳包与请求体：查重上下文、起始编号、正文与章名都带上", () => {
  const empty = emptyPackFor("llm-book-3", "某教材");
  assert.equal(empty.id, "llm-book-3");
  assert.equal(empty.points.length, 0);
  assert.match(empty.subtitle ?? "", new RegExp(LLM_REVIEW_MARK));
  const request = buildBrowserRequest({
    text: "N = m^n",
    packId: "llm-book-3",
    bookTitle: "某教材",
    existingIds: ["sig-sampling", "de-radix"],
    chapters: ["第一章 数制", "第二章 门电路"],
    model: "test-model",
  });
  assert.equal(request.context.packId, "llm-book-3");
  assert.equal(request.context.startNo, 1);
  assert.deepEqual(request.context.existingIds, ["sig-sampling", "de-radix"]);
  assert.match(request.text, /N = m\^n/);
  assert.match(request.text, /第一章 数制/);
  assert.equal(request.model, "test-model");
});

test("放行点组成本机课包：待复核标注、副标题与整包校验都过", () => {
  const points = fixture.points.slice(0, 2).map((point) => reviewPoint({ ...point }));
  const pack = packOfAccepted(emptyPackFor("llm-book-3", "某教材"), points);
  assert.equal(pack.points.length, 2);
  assert.match(pack.subtitle ?? "", new RegExp(LLM_REVIEW_MARK));
  assert.ok(pack.points.every((point) => point.tradeoffs?.includes(LLM_REVIEW_MARK)));
  assert.deepEqual(validatePack(pack), []);
});

function withFetch<T>(stub: typeof fetch, run: () => Promise<T>): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = stub;
  return run().finally(() => {
    globalThis.fetch = original;
  });
}

test("browserLlmTransport：正常回复取 choices[0].message.content 与 usage", async () => {
  const stub = (async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: '{"format":"commlab-points"}' } }], model: "m1", usage: { prompt_tokens: 10, completion_tokens: 20 } }), { status: 200 })) as typeof fetch;
  await withFetch(stub, async () => {
    const reply = await browserLlmTransport("https://model.invalid/v1")({ model: "m1" });
    assert.equal(reply.status, "ok");
    if (reply.status !== "ok") return;
    assert.match(reply.content, /commlab-points/);
    assert.equal(reply.model, "m1");
    assert.equal(reply.usage?.prompt_tokens, 10);
  });
});

test("browserLlmTransport：403 不允许的来源、非 2xx、超时各给一句人话", async () => {
  const forbidden = (async () => new Response("不允许的来源", { status: 403 })) as typeof fetch;
  await withFetch(forbidden, async () => {
    const reply = await browserLlmTransport("https://model.invalid/v1")({});
    assert.equal(reply.status, "error");
    if (reply.status === "error") assert.match(reply.message, /4173/);
  });
  const bad = (async () => new Response("upstream down", { status: 502 })) as typeof fetch;
  await withFetch(bad, async () => {
    const reply = await browserLlmTransport("https://model.invalid/v1")({});
    assert.equal(reply.status, "error");
    if (reply.status === "error") assert.match(reply.message, /502/);
  });
  const slow = ((_url: unknown, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    })) as unknown as typeof fetch;
  await withFetch(slow, async () => {
    const reply = await browserLlmTransport("https://model.invalid/v1", 5)({});
    assert.equal(reply.status, "error");
    if (reply.status === "error") assert.equal(reply.kind, "timeout");
  });
});

test("没配模型端点就如实离线，不拿内置内容冒充模型作答", async () => {
  const result = await generateFromText({ text: "N = m^n", bookId: "Book_3", bookTitle: "某教材", chapters: ["第一章"] });
  assert.equal(result.status, "offline");
  assert.match(result.message, /没配模型端点/);
  assert.equal(result.points, undefined);
});

test("分流提示与接线：文字稿说明外发、面板有勾选与隐私句、App 动态加载模型链", () => {
  assert.match(importPlan("lesson.md").hint, /一键做成可交互屏/);
  const app = readText("src/App.tsx");
  assert.match(app, /await import\('\.\/content\/llm-browser'\)/);
  assert.match(app, /generateFromText\(/);
  assert.match(app, /llmAuto/);
  const panel = readText("src/labs/ShelfPanel.tsx");
  assert.match(panel, /用模型把文字稿 \/ 课本正文一键做成可交互屏/);
  assert.match(panel, /正文会发到/);
  assert.match(panel, /llmNote/);
  const limits = readText("docs/plan-content-llm.md");
  assert.match(limits, /L2 玩家侧一键/);
});

test("R733：分批把长章切块、短章合批，不丢正文且每批不超过上限", () => {
  assert.equal(LLM_BATCH_CHARS, 3_600);
  assert.equal(LLM_BATCH_POINTS, 4);
  const long = "字".repeat(LLM_BATCH_CHARS * 2 + 10);
  const batches = buildLlmBatches([
    { title: "第一章", text: long },
    { title: "第二章", text: "短路" },
    { title: "空章", text: "   " },
  ]);
  assert.equal(batches.length, 3);
  for (const batch of batches) assert.ok(batch.text.length <= LLM_BATCH_CHARS);
  assert.ok(batches[0].text.startsWith("【第一章】\n"));
  assert.equal(batches.map((batch) => batch.text).join("").split("字").length - 1, long.length);
  assert.ok(batches.some((batch) => batch.titles.includes("第二章")));
  assert.ok(!batches.some((batch) => batch.titles.includes("空章")));
  assert.deepEqual(
    buildLlmBatches([{ title: "", text: "纯文字稿" }]).map((batch) => batch.titles),
    [[]],
  );
});

test("R733：请求体带上已用 no、起始编号与每批点数上限", () => {
  const request = buildBrowserRequest({
    text: "x",
    packId: "llm-b",
    bookTitle: "B",
    existingIds: ["a"],
    existingNos: [14, 20],
    startNo: 21,
    chapters: ["第一章"],
    model: "m",
    maxPoints: 4,
  });
  assert.deepEqual(request.context.existingNos, [14, 20]);
  assert.equal(request.context.startNo, 21);
  assert.equal(request.maxPoints, 4);
});

test("R736：没过体检的点带原因补考一次，提示词补上 count、滑块与反例护栏", () => {
  const browser = readText("src/content/llm-browser.ts");
  assert.match(browser, /【修错单】/);
  assert.match(browser, /checkPassed\(check\)/);
  assert.match(browser, /batchProblems = filtered\.problems/);
  assert.match(browser, /maxPoints: rejected\.length/);
  const provider = readText("src/content/llm-provider.ts");
  assert.match(provider, /必须写 120~600 之间的整数/);
  assert.match(provider, /三元式 a \? b : c/);
  assert.match(provider, /滑块「有变化」不是看参数出现在表达式里就行/);
  assert.match(provider, /恒真式本身没有错例/);
});

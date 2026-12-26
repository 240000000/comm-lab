// R729：作者侧全自动流水线——可注入模型层、commlab-points 外壳校验、
// 同款五项体检过滤、待复核标注，以及 --fake 端到端跑出的交换文件能进首页导入链路。
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkPassed } from "../src/content/checkpoint.ts";
import { EXPR_IDENTIFIERS } from "../src/content/expr.ts";
import { parsePointsExchange } from "../src/content/exchange-points.ts";
import { LLM_REVIEW_MARK, filterLlmPoints, parseLlmBundle, reviewPoint } from "../src/content/llm-derive.ts";
import {
  LLM_DEFAULT_MODEL,
  LLM_ENDPOINT_ENV,
  LLM_SYSTEM_PROMPT,
  askLlm,
  buildLlmBody,
  defaultLlmTransport,
  fakeLlmTransport,
  type LlmRequest,
} from "../src/content/llm-provider.ts";
import { pointsBundleOf, importPointsBundle } from "../src/content/pack-import.ts";
import { validatePack } from "../src/content/schema.ts";
import type { CoursePack, PackManifest, PackPoint } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const readJson = <T>(p: string): T => JSON.parse(readFileSync(join(root, p), "utf8")) as T;
const readText = (p: string): string => readFileSync(join(root, p), "utf8");

const manifest = readJson<PackManifest>("public/content/index.json");
const packs: CoursePack[] = manifest.packs.map((entry) => readJson<CoursePack>(`public/content/${entry.path}`));
const target = packs.find((pack) => pack.id === "digital-electronics")!;
const request: LlmRequest = {
  context: {
    packId: target.id,
    packTitle: target.title,
    course: target.course,
    textbook: target.textbook,
    existingIds: packs.flatMap((pack) => pack.points.map((point) => point.id)),
    existingNos: target.points.map((point) => point.no),
    startNo: Math.max(...target.points.map((point) => point.no)) + 1,
  },
  text: "# 第一章 数制\nN = m^n\n",
};
const replyText = readText("tests/fixtures/llm-reply.json");
const replyPayload = JSON.parse(replyText) as { points: PackPoint[] };

test("系统提示：讲清交换格式、白名单语法、五项体检与不编公式", () => {
  assert.match(LLM_SYSTEM_PROMPT, /commlab-points/);
  assert.match(LLM_SYSTEM_PROMPT, /必须以「？」结尾/);
  assert.match(LLM_SYSTEM_PROMPT, /不要编/);
  assert.match(LLM_SYSTEM_PROMPT, /五项体检/);
  for (const name of ["sqrt", "ceil", "log2"]) assert.ok(LLM_SYSTEM_PROMPT.includes(name));
  assert.ok(EXPR_IDENTIFIERS.size > 20);
});

test("请求体是纯函数：只回 JSON，带上包上下文与教材正文", () => {
  const body = buildLlmBody({ ...request, model: "test-model" });
  assert.equal(body.model, "test-model");
  assert.equal(body.temperature, 0.2);
  assert.deepEqual(body.response_format, { type: "json_object" });
  const messages = body.messages as Array<{ role: string; content: string }>;
  assert.equal(messages[0].role, "system");
  assert.equal(messages[0].content, LLM_SYSTEM_PROMPT);
  const instruction = messages[1].content;
  assert.match(instruction, /digital-electronics/);
  assert.match(instruction, /已有 id/);
  assert.match(instruction, /建议从 14 起编号/);
  assert.match(instruction, /N = m\^n/);
  assert.doesNotMatch(instruction, /undefined/);
  assert.equal(buildLlmBody(request).model, LLM_DEFAULT_MODEL);
});

test("askLlm：fake transport 注入裸 JSON，带出耗时与模型名", async () => {
  const reply = await askLlm(fakeLlmTransport(replyText), request);
  assert.equal(reply.status, "ok");
  if (reply.status !== "ok") return;
  assert.equal((reply.payload as { points: PackPoint[] }).points.length, 3);
  assert.equal(reply.meta.model, "fake-model");
  assert.equal(typeof reply.meta.ms, "number");
});

test("askLlm：```json 包裹也能抠出来，抠不出就报 parse 错误", async () => {
  const fenced = await askLlm(fakeLlmTransport(`\`\`\`json\n${replyText}\n\`\`\``), request);
  assert.equal(fenced.status, "ok");
  const broken = await askLlm(fakeLlmTransport("这次没答上来"), request);
  assert.equal(broken.status, "error");
  if (broken.status === "error") assert.equal(broken.kind, "parse");
});

test("没配端点返回 offline，报错与离线都如实透传，不冒充模型作答", async () => {
  assert.equal(LLM_ENDPOINT_ENV, "COMMLAB_LLM_ENDPOINT");
  const offline = await askLlm(defaultLlmTransport(), request);
  assert.equal(offline.status, "offline");
  const errored = await askLlm(async () => ({ status: "error", kind: "timeout", message: "超时了" }), request);
  assert.deepEqual(errored, { status: "error", kind: "timeout", message: "超时了" });
});

test("有端点时 key 只进请求头，不进请求体", async () => {
  const original = globalThis.fetch;
  let seen: { url: string; init: RequestInit } | null = null;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    seen = { url: String(url), init: init ?? {} };
    return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const reply = await askLlm(defaultLlmTransport({ endpoint: "https://model.invalid/v1", key: "secret-key" }), request);
    assert.equal(reply.status, "ok");
    assert.ok(seen);
    const headers = (seen!.init.headers ?? {}) as Record<string, string>;
    assert.equal(headers.Authorization, "Bearer secret-key");
    assert.doesNotMatch(String(seen!.init.body), /secret-key/);
    assert.match(String(seen!.init.body), /commlab-points/);
  } finally {
    globalThis.fetch = original;
  }
});

test("parseLlmBundle：复用交换格式外壳校验，且不许模型偷偷换包", () => {
  const bundle = parseLlmBundle(replyPayload, "digital-electronics");
  assert.equal(bundle.points.length, 3);
  assert.equal(bundle.source.packId, "digital-electronics");
  assert.throws(() => parseLlmBundle({ ...replyPayload, format: "commlab-pack" }), /format/);
  assert.throws(() => parseLlmBundle({ ...replyPayload, points: [] }), /非空数组/);
  assert.throws(() => parseLlmBundle(replyPayload, "dsp"), /不一致/);
});

test("reviewPoint：标上待复核、去重、tradeoffs 不越过 3 条", () => {
  const point = replyPayload.points[0] as PackPoint;
  const marked = reviewPoint(point);
  assert.equal(marked.tradeoffs?.[0], LLM_REVIEW_MARK);
  assert.equal(marked.origin?.chapter, point.origin?.chapter);
  const already = reviewPoint({ ...point, tradeoffs: [LLM_REVIEW_MARK, "取舍 A", "取舍 B", "取舍 C"] });
  assert.equal(already.tradeoffs?.filter((line) => line === LLM_REVIEW_MARK).length, 1);
  assert.ok((already.tradeoffs?.length ?? 0) <= 3);
});

test("filterLlmPoints：同款五项体检放行 2 个、拦下坏点，放行的都带标注", () => {
  const bundle = parseLlmBundle(replyPayload, "digital-electronics");
  const { accepted, problems, checks } = filterLlmPoints(bundle, "digital-electronics", packs);
  assert.equal(accepted.length, 2);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /question 必须以「？」结尾/);
  assert.equal(checks.length, 3);
  assert.ok(accepted.every((point) => point.tradeoffs?.includes(LLM_REVIEW_MARK)));
  for (const point of accepted) {
    const check = checks.find((one) => one.id === point.id)!;
    assert.ok(checkPassed(check));
    assert.equal(check.defaultFailed, false);
    assert.ok(check.failRedReadouts > 0);
    assert.ok(check.params.every((param) => param.movedAtMin || param.movedAtMax));
  }
});

test("--fake 端到端：输出的交换文件能被首页导入链路接受", () => {
  const dir = mkdtempSync(join(tmpdir(), "comm-lab-llm-"));
  const exchange = join(dir, "llm-points.json");
  try {
    execFileSync(
      process.execPath,
      ["scripts/content-llm.ts", "--source", "docs/books/example-equations.md", "--pack", "digital-electronics", "--fake", "tests/fixtures/llm-reply.json", "--out", join(dir, "drafts"), "--exchange", exchange],
      { cwd: root, encoding: "utf8" },
    );
    const text = readFileSync(exchange, "utf8");
    const bundle = pointsBundleOf(text);
    assert.ok(bundle);
    assert.equal(bundle.points.length, 2);
    assert.equal(parsePointsExchange(text).warnings.length, 0);
    assert.ok(bundle.points.every((point) => point.tradeoffs?.includes(LLM_REVIEW_MARK)));
    const outcome = importPointsBundle(bundle, target);
    assert.equal(outcome.plan?.added, 2);
    assert.deepEqual(validatePack(outcome.pack), []);
    assert.ok(existsSync(join(dir, "drafts", "digital-electronics-llm-1.json")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI 接线：package.json 有 content:llm，演练交换文件进得起首页导入", () => {
  const pkg = readJson<{ scripts: Record<string, string> }>("package.json");
  assert.equal(pkg.scripts["content:llm"], "node scripts/content-llm.ts");
  const text = readText("docs/books/example-equations.llm-points.json");
  const bundle = pointsBundleOf(text);
  assert.ok(bundle);
  assert.equal(bundle.points.length, 2);
  assert.ok(bundle.points.every((point) => point.tradeoffs?.includes(LLM_REVIEW_MARK)));
  assert.deepEqual(validatePack(importPointsBundle(bundle, target).pack), []);
});

test("R733：默认关思考、本批点数写进指令，端点不认 thinking 就整段去掉重试一次", async () => {
  const body = buildLlmBody({ ...request, maxPoints: 4 });
  assert.deepEqual(body.thinking, { type: "disabled" });
  const messages = body.messages as { content: string }[];
  assert.match(messages[1].content, /本批最多生成 4 个点/);
  assert.match(messages[0].content, /from\/to 也是表达式字符串/);
  const bodies: Record<string, unknown>[] = [];
  let calls = 0;
  const reply = await askLlm(async (sent) => {
    bodies.push(sent);
    calls += 1;
    if (calls === 1) {
      return {
        status: "error" as const,
        kind: "http" as const,
        message: "模型端点返回 400：unknown parameter: thinking",
      };
    }
    return { status: "ok" as const, content: JSON.stringify({ points: [] }), model: "fake-model" };
  }, request);
  assert.equal(reply.status, "ok");
  assert.deepEqual(bodies[0].thinking, { type: "disabled" });
  assert.equal("thinking" in bodies[1], false);
  assert.match(String((bodies[1].messages as { content: string }[])[0].content), /from\/to 也是表达式字符串/);
});

test("R733：模型把 figure.from/to 写成数字时，转成表达式字符串再过五项体检", () => {
  const point = structuredClone(replyPayload.points[0]);
  const figure = point.figure as unknown as Record<string, unknown>;
  figure.from = 1;
  figure.to = 8;
  const housing = parseLlmBundle(replyPayload, "digital-electronics");
  const filtered = filterLlmPoints({ ...housing, points: [point] }, "digital-electronics", packs);
  assert.equal(filtered.accepted.length, 1);
  assert.equal(filtered.accepted[0].figure.from, "1");
  assert.equal(filtered.accepted[0].figure.to, "8");
  const bad = structuredClone(replyPayload.points[0]);
  (bad.figure as unknown as Record<string, unknown>).from = "not an expression ???";
  const stillBad = filterLlmPoints({ ...housing, points: [bad] }, "digital-electronics", packs);
  assert.equal(stillBad.accepted.length, 0);
});

test("横轴区间算不出（to <= from）时只拒这一点，不抛错拖垮整批", () => {
  const point = structuredClone(replyPayload.points[0]);
  const figure = point.figure as unknown as Record<string, unknown>;
  figure.from = "1";
  figure.to = "1";
  const housing = parseLlmBundle(replyPayload, "digital-electronics");
  const filtered = filterLlmPoints({ ...housing, points: [point] }, "digital-electronics", packs);
  assert.equal(filtered.accepted.length, 0);
  assert.equal(filtered.problems.length, 1);
  assert.match(filtered.problems[0], /横轴区间不成立/);
});

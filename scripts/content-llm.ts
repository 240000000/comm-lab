/**
 * 作者侧全自动流水线：教材正文 → 模型产 commlab-points → 五项体检过滤 → 草稿 / 交换文件。
 *
 * 用法：
 *   npm run content:llm -- --source docs/books/xxx.md --pack <包id> \
 *     [--out <草稿目录>] [--exchange <commlab-points.json>] \
 *     [--endpoint <URL>] [--model <名>] [--timeout <ms>] [--fake <模型回复.json>]
 *
 * 端点走 --endpoint 或 COMMLAB_LLM_ENDPOINT，key 走 COMMLAB_LLM_KEY（仓库里绝不出现）；
 * 没配端点就明说 offline 并退出，绝不拿内置内容冒充模型作答。
 * --fake 只用于测试与演练：注入一段假模型回复，输出里会明确标注「注入回复，非真模型」。
 *
 * 本命令不写真包：体检放行的点交给 content:batch --write 或首页导入落盘。
 * 模型生成 ≠ 作者审定，每一屏都带「模型生成，待人工复核」。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkPassed } from "../src/content/checkpoint.ts";
import { LLM_REVIEW_MARK, filterLlmPoints, parseLlmBundle } from "../src/content/llm-derive.ts";
import {
  askLlm,
  defaultLlmTransport,
  fakeLlmTransport,
  LLM_ENDPOINT_ENV,
  LLM_KEY_ENV,
  LLM_MODEL_ENV,
  type LlmRequest,
  type LlmTransport,
} from "../src/content/llm-provider.ts";
import { POINTS_FORMAT, POINTS_VERSION } from "../src/content/exchange-points.ts";
import type { CoursePack, PackManifest, PackPoint } from "../src/content/schema.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const contentRoot = join(repoRoot, "public/content");
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

function argsOf(argv: string[]): Map<string, string | true> {
  const map = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i += 1) {
    const one = argv[i];
    if (!one.startsWith("--")) continue;
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith("--")) {
      map.set(one.slice(2), next);
      i += 1;
    } else {
      map.set(one.slice(2), true);
    }
  }
  return map;
}

const args = argsOf(process.argv.slice(2));
const source = args.get("source");
const packId = args.get("pack");
if (typeof source !== "string" || typeof packId !== "string") {
  console.error("用法：npm run content:llm -- --source <教材.txt> --pack <包id> [--out <目录>] [--exchange <*.json>] [--endpoint <URL>] [--fake <回复.json>]");
  process.exit(2);
}
const sourcePath = resolve(source);
if (!existsSync(sourcePath)) {
  console.error(`读不到来源文件：${sourcePath}`);
  process.exit(2);
}

const manifest = readJson<PackManifest>(join(contentRoot, "index.json"));
const packs: CoursePack[] = manifest.packs.map((entry) => readJson<CoursePack>(join(contentRoot, entry.path)));
const target = packs.find((pack) => pack.id === packId);
if (!target) {
  console.error(`清单里没有包 ${packId}；现有：${packs.map((pack) => pack.id).join("、")}`);
  process.exit(2);
}

const existingIds = packs.flatMap((pack) => pack.points.map((point) => point.id));
const existingNos = target.points.map((point) => point.no);
const request: LlmRequest = {
  context: {
    packId,
    packTitle: target.title,
    course: target.course,
    textbook: target.textbook,
    existingIds,
    existingNos,
    startNo: Math.max(0, ...existingNos) + 1,
  },
  text: readFileSync(sourcePath, "utf8"),
  model: typeof args.get("model") === "string" ? (args.get("model") as string) : process.env[LLM_MODEL_ENV],
};

const fakeArg = args.get("fake");
let transport: LlmTransport;
let injected = false;
if (typeof fakeArg === "string") {
  const fakePath = resolve(fakeArg);
  if (!existsSync(fakePath)) {
    console.error(`读不到注入的假回复：${fakePath}`);
    process.exit(2);
  }
  transport = fakeLlmTransport(readFileSync(fakePath, "utf8"));
  injected = true;
} else {
  const timeout = Number(args.get("timeout"));
  transport = defaultLlmTransport({
    endpoint: typeof args.get("endpoint") === "string" ? (args.get("endpoint") as string) : process.env[LLM_ENDPOINT_ENV],
    key: process.env[LLM_KEY_ENV],
    timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : undefined,
  });
}

const reply = await askLlm(transport, request);
if (reply.status === "offline") {
  console.error(`✗ 没有配置模型端点：设 ${LLM_ENDPOINT_ENV}（key 放 ${LLM_KEY_ENV}），或加 --endpoint <URL>；也可用 --fake <回复.json> 演练`);
  console.error("  不接模型时请改用半自动：npm run content:derive");
  process.exit(1);
}
if (reply.status === "error") {
  console.error(`✗ 模型调用失败（${reply.kind}）：${reply.message}`);
  process.exit(1);
}

let bundle;
try {
  bundle = parseLlmBundle(reply.payload, packId);
} catch (error) {
  console.error(`✗ 模型回复不是能用的 commlab-points：${(error as Error).message}`);
  process.exit(1);
}

const { accepted, problems, checks } = filterLlmPoints(bundle, packId, packs);
const bits = [reply.meta.model, reply.meta.ms !== undefined ? `${reply.meta.ms} ms` : "", reply.meta.promptTokens !== undefined ? `${reply.meta.promptTokens}+${reply.meta.completionTokens ?? 0} tokens` : ""].filter(Boolean);
console.log(`教材：${sourcePath} → 包 ${packId}（现有 ${target.points.length} 点）`);
console.log(`${injected ? "注入回复，非真模型" : "模型"}：${bits.join(" · ") || "(未报元信息)"}`);
console.log(`模型给了 ${bundle.points.length} 个点，五项体检放行 ${accepted.length} 个，拦下 ${problems.length} 个`);
const passedChecks = checks.filter(checkPassed);
if (passedChecks.length > 0) {
  const red = passedChecks.filter((check) => check.failRedReadouts > 0).length;
  const live = passedChecks.filter((check) => check.params.every((param) => param.movedAtMin || param.movedAtMax)).length;
  console.log(`放行的点体检明细：${red} 个反例有红字读数，${live} 个没有死滑块`);
}
if (problems.length > 0) {
  console.log(`\n没放行的 ${problems.length} 个（不伪造、不硬塞）：`);
  for (const one of problems) console.log(`  ✗ ${one}`);
}

const outArg = args.get("out");
if (typeof outArg === "string") {
  const outDir = resolve(outArg);
  if (outDir.startsWith(contentRoot)) {
    console.error(`✗ --out 不能落在发布目录里：${outDir}`);
    process.exit(2);
  }
  mkdirSync(outDir, { recursive: true });
  for (const point of accepted) {
    writeFileSync(join(outDir, `${point.id}.json`), `${JSON.stringify({ pack: packId, ...point }, null, 2)}\n`, "utf8");
  }
  console.log(`\n草稿目录：${outDir}（${accepted.length} 份，${LLM_REVIEW_MARK}）`);
  if (accepted.length > 0) console.log(`下一步：npm run content:batch -- --dir ${outArg} --write（确认后才落盘）`);
}

const exchangeArg = args.get("exchange");
if (typeof exchangeArg === "string") {
  if (accepted.length === 0) {
    console.error("✗ 没有体检放行的点，不写空的交换文件");
    process.exit(1);
  }
  const exchange: { format: string; version: number; exportedAt: string; source: Record<string, string | undefined>; points: PackPoint[] } = {
    format: POINTS_FORMAT,
    version: POINTS_VERSION,
    exportedAt: new Date().toISOString(),
    source: {
      packId,
      packTitle: target.title,
      course: target.course,
      textbook: target.textbook,
    },
    points: accepted,
  };
  const exchangePath = resolve(exchangeArg);
  mkdirSync(dirname(exchangePath), { recursive: true });
  writeFileSync(exchangePath, `${JSON.stringify(exchange, null, 2)}\n`, "utf8");
  console.log(`交换文件：${exchangePath}（${accepted.length} 个点，${POINTS_FORMAT}，${LLM_REVIEW_MARK}）`);
  console.log("下一步：把这份 JSON 拖进首页「导入」，或 npm run content:import -- <文件> --write");
}

if (typeof outArg !== "string" && typeof exchangeArg !== "string" && accepted.length > 0) {
  console.log("\n（演练：没给 --out / --exchange，只报告不写盘）");
}

/**
 * 全自动内容生成的模型层：把「教材正文 → commlab-points」这一段交给模型。
 *
 * 照 `src/answer/provider.ts` 的范式，但只管请求体构造与回复解析，端点解析留给调用方：
 * CLI（content:llm）从 --endpoint / 环境变量读，浏览器（R730）复用 answer 的 resolveEndpoint。
 * 这样本模块是纯的、可注入的，测试用 fake transport 不联网。
 *
 * 三条诚实边界：
 * 1. 没配端点就返回 offline，绝不拿内置答案冒充模型作答；
 * 2. 抠不出 JSON 就报错，不做「猜一个」的兜底；
 * 3. 模型回复里的公式是否正确，本模块不判定——那是五项体检与人工复核的事。
 */
import { extractJson } from "../answer/provider.ts";
import { EXPR_IDENTIFIERS } from "./expr.ts";

/** 与 answer/provider.ts 同一档：等模型超过这个时间就明说没答上来。 */
export const LLM_TIMEOUT_MS = 30_000;
export const LLM_DEFAULT_MODEL = "deepseek-flash";

/** 端点/key 都从环境或参数来，仓库里绝不出现。CLI 侧用这一组。 */
export const LLM_ENDPOINT_ENV = "COMMLAB_LLM_ENDPOINT";
export const LLM_KEY_ENV = "COMMLAB_LLM_KEY";
export const LLM_MODEL_ENV = "COMMLAB_LLM_MODEL";

export type LlmErrorKind = "offline" | "timeout" | "http" | "parse" | "network";

export interface LlmMeta {
  model?: string;
  /** 从发请求到拿到结果，毫秒。 */
  ms?: number;
  promptTokens?: number;
  completionTokens?: number;
}

export type LlmReply =
  | { status: "ok"; payload: unknown; meta: LlmMeta }
  | { status: "offline" }
  | { status: "error"; kind: LlmErrorKind; message: string };

/** 一次请求要带的包上下文：模型据此避让已有 id / no，并把 origin 写回教材。 */
export interface LlmPackContext {
  packId: string;
  packTitle: string;
  course?: string;
  textbook?: string;
  /** 全站已有的点 id，模型不许再用。 */
  existingIds: string[];
  /** 目标包里已用的 no，模型不许再撞。 */
  existingNos: number[];
  /** 建议的起始编号。 */
  startNo: number;
}

export interface LlmRequest {
  context: LlmPackContext;
  text: string;
  model?: string;
  /** 这一批最多生成几个点；不传就按系统提示的 30 个上限。 */
  maxPoints?: number;
}

/** 只回一个 commlab-points JSON；逐字段把 validatePack 与五项体检的口径讲清。 */
export const LLM_SYSTEM_PROMPT = [
  "你是教材内容包编辑。用户给你一段教材正文和一个目标内容包，你要把正文里的公式与关系做成可交互的知识点。",
  "只输出一个 JSON 对象，是 commlab-points 交换文件；不要 Markdown 代码块，不要解释性前后缀。",
  "顶层字段：",
  '  format: 固定 "commlab-points"；',
  "  version: 固定 1；",
  "  exportedAt: ISO 时间字符串；",
  "  source: { packId: 目标包 id, packTitle?: 包标题, course?: 课程名, textbook?: 教材名 }；",
  "  points: 知识点数组（非空，一次不超过 30 个）。",
  "每个 point 的必填字段：",
  "  id: 小写字母/数字/中划线，形如 <包id>-<短名>；不许与 existingIds 里任何一个重复；",
  "  no: 数字题目编号，从 startNo 起，不许与 existingNos 撞；",
  "  title: 一屏的短标题；",
  "  question: 题干，必须以「？」结尾；",
  "  params: 至少一个滑块 { key, label, min, max, step, default }；key 是英文短名，不能是函数名/常量名/x；",
  "    label 里写清单位或含义；default 必须落在 min..max 且是从 min 起每 step 一档的档位；",
  "  figure: { xLabel, yLabel, from, to, count, curves: [{ label, expr }], markerX?, markerLabel? }；",
  "    curves 的 expr 用横轴 x 加参数变量；from/to 也是表达式字符串（写 \"0\"、\"20\" 或带参数，不要写数字）；count 是采样数，必须写 120~600 之间的整数（建议 161；体检只收 8..2001，别写 2、5 这类小采样数）；",
  "    markerX、readouts 的 expr 与 warnWhen、fail 的 when 都必须是字符串表达式，不能写数字或空串；",
  "    曲线的 expr、from/to 与所有读数在默认参数和参数边界下都要算出有限数（ln/log10 的自变量 > 0，开方内不能为负，别除以可能为 0 的式子）。",
  "  readouts: 至少一条 { label, expr, digits, answer?, warnWhen?, hint? }，expr 只用参数变量；",
  "    结论里引用读数写 {{读数标签}}；至少一条读数要在反例下标红（answer: true 或给 warnWhen）；",
  "  每个参数至少要出现在一条曲线或 markerX 里，保证把它拨到 min/max 时画布会变；",
  "  fail.when 为真时用来标红的读数：给相关的读数写与 when 同向的 warnWhen（如 when 为 x < 2 就写 warnWhen: x < 2，该 warnWhen 在默认参数下必须是 0），或把关键读数标 answer: true；",
  "  conclusion: 一句话结论，拖对了应该看到什么；",
  "  fail: { params, when, note }；params 的键必须是这一屏的滑块、值必须是该滑块从 min 起、每 step 的合法档位；",
  "    when 是判据表达式：只引用 fail.params 里的键，必须写成比较/逻辑式（如 m > 16、fs < 2*fm、eb/n0 < 2），默认参数下算得 0（不红）、把 fail.params 代进去必须非 0（红）；",
  "    别把 when 写成 fs - 2*fm 这种算术差：默认参数下也会非零，体检会按「默认就红」拒掉。note 说人话：为什么坏了、坏在哪。",
  "    默认参数必须让 when 算 0：别把反例那一组档位当默认值（例：when 是 pval && !qval 且 pval 默认 1 时，qval 默认要设 1，不能设 0）。",
  "可选字段：origin: { book, chapter, section?, page? }（写回教材与章名）、handsOn（≤4 条）、",
  "  tradeoffs（≤3 条）、theory: { definition, formula?, magnitude? }、hardware: { constraint, figures? }。",
  "表达式语法（求值器绝不 eval，只认这些）：",
  `  四则、乘方 ^、比较 < <= > >= == !=、逻辑 && || !；常量 pi e；白名单函数：${[...EXPR_IDENTIFIERS].filter((name) => name !== "pi" && name !== "e").join("、")}。`,
  "  其余函数、字符串、数组、下标、三元式 a ? b : c 一律不要写；变量只能是 params 里的 key（曲线里额外允许 x）。",
  "  一律写 ASCII 运算符：乘 *、除 /、幂 ^、与 &&、或 ||、非 !、蕴涵写 !a || b；不要出现 × ÷ − ≤ ≥ ∧ ∨ ¬ → ↔ π 等符号，",
  "  更不要把 ∀x、∃y 这类量词或谓词公式写进曲线、读数或 from/to（求值器算不了）；要讲这类知识点，改成算得数的量（如成真赋值个数、满足个数）；没有算得数的量就别输出这一点。",
  "五项体检会逐条查（不通过的点会被丢掉）：结构合法、id 全站唯一、默认参数下不标红、",
  "  反例参数下必须标红且至少一条读数标红、每个参数拨到 min/max 时画布签名要变化（别写死滑块）。",
  "输出前逐条自查（全部成立才输出）：1) count 是 120~600 的整数；2) 每个参数都直接出现在某条 curve.expr 或 markerX 里（只在读数里出现不算）；",
  "  3) 默认参数代入 fail.when 得 0，fail.params 代入得非 0；4) 默认参数下没有读数标红，fail.params 下至少一条读数标红；",
  "  5) 所有表达式只用 ASCII 运算符，没有 ?:、量词、谓词、集合符号或箭头；6) 每个表达式在默认与边界档位都算出有限数。",
  "关于滑块与反例（模型最常被拒的两处）：",
  "  滑块「有变化」不是看参数出现在表达式里就行：在默认参数下把某一个参数拨到 min、再拨到 max（其他参数不变），至少一条曲线或 markerX 的数值必须真的改变；",
  "    被别的参数屏蔽也算没变（例：!p || q 在 p 默认 0 时 q 怎么拨都不变，可把 p 默认改成 1，或换表达式/问题）。",
  "  fail.params 必须是一组会让这张屏「确实坏掉」的档位（结论不成立、读数越界或公式失效）；不能拿另一组同样正常的合法值凑反例。",
  "    若这个知识点在滑块范围内没有真正的坏档（比如恒真式本身没有错例），就改画带明确失效条件的数值题（阈值、越界、近似的反例），或者不输出这一点；别把正常值人为标红。",
  "教材正文里没有的公式不要编；拿不准的量纲、阈值与失效条件，在 theory.definition 或 fail.note 里明写「待人工确认」。",
  "单位与量纲保留在 label 里，别把数写死在结论里。",
].join("\n");

/** 请求体单独成纯函数，测试直接断言（不碰网络）。 */
export function buildLlmBody(request: LlmRequest): Record<string, unknown> {
  const { context } = request;
  const instruction = [
    "请按系统提示要求，把下面这段教材正文做成 commlab-points JSON，只输出 JSON。",
    `目标包：${context.packId}（${context.packTitle}）`,
    context.course ? `课程：${context.course}` : "",
    context.textbook ? `教材：${context.textbook}` : `教材：以正文标题为准，写进 origin.book`,
    `已有 id（不许重复）：${context.existingIds.join("、") || "（无）"}`,
    `已用 no（不许撞）：${context.existingNos.join("、") || "（无）"}；建议从 ${context.startNo} 起编号`,
    ...(request.maxPoints === undefined ? [] : [`本批最多生成 ${request.maxPoints} 个点。`]),
    "",
    "教材正文：",
    request.text,
  ]
    .filter((line) => line !== " " && line !== undefined && line !== "")
    .join("\n");
  return {
    model: request.model ?? LLM_DEFAULT_MODEL,
    temperature: 0.2,
    response_format: { type: "json_object" },
    thinking: { type: "disabled" },
    messages: [
      { role: "system", content: LLM_SYSTEM_PROMPT },
      { role: "user", content: instruction },
    ],
  };
}

export type LlmTransportReply =
  | {
      status: "ok";
      /** chat/completions 里 message.content 的文本。 */
      content: string;
      model?: string;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    }
  | { status: "offline" }
  | { status: "error"; kind: LlmErrorKind; message: string };

/** 一次模型调用。CLI 与浏览器各给自己的 transport，本函数不关心端点从哪来。 */
export type LlmTransport = (body: Record<string, unknown>) => Promise<LlmTransportReply>;

/** 构造请求 → 调模型 → 抠 JSON。任何一步失败都如实返回，不伪造内容。 */
export async function askLlm(transport: LlmTransport, request: LlmRequest): Promise<LlmReply> {
  const started = Date.now();
  const body = buildLlmBody(request);
  let reply = await transport(body);
  if (reply.status === "error" && /thinking/i.test(reply.message)) {
    const rest = { ...body };
    delete rest.thinking;
    reply = await transport(rest);
  }
  if (reply.status === "offline") return { status: "offline" };
  if (reply.status === "error") return reply;
  const payload = extractJson(reply.content);
  if (payload === null) {
    return { status: "error", kind: "parse", message: "模型回复里没有可解析的 JSON" };
  }
  return {
    status: "ok",
    payload,
    meta: {
      model: reply.model ?? request.model,
      ms: Date.now() - started,
      promptTokens: reply.usage?.prompt_tokens,
      completionTokens: reply.usage?.completion_tokens,
    },
  };
}

/** transport 的端点选项：由调用方（CLI 读环境变量、浏览器读配置）给，模块本身不碰 process。 */
export interface LlmEndpointOptions {
  endpoint?: string;
  key?: string;
  timeoutMs?: number;
}

/** 内容块可能是字符串，也可能是 [{ type: 'text', text }]，统一取文本。 */
export function contentText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object") {
          const text = (part as Record<string, unknown>).text;
          return typeof text === "string" ? text : "";
        }
        return "";
      })
      .join("");
  }
  return "";
}

/** 没配端点就每次返回 offline：调用方据此降级到半自动，不要拿内置内容冒充。 */
export function defaultLlmTransport(options: LlmEndpointOptions = {}): LlmTransport {
  const endpoint = (options.endpoint ?? "").trim();
  const key = (options.key ?? "").trim();
  const timeout = options.timeoutMs ?? LLM_TIMEOUT_MS;
  if (!endpoint) return async () => ({ status: "offline" });
  return async (body) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (key) headers.Authorization = `Bearer ${key}`;
      const response = await fetch(endpoint, {
        signal: controller.signal,
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const excerpt = (await response.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 120);
        return { status: "error", kind: "http", message: `模型端点返回 ${response.status}${excerpt ? `：${excerpt}` : ""}` };
      }
      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: unknown } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
        model?: string;
      };
      return {
        status: "ok",
        content: contentText(data.choices?.[0]?.message?.content),
        model: data.model,
        usage: data.usage,
      };
    } catch (error) {
      const aborted = controller.signal.aborted || (error as Error)?.name === "AbortError";
      return {
        status: "error",
        kind: aborted ? "timeout" : "network",
        message: aborted ? `模型超过 ${timeout} ms 没答上来` : `请求模型失败：${(error as Error).message}`,
      };
    } finally {
      clearTimeout(timer);
    }
  };
}

/** 演练/测试用：把一段假模型回复注入流水线。明确标注不是真模型输出。 */
export function fakeLlmTransport(content: string, model = "fake-model"): LlmTransport {
  return async () => ({ status: "ok", content, model });
}

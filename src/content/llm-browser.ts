/**
 * 玩家侧一键：文字稿 / 课本正文 → 模型 → 五项体检 → 本机内容包（R730，课本正文 R732）。
 *
 * 整条链由 App 在用户勾选后动态 import，不进主包：没配模型端点时项目仍是纯前端、离线可用。
 * 端点复用 `answer/provider.ts` 的 `resolveEndpoint()`（public/answer-config.json 或 VITE_ANSWER_ENDPOINT），
 * key 在同源转发层里，仓库与请求体都不出现。
 *
 * 诚实边界：勾选即意味着把这份正文发到你配置的端点；生成的每屏都带「模型生成，待人工复核」，
 * 五项体检只判形式、判不了物理正确性；生成物只进本机内容包，不碰仓库 8 个真包。
 */
import { MODEL_TIMEOUT_MS, resolveEndpoint } from "../answer/provider.ts";
import { LLM_REVIEW_MARK, filterLlmPoints, parseLlmBundle } from "./llm-derive.ts";
import { askLlm, contentText, type LlmRequest, type LlmTransport } from "./llm-provider.ts";
import { loadManifest, loadPack } from "./packs.ts";
import { saveLocalPack } from "./localPacks.ts";
import { validatePack, type CoursePack, type PackPoint } from "./schema.ts";

/** 本机包 id：小写字母开头，与 schema / 交换格式同一口径。 */
export function localPackIdOf(bookId: string): string {
  const slug = bookId
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return `llm-${slug || "book"}`;
}

/** 体检要一个「目标包」才能查结构；本机包此时还是空的，给它一个空壳。 */
export function emptyPackFor(packId: string, bookTitle: string): CoursePack {
  return {
    schema: 1,
    id: packId,
    major: "导入教材",
    course: bookTitle,
    textbook: bookTitle,
    title: `${bookTitle} · 模型生成的可交互草稿`,
    subtitle: `${LLM_REVIEW_MARK}`,
    source: `由「${bookTitle}」的正文经模型生成，公式与量纲待人工确认`,
    points: [],
  };
}

export interface BrowserRequestArgs {
  text: string;
  packId: string;
  bookTitle: string;
  existingIds: string[];
  chapters: string[];
  model?: string;
}

/** 纯函数：把文字稿与本机包上下文拼成一次模型请求，测试直接断言。 */
export function buildBrowserRequest(args: BrowserRequestArgs): LlmRequest {
  const chapters = args.chapters.length > 0 ? `；已认出的章：${args.chapters.join("、")}` : "";
  return {
    context: {
      packId: args.packId,
      packTitle: `${args.bookTitle} · 模型生成的可交互草稿`,
      course: args.bookTitle,
      textbook: args.bookTitle,
      existingIds: args.existingIds,
      existingNos: [],
      startNo: 1,
    },
    text: `${args.text}${chapters}`,
    model: args.model,
  };
}

/** 浏览器侧 transport：POST 到配置的端点，超时/403/http 分门别类，绝不冒充离线样题。 */
export function browserLlmTransport(endpoint: string, timeoutMs = MODEL_TIMEOUT_MS): LlmTransport {
  return async (body) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(endpoint, {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const excerpt = (await response.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 120);
        if (response.status === 403 && excerpt.includes("不允许的来源")) {
          return {
            status: "error",
            kind: "http",
            message: "模型接口不认这个页面地址（403 不允许的来源）：换回 4173 端口，或把地址加进转发层白名单",
          };
        }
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
        message: aborted ? `模型超过 ${timeoutMs} ms 没答上来` : `请求模型失败：${(error as Error).message}`,
      };
    } finally {
      clearTimeout(timer);
    }
  };
}

/** 放行的点组成本机课包：标题、来源与待复核标注都写清。 */
export function packOfAccepted(empty: CoursePack, points: PackPoint[]): CoursePack {
  return {
    ...empty,
    subtitle: `${points.length} 屏可拖，${LLM_REVIEW_MARK}`,
    points,
  };
}

export interface LlmBrowserArgs {
  text: string;
  bookId: string;
  bookTitle: string;
  chapters: string[];
}

export interface LlmBrowserResult {
  status: "ok" | "offline" | "error" | "empty";
  message: string;
  packId?: string;
  points?: number;
  model?: string;
  ms?: number;
}

/**
 * 编排：查端点 → 读全站包（体检要查 id 全站唯一）→ 问模型 → 外壳校验 → 五项体检 → 存本机包。
 * 任何一步失败都给一句人话，不拿内置内容冒充模型作答，也不静默降级。
 */
export async function generateFromText(args: LlmBrowserArgs): Promise<LlmBrowserResult> {
  const resolved = await resolveEndpoint();
  if (!resolved) {
    return { status: "offline", message: "这台机器没配模型端点（public/answer-config.json），正文没送模型、先照原样入库；要一键生成请先配端点" };
  }
  const packId = localPackIdOf(args.bookId);
  try {
    const entries = await loadManifest();
    const packs = await Promise.all(entries.map((entry) => loadPack(entry)));
    const empty = emptyPackFor(packId, args.bookTitle);
    const request = buildBrowserRequest({
      text: args.text,
      packId,
      bookTitle: args.bookTitle,
      chapters: args.chapters,
      existingIds: packs.flatMap((pack) => pack.points.map((point) => point.id)),
      model: resolved.model,
    });
    const reply = await askLlm(browserLlmTransport(resolved.endpoint), request);
    if (reply.status === "offline") return { status: "offline", message: "模型端点没接上，正文没送模型、先照原样入库" };
    if (reply.status === "error") return { status: "error", message: `模型调用失败（${reply.kind}）：${reply.message}` };

    const bundle = parseLlmBundle(reply.payload, packId);
    const { accepted, problems } = filterLlmPoints(bundle, packId, [...packs, empty]);
    if (accepted.length === 0) {
      return {
        status: "empty",
        message: `模型给的 ${bundle.points.length} 个点都没过五项体检（${problems[0] ?? "结构不合法"}），没有生成任何屏`,
        model: reply.meta.model,
        ms: reply.meta.ms,
      };
    }
    const pack = packOfAccepted(empty, accepted);
    const packProblems = validatePack(pack);
    if (packProblems.length > 0) {
      return { status: "error", message: `生成的课包没过校验：${packProblems[0]}` };
    }
    const saved = await saveLocalPack(pack);
    if (!saved) {
      return { status: "error", message: "这台机器的浏览器没让存生成的课包（可能是隐私模式）" };
    }
    const skipped = problems.length > 0 ? `，另有 ${problems.length} 个没过体检` : "";
    return {
      status: "ok",
      message: `模型生成了 ${accepted.length} 屏可拖内容（换一门课里叫「${pack.title}」），${LLM_REVIEW_MARK}${skipped}`,
      packId,
      points: accepted.length,
      model: reply.meta.model,
      ms: reply.meta.ms,
    };
  } catch (error) {
    return { status: "error", message: error instanceof Error ? error.message : String(error) };
  }
}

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
import { checkPassed } from "./checkpoint.ts";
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

/** R733：一批最多送多少字。实测 4,400 字 + 6 点，关掉思考约 12 秒；端点空闲 30 秒就 504，分批留余量。 */
export const LLM_BATCH_CHARS = 3_600
/** R733：一批最多要几个点，少要一点，输出短，单批才稳。 */
export const LLM_BATCH_POINTS = 4

export interface LlmSection {
  title: string
  text: string
}

export interface LlmBatch {
  text: string
  titles: string[]
}

/** R733：长章按字切成带【章标题】的块（尽量切在换行），短章拼到同一批，每批不超过 limit 字。 */
export function buildLlmBatches(sections: LlmSection[], limit: number = LLM_BATCH_CHARS): LlmBatch[] {
  const batches: LlmBatch[] = []
  for (const section of sections) {
    const title = section.title.trim()
    const body = section.text.trim()
    if (!body) continue
    const head = title ? `【${title}】\n` : ''
    const room = Math.max(1, limit - head.length)
    for (let offset = 0; offset < body.length; ) {
      let end = Math.min(offset + room, body.length)
      if (end < body.length) {
        const nl = body.lastIndexOf('\n', end - 1)
        if (nl > offset + Math.floor(room * 0.6)) end = nl + 1
      }
      const piece = `${head}${body.slice(offset, end)}`
      const last = batches[batches.length - 1]
      if (last && last.text.length + 2 + piece.length <= limit) {
        last.text = `${last.text}\n\n${piece}`
        if (title && !last.titles.includes(title)) last.titles.push(title)
      } else {
        batches.push({ text: piece, titles: title ? [title] : [] })
      }
      offset = end
    }
  }
  return batches
}

export interface BrowserRequestArgs {
  text: string
  packId: string
  bookTitle: string
  existingIds: string[]
  existingNos?: number[]
  startNo?: number
  chapters: string[]
  model?: string
  maxPoints?: number
}

export function buildBrowserRequest(args: BrowserRequestArgs): LlmRequest {
  return {
    context: {
      packId: args.packId,
      packTitle: `${args.bookTitle} · 模型生成的可交互草稿`,
      course: '通信原理',
      textbook: args.bookTitle,
      existingIds: args.existingIds,
      existingNos: args.existingNos ?? [],
      startNo: args.startNo ?? 1,
    },
    text: `${args.text}${args.chapters.length > 0 ? `；已认出的章：${args.chapters.join('、')}` : ''}`,
    model: args.model,
    maxPoints: args.maxPoints,
  }
}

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
  text: string
  /** R733：有课本小节时按小节分批；没有就按 text 直接切批（文字稿）。 */
  sections?: LlmSection[]
  bookId: string
  bookTitle: string
  chapters: string[]
  /** R733：每批开跑前回报一句进度，App 用它更新面板上的提示。 */
  onProgress?: (note: string) => void
}

export interface LlmBrowserResult {
  status: 'ok' | 'offline' | 'error' | 'empty'
  message: string
  packId?: string
  points?: number
  model?: string
  ms?: number
}

/** R733：一键生成的入口：按批问模型、逐批过五项体检，攒够再一次存进本机内容包。 */
export async function generateFromText(args: LlmBrowserArgs): Promise<LlmBrowserResult> {
  const started = Date.now()
  const resolved = await resolveEndpoint()
  if (!resolved) {
    return {
      status: 'offline',
      message: '这台机器没配模型端点（public/answer-config.json），正文没送模型、先照原样入库；要一键生成请先配端点',
    }
  }
  const sections: LlmSection[] = args.sections?.length ? args.sections : [{ title: '', text: args.text }]
  const batches = buildLlmBatches(sections)
  if (batches.length === 0) {
    return { status: 'empty', message: '这份稿子没抽出可送给模型的正文，没有生成任何屏' }
  }
  const packId = localPackIdOf(args.bookId)
  let model: string | undefined = resolved.model
  try {
    const manifest = await loadManifest()
    const packs: CoursePack[] = []
    for (const ref of manifest) packs.push(await loadPack(ref))
    const empty = emptyPackFor(packId, args.bookTitle)
    const baseIds = packs.flatMap((pack) => pack.points.map((point) => point.id))
    const accepted: PackPoint[] = []
    const problems: string[] = []
    const failed: string[] = []
    let offered = 0
    for (let i = 0; i < batches.length; i += 1) {
      const batch = batches[i]
      args.onProgress?.(
        `正在让模型读第 ${i + 1}/${batches.length} 批正文…（已有 ${accepted.length} 屏过了体检）`,
      )
      const existingNos = accepted.map((point) => point.no)
      const request = buildBrowserRequest({
        text: batch.text,
        packId,
        bookTitle: args.bookTitle,
        existingIds: [...baseIds, ...accepted.map((point) => point.id)],
        existingNos,
        startNo: existingNos.length > 0 ? Math.max(...existingNos) + 1 : 1,
        chapters: batch.titles.length > 0 ? batch.titles : args.chapters,
        model: resolved.model,
        maxPoints: LLM_BATCH_POINTS,
      })
      const reply = await askLlm(browserLlmTransport(resolved.endpoint), request)
      if (reply.status === 'offline') {
        return { status: 'offline', message: '模型端点没接上，正文没送模型、先照原样入库' }
      }
      if (reply.status === 'error') {
        failed.push(`第 ${i + 1}/${batches.length} 批：${reply.message}`)
        continue
      }
      if (reply.meta.model) model = reply.meta.model
      let bundle
      try {
        bundle = parseLlmBundle(reply.payload, packId)
      } catch (error) {
        failed.push(`第 ${i + 1}/${batches.length} 批：${error instanceof Error ? error.message : String(error)}`)
        continue
      }
      offered += bundle.points.length
      const current = { ...empty, points: accepted }
      let filtered = filterLlmPoints(bundle, packId, [...packs, current])
      accepted.push(...filtered.accepted)
      let batchProblems = filtered.problems

      // 没过体检的点带着具体原因补考一次；仍不过就丢掉，已过的点和其它批不受影响。
      const rejected = bundle.points.filter((_, index) => {
        const check = filtered.checks[index]
        return check ? !checkPassed(check) : false
      })
      if (rejected.length > 0) {
        args.onProgress?.(
          `第 ${i + 1}/${batches.length} 批有 ${rejected.length} 个点没过体检，让模型照着原因改一次…（已有 ${accepted.length} 屏）`,
        )
        const reasons = rejected.map((point) => {
          const index = bundle.points.indexOf(point)
          const why = filtered.checks[index].issues
            .filter((issue) => issue.kind === 'error')
            .map((issue) => issue.text)
          return `- ${point.id}：${why.join('；')}`
        })
        const repairText = [
          `【修错单】下面 ${rejected.length} 个点没过五项体检，请只重写这些点，保留每个点的 id 与 no，不要重复已通过的点。`,
          '若某个知识点在滑块范围内没有真正的坏档，就换成同章里带明确阈值/越界条件的数值题；仍做不到就少输出。',
          `没过体检的原因：${reasons.join('\n')}`,
          `原稿：${JSON.stringify(rejected)}`,
        ].join('\n')
        const retry = await askLlm(
          browserLlmTransport(resolved.endpoint),
          buildBrowserRequest({
            text: repairText,
            packId,
            bookTitle: args.bookTitle,
            existingIds: [...baseIds, ...accepted.map((point) => point.id)],
            existingNos: accepted.map((point) => point.no),
            startNo: Math.min(...rejected.map((point) => point.no)),
            chapters: batch.titles.length > 0 ? batch.titles : args.chapters,
            model: resolved.model,
            maxPoints: rejected.length,
          }),
        )
        if (retry.status === 'ok') {
          if (retry.meta.model) model = retry.meta.model
          try {
            const repaired = parseLlmBundle(retry.payload, packId)
            offered += repaired.points.length
            filtered = filterLlmPoints(repaired, packId, [...packs, { ...empty, points: accepted }])
            accepted.push(...filtered.accepted)
            batchProblems = filtered.problems
          } catch {
            // 补考回复解析失败：保留首轮结果，不算整批失败
          }
        }
      }
      for (const problem of batchProblems) problems.push(`第 ${i + 1} 批：${problem}`)
    }
    const ms = Date.now() - started
    if (accepted.length === 0) {
      if (offered === 0 && failed.length > 0) {
        return { status: 'error', message: `模型调用失败（${failed[0]}）`, model, ms }
      }
      return {
        status: 'empty',
        message: `模型给了 ${offered} 个点，但都没过五项体检（${problems[0] ?? failed[0] ?? '结构不合法'}），没有生成任何屏`,
        model,
        ms,
      }
    }
    const pack = packOfAccepted(empty, accepted)
    const packProblems = validatePack(pack)
    if (packProblems.length > 0) {
      return { status: 'error', message: `生成的课包没过校验：${packProblems[0]}`, model, ms }
    }
    const saved = await saveLocalPack(pack)
    if (!saved) {
      return { status: 'error', message: '这台机器的浏览器没让存生成的课包（可能是隐私模式）', model, ms }
    }
    const notes: string[] = []
    if (problems.length > 0) notes.push(`另有 ${problems.length} 个点没过体检`)
    if (failed.length > 0) notes.push(`${failed.length} 批没答成`)
    return {
      status: 'ok',
      message: `模型生成了 ${accepted.length} 屏可拖内容（分 ${batches.length} 批读完，换一门课里叫「${pack.title}」），${LLM_REVIEW_MARK}${notes.length > 0 ? `，${notes.join('，')}` : ''}`,
      packId,
      points: accepted.length,
      model,
      ms,
    }
  } catch (error) {
    return { status: 'error', message: `一键生成没成：${error instanceof Error ? error.message : String(error)}` }
  }
}

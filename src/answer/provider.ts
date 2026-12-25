/**
 * 答题模式的模型层。
 *
 * 这一版把「题目截图」直接发给模型：OpenAI 兼容的多模态消息，
 * user 里是 image_url（data:image/png;base64,...）+ 一句文字指令，
 * 系统提示要求模型只回 JSON。模型自己看图、自己读题、自己给答案，
 * 不再依赖 tesseract 的识别结果（OCR 只留给没有端点时的离线模式）。
 *
 * 端点地址不写死在代码里：运行时读 `public/answer-config.json`，
 * 里面只有 `{ "endpoint": "...", "model": "..." }` 这类不含密钥的配置；
 * key 放在同源的转发层（或本机代理）里，仓库里绝不能出现。
 * 没有配置端点时返回 `{ status: 'offline' }`，界面走离线样题。
 */

import { parseDiagram, type DiagramSpec } from './diagram.ts'

/** 等模型的上限：超过这个时间就明说「这次没答上来」，不让人对着转圈猜。 */
export const MODEL_TIMEOUT_MS = 30_000

/** 答案里可被滑块复用的参数，值一定是数字，单位/含义放在 label 里。 */
export type AnswerParam = { key: string; label: string; value: number }

/** 右栏该用哪组参数：`no` 是章节号，`values` 直接盖到该章 defaults 上。 */
export type AnswerPreset = { no: number; values: Record<string, number> }

/** 一次回答的结构：先给结论，再给关键步骤，最后是可选提醒。 */
export type AnswerResult = {
  headline: string
  steps: string[]
  params: AnswerParam[]
  caveat?: string
  /** 可选的「本屏参数」：有它就让右栏与左栏用同一组数 */
  preset?: AnswerPreset
}

/** 模型作答时附带的元信息，界面上标出来，避免看起来像本地算的。 */
export type AnswerMeta = {
  model?: string
  /** 从发请求到拿到结果，毫秒 */
  ms?: number
  promptTokens?: number
  completionTokens?: number
  /** 模型自报的置信度 0–1 */
  confidence?: number
  /** 模型判断的章节号 */
  chapter?: number
  /** 模型直接读图得到的题面 */
  transcript?: string
  /**
   * 模型给的课本图规格。只认 `diagram.ts` 白名单里那几种（波形 / 星座图）；
   * 模型没给或给的字段不合规都是 `undefined`，界面据此写「没有配图」。
   */
  diagram?: DiagramSpec
}

export type AnswerOk = AnswerResult & { status: 'ok'; meta: AnswerMeta }
/** 没接模型时的返回：调用方据此切到内置题库，并且必须显示「演示模式」。 */
export type AnswerOffline = { status: 'offline' }
/** 接了模型但这次失败：调用方必须报错，不许拿内置答案冒充。 */
/** 失败分三类：超时 / 端点返回了非 2xx / 回复里没有可解析的 JSON。 */
export type AnswerErrorKind = 'timeout' | 'http' | 'parse' | 'origin' | 'network'
export type AnswerError = { status: 'error'; message: string; errorKind?: AnswerErrorKind }
export type AnswerReply = AnswerOk | AnswerOffline | AnswerError

export type AnswerRequest = {
  /** 原图，直接发给多模态模型 */
  image: Blob
  /** 本机识别的题面（离线模式用；在线时只作为提示的补充） */
  text: string
  /** 定位到的章节号，0 表示没定位到 */
  topicId: number
  /** 本站检索到的知识点资料（rag.ts 生成）；没有命中就是空串 */
  knowledge?: string
}

export type AnswerProvider = (request: AnswerRequest) => Promise<AnswerReply>

/** 配置文件放在 public/ 下，构建后与原页面同源。 */
export const ANSWER_CONFIG_FILE = 'answer-config.json'

type AnswerConfig = { endpoint?: string; model?: string }

let configPromise: Promise<AnswerConfig | null> | null = null

/** 读一次配置就记住；读不到（404、JSON 坏了、没网络）就当没配。 */
function loadConfig(): Promise<AnswerConfig | null> {
  if (configPromise) return configPromise
  configPromise = (async () => {
    if (typeof document === 'undefined') return null
    try {
      const url = new URL(ANSWER_CONFIG_FILE, document.baseURI).href
      const response = await fetch(url, { cache: 'no-store' })
      if (!response.ok) return null
      const raw = (await response.json()) as AnswerConfig
      return raw && typeof raw === 'object' ? raw : null
    } catch {
      return null
    }
  })()
  return configPromise
}

/** 环境变量兜底：本地调试时可以用 .env.local 里的 VITE_ANSWER_ENDPOINT。 */
function envEndpoint(): string {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
  return (env?.VITE_ANSWER_ENDPOINT ?? '').trim()
}

/** 当前是否有可用的模型端点（配置文件或环境变量任一）。 */
export async function resolveEndpoint(): Promise<{ endpoint: string; model?: string } | null> {
  const config = await loadConfig()
  const endpoint = (config?.endpoint ?? '').trim() || envEndpoint()
  if (!endpoint) return null
  return { endpoint, model: config?.model }
}

export function hasModelEndpoint(): Promise<boolean> {
  return resolveEndpoint().then((found) => found !== null)
}

const SYSTEM_PROMPT = [
  '你是通信原理课程的助教。用户给你一张题目截图，你要看图做题。',
  '只输出一个 JSON 对象，不要输出 Markdown 代码块、不要输出解释性的前后缀文字。',
  'JSON 字段：',
  '  transcript: 你从图里读到的题面原文（字符串）；',
  '  headline: 一句话结论，形如「信道容量 C ≈ 29.9 kbit/s」（字符串）；',
  '  answer: 最终答案的简要写法（字符串，与 headline 一致即可）；',
  '  steps: 推导步骤数组（字符串数组，3–6 条，每条一句）；',
  '  params: 数值参数数组，元素为 { "key": "英文短名", "label": "中文名（单位）", "value": 数字 }；',
  '  chapter: 这道题对应的《通信原理》章节号（整数 1–13）；',
  '  confidence: 你对答案的置信度（0 到 1 的小数）；',
  '  caveat: 可选，口径说明或容易踩的坑（字符串，没有就省略）；',
  '  diagram: 可选，只有题目让你画波形/原理图/星座图/眼图/频谱图/框图时才给，否则省略。六种形状，只能六选一：',
  '    A. 2ASK / 2PSK / 2DPSK 的时间波形：',
  '    { "kind": "psk-time", "bits": "010110", "bitRate": 1200, "carrierHz": 2400, "showBlock": true }；',
  '       bits 只写 0 和 1、长度 4–16；bitRate 100–10000 的波特率；carrierHz 100–20000 的载波频率；',
  '       showBlock 表示要不要画「数字信息→极性变换→乘法器→带通滤波器」的原理框图；',
  '    B. 2FSK 的时间波形（两个独立振荡器切换，码元边界相位跳变）：',
  '    { "kind": "fsk-time", "bits": "010110", "bitRate": 1000, "carrierHzLow": 1000, "carrierHzHigh": 2000 }；',
  '       carrierHzLow / carrierHzHigh 分别对应比特 0 与比特 1 的频率，100–20000，且 high 必须大于 low；',
  '    C. 星座图（只画理想格点，不叠噪声）：',
  '    { "kind": "constellation", "order": 16 }；',
  '       order 只能是 2（BPSK）/ 4（QPSK）/ 16（16QAM）/ 64（64QAM）；',
  '    D. 眼图（升余弦成形，理想无噪声）：',
  '    { "kind": "eye", "alpha": 0.35 }；',
  '       alpha 是滚降系数，0–1 的小数（0 最省带宽但拖尾最长，1 最平滑）；',
  '    E. AM / DSB-SC / SSB 单音频谱图（杆状谱线）：',
  '    { "kind": "spectrum", "modulation": "am", "carrierHz": 1000, "messageHz": 100, "m": 0.6 }；',
  '       modulation 只能是 am / dsb / ssb；carrierHz 100–20000；messageHz 20–5000；m（调幅系数）0.1–1.5；',
  '    F. 数字通信系统 / 数字基带系统的组成框图：',
  '    { "kind": "block", "chain": "digital" }；',
  '       chain 只能是 digital（信源→信源编码→信道编码→调制→信道→解调→信道译码→信源译码→信宿）或 baseband（信源→码型变换→信道→接收滤波→抽样判决→信宿）；',
  '       其他图形（星座轨迹、计算框图等）不要编，直接省略 diagram 字段。',
  '    别自己造别的图形类型，也别把波形写成坐标数组——画图交给前端。',
  '数值必须自己算，写清代入过程；单位与量纲要保留在 label 里。',
  '如果用户消息里附了「本站知识点」，那是本站课程里检索到的条目：与本题相关时优先采用它的定义与失效条件，',
  '并在 steps 里写一句「依据：<知识点标题>」；与本题无关就不要硬套，也不要编造没给的资料。',
].join('\n')

/** 把 Blob 读成 data URL，直接塞进 image_url。 */
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('读图片失败'))
    reader.readAsDataURL(blob)
  })
}

/**
 * 从模型回复里抠出 JSON：裸 JSON、```json 包裹、前后夹着客套话三种都要能取。
 * 抠不出来返回 null，调用方据此报错（绝不回退成演示答案）。
 */
export function extractJson(raw: string): unknown | null {
  const text = raw.trim()
  if (!text) return null
  const candidates: string[] = [text]
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced?.[1]) candidates.push(fenced[1].trim())
  const first = text.indexOf('{')
  const last = text.lastIndexOf('}')
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1))
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate)
    } catch {
      // 试下一种
    }
  }
  return null
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value.replace(/[^\d.eE+-]/g, ''))
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeParams(value: unknown): AnswerParam[] {
  if (!Array.isArray(value)) return []
  const out: AnswerParam[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const numeric = asNumber(row.value)
    if (numeric === undefined) continue
    out.push({
      key: asText(row.key) || `p${out.length + 1}`,
      label: asText(row.label) || asText(row.key) || '数值',
      value: numeric,
    })
  }
  return out
}

/** 把模型返回的 JSON 映射成界面要的形状；缺 headline 或 steps 就判失败。 */
export function parseModelAnswer(payload: unknown, meta: AnswerMeta = {}): AnswerReply {
  if (!payload || typeof payload !== 'object') {
    return { status: 'error', message: '模型返回的不是 JSON 对象' }
  }
  const row = payload as Record<string, unknown>
  const headline = asText(row.headline) || asText(row.answer)
  const steps = Array.isArray(row.steps)
    ? row.steps.map(asText).filter((step) => step.length > 0)
    : []
  if (!headline || steps.length === 0) {
    return { status: 'error', message: '模型返回的 JSON 缺 headline 或 steps' }
  }
  const caveat = asText(row.caveat)
  return {
    status: 'ok',
    headline,
    steps,
    params: normalizeParams(row.params),
    ...(caveat ? { caveat } : {}),
    meta: {
      ...meta,
      confidence: asNumber(row.confidence),
      chapter: asNumber(row.chapter),
      transcript: asText(row.transcript) || undefined,
      diagram: parseDiagram(row.diagram) ?? undefined,
    },
  }
}

/** 内容块可能是字符串，也可能是 [{ type: 'text', text }] 形式，统一取文本。 */
function contentText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part
        if (part && typeof part === 'object') {
          const row = part as Record<string, unknown>
          return asText(row.text)
        }
        return ''
      })
      .join('')
  }
  return ''
}

type ChatReply = {
  choices?: Array<{ message?: { content?: unknown } }>
  usage?: { prompt_tokens?: number; completion_tokens?: number }
  model?: string
}

/** 一次请求的字段：单独成函数，测试直接断言（不碰网络）。 */
export type AnswerBodyOptions = {
  model: string
  instruction: string
  imageUrl: string
  /** 关掉思考链（deepseek 这类端点认这个字段），默认开。 */
  thinking?: boolean
}

export function answerRequestBody(options: AnswerBodyOptions): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: options.model,
    temperature: 0.2,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'user',
        content: [
          { type: 'text', text: options.instruction },
          { type: 'image_url', image_url: { url: options.imageUrl } },
        ],
      },
    ],
  }
  if (options.thinking !== false) body.thinking = { type: 'disabled' }
  return body
}

/** 端点返回非 2xx：带上响应体前 120 字，别只说一个状态码。 */
async function httpFailure(response: Response): Promise<AnswerError> {
  const raw = await response.text().catch(() => '')
  const excerpt = raw.replace(/\s+/g, ' ').trim().slice(0, 120)
  // 转发层的白名单只认几个端口：换端口预览就会全体 403。这一种不是模型坏了，
  // 而是这条路在当前页面地址上根本走不通，单列一个 origin 让界面能降级。
  if (response.status === 403 && raw.includes('不允许的来源')) {
    return {
      status: 'error',
      errorKind: 'origin',
      message:
        '答题接口不认这个页面地址（403 不允许的来源）：本机用 4173 端口打开（npm run preview 的默认端口）；' +
        '换过端口的话，要么换回来，要么把该地址加进 worker/answer-proxy.js 的 ALLOWED_ORIGINS 再部署。',
    }
  }
  return {
    status: 'error',
    errorKind: 'http',
    message: `模型端点返回 ${response.status}${excerpt ? `：${excerpt}` : ''}`,
  }
}

/**
 * 真模型作答：图片直传，OpenAI 兼容的 chat/completions。
 * 任何一步失败都返回 `{ status: 'error' }`，绝不拿内置答案冒充模型作答。
 */
export const defaultProvider: AnswerProvider = async (request) => {
  const resolved = await resolveEndpoint()
  if (!resolved) return { status: 'offline' }

  const started = Date.now()
  try {
    const imageUrl = await blobToDataUrl(request.image)
    const instruction = [
      '请按系统提示要求的 JSON 字段作答，只输出 JSON。',
      request.text ? `本机 OCR 顺手识别到的题面（可能有错，以图为准）：\n${request.text}` : '',
      request.topicId > 0 ? `课程定位参考：第 ${request.topicId} 章。` : '',
      request.knowledge ? request.knowledge : '',
    ]
      .filter(Boolean)
      .join('\n')

    const model = resolved.model ?? 'deepseek-flash'
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), MODEL_TIMEOUT_MS)
    const send = (thinking: boolean) =>
      fetch(resolved.endpoint, {
        signal: controller.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(answerRequestBody({ model, instruction, imageUrl, thinking })),
      })

    let response = await send(true)
    // 有的转发层不认 thinking 字段：400 且报错里提到 thinking，就去掉它重发一次。
    if (response.status === 400) {
      const probe = await response.clone().text().catch(() => '')
      if (/thinking/i.test(probe)) {
        response = await send(false)
      }
    }
    if (!response.ok) return httpFailure(response)
    clearTimeout(timer)
    const body = (await response.json()) as ChatReply
    const content = contentText(body.choices?.[0]?.message?.content)
    const payload = extractJson(content)
    if (!payload) {
      return { status: 'error', errorKind: 'parse', message: '模型回复里没有可解析的 JSON' }
    }
    return parseModelAnswer(payload, {
      model: body.model ?? resolved.model,
      ms: Date.now() - started,
      promptTokens: body.usage?.prompt_tokens,
      completionTokens: body.usage?.completion_tokens,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return {
        status: 'error',
        errorKind: 'timeout',
        message: `等了 ${MODEL_TIMEOUT_MS / 1000} s 还没有回复（端点太慢或网络卡住），这次没答上来`,
      }
    }
    // 浏览器在预检阶段就拦掉跨源请求时，页面拿不到任何状态码，只有一个 TypeError。
    // 这和 403「不允许的来源」是同一件事（地址不被转发层放行），所以归成 network，界面照 origin 降级。
    return {
      status: 'error',
      errorKind: 'network',
      message: `连不上模型端点（${error instanceof Error ? error.message : '调用模型失败'}）：要么这个页面地址不在转发层白名单里（浏览器预检就被拦，页面看不到状态码），要么本机断网。`,
    }
  }
}

/** 纯文字请求的回复：指令面板的「模型规划」与助教的「补讲解」都用它，和答题共用同一个端点与错误语义。 */
export type TextReply =
  | { status: 'ok'; content: string }
  | { status: 'offline' }
  | { status: 'error'; errorKind: AnswerErrorKind; message: string }

/**
 * 纯文字请求的输出格式。
 *
 * `json` 要模型回一个 JSON 对象（`response_format: json_object`），指令面板按字段解析；
 * `text` 什么都不要求，中文原样用（助教讲解）——顺带避开端点的硬要求：
 * 带 json_object 时提示词里必须出现「json」字样，讲解提示词没有，硬按 json 发会被 400 拒绝。
 */
export type TextFormat = 'json' | 'text'

export interface TextRequestBodyArgs {
  model: string
  system: string
  prompt: string
  format?: TextFormat
  thinking?: boolean
}

/** 把一次纯文字请求组装成端点要的 JSON；`text` 模式不带 response_format。 */
export function textRequestBody(args: TextRequestBodyArgs): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: args.model,
    temperature: 0,
    messages: [
      { role: 'system', content: args.system },
      { role: 'user', content: args.prompt },
    ],
  }
  if ((args.format ?? 'json') === 'json') body.response_format = { type: 'json_object' }
  if (args.thinking) body.thinking = { type: 'disabled' }
  return body
}

/**
 * 只发文字、不带图片的一次请求。
 *
 * 存在的理由：指令面板需要在本地规则认不出时问一句「这句话想干什么」，
 * 但答题通道要求 image Blob。这里把端点、超时、错误映射复用一遍；
 * 要 JSON 回执还是中文原话由 `format` 决定，解析与执行由调用方负责。
 */
export async function askText(
  prompt: string,
  system: string,
  options: { format?: TextFormat } = {},
): Promise<TextReply> {
  const resolved = await resolveEndpoint()
  if (!resolved) return { status: 'offline' }

  const model = resolved.model ?? 'deepseek-flash'
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), MODEL_TIMEOUT_MS)
  const send = (thinking: boolean) =>
    fetch(resolved.endpoint, {
      signal: controller.signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        textRequestBody({ model, system, prompt, format: options.format, thinking }),
      ),
    })

  try {
    let response = await send(true)
    if (response.status === 400) {
      const probe = await response.clone().text().catch(() => '')
      if (/thinking/i.test(probe)) response = await send(false)
    }
    if (!response.ok) {
      const failure = await httpFailure(response)
      clearTimeout(timer)
      return {
        status: 'error',
        errorKind: failure.errorKind ?? 'http',
        message: failure.message,
      }
    }
    clearTimeout(timer)
    const body = (await response.json()) as ChatReply
    return { status: 'ok', content: contentText(body.choices?.[0]?.message?.content) }
  } catch (error) {
    clearTimeout(timer)
    if (error instanceof DOMException && error.name === 'AbortError') {
      return {
        status: 'error',
        errorKind: 'timeout',
        message: `等了 ${MODEL_TIMEOUT_MS / 1000} s 还没有回复，这次没规划出来`,
      }
    }
    return {
      status: 'error',
      errorKind: 'network',
      message: `连不上模型端点（${error instanceof Error ? error.message : '调用模型失败'}）`,
    }
  }
}
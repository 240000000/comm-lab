/**
 * 助教说话这一层。
 *
 * 两层嗓子：
 * 1. 云函数 TTS（`public/tts-config.json` 配了 endpoint 才启用）：把文本 POST 过去，
 *    拿回 D2 音色的 mp3，用 <audio> 播；同一句在 Cache Storage 里存一份，第二遍直接放。
 * 2. 浏览器自带的 `speechSynthesis`：没配端点、断网、网关报错时的兜底，离线能用。
 *
 * 两层都没有时，上层退回「只做口型不出声」，界面上会写清楚为什么没声音——
 * 不假装自己在说话。
 */

/** 只用到 lang 与 name 两个字段，测试里直接塞普通对象就行。 */
export type VoiceLike = { lang: string; name: string }

/**
 * 嗓子里越靠前越「年轻」：角色是个学生样的助教，系统默认的女声（慧慧）偏中年，
 * 听感对不上。优先挑偏年轻的嗓子，没有就用系统给的第一个中文嗓。
 */
const YOUNG_VOICES = ['xiaoxiao', 'xiaoyi', 'xiaohan', 'xiaomo', 'xiaobei', 'yaoyao', 'huihui']

/** 挑嗓顺序：年轻一点的简体中文 → 简体中文 → 中文 → 没有。 */
export function pickVoice(voices: readonly VoiceLike[]): VoiceLike | null {
  const normalized = (voice: VoiceLike) => voice.lang?.replace('_', '-').toLowerCase() ?? ''
  const zhCn = voices.filter((voice) => normalized(voice).startsWith('zh-cn'))
  for (const wanted of YOUNG_VOICES) {
    const hit = zhCn.find((voice) => voice.name.toLowerCase().includes(wanted))
    if (hit) return hit
  }
  if (zhCn.length > 0) return zhCn[0]
  const zh = voices.find((voice) => normalized(voice).startsWith('zh'))
  return zh ?? null
}

/** 把系统嗓音名换成好看的中文称呼，界面上用来交代「现在是哪个声音」。 */
export function voiceLabel(voice: VoiceLike | null): string | null {
  if (!voice) return null
  const name = voice.name.toLowerCase()
  const known: ReadonlyArray<[string, string]> = [
    ['xiaoxiao', '晓晓'],
    ['xiaoyi', '晓伊'],
    ['xiaohan', '晓涵'],
    ['xiaomo', '晓墨'],
    ['xiaobei', '晓北'],
    ['yaoyao', '瑶瑶'],
    ['huihui', '慧慧'],
    ['kangkang', '康康'],
    ['yunxi', '云希'],
    ['yunyang', '云扬'],
    ['yunjian', '云健'],
  ]
  for (const [key, label] of known) if (name.includes(key)) return label
  return null
}

/** 浏览器里到底有没有这套接口。 */
export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
}

export type SpeakHandlers = {
  /** 开口的那一刻：口型从这一刻才开始动。 */
  onStart?: () => void
  /** 每念到一个词/字：参数是 0–1 的张嘴幅度，用来驱动口型。 */
  onWord?: (open: number) => void
  /** 念完，或者被取消。 */
  onEnd?: () => void
  /** 引擎迟迟不开口、直接报错：这台设备大概是没装中文嗓，或者被浏览器拦了。 */
  onUnavailable?: () => void
  /** 挑到了哪副嗓子：界面上写「声音：D2 · 书卷气学姐」，用户能判断是不是自己想要的。 */
  onVoice?: (label: string) => void
}

/** 引擎报不出嗓、也不给开口事件时，最多等这么久就交回上层。 */
const WATCHDOG_MS = 2600
/** 首次 `getVoices()` 常是空数组，等 `voiceschanged` 最多等这么久。 */
const VOICES_WAIT_MS = 1200
/** Chrome 在同一拍里 cancel 再 speak 会吞掉新的一句，隔一小段再开口。 */
const RESTART_GAP_MS = 60

/** 云函数 TTS 的配置：端点与界面上的音色名。文件放在 public/ 下，与页面同源。 */
export const TTS_CONFIG_FILE = 'tts-config.json'

type TtsConfig = { endpoint?: string; label?: string }
type TtsEndpoint = { endpoint: string; label: string }

let ttsConfigPromise: Promise<TtsEndpoint | null> | null = null

function envTtsEndpoint(): string {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
  return (env?.VITE_TTS_ENDPOINT ?? '').trim()
}

/** 读一次配置就记住；读不到（404、JSON 坏了、没网络）就当没配，照旧走浏览器嗓子。 */
export function resolveTtsConfig(): Promise<TtsEndpoint | null> {
  if (ttsConfigPromise) return ttsConfigPromise
  ttsConfigPromise = (async () => {
    let config: TtsConfig | null = null
    if (typeof document !== 'undefined') {
      try {
        const url = new URL(TTS_CONFIG_FILE, document.baseURI).href
        const response = await fetch(url, { cache: 'no-store' })
        if (response.ok) {
          const raw = (await response.json()) as TtsConfig
          if (raw && typeof raw === 'object') config = raw
        }
      } catch {
        // 配置文件读不到：只当没配。
      }
    }
    const endpoint = envTtsEndpoint() || (config?.endpoint ?? '').trim()
    if (!endpoint) return null
    const label = (config?.label ?? '').trim() || '助教音色'
    return { endpoint, label }
  })()
  return ttsConfigPromise
}

/** 这台设备现在能不能出声：配了云函数音色，或者有浏览器合成接口。 */
export async function probeSpeechSupport(): Promise<boolean> {
  const config = await resolveTtsConfig()
  return config !== null || speechSupported()
}

/** 云函数一问一答的上限：太长的句子不值得等网络，直接交给浏览器嗓子。 */
const TTS_MAX_CHARS = 500
/** 网关迟迟不回就放弃，别让助教一直「正在想」。中转函数 20 秒超时、上游最多等 15 秒，这里留出传输余量。 */
const TTS_TIMEOUT_MS = 25_000
/** 换了音色就改版本号，旧的缓存整批作废。 */
const TTS_CACHE_NAME = 'comm-lab-tts-v1'

const ttsMemory = new Map<string, Blob>()

function cacheKey(text: string): string {
  return `https://comm-lab-tts.invalid/${TTS_CACHE_NAME}/${encodeURIComponent(text)}`
}

async function readTtsCache(text: string): Promise<Blob | null> {
  const hit = ttsMemory.get(text)
  if (hit) return hit
  if (typeof caches === 'undefined') return null
  try {
    const cache = await caches.open(TTS_CACHE_NAME)
    const response = await cache.match(cacheKey(text))
    if (!response) return null
    const blob = await response.blob()
    ttsMemory.set(text, blob)
    return blob
  } catch {
    return null
  }
}

function writeTtsCache(text: string, blob: Blob): void {
  ttsMemory.set(text, blob)
  if (typeof caches === 'undefined') return
  void caches
    .open(TTS_CACHE_NAME)
    .then((cache) =>
      cache.put(cacheKey(text), new Response(blob, { headers: { 'content-type': blob.type || 'audio/mpeg' } })),
    )
    .catch(() => {
      // 存不进缓存不影响这次播放，下一句再请求一次而已。
    })
}

async function fetchTtsAudio(text: string, config: TtsEndpoint, signal: AbortSignal): Promise<Blob> {
  const response = await fetch(config.endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
    signal,
  })
  if (!response.ok) throw new Error(`tts ${response.status}`)
  const type = response.headers.get('content-type') ?? ''
  if (!type.startsWith('audio/')) throw new Error('tts 回执不是音频')
  const blob = await response.blob()
  if (blob.size === 0) throw new Error('tts 回执是空的')
  writeTtsCache(text, blob)
  return blob
}

/**
 * 播一段已经拿到的音频。
 *
 * 音频没有 `boundary` 事件，口型按字数估一个节拍跟着走；`onFailed` 交给上层切回浏览器嗓子。
 */
function playTtsAudio(
  blob: Blob,
  text: string,
  label: string,
  handlers: SpeakHandlers,
  onFailed: () => void,
): () => void {
  const url = URL.createObjectURL(blob)
  const audio = new Audio(url)
  audio.preload = 'auto'
  let stopped = false
  let beat: number | null = null

  const stopBeat = () => {
    if (beat !== null) {
      window.clearInterval(beat)
      beat = null
    }
  }
  const release = () => {
    stopBeat()
    audio.onplaying = null
    audio.onended = null
    audio.onerror = null
    audio.pause()
    audio.src = ''
    URL.revokeObjectURL(url)
  }
  const finish = () => {
    if (stopped) return
    stopped = true
    release()
    handlers.onWord?.(0)
    handlers.onEnd?.()
  }
  const fail = () => {
    if (stopped) return
    stopped = true
    release()
    onFailed()
  }

  audio.onplaying = () => {
    if (stopped) return
    handlers.onVoice?.(label)
    handlers.onStart?.()
    let phase = 0
    stopBeat()
    beat = window.setInterval(() => {
      phase += 1
      handlers.onWord?.(phase % 2 === 0 ? 0.9 : 0.45)
    }, Math.max(110, Math.round(2600 / Math.max(4, text.length))))
  }
  audio.onended = finish
  audio.onerror = fail
  audio.play().catch(fail)

  return () => {
    if (stopped) return
    stopped = true
    release()
    handlers.onEnd?.()
  }
}

/** 浏览器自带的合成：没配云端音色、断网或网关失败时的兜底。 */
function speakWithSynthesis(text: string, handlers: SpeakHandlers): () => void {
  if (!speechSupported() || !text.trim()) {
    if (text.trim()) handlers.onUnavailable?.()
    handlers.onEnd?.()
    return () => {}
  }
  const synth = window.speechSynthesis
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.volume = 1
  utterance.rate = 1.05
  // 音调抬一点：系统那几个女声都是成年人，抬 0.25 个八度后更像学生助教。
  utterance.pitch = 1.15

  let cancelled = false
  let started = false
  let beat: number | null = null
  let watchdog: number | null = null
  let pending: number | null = null
  let voiceTimer: number | null = null

  const stopBeat = () => {
    if (beat !== null) {
      window.clearInterval(beat)
      beat = null
    }
  }

  utterance.onstart = () => {
    if (cancelled) return
    started = true
    handlers.onStart?.()
    // 兜底节拍：两个字一拍，一直打到念完；有 boundary 的平台会被真实事件盖过。
    let phase = 0
    beat = window.setInterval(() => {
      phase += 1
      handlers.onWord?.(phase % 2 === 0 ? 0.9 : 0.45)
    }, Math.max(120, Math.round(2400 / Math.max(4, text.length))))
  }
  utterance.onboundary = (event) => {
    if (cancelled) return
    // 事件里的 charIndex 只用来错开相位，幅度按「是不是标点前」给两档。
    const next = text.slice(event.charIndex, event.charIndex + 1)
    handlers.onWord?.(/[，。！？、；：,.!?;:]/.test(next) ? 0.35 : 0.95)
  }
  const finish = () => {
    if (cancelled) return
    if (watchdog !== null) window.clearTimeout(watchdog)
    stopBeat()
    handlers.onEnd?.()
  }
  utterance.onend = finish
  utterance.onerror = () => {
    if (cancelled) return
    if (!started) handlers.onUnavailable?.()
    finish()
  }

  const armWatchdog = () => {
    if (watchdog !== null) window.clearTimeout(watchdog)
    watchdog = window.setTimeout(() => {
      if (cancelled || started) return
      // 等了两秒半还没开口：多半是这台设备没有中文嗓，或者被浏览器拦了。
      // 这里要 cancel，否则引擎会一直占着「正在说」，后面的请求排不上。
      cancelled = true
      stopBeat()
      synth.cancel()
      handlers.onUnavailable?.()
      handlers.onEnd?.()
    }, WATCHDOG_MS)
  }

  const start = () => {
    if (cancelled) return
    // 挑嗓放在真正要开口之前：有些系统要等引擎热起来才把中文嗓列出来。
    const voice = pickVoice(synth.getVoices())
    utterance.lang = voice?.lang ?? 'zh-CN'
    if (voice) utterance.voice = voice as SpeechSynthesisVoice
    const label = voiceLabel(voice)
    if (label) handlers.onVoice?.(label)
    const busy = synth.speaking || synth.pending
    if (busy) synth.cancel()
    pending = window.setTimeout(() => {
      pending = null
      if (cancelled) return
      try {
        synth.resume()
      } catch {
        // 少数平台没有 resume，忽略即可。
      }
      synth.speak(utterance)
      armWatchdog()
    }, busy ? RESTART_GAP_MS : 0)
  }

  const onVoices = () => {
    synth.removeEventListener('voiceschanged', onVoices)
    if (voiceTimer !== null) {
      window.clearTimeout(voiceTimer)
      voiceTimer = null
    }
    start()
  }

  if (synth.getVoices().length > 0) {
    start()
  } else {
    synth.addEventListener('voiceschanged', onVoices)
    voiceTimer = window.setTimeout(() => {
      voiceTimer = null
      synth.removeEventListener('voiceschanged', onVoices)
      start()
    }, VOICES_WAIT_MS)
  }

  return () => {
    if (cancelled) return
    cancelled = true
    if (pending !== null) window.clearTimeout(pending)
    if (voiceTimer !== null) window.clearTimeout(voiceTimer)
    if (watchdog !== null) window.clearTimeout(watchdog)
    stopBeat()
    synth.cancel()
    handlers.onEnd?.()
  }
}

/**
 * 把一段话念出来，返回「立刻闭嘴」的函数。
 *
 * 顺序：缓存过的云函数音频 → 现请求云函数 → 浏览器合成。任何一步失败都往下退，
 * `onEnd` 只交一次，取消也会交一次（和原来的合成路径一致）。
 */
export function speakText(text: string, handlers: SpeakHandlers = {}): () => void {
  const spoken = text.trim()
  if (!spoken) {
    handlers.onEnd?.()
    return () => {}
  }

  let cancelled = false
  let ended = false
  let stopCurrent: (() => void) | null = null
  const controller = new AbortController()

  const finish = () => {
    if (ended) return
    ended = true
    handlers.onEnd?.()
  }
  const safe: SpeakHandlers = {
    onStart: handlers.onStart,
    onWord: handlers.onWord,
    onUnavailable: handlers.onUnavailable,
    onVoice: handlers.onVoice,
    onEnd: finish,
  }

  const fallbackToSynthesis = () => {
    if (cancelled) return
    stopCurrent = speakWithSynthesis(spoken, safe)
  }

  void (async () => {
    const config = await resolveTtsConfig()
    if (cancelled) return
    if (!config || spoken.length > TTS_MAX_CHARS) {
      fallbackToSynthesis()
      return
    }
    try {
      const cached = await readTtsCache(spoken)
      if (cancelled) return
      let blob = cached
      if (!blob) {
        const timer = window.setTimeout(() => controller.abort(), TTS_TIMEOUT_MS)
        try {
          blob = await fetchTtsAudio(spoken, config, controller.signal)
        } finally {
          window.clearTimeout(timer)
        }
      }
      if (cancelled) return
      stopCurrent = playTtsAudio(blob, spoken, config.label, safe, fallbackToSynthesis)
    } catch {
      fallbackToSynthesis()
    }
  })()

  return () => {
    if (cancelled) return
    cancelled = true
    controller.abort()
    if (stopCurrent) stopCurrent()
    else finish()
  }
}

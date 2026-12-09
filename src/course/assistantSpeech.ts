/**
 * 助教说话这一层。
 *
 * 只有浏览器自带的 `speechSynthesis`，不连任何服务、不花一分额度：离线能用，
 * 断网也是同一个声音。没有这个接口（或系统里一个中文嗓都没有）时，上层退回
 * 「只做口型不出声」，界面上会写清楚为什么没声音——不假装自己在说话。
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
  /** 挑到了哪副嗓子：界面上写「声音：瑶瑶」，用户能判断是不是自己想要的。 */
  onVoice?: (label: string) => void
}

/** 引擎报不出嗓、也不给开口事件时，最多等这么久就交回上层。 */
const WATCHDOG_MS = 2600
/** 首次 `getVoices()` 常是空数组，等 `voiceschanged` 最多等这么久。 */
const VOICES_WAIT_MS = 1200
/** Chrome 在同一拍里 cancel 再 speak 会吞掉新的一句，隔一小段再开口。 */
const RESTART_GAP_MS = 60

/**
 * 把一段话念出来，返回「立刻闭嘴」的函数。
 *
 * `onWord` 是用 `boundary` 事件推出来的：每到一个词就吐一个随时间衰减的幅度，
 * 于是口型跟着字走，而不是整段匀速开合。没有 `boundary` 事件的嗓子（部分平台
 * 只给 start/end）就按字数估一个时长自己打拍子。
 *
 * 两个已知坑在这层兜住：一是首帧 `getVoices()` 为空、紧接着 `speak()` 会被
 * 引擎忽略，所以先等一次 `voiceschanged`；二是「上一句刚停就念下一句」时
 * Chrome 会把新语音吞掉，所以 cancel 与 speak 之间留一帧。
 */
export function speakText(text: string, handlers: SpeakHandlers = {}): () => void {
  if (!speechSupported() || !text.trim()) {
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

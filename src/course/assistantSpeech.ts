/**
 * 助教说话这一层。
 *
 * 只有浏览器自带的 `speechSynthesis`，不连任何服务、不花一分额度：离线能用，
 * 断网也是同一个声音。没有这个接口（或系统里一个中文嗓都没有）时，上层退回
 * 「只做口型不出声」，界面上会写清楚为什么没声音——不假装自己在说话。
 */

/** 只用到 lang 与 name 两个字段，测试里直接塞普通对象就行。 */
export type VoiceLike = { lang: string; name: string }

/** 挑嗓顺序：简体中文 → 中文 → 没有。 */
export function pickVoice(voices: readonly VoiceLike[]): VoiceLike | null {
  const zhCn = voices.find((voice) => voice.lang?.replace('_', '-').toLowerCase().startsWith('zh-cn'))
  if (zhCn) return zhCn
  const zh = voices.find((voice) => voice.lang?.toLowerCase().startsWith('zh'))
  return zh ?? null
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
}

/**
 * 把一段话念出来，返回「立刻闭嘴」的函数。
 *
 * `onWord` 是用 `boundary` 事件推出来的：每到一个词就吐一个随时间衰减的幅度，
 * 于是口型跟着字走，而不是整段匀速开合。没有 `boundary` 事件的嗓子（部分平台
 * 只给 start/end）就按字数估一个时长自己打拍子。
 */
export function speakText(text: string, handlers: SpeakHandlers = {}): () => void {
  if (!speechSupported() || !text.trim()) {
    handlers.onEnd?.()
    return () => {}
  }
  const synth = window.speechSynthesis
  synth.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  const voice = pickVoice(synth.getVoices())
  // 挑中文嗓是在语速之前：有些系统只在设了 lang 之后才把中文嗓列出来。
  utterance.lang = voice?.lang ?? 'zh-CN'
  if (voice) utterance.voice = voice as SpeechSynthesisVoice
  utterance.rate = 1.04
  utterance.pitch = 1

  let cancelled = false
  let started = false
  let beat: number | null = null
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
    window.clearTimeout(watchdog)
    stopBeat()
    handlers.onEnd?.()
  }
  utterance.onend = finish
  utterance.onerror = finish

  synth.speak(utterance)
  // 有些平台（无头浏览器、没装中文嗓的机器）既不给 onstart 也不报错，
  // 干等着会一直卡在「正在说」。700 ms 还没开口就当作说不出声，交回上层。
  const watchdog = window.setTimeout(() => {
    if (cancelled || started) return
    cancelled = true
    stopBeat()
    synth.cancel()
    handlers.onEnd?.()
  }, 700)
  return () => {
    if (cancelled) return
    cancelled = true
    window.clearTimeout(watchdog)
    stopBeat()
    synth.cancel()
    handlers.onEnd?.()
  }
}

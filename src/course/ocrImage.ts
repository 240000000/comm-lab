import type { OcrWorker } from './ocr.ts'
import { normalizeOcrText } from './normalize.ts'

/** 一张图片的识别结果；失败时给中文原因，不抛给调用方。 */
export type ImageOcrOutcome =
  | { ok: true; text: string; ms: number }
  | { ok: false; message: string }

/**
 * 图片识别的专用超时。
 *
 * 整页 OCR 允许 90 s（一本书的页面更重），但答题卡只等一张截图：
 * 90 s 里没有反馈，用户会以为是「卡死」。这里按总时长 20 s 封顶，
 * worker 启动与 recognize 共用同一个 deadline。
 */
export const IMAGE_OCR_TIMEOUT_MS = 20_000

function withTimeout<T>(task: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms)
    task.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })
}

/**
 * 识别单张图片（题目截图）。
 *
 * 复用 ocr.ts 的 worker 创建逻辑——同一套 workerPath / corePath / langPath，
 * 不另建配置：tesseract 的 recognize 本身就吃 Blob / ImageData，
 * 所以这里只是把「一页 PDF」换成「一张图」，其余完全一致。
 *
 * 注意：worker 创建本身也可能挂住（tesseract 的 worker 起不来时不报错、也不 ready），
 * 所以超时必须包住「拿 worker」这一步，不能只包 recognize。
 */
export async function recognizeImage(
  image: Blob,
  options: {
    worker?: OcrWorker
    timeoutMs?: number
    /** 测试用：注入 worker 工厂，省得去碰真的 tesseract。 */
    createWorker?: () => Promise<OcrWorker>
  } = {},
): Promise<ImageOcrOutcome> {
  const started = Date.now()
  const factory =
    options.createWorker ??
    (async () => {
      // 动态引入：ocr.ts 在 CoursePage 里是懒加载的（tesseract 很重），
      // 这里静态引入会让那次懒加载失效，整包一起变大。
      const { createOcrWorker } = await import('./ocr.ts')
      return createOcrWorker()
    })
  const timeoutMs = options.timeoutMs ?? IMAGE_OCR_TIMEOUT_MS
  const deadline = started + timeoutMs
  const remaining = () => Math.max(1, deadline - Date.now())
  const ownWorker = options.worker ? null : factory()
  try {
    const workerPromise = options.worker ? Promise.resolve(options.worker) : ownWorker!
    const worker = await withTimeout(workerPromise, remaining(), '识别超时')
    const text = await withTimeout(
      worker.recognize(image).then((result) => result.data.text),
      remaining(),
      '识别超时',
    )
    // 逐字识别常把汉字用空格隔开，先按 normalizing 规则收拾再交给定位与展示。
    const cleaned = normalizeOcrText(text)
    if (cleaned === '') {
      return { ok: false, message: '图里没认出文字，换一张更清楚的截图再试' }
    }
    return { ok: true, text: cleaned, ms: Date.now() - started }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message === '识别超时') {
      const seconds = Math.max(1, Math.round(timeoutMs / 1000))
      return {
        ok: false,
        message: `等了 ${seconds} 秒还没认完，先不占着界面：换一张更清楚的截图，或直接点「重试」`,
      }
    }
    return { ok: false, message: `识别失败：${message}` }
  } finally {
    // 不 await：超时时 worker 可能永远不 ready，await 会把失败路径也一起挂住。
    if (ownWorker) void ownWorker.catch(() => null)
    if (options.worker) void options.worker.terminate()
  }
}

import type { CoursePack } from './schema.ts'
import {
  POINTS_FORMAT,
  parsePointsExchange,
  planPointImport,
  type ExchangePoints,
  type PointImportPlan,
} from './exchange-points.ts'

// 浏览器里接一份交换文件，可能在说两件事：
//   1. 整个课包（commlab-pack 或裸包）：直接存成一本；
//   2. 一个包里的一部分点（commlab-points）：并进同名那本，没有同名就单独成一本。
// 这里只管后者的纯函数部分；读清单、写本机在 App 里做。

/** 这段文本是不是知识点包；是就解析出来，不是（或坏了）返回 null 让上层去试整包。 */
export const pointsBundleOf = (text: string): ExchangePoints | null => {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof raw !== 'object' || raw === null) return null
  if ((raw as { format?: unknown }).format !== POINTS_FORMAT) return null
  return parsePointsExchange(text).bundle
}

/** 知识点包没有整包的外壳信息时，用来源里能拿到的字段拼一个课包。 */
export const packFromBundle = (bundle: ExchangePoints): CoursePack => {
  const { source } = bundle
  return {
    schema: 1,
    id: source.packId,
    title: source.packTitle ?? `${source.packId} 的知识点`,
    course: source.course ?? '交换包',
    ...(source.textbook ? { textbook: source.textbook } : {}),
    points: bundle.points.map((point) => ({ ...point })),
  }
}

export interface BundleImportOutcome {
  pack: CoursePack
  /** 并进已有课包时给一份计划：新增 / 替换 / 未变各几条，给面板说人话用。 */
  plan?: PointImportPlan
}

/**
 * 并进同名课包（没有同名的就单独成一本）。
 * 点级导入默认不覆盖本地点：同 id 不同内容会另立带来源标签的 id，
 * 要覆盖得走命令行带 --force，浏览器这一步不该悄悄改人的东西。
 */
export const importPointsBundle = (bundle: ExchangePoints, target: CoursePack | null): BundleImportOutcome => {
  if (!target) return { pack: packFromBundle(bundle) }
  const plan = planPointImport(target, bundle, { overwrite: false })
  return { pack: { ...target, points: plan.pack.points }, plan }
}

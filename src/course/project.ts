/**
 * 项目任务卡（PBL）：把一屏知识点包装成一张「有角色、有交付物、可验收」的开放任务。
 *
 * 借鉴 OpenMAIC 的项目式学习（PBL）形态，但任务与验收标准全部由内容包现算：
 * 默认档读数、反例档读数、定义/公式/量级都来自这一屏自己的字段，不写死、不接模型。
 * 任何按交换格式导入的包，只要有 fail + theory，就能自动生成项目卡。
 */
import { defaultsOf, failPresetOf, viewOfPoint } from '../content/engine.ts'
import type { CoursePack, PackPoint } from '../content/schema.ts'
import type { CourseReadout } from '../core/course.ts'

export type ProjectStep = {
  title: string
  detail: string
  href: string
}

export type ProjectCheck = {
  id: string
  text: string
}

export type ProjectBrief = {
  id: string
  pack: string
  packTitle: string
  pointId: string
  pointTitle: string
  /** 一句话项目名。 */
  title: string
  /** 你在这个项目里扮演谁。 */
  role: string
  /** 项目情境：为什么做这件事。 */
  scenario: string
  /** 要回答/解决的核心问题（取这一屏的 question）。 */
  goal: string
  steps: ProjectStep[]
  checks: ProjectCheck[]
  /** 最终要交的那一样东西。 */
  deliverable: string
}

/** 每份包默认生成的项目卡数量。 */
export const PROJECT_COUNT = 3

/** 本地存储键：每个 project id 记下已勾选的验收项 id。 */
export const PROJECT_KEY = 'commlab.projects.v1'

function tidy(text: string): string {
  return text.trim().replace(/[。；;]+$/u, '')
}

function clamp(text: string, limit: number): string {
  const clean = text.trim().replace(/\s+/g, ' ')
  return clean.length > limit ? `${clean.slice(0, limit - 1)}…` : clean
}

function pointHref(pack: string, point: string): string {
  return `#/pack?id=${encodeURIComponent(pack)}&point=${encodeURIComponent(point)}`
}

function lessonHref(pack: string, point: string): string {
  return `#/lesson?id=${encodeURIComponent(pack)}&kp=${encodeURIComponent(point)}`
}

/** 挑一条当「主读数」：优先带 answer 的，其次第一条，没有就 undefined。 */
function mainReadout(readouts: CourseReadout[]): CourseReadout | undefined {
  return readouts.find((one) => one.answer) ?? readouts[0]
}

/** 从一份包里等距挑 count 屏：可验收（有 fail、theory、读得出现算读数）的优先。 */
export function pickProjectPoints(pack: CoursePack, count = PROJECT_COUNT): PackPoint[] {
  const usable = pack.points.filter((point) => {
    if (!point.fail || !point.theory) return false
    try {
      const view = viewOfPoint(point, defaultsOf(point))
      return Boolean(mainReadout(view.readouts))
    } catch {
      return false
    }
  })
  const pool = usable.length >= count ? usable : pack.points
  if (pool.length === 0) return []
  const picked: PackPoint[] = []
  const used = new Set<number>()
  for (let index = 0; index < Math.min(count, pool.length); index += 1) {
    let at = Math.floor((pool.length * (index + 1)) / (count + 1))
    while (at < pool.length && used.has(at)) at += 1
    if (at >= pool.length) {
      at = pool.findIndex((_, i) => !used.has(i))
      if (at < 0) break
    }
    used.add(at)
    picked.push(pool[at]!)
  }
  return picked
}

/** 为一屏生成一张项目任务卡；缺 fail / theory 时返回 null（包导入后字段不全就不硬编）。 */
export function projectBriefOf(pack: CoursePack, point: PackPoint): ProjectBrief | null {
  if (!point.fail || !point.theory) return null
  const base = defaultsOf(point)
  const baseView = viewOfPoint(point, base)
  const failView = viewOfPoint(point, failPresetOf(point))
  const baseReadout = mainReadout(baseView.readouts)
  if (!baseReadout) return null
  const failReadout = mainReadout(failView.readouts) ?? baseReadout
  const definition = clamp(tidy(point.theory.definition), 70)
  const formula = point.theory.formula ? clamp(tidy(point.theory.formula), 60) : ''
  const magnitude = point.theory.magnitude ? clamp(tidy(point.theory.magnitude), 60) : ''
  const failNote = clamp(tidy(point.fail.note), 84)

  const checks: ProjectCheck[] = [
    {
      id: 'default',
      text: `默认参数下读出「${baseReadout.label}」= ${baseReadout.value}，并说清它是怎么算的。`,
    },
    {
      id: 'fail',
      text: `切到反例档，指出「${failReadout.label}」怎么变（${failReadout.value}），并解释：${failNote}`,
    },
    {
      id: 'theory',
      text: formula
        ? `写出公式「${formula}」，${magnitude ? `并带一个量级：${magnitude}` : `并用自己的话复述：${definition}`}。`
        : `用自己的话写出定义：${definition}。`,
    },
    {
      id: 'transfer',
      text: `自己改一组非默认参数，把「${baseReadout.label}」从 ${baseReadout.value} 变到的新读数记下来，并说明它为什么跟着变。`,
    },
  ]

  return {
    id: `${pack.id}:${point.id}`,
    pack: pack.id,
    packTitle: pack.title,
    pointId: point.id,
    pointTitle: point.title,
    title: `项目卡：${point.title}`,
    role: `你是这门课的「${point.title}」讲解员`,
    scenario: `组里要把这一屏讲给没学过的人听：既要把默认档的读数读对，也要能说清它什么时候失效。`,
    goal: point.question,
    steps: [
      {
        title: '立项',
        detail: `先读这一屏的题面，明确要回答什么。`,
        href: pointHref(pack.id, point.id),
      },
      {
        title: '过一遍课堂',
        detail: '用课堂模式六步（读题→动手→反例→结论→理论→同学问）把这一屏看完整。',
        href: lessonHref(pack.id, point.id),
      },
      {
        title: '动手取证',
        detail: `打开这一屏拖参数：记下默认档读数（${baseReadout.label} = ${baseReadout.value}），再看反例档怎么报红。`,
        href: pointHref(pack.id, point.id),
      },
      {
        title: '整理交付',
        detail: '回到学习报告确认这一屏已记录，然后把定义、反例与量级写成三句话。',
        href: '#/report',
      },
    ],
    checks,
    deliverable: `一页《${point.title}》实测记录：默认读数（${baseReadout.label} = ${baseReadout.value}）+ 反例解释 + 理论要点。`,
  }
}

/** 一份包的全部项目卡（默认 3 张，等距取样）。 */
export function projectBriefs(pack: CoursePack, count = PROJECT_COUNT): ProjectBrief[] {
  const briefs: ProjectBrief[] = []
  for (const point of pickProjectPoints(pack, count)) {
    const brief = projectBriefOf(pack, point)
    if (brief) briefs.push(brief)
  }
  return briefs
}

/** 项目卡的 Markdown 文本：复制给老师/同学，或贴进笔记。 */
export function projectMarkdown(brief: ProjectBrief): string {
  const lines: string[] = []
  lines.push(`# ${brief.title}`)
  lines.push('')
  lines.push(`- 所属课包：${brief.packTitle}（${brief.pack}）`)
  lines.push(`- 角色：${brief.role}`)
  lines.push(`- 对应知识点：${brief.pointTitle}（${brief.pointId}）`)
  lines.push('')
  lines.push('## 情境')
  lines.push('')
  lines.push(brief.scenario)
  lines.push('')
  lines.push('## 要回答的问题')
  lines.push('')
  lines.push(brief.goal)
  lines.push('')
  lines.push('## 步骤')
  lines.push('')
  brief.steps.forEach((step, index) => {
    lines.push(`${index + 1}. **${step.title}**：${step.detail}`)
  })
  lines.push('')
  lines.push('## 验收清单')
  lines.push('')
  for (const check of brief.checks) lines.push(`- [ ] ${check.text}`)
  lines.push('')
  lines.push('## 交付物')
  lines.push('')
  lines.push(brief.deliverable)
  lines.push('')
  return lines.join('\n')
}

/** 本地存的项目卡打勾状态：`{ [projectId]: checkId[] }`；坏数据一律当空。 */
export type ProjectStore = Record<string, string[]>

export function parseProjectStore(raw: string | null): ProjectStore {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const store: ProjectStore = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(value)) continue
      const ids = [...new Set(value.filter((item): item is string => typeof item === 'string' && item !== ''))]
      if (ids.length > 0) store[key] = ids
    }
    return store
  } catch {
    return {}
  }
}

export function serializeProjectStore(store: ProjectStore): string {
  return JSON.stringify(store)
}

/** 勾上或取消一项验收清单，返回新数组（不改原数组）。 */
export function toggleCheck(checked: readonly string[], id: string): string[] {
  return checked.includes(id) ? checked.filter((one) => one !== id) : [...checked, id]
}

/** 一张项目卡的完成度：只数这张卡验收清单里真实存在的 id。 */
export function projectProgress(
  brief: ProjectBrief,
  checked: readonly string[],
): { done: number; total: number; percent: number } {
  const total = brief.checks.length
  const done = brief.checks.filter((check) => checked.includes(check.id)).length
  return { done, total, percent: total > 0 ? Math.round((done / total) * 100) : 0 }
}

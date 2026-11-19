/**
 * 知识点：比「章」再细一层的入口。
 *
 * 一章一屏能讲清一个道理，但教材里一章往往分五六节。R150 起把入口从「每章两档」
 * 扩成「每节一屏」：一条注册项就是一份完整配置——一句疑问句、一组真参数、一个
 * 调得出来的反例，和章那层是同一套判据（能调出反例才算仿真，只能看就是动画）。
 *
 * 两条硬规矩：
 * 1. `params` 与 `failParams` 必须是该章真有的参数键（多一个字就是静默落回默认档，
 *    这是第 5、10、13 章都栽过的坑），测试里逐条比对 `chapter.params`。
 * 2. `status: 'model'` 表示「配置齐了、模型还没写」，此时不进任何入口——注册表里
 *    躺着的是待办清单，不是假装能点的按钮。执行对话补完 compute 分支后改成 'ready'，
 *    测试会立刻要求它「默认档不 failed、反例档 failed」，过不了就翻不回来。
 */
import { chapterByNo } from '../core/course.ts'

/** 'ready' 能点开；'model' 只有元数据，等模型补齐。 */
export type KnowledgeStatus = 'ready' | 'model'

export type KnowledgePoint = {
  /** 地址栏里的 `kp=`，形如 `6-isi`：章号 + 短名，跨章不重复即可。 */
  id: string
  /** 属于哪一章：路由与面板分组都靠它。 */
  no: number
  /** 面板与按钮上的名字，短到能塞进一行。 */
  title: string
  /** 这一屏开头那句疑问句，与章那层同一写法。 */
  question: string
  /** 打开就是这组参数：必须是「站得住」的那一档。 */
  params: Record<string, number>
  /** 「让它失效」按钮跳到的反例档。 */
  failParams: Record<string, number>
  /** 反例该让哪个读数怎么变，一句实话，验收时对着它看。 */
  failNote: string
  status: KnowledgeStatus
}

/**
 * 第 6 章先拆五条。三条 `model` 是要新写模型的（频谱、均衡抽头、部分响应），
 * 两条 `ready` 用现成的 `computeEye` 就够了——这正是「先接口后填空」的实例：
 * 图、读数、反例三件都由 compute 出，注册表只负责「打开时停在哪组参数」。
 */
const CH6: KnowledgePoint[] = [
  {
    id: '6-spec',
    no: 6,
    title: '基带信号的频谱',
    question: '滚降压到最小，带宽是省了，可旁瓣还压得住吗？',
    params: { alpha: 0.35, eyeSnrDb: 20, multipath: 0, timing: 0 },
    failParams: { alpha: 0.05, eyeSnrDb: 20, multipath: 0, timing: 0 },
    failNote: '滚降趋近 0 时频谱边沿变成刀切，第一旁瓣掉不下去',
    status: 'model',
  },
  {
    id: '6-isi',
    no: 6,
    title: '码间串扰',
    question: '采样时刻偏 0.1 个码元，相邻码元还分得开吗？',
    params: { alpha: 0.5, eyeSnrDb: 20, multipath: 0, timing: 0.1 },
    failParams: { alpha: 0.5, eyeSnrDb: 20, multipath: 0, timing: 0.45 },
    failNote: '偏到 0.45 个码元，眼图整个闭上、峰值 ISI 冲到 0.82',
    status: 'ready',
  },
  {
    id: '6-eye',
    no: 6,
    title: '眼图',
    question: '信噪比掉到 4 dB，眼高还剩多少？',
    params: { alpha: 0.35, eyeSnrDb: 20, multipath: 0, timing: 0 },
    failParams: { alpha: 0.35, eyeSnrDb: 4, multipath: 0, timing: 0 },
    failNote: '噪声把眼图糊成一片，眼高从 1.70 跌到 0.30',
    status: 'ready',
  },
  {
    id: '6-eq',
    no: 6,
    title: '均衡',
    question: '抽头从 5 加到 15，多径拖尾能压回去多少？',
    params: { alpha: 0.35, eyeSnrDb: 20, multipath: 1, timing: 0 },
    failParams: { alpha: 0.35, eyeSnrDb: 20, multipath: 1, timing: 0.2 },
    failNote: '抽头不够长，拖尾越过抽头长度后均衡反而不动',
    status: 'model',
  },
  {
    id: '6-pr',
    no: 6,
    title: '部分响应',
    question: '拿带宽换码率，噪声被放大几倍？',
    params: { alpha: 0.5, eyeSnrDb: 20, multipath: 0, timing: 0 },
    failParams: { alpha: 0.5, eyeSnrDb: 10, multipath: 0, timing: 0 },
    failNote: '部分响应的相关编码把噪声放大 4 倍，眼图先撑不住',
    status: 'model',
  },
]

export const KNOWLEDGE_POINTS: KnowledgePoint[] = [...CH6]

/** 登记了几条（含 `model`）。面板脚注报账用，别拿它当「能点几个」。 */
export const KNOWLEDGE_TOTAL = KNOWLEDGE_POINTS.length

/** 其中已能点开几条：`model` 那几条只是待办，不算入口。 */
export const KNOWLEDGE_READY = KNOWLEDGE_POINTS.filter((item) => item.status === 'ready').length

/** 某章能点开的知识点（`model` 那几条不返回，按钮不该点着没反应）。 */
export function knowledgeForChapter(no: number): KnowledgePoint[] {
  return KNOWLEDGE_POINTS.filter((item) => item.no === no && item.status === 'ready')
}

/** 按 id 取一条能点开的；`model` 与不存在的 id 都返回 null。 */
export function knowledgeById(id: string | null): KnowledgePoint | null {
  if (!id) return null
  const hit = KNOWLEDGE_POINTS.find((item) => item.id === id)
  return hit && hit.status === 'ready' ? hit : null
}

/** 从地址栏取 `kp=`：只做字符串清洗，认不认这条由 knowledgeById 定。 */
export function readKnowledgeId(query: string | null): string | null {
  const id = (query ?? '').trim()
  return /^[0-9]+-[a-z]+$/.test(id) ? id : null
}

/** 某章注册了几条（含 `model`）：面板上写「5 条里 2 条能点」用的是这个数。 */
export function knowledgeCount(no: number): number {
  return KNOWLEDGE_POINTS.filter((item) => item.no === no).length
}

/** 该知识点的完整参数：章默认值打底，再盖上知识点自己那几键。 */
export function pointParams(no: number, point: KnowledgePoint): Record<string, number> {
  const chapter = chapterByNo(no)
  if (!chapter) return { ...point.params }
  return { ...chapter.defaults, ...point.params }
}

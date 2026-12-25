/**
 * 分支叙事层：把「三段打字机台词」升级成有人、有场景、有抉择、有多结局的故事。
 *
 * 借鉴主流 Roguelike 的分支路线与资源交换：每个抉择都按「+ 小收益 / ++- 带代价的大收益 /
 * ? 不稳定收益」排布，选择累积相干倾向（affinity），最终落到三种结局。
 * 13 章各有独立场景、出场守望者与旁白，选项由六类模板按章现算组合——不是同一段台词换章号，
 * 也不是塞一张一次性的静态文本表；章节主题、主频段、出场人物都从 lore / heroes 现读。
 */
import type { EnemyBand, TowerClass } from './lore.ts'
import { chapterLore, enemyBandOf, TOWER_CLASSES } from './lore.ts'
import type { DialogueLine } from './lore.ts'
import { HEROES, heroLine, heroOf } from './heroes.ts'
import { TOPICS } from './concepts.ts'

export type Alignment = 'coherence' | 'balance' | 'entropy'

export type ChoiceEffect = {
  bandwidth?: number
  energy?: number
  core?: number
  /** 本章该类塔伤害乘区增量。 */
  tower?: TowerClass
  towerBonus?: number
  /** 本章禁用一类塔（拆塔换路的代价）。 */
  bannedTower?: TowerClass
  extraQuiz?: number
  skillCdScale?: number
  /** 敌方波次强度系数，>1 表示更凶。 */
  enemyScale?: number
}

export type StoryChoice = {
  id: string
  /** + / ++- / ?，给玩家看清这是哪种资源交换。 */
  kind: '+' | '++-' | '?'
  text: string
  cost: string
  effect: ChoiceEffect
  affinity: number
  reply: string
}

export type StoryBeat = {
  topicId: string
  act: string
  node: string
  chapterTitle: string
  scene: string
  narration: string
  heroId: string
  heroName: string
  line: string
  epigraph: string
  dominant: EnemyBand
  choices: StoryChoice[]
}

export type Ending = {
  id: Alignment
  name: string
  epigraph: string
  lines: string[]
  hint: string
  glyph: string
}

export const ENDINGS: Ending[] = [
  {
    id: 'coherence', name: '相干纪元', glyph: '✦',
    epigraph: '十三盏灯同时亮起，熵潮第一次学会了排队。',
    lines: [
      '最后一束载波穿过相干核心，十三条信道链在同相位上合拢。',
      '岑时把示波灯放在地上，柳阶记下最后一级量化台阶，祁容在香农上限旁边写了个「够用」。',
      '守望者们没有欢呼。他们只是各自回到自己的灯塔，把灯再擦亮一点。',
    ],
    hint: '一路守住了「先看清再动手」，结局由你的相干倾向决定。',
  },
  {
    id: 'balance', name: '十三灯长明', glyph: '◇',
    epigraph: '熵潮没有退，但我们学会了与它共用一条信道。',
    lines: [
      '链路没有全亮，也没有全暗。有些频段让给了噪声，有些频段留给了人。',
      '顾影把这一夜的灰度画下来：一半是噪声，一半是灯，边界处最亮。',
      '这不是胜利，是一条能一直走下去的路。',
    ],
    hint: '稳扎稳打与冒险各占一半，换来的是能长久维持的平衡。',
  },
  {
    id: 'entropy', name: '灰烬里的回声', glyph: '≋',
    epigraph: '为了赢，我们借了太多不该借的东西。',
    lines: [
      '相干核心保住了，代价是沿途拆掉的塔、透支的带宽、和没来得及答完的那些题。',
      '陶听在废墟里听见一条还在跳的谱线，很轻，像谁没说完的一句话。',
      '灯还亮着。只是再没人敢说，是「我们」守住了它。',
    ],
    hint: '一路选了带代价的捷径，结局由熵潮倾向决定。',
  },
]

export function endingOf(affinity: number): Ending {
  if (affinity >= 5) return ENDINGS[0]
  if (affinity <= -5) return ENDINGS[2]
  return ENDINGS[1]
}

/** 13 个场景：场景名、旁白、出场守望者、他/她在这一章说的话。 */
const SCENES: Record<string, { scene: string; narration: string; heroId: string; line: string }> = {
  ch01: { scene: '绪论灯塔 · 熄灭的门廊', narration: '第一盏灯灭的时候，没人相信后面还有十二盏。门廊上只剩一盏示波灯，和一地没读完的绪论。', heroId: 'signals', line: '先别追熵潮。把信源、信道、噪声这三个词重新摆一遍，我们就知道它从哪儿进来。' },
  ch02: { scene: '频谱栈桥 · 时域与频域之间', narration: '栈桥两头各挂着一幅图：一边是波形，一边是谱线。中间断了两块板。', heroId: 'signals', line: '帕塞瓦尔说两边是同一笔账。谁把板接回去，谁就先过桥。' },
  ch03: { scene: '随机回廊 · 白噪声的墙', narration: '回廊里没有敌人，只有一层永远擦不干净的沙沙声，越想听清越响。', heroId: 'dsp-downey', line: '别去找那一声。听它平均起来是什么形状，形状才是答案。' },
  ch04: { scene: '信道峡口 · 容量的天花板', narration: '峡口上方悬着一道看不见的界。多径在壁上折了三次，把一束信号拆成三个自己。', heroId: 'comm', line: '香农把界画在这儿了。硬冲的人，都留在了下面。' },
  ch05: { scene: '调制台 · 载波的火', narration: '台上的载波还烧着，AM、DSB、SSB、FM 四档旋钮被熵潮拧乱了顺序。', heroId: 'image', line: '颜色被抹掉了，但轮廓还在。按轮廓把旋钮拧回去。' },
  ch06: { scene: '眼图哨所 · 闭合的眼睛', narration: '哨所的屏上叠着成千上万个码元，眼皮越合越紧，快要看不见判决的门。', heroId: 'dsp', line: '码间串扰是前一个码元的尾巴。把尾巴剪掉，眼睛就睁开。' },
  ch07: { scene: '键控要塞 · 三种开关', narration: '要塞门口三把钥匙：2ASK 看幅度、2FSK 听频率、2PSK 认相位。熵潮偷走了认相位那把。', heroId: 'circuit', line: '不用抢。相位这东西，等一个时间常数，它自己会回来。' },
  ch08: { scene: '星座方阵 · 散开的点', narration: '方阵上原本整整齐齐的点被噪声推得东倒西歪，QAM 的格子和 OFDM 的子载波挤在一起。', heroId: 'mit6003', line: '三条曲线：噪声云、星座点、子载波。多画一条就是你没想清楚。' },
  ch09: { scene: '最佳接收坞 · 最后一次判决', narration: '坞里只剩一次判决的机会。匹配滤波器安静地亮着，像一句已经想好的回答。', heroId: 'comm', line: '最大似然不是猜得最像，是知道噪声长什么样以后，仍然敢判。' },
  ch10: { scene: '信源闸 · 采样与舍弃', narration: '闸门每开一次就要丢掉一些东西。采样率、量化级数、率失真，三个刻度互相拉扯。', heroId: 'dsp', line: '丢什么要写清楚。含糊的舍弃，到后面会变成混叠。' },
  ch11: { scene: '纠错长城 · 多出来的一行', narration: '长城的砖里藏着冗余。汉明码补一位，卷积码补一段记忆，都是为了让错误有处可查。', heroId: 'comm', line: '重传不丢人。丢人的是明明能纠，却假装没看见。' },
  ch12: { scene: '正交高地 · 互不打扰的谱', narration: '高地上排着一组互不打扰的序列：正交码、伪随机、扩频。每一条都只认自己的相位。', heroId: 'mit6003', line: '正交的意思是，你可以在同一条信道里，谁也不吵谁。' },
  ch13: { scene: '相干核心 · 最后一条链路', narration: '十三盏灯的线都汇到这里。载波同步、位同步、帧同步，三道锁只差最后一下。', heroId: 'signals', line: '看清了时域，也就看清了这一整夜。来，把最后一下合上。' },
}

/** 六类抉择模板：三种资源交换形态，每类都带真实教学语义的代价或收益。 */
const TEMPLATES: Array<{
  id: string; kind: '+' | '++-' | '?'; text: string; cost: string; affinity: number
  build: (ctx: { tower: TowerClass; band: EnemyBand; seed: number }) => ChoiceEffect & { reply: string }
}> = [
  {
    id: 'steady', kind: '+', text: '稳扎稳打：先补带宽，把塔一架架摆好', cost: '无代价 · +6 带宽',
    affinity: 1,
    build: () => ({ bandwidth: 6, reply: '「慢一点，但每一格都算数。」' }),
  },
  {
    id: 'risk', kind: '++-', text: '透支抢攻：抽干相干度，换一波爆发', cost: '−6 相干度 · +10 能量、主塔类 +20% · 敌方 +8%',
    affinity: -1,
    build: (ctx) => ({ energy: 10, core: -6, tower: ctx.tower, towerBonus: 0.2, enemyScale: 1.08, reply: '「借来的力气，迟早要还。」' }),
  },
  {
    id: 'insight', kind: '+', text: '翻书求证：拿这一屏的结论换一次检定', cost: '−4 带宽 · 每波答对奖励次数 +1',
    affinity: 1,
    build: () => ({ bandwidth: -4, extraQuiz: 1, reply: '「题答对了，比多摆一座塔划算。」' }),
  },
  {
    id: 'gamble', kind: '?', text: '听天由命：把这一波交给链路自己决定', cost: '结果不定 · 可能是带宽、能量或强化',
    affinity: 0,
    build: (ctx) => {
      const roll = ctx.seed % 3
      if (roll === 0) return { bandwidth: 12, reply: '「这次运气站在我们这边：带宽到手。」' }
      if (roll === 1) return { energy: 16, reply: '「能量自己回来了，别问为什么。」' }
      return { tower: ctx.tower, towerBonus: 0.28, reply: '「谱线偏了一下，反倒打出强化。」' }
    },
  },
  {
    id: 'bond', kind: '+', text: '托付同伴：让守望者替你扛这一波', cost: '敌方强度 +12% · 主将技能冷却减半',
    affinity: 1,
    build: () => ({ skillCdScale: 0.5, enemyScale: 1.12, reply: '「交给我，你去把塔阵摆完。」' }),
  },
  {
    id: 'sacrifice', kind: '++-', text: '拆塔换路：临时封掉一类塔，换一大笔带宽', cost: '本章禁用一类塔 · +14 带宽',
    affinity: -1,
    build: (ctx) => ({ bandwidth: 14, bannedTower: ctx.tower, reply: '「少一条路，反而看得清该走哪条。」' }),
  },
]

function hashId(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/** 每章挑三选项：必含一个「+」与一个「++-」，第三个按章哈希取，13 章不重样。 */
export function chapterChoices(topicId: string, seed = 20261219): StoryChoice[] {
  const lore = chapterLore(topicId)
  const band = lore.dominant
  const tower = enemyBandOf(band).weakTo
  const base = hashId(`${topicId}:${seed}:choice`)
  const ctx = { tower, band, seed: base }
  const pick = (index: number) => TEMPLATES[(base + index) % TEMPLATES.length]
  const steady = TEMPLATES.find((one) => one.kind === '+' && one.id !== 'insight')!
  const risk = TEMPLATES[(base >>> 3) % 2 === 0 ? 1 : 5]
  const third = pick(7)
  const chosen = [steady, risk, third].filter((one, i, arr) => arr.findIndex((x) => x.id === one.id) === i)
  if (chosen.length < 3) chosen.push(TEMPLATES.find((one) => !chosen.includes(one))!)
  // R714：代价文案里写清「封的是哪一类塔」「多的是哪种额度」，不再用模糊的「一类塔 / 一次检定」。
  const towerShort = TOWER_CLASSES.find((one) => one.id === tower)?.short ?? '主塔类'
  return chosen.slice(0, 3).map((tpl) => {
    const built = tpl.build(ctx)
    const { reply, ...effect } = built
    const cost = tpl.id === 'sacrifice' ? `本章禁用「${towerShort}」塔 · +14 带宽` : tpl.cost
    return { id: `${topicId}-${tpl.id}`, kind: tpl.kind, text: tpl.text, cost, effect, affinity: tpl.affinity, reply }
  })
}

export function chapterBeat(topicId: string, seed?: number): StoryBeat {
  const lore = chapterLore(topicId)
  const scene = SCENES[topicId] ?? SCENES.ch01
  const topic = TOPICS.find((one) => one.topicId === topicId)
  const hero = heroOf(scene.heroId)
  return {
    topicId, act: lore.act, node: lore.node,
    chapterTitle: topic?.title ?? lore.chapterTitle,
    scene: scene.scene, narration: scene.narration,
    heroId: hero.id, heroName: hero.name, line: scene.line,
    epigraph: lore.epigraph, dominant: lore.dominant,
    choices: chapterChoices(topicId, seed),
  }
}

/** 抉择落定：返回合并效果、倾向增量与角色回应，页面据此开一局。 */
export function resolveChoice(beat: StoryBeat, choiceId: string): {
  effect: ChoiceEffect; affinity: number; reply: string; choice: StoryChoice
} | null {
  const choice = beat.choices.find((one) => one.id === choiceId)
  if (!choice) return null
  return { effect: choice.effect, affinity: choice.affinity, reply: choice.reply, choice }
}

/** 把抉择效果翻成一句人话：选完后在页面原样亮出来，别让玩家自己猜封了哪类塔、拿到了什么。 */
export function choiceEffectText(effect: ChoiceEffect): string {
  const parts: string[] = []
  if (effect.bandwidth) parts.push(`带宽 ${effect.bandwidth > 0 ? '+' : ''}${effect.bandwidth}`)
  if (effect.energy) parts.push(`能量 ${effect.energy > 0 ? '+' : ''}${effect.energy}`)
  if (effect.core) parts.push(`相干度 ${effect.core > 0 ? '+' : ''}${effect.core}`)
  if (effect.tower && effect.towerBonus) {
    const short = TOWER_CLASSES.find((one) => one.id === effect.tower)?.short ?? effect.tower
    parts.push(`${short}塔伤害 +${Math.round(effect.towerBonus * 100)}%`)
  }
  if (effect.bannedTower) {
    const name = TOWER_CLASSES.find((one) => one.id === effect.bannedTower)?.name ?? effect.bannedTower
    parts.push(`本章禁用「${name}」`)
  }
  if (effect.extraQuiz) parts.push(`每波答对奖励次数 ${effect.extraQuiz > 0 ? '+' : ''}${effect.extraQuiz}`)
  if (effect.skillCdScale && effect.skillCdScale !== 1) parts.push(`主将技能冷却 ×${effect.skillCdScale}`)
  if (effect.enemyScale && effect.enemyScale !== 1) parts.push(`敌方强度 ×${effect.enemyScale}`)
  return parts.join(' · ')
}

/** 结局尾声：把三种结局翻成带人物的对话，供结算页播放。 */
export function epilogueLines(ending: Ending, team: string[]): DialogueLine[] {
  const lead = heroOf(team[0] ?? DEFAULT_LEAD)
  return [
    { who: '旁白', side: 'left', text: `【${ending.name}】${ending.epigraph}` },
    ...ending.lines.map((text, i) => ({ who: i === ending.lines.length - 1 ? lead.name : '旁白', side: i === ending.lines.length - 1 ? ('right' as const) : ('left' as const), text })),
    { who: lead.name, side: 'right', text: heroLine(lead.id, 'victory') },
  ]
}

const DEFAULT_LEAD = 'signals'

/** 章间过场：两章之间的一句小事件，给分支路线一个「路上发生了什么」的交代。 */
export function interlude(topicId: string, nextTopicId: string, seed = 20261219): { title: string; text: string; heroId: string } {
  const events = [
    '补给队在折返的路上捡到半张星座图，背面写着下一章的频段。',
    '有人在栈桥尽头留了一盏没灭的灯，灯罩上刻着出场守望者的学派符号。',
    '熵潮短暂退了半刻，足够把上一章的结论抄进下一章的手牌。',
    '一束走错相位的载波绕过防线，反倒把两条链路接在了一起。',
  ]
  const hero = HEROES[hashId(`${topicId}:${nextTopicId}:${seed}`) % HEROES.length]
  const lore = chapterLore(nextTopicId)
  return {
    title: `${lore.node} · 路上`,
    text: events[hashId(`${topicId}:${seed}:event`) % events.length],
    heroId: hero.id,
  }
}

/** 章里出场人物的立绘旁一句话：把人物形象带进战斗 HUD。 */
export function beatLine(topicId: string): string {
  const scene = SCENES[topicId] ?? SCENES.ch01
  return `${heroOf(scene.heroId).name}：${scene.line}`
}

/** 本章出场守望者与他的学派塔类提示（供页面说明「为什么是这位」）。 */
export function beatHeroHint(topicId: string): string {
  const lore = chapterLore(topicId)
  const tower = TOWER_CLASSES.find((one) => one.counters === lore.dominant)
  return `本章主频段「${enemyBandOf(lore.dominant).name}」，天敌塔「${tower?.name ?? ''}」；出场守望者来自${heroOf((SCENES[topicId] ?? SCENES.ch01).heroId).title}。`
}

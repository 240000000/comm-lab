/**
 * 七位「守望者」：把七本教材/学派变成能编队、有立绘、有性格、有台词、有天赋的人物。
 *
 * 主流策略游戏的角色层靠三件事立住：专属被动（改规则）、专属主动技能（战斗中的一手牌）、
 * 以及看得见的形象与声音。这里三者都由纯数据 + 纯函数给出，立绘是程序化 SVG（零美术资源、
 * 零外部依赖），数值影响集中在 TeamBonus 一处，战斗引擎只读不算英雄逻辑。
 * 羁绊（bonds）对应现实里学科之间的亲缘：编队里凑齐一对，额外给一层加成。
 */
import type { TowerClass } from './lore.ts'

export type Passive = {
  id: string
  name: string
  desc: string
  /** 对应塔类伤害乘区的增量（0.12 = +12%）。 */
  damage?: Partial<Record<TowerClass, number>>
  /** 对应塔类射程加区的增量（格）。 */
  range?: Partial<Record<TowerClass, number>>
  startBandwidth?: number
  startEnergy?: number
  /** 相干度上限加区。 */
  coreMax?: number
  waveEnergy?: number
  /** 检定连击每层额外能量。 */
  comboEnergy?: number
  /** 阵列塔光环加成。 */
  aura?: number
  /** 溅射半径加区。 */
  splash?: number
}

export type HeroSkillEffect = 'slow' | 'bandwidth' | 'insight' | 'core' | 'shield' | 'upgrade' | 'surge'

export type HeroSkill = {
  id: string
  name: string
  glyph: string
  cost: number
  cooldown: number
  desc: string
  effect: HeroSkillEffect
}

export type Hero = {
  id: string
  name: string
  title: string
  faction: string
  glyph: string
  color: string
  /** 立绘的第二配色，用于渐变与衣纹。 */
  shade: string
  persona: string
  quote: string
  bio: string[]
  passive: Passive
  skill: HeroSkill
  /** 有亲缘的学派 id，编队里同场时触发羁绊。 */
  bonds: string[]
  /** 与谁结羁绊时显示的一句话。 */
  bondLine: string
}

export const HEROES: Hero[] = [
  {
    id: 'signals', name: '岑时', title: '时域执灯人', faction: 'signals', glyph: '∿',
    color: '#2f6f6b', shade: '#1d4a47',
    persona: '沉静、慢半拍，坚持先看波形再动手。灯塔里最早点亮的那盏灯是他守的。',
    quote: '别急着下结论，先把时域看清。',
    bio: ['绪论灯塔失联那夜，只有他没跑，抱着一盏示波灯坐在链路尽头。', '他相信所有频域的谜，都能在时域里找到最初的那一笔。'],
    passive: { id: 'time-first', name: '先看时域', desc: '放大塔伤害 +12%，滤波塔射程 +1', damage: { amp: 0.12 }, range: { filter: 1 } },
    skill: { id: 'convolve', name: '卷积回溯', glyph: '∿', cost: 26, cooldown: 420, desc: '全场病害减速 4 秒，让防线喘一口气', effect: 'slow' },
    bonds: ['dsp', 'mit6003'], bondLine: '「你讲采样，我讲波形，本来就是一件事。」',
  },
  {
    id: 'dsp', name: '柳阶', title: '量化判官', faction: 'dsp', glyph: '▤',
    color: '#3a6ea5', shade: '#264a75',
    persona: '一丝不苟，最恨「差不多」，随身带一把刻度尺量相位。',
    quote: '量化有代价，线性相位是承诺。',
    bio: ['她把每一级量化台阶都编号，谁少算一阶，她能追三条链路。', '别人叫她判官，她只承认自己是记账的。'],
    passive: { id: 'linear-phase', name: '线性相位', desc: '滤波塔伤害 +12%，起始带宽 +4', damage: { filter: 0.12 }, startBandwidth: 4 },
    skill: { id: 'phase-fix', name: '相位补偿', glyph: '▤', cost: 22, cooldown: 360, desc: '立刻回收 12 带宽并抽一张新卡', effect: 'bandwidth' },
    bonds: ['signals', 'comm'], bondLine: '「相位对齐了，容量才有得谈。」',
  },
  {
    id: 'dsp-downey', name: '陶听', title: '频谱听者', faction: 'dsp-downey', glyph: '◎',
    color: '#7a5aa8', shade: '#543a78',
    persona: '随性、爱打比方，习惯用耳朵「听」频谱，代码写在草稿纸背面。',
    quote: '听不见的那条谱线，往往才是答案。',
    bio: ['他不讲课，只放一段声音，让人自己猜里面藏了几个正弦。', '熵潮最会藏东西，他却总能听出多出来的那一声。'],
    passive: { id: 'code-is-ear', name: '代码即耳', desc: '检定连击每层额外 +2 能量，起始能量 +8', comboEnergy: 2, startEnergy: 8 },
    skill: { id: 'spectrum', name: '频谱显影', glyph: '◎', cost: 20, cooldown: 300, desc: '显影下一波主频段，能量 +14、本波答对额度 +1', effect: 'insight' },
    bonds: ['image', 'circuit'], bondLine: '「图也好、电路也好，都是能听的。」',
  },
  {
    id: 'comm', name: '祁容', title: '容量守门人', faction: 'comm', glyph: '⇄',
    color: '#b5651d', shade: '#7d4314',
    persona: '务实、护短，把「天花板」三个字挂在嘴边，绝不让同伴越界硬冲。',
    quote: '从容量到误码率，一步都不能跳。',
    bio: ['她守着香农给出的那道上限，也守着所有不肯服气的年轻人。', '第七次重传成功时，她第一次笑了。'],
    passive: { id: 'shannon', name: '香农之界', desc: '起始带宽 +8、相干度上限 +10', startBandwidth: 8, coreMax: 10 },
    skill: { id: 'arq', name: '纠错重传', glyph: '⇄', cost: 30, cooldown: 420, desc: '回 10 相干度，并给全塔 +3 护盾', effect: 'core' },
    bonds: ['dsp', 'circuit'], bondLine: '「容量是界，编码是桥。」',
  },
  {
    id: 'circuit', name: '柯谐', title: '谐振匠人', faction: 'circuit', glyph: '⏚',
    color: '#4a7a3a', shade: '#2e5025',
    persona: '手上有茧，话少，修东西从不换新的，说「时间会把它充回来」。',
    quote: '一阶充电与谐振，都是时间的函数。',
    bio: ['灯塔的护盾发生器是他一台台手焊的，每台背面都刻了时间常数。', '他相信世上没有修不好的链路，只有没等够的时间。'],
    passive: { id: 'first-order', name: '一阶充电', desc: '每波开始 +6 能量，编码塔伤害 +10%', waveEnergy: 6, damage: { code: 0.1 } },
    skill: { id: 'resonance', name: '谐振护盾', glyph: '⏚', cost: 24, cooldown: 360, desc: '给所有已部署的塔补满护盾（每塔上限 12）', effect: 'shield' },
    bonds: ['dsp-downey', 'image'], bondLine: '「等一个时间常数，比换一台机器划算。」',
  },
  {
    id: 'mit6003', name: '黎三', title: '三曲线讲师', faction: 'mit6003', glyph: '△',
    color: '#a83f5a', shade: '#742a3d',
    persona: '爱提问、爱拆台，永远只画三条曲线，说「多一条就是你没想清楚」。',
    quote: '三条曲线讲清一个系统，讲不清就是没懂。',
    bio: ['她在黑板上画过成千上万组三条曲线，每组都能逼出一个学生没说出口的误解。', '熵潮讨厌她，因为她总把复杂东西拆得太明白。'],
    passive: { id: 'three-curves', name: '三条曲线', desc: '阵列塔光环 +0.08，同步塔射程 +1', aura: 0.08, range: { sync: 1 } },
    skill: { id: 'identify', name: '系统辨识', glyph: '△', cost: 28, cooldown: 400, desc: '挑一座未满级的塔立刻升一级（没有可升的塔则退回能量）', effect: 'upgrade' },
    bonds: ['signals', 'comm'], bondLine: '「三条曲线，够把你的塔阵讲透了。」',
  },
  {
    id: 'image', name: '顾影', title: '灰度绘师', faction: 'image', glyph: '▦',
    color: '#8a7040', shade: '#5d4a28',
    persona: '温和、观察入微，看人先看轮廓，说灰度里藏着全部结构。',
    quote: '灰度、伽马与模糊核，也是一种信道。',
    bio: ['她把每一座失联灯塔的样子画下来，靠轮廓认出哪一盏还亮着。', '熵潮抹掉颜色，她就把灰度重新调回来。'],
    passive: { id: 'kernel', name: '模糊核', desc: '调制塔溅射半径 +0.6，同步塔伤害 +10%', splash: 0.6, damage: { sync: 0.1 } },
    skill: { id: 'gamma', name: '伽马校正', glyph: '▦', cost: 34, cooldown: 480, desc: '8 秒内全场塔伤害 ×1.6', effect: 'surge' },
    bonds: ['dsp-downey', 'circuit'], bondLine: '「把对比度拉回来，边界自己会说话。」',
  },
]

export function heroOf(id: string): Hero {
  return HEROES.find((one) => one.id === id) ?? HEROES[0]
}

/** 默认编队：主将 + 两位辅佐，保证第一次进游戏就有完整人物形象。 */
export const DEFAULT_TEAM = ['signals', 'dsp', 'comm']

/** 编队加成：主将按全额算，辅佐按 60% 折算，凑齐羁绊对再给一层。 */
export type TeamBonus = {
  damage: Partial<Record<TowerClass, number>>
  range: Partial<Record<TowerClass, number>>
  startBandwidth: number
  startEnergy: number
  coreMax: number
  waveEnergy: number
  comboEnergy: number
  aura: number
  splash: number
  bonds: Array<{ a: string; b: string; line: string }>
  skill: HeroSkill
  lead: Hero
  members: Hero[]
}

export function teamBonus(team: string[]): TeamBonus {
  const ids = (team.length ? team : DEFAULT_TEAM).slice(0, 3)
  const members = ids.map(heroOf)
  const lead = members[0]
  const bonus: TeamBonus = {
    damage: {}, range: {}, startBandwidth: 0, startEnergy: 0, coreMax: 0, waveEnergy: 0,
    comboEnergy: 0, aura: 0, splash: 0, bonds: [], skill: lead.skill, lead, members,
  }
  members.forEach((hero, index) => {
    const scale = index === 0 ? 1 : 0.6
    const p = hero.passive
    for (const [key, value] of Object.entries(p.damage ?? {})) {
      bonus.damage[key as TowerClass] = (bonus.damage[key as TowerClass] ?? 0) + (value ?? 0) * scale
    }
    for (const [key, value] of Object.entries(p.range ?? {})) {
      bonus.range[key as TowerClass] = (bonus.range[key as TowerClass] ?? 0) + (value ?? 0) * scale
    }
    bonus.startBandwidth += (p.startBandwidth ?? 0) * scale
    bonus.startEnergy += (p.startEnergy ?? 0) * scale
    bonus.coreMax += (p.coreMax ?? 0) * scale
    bonus.waveEnergy += (p.waveEnergy ?? 0) * scale
    bonus.comboEnergy += (p.comboEnergy ?? 0) * scale
    bonus.aura += (p.aura ?? 0) * scale
    bonus.splash += (p.splash ?? 0) * scale
  })
  const present = new Set(members.map((one) => one.id))
  for (const hero of members) {
    for (const other of hero.bonds) {
      if (!present.has(other) || other === hero.id) continue
      if (bonus.bonds.some((one) => (one.a === other && one.b === hero.id) || (one.a === hero.id && one.b === other))) continue
      bonus.bonds.push({ a: hero.id, b: other, line: hero.bondLine })
    }
  }
  // 每对羁绊给 4% 全塔伤害与 2 点起始能量，让「凑人」有实感但不压过塔类克制。
  bonus.startEnergy += bonus.bonds.length * 2
  for (const key of Object.keys(bonus.damage) as TowerClass[]) bonus.damage[key] = (bonus.damage[key] ?? 0) + bonus.bonds.length * 0.04
  return bonus
}

/** 台词：按人物与场合确定性挑一句，不引入随机源，同存档每次读到的都一样。 */
export function heroLine(heroId: string, moment: 'greet' | 'battle' | 'victory' | 'defeat' | 'choice' | 'bond'): string {
  const hero = heroOf(heroId)
  const lines: Record<typeof moment, string[]> = {
    greet: [`${hero.quote}`, `我是${hero.name}，${hero.title}。这一程我来守。`],
    battle: [`${hero.name}：按${hero.passive.name}来，别乱。`],
    victory: [`链路亮了。${hero.quote}`],
    defeat: [`${hero.name}：……退回来，重新架一次。`],
    choice: [`${hero.name}：你来定，我照着做。`],
    bond: [hero.bondLine],
  }
  const pool = lines[moment]
  let h = 2166136261
  for (let i = 0; i < heroId.length; i += 1) h = Math.imul(h ^ heroId.charCodeAt(i), 16777619)
  return pool[(h >>> 0) % pool.length]
}

/**
 * 程序化立绘：几何剪影 + 学派符号 + 双色渐变 + 装饰环，全部内联 SVG。
 * 不引用任何图片文件，页面直接用 data:image/svg+xml 当 <img src>，测试也能逐字验。
 */
export function heroPortraitSvg(hero: Hero, size = 160): string {
  const s = size
  const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${s}" height="${s}" role="img" aria-label="${esc(hero.name)}·${esc(hero.title)}">`,
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hero.color}"/><stop offset="1" stop-color="${hero.shade}"/></linearGradient>`,
    `<radialGradient id="halo"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`,
    `<rect width="${s}" height="${s}" rx="14" fill="url(#bg)"/>`,
    `<circle cx="${s / 2}" cy="${s * 0.44}" r="${s * 0.32}" fill="url(#halo)"/>`,
    `<circle cx="${s / 2}" cy="${s * 0.44}" r="${s * 0.3}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.5" stroke-dasharray="4 7"/>`,
    // 肩与衣领：人物剪影
    `<path d="M${s * 0.12} ${s} Q${s * 0.16} ${s * 0.7} ${s * 0.36} ${s * 0.64} L${s * 0.64} ${s * 0.64} Q${s * 0.84} ${s * 0.7} ${s * 0.88} ${s} Z" fill="#f6f1e7" opacity=".92"/>`,
    `<path d="M${s * 0.36} ${s * 0.64} L${s / 2} ${s * 0.82} L${s * 0.64} ${s * 0.64}" fill="none" stroke="${hero.shade}" stroke-width="${s * 0.02}"/>`,
    // 头与发
    `<ellipse cx="${s / 2}" cy="${s * 0.42}" rx="${s * 0.15}" ry="${s * 0.18}" fill="#f3e2cf"/>`,
    `<path d="M${s * 0.35} ${s * 0.42} Q${s * 0.35} ${s * 0.2} ${s / 2} ${s * 0.2} Q${s * 0.65} ${s * 0.2} ${s * 0.65} ${s * 0.42} L${s * 0.65} ${s * 0.34} Q${s * 0.5} ${s * 0.29} ${s * 0.35} ${s * 0.34} Z" fill="${hero.shade}"/>`,
    // 学派符号徽记
    `<circle cx="${s * 0.78}" cy="${s * 0.24}" r="${s * 0.11}" fill="#fffdf8" stroke="${hero.color}" stroke-width="2"/>`,
    `<text x="${s * 0.78}" y="${s * 0.24}" text-anchor="middle" dominant-baseline="central" font-size="${s * 0.13}" fill="${hero.color}" font-family="serif">${esc(hero.glyph)}</text>`,
    // 名牌
    `<rect x="${s * 0.08}" y="${s * 0.86}" width="${s * 0.84}" height="${s * 0.11}" rx="6" fill="${hero.shade}" opacity=".88"/>`,
    `<text x="${s / 2}" y="${s * 0.915}" text-anchor="middle" dominant-baseline="central" font-size="${s * 0.065}" fill="#fffdf8" font-family="sans-serif">${esc(hero.name)} · ${esc(hero.title)}</text>`,
    `</svg>`,
  ].join('')
}

export function portraitUri(hero: Hero, size?: number): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(heroPortraitSvg(hero, size))
}

/**
 * R692：ComfyUI 生成的写实立绘（成年学者半身像，832×1216 出图后裁成 webp）。
 * 方头像给编队 chip / 手牌上的小圆框，竖版给剧情大图。资源走 public/heroes/，
 * 与助手形象同一套 BASE_URL 约定，部署在子路径下也不会断链。
 */
export function heroImage(hero: Hero, full = false): string {
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/'
  return `${base.replace(/\/?$/, '/')}heroes/${hero.id}${full ? '-full' : ''}.webp`
}

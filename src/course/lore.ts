/**
 * 《熵潮 · 灯塔防线》的世界观、剧情、学派、塔类与任务数据层。
 *
 * 这一层是纯数据 + 纯派生函数：不读 DOM、不联网、不引依赖。
 * 它给 `siege.ts` 提供「这一仗讲什么故事、谁是敌人、哪类塔克哪种病害、要完成什么任务」，
 * 而「每一屏知识点长成哪张塔」由 `codex.ts` 从内容包现算——故事与知识是两股绳，拧起来才是这个游戏。
 *
 * 世界观一句话：七座知识灯塔曾照亮信号大陆，十三条信道链把它们连成一张网。
 * 「熵潮」——噪声、失真、干扰、误码汇成的潮水——正在吞掉链路。你是最后的信号指挥官，
 * 手里唯一的武器，是八本书里那 780 个被讲清楚过的知识点：把它们部署成塔，一寸寸把相干性夺回来。
 */

import { TOPICS } from './concepts.ts'

export const SIEGE_TITLE = '熵潮 · 灯塔防线'
export const SIEGE_SUBTITLE = '用八本书的 780 个知识点，守住十三条信道链'
export const SIEGE_KEY = 'commlab.siege.v1'
export const SIEGE_LIMIT = 80

/** 三幕结构：13 章分进三幕，战役地图按幕分色。 */
export type Act = { id: string; name: string; epigraph: string }
export const ACTS: Act[] = [
  { id: 'act1', name: '第一幕 · 失联', epigraph: '灯塔一座接一座暗下去，先是绪论，再是频谱。' },
  { id: 'act2', name: '第二幕 · 逆潮', epigraph: '我们把调制、编码与同步重新架成防线。' },
  { id: 'act3', name: '第三幕 · 相干', epigraph: '当最后一条链路亮起，熵潮会记得相干的名字。' },
]

/** 七学派 = 八本内容包。塔的协同按学派算，图鉴按学派分组。 */
export type Faction = {
  id: string
  name: string
  short: string
  glyph: string
  color: string
  motto: string
}
export const FACTIONS: Faction[] = [
  { id: 'signals', name: '奥本海姆学派', short: '信号', glyph: '∿', color: '#2f6f6b', motto: '先看清时域，才谈得上频域' },
  { id: 'dsp', name: '程佩青学派', short: '数信', glyph: '▤', color: '#3a6ea5', motto: '量化有代价，线性相位是承诺' },
  { id: 'dsp-downey', name: 'Think DSP 学派', short: '思辨', glyph: '◎', color: '#7a5aa8', motto: '用代码想信号，用耳朵听频谱' },
  { id: 'comm', name: '樊昌信学派', short: '通信', glyph: '⇄', color: '#b5651d', motto: '从容量到误码率，一步都不能跳' },
  { id: 'circuit', name: '邱关源学派', short: '电路', glyph: '⏚', color: '#4a7a3a', motto: '一阶充电与谐振，都是时间的函数' },
  { id: 'mit6003', name: 'MIT 6.003 学派', short: '讲义', glyph: '△', color: '#a83f5a', motto: '三条曲线讲清一个系统' },
  { id: 'image', name: '冈萨雷斯学派', short: '图像', glyph: '▦', color: '#8a7040', motto: '灰度、伽马与模糊核，也是一种信道' },
  { id: 'digital-electronics', name: '侯建军学派', short: '数电', glyph: '⊞', color: '#4d6b8a', motto: '从数制到 A/D，一级一级把状态数算清' },
]

/** 六种熵潮病害 = 六种敌人频段。每种有天敌塔类，构成策略克制环。 */
export type EnemyBand = 'noise' | 'isi' | 'fade' | 'burst' | 'offset' | 'alias'

/** 行为特性（R701）：数值之外的脾气。split 死后分裂 / phase 相位护壳 / dash 突进。 */
export type EnemyTrait = 'split' | 'phase' | 'dash'

export type EnemySpec = {
  band: EnemyBand
  name: string
  short: string
  glyph: string
  color: string
  /** 图鉴里的科学落点：这病害在通信里到底指什么。 */
  desc: string
  /** 天敌塔类：被它打到吃 1.6 倍，反过来打它只有 0.62 倍。 */
  weakTo: TowerClass
  /** 基础血量与速度的相对系数，波次强度再乘上去。 */
  hp: number
  speed: number
  /** 漏过防线时扣多少相干度（基地血）。 */
  leak: number
  /** 行为特性（R701）：不填就是规规矩矩的数值怪。 */
  trait?: EnemyTrait
}

/** 六类知识塔 = 六种防御机制。 */
export type TowerClass = 'amp' | 'filter' | 'mod' | 'code' | 'sync' | 'array'

export type TowerClassSpec = {
  id: TowerClass
  name: string
  short: string
  glyph: string
  color: string
  /** 机制一句话，写在手牌与图鉴里。 */
  mechanic: string
  /** 主克哪个频段。 */
  counters: EnemyBand
}

export const TOWER_CLASSES: TowerClassSpec[] = [
  { id: 'amp', name: '放大 · 直伤', short: '放大', glyph: '▲', color: '#c0392b', mechanic: '单点高伤，射程远，专治白噪声', counters: 'noise' },
  { id: 'filter', name: '滤波 · 净化', short: '滤波', glyph: '◈', color: '#1f7a8c', mechanic: '命中减速并持续净化，压住码间串扰', counters: 'isi' },
  { id: 'mod', name: '调制 · 溅射', short: '调制', glyph: '✺', color: '#d98c1f', mechanic: '范围溅射，成群的混叠一网打尽', counters: 'alias' },
  { id: 'code', name: '编码 · 修复', short: '编码', glyph: '▣', color: '#2e7d4f', mechanic: '不追伤害，给防线回相干度、上护盾', counters: 'burst' },
  { id: 'sync', name: '同步 · 连锁', short: '同步', glyph: '⌁', color: '#7a4fb0', mechanic: '弹道在敌群间连锁跳跃，锁定频偏', counters: 'offset' },
  { id: 'array', name: '阵列 · 光环', short: '阵列', glyph: '❖', color: '#b0455f', mechanic: '自身不弱，还给相邻塔叠增益光环', counters: 'fade' },
]

/** 敌人频段 → 天敌塔类由 TOWER_CLASSES.counters 反推，避免两处写死打架。 */
export const ENEMY_BANDS: EnemySpec[] = [
  { band: 'noise', name: '白噪声潮', short: '噪声', glyph: '≋', color: '#8896a5', desc: '加性高斯白噪声，功率谱铺满整条信道，最基础的信噪比杀手。', weakTo: 'amp', hp: 1, speed: 1, leak: 1 },
  { band: 'isi', name: '码间串扰', short: '串扰', glyph: '⧉', color: '#5f7d8c', desc: '前一个码元的尾巴盖住后一个，眼图闭合、判决失准。', weakTo: 'filter', hp: 1.25, speed: 0.82, leak: 1 },
  { band: 'fade', name: '多径衰落', short: '衰落', glyph: '⌇', color: '#6b7f6a', desc: '多条路径叠出深衰落，信号忽强忽弱，最难缠的乘性干扰。', weakTo: 'array', hp: 1.5, speed: 0.9, leak: 2, trait: 'phase' },
  { band: 'burst', name: '突发误码', short: '误码', glyph: '✖', color: '#a85a4a', desc: '成串的比特翻转，靠纠错编码与交织把它拆散。', weakTo: 'code', hp: 1.1, speed: 1.35, leak: 1, trait: 'split' },
  { band: 'offset', name: '频偏失锁', short: '失锁', glyph: '↯', color: '#96703f', desc: '载波与位定时错开，星座整体旋转，锁相环是解药。', weakTo: 'sync', hp: 0.9, speed: 1.5, leak: 1, trait: 'dash' },
  { band: 'alias', name: '混叠尖峰', short: '混叠', glyph: '⋔', color: '#8c5a86', desc: '采样率不够时高频折回低频，成群涌来、单个很脆。', weakTo: 'mod', hp: 0.62, speed: 1.15, leak: 1 },
]

/** 克制倍率：天敌塔打该频段 1.6 倍；该频段抗它的「同源」塔 0.62 倍；其余 1 倍。 */
export function counterMultiplier(tower: TowerClass, band: EnemyBand): number {
  const spec = ENEMY_BANDS.find((one) => one.band === band)
  if (!spec) return 1
  if (spec.weakTo === tower) return 1.6
  // 病害对自己「同源」的概念塔有抗性：由塔类 counters 反查
  const own = TOWER_CLASSES.find((one) => one.id === tower)
  if (own && own.counters === band) return 1
  // 每个频段还抗一个相隔两位的塔类，形成环而不是一一对应
  const ring: TowerClass[] = ['amp', 'filter', 'mod', 'code', 'sync', 'array']
  const bandRing: EnemyBand[] = ['noise', 'isi', 'alias', 'burst', 'offset', 'fade']
  const ti = ring.indexOf(tower)
  const bi = bandRing.indexOf(band)
  if (ti >= 0 && bi >= 0 && ring[(bi + 3) % 6] === tower) return 0.62
  return 1
}

/** 13 章战役剧情：每章一个信道链节点、一位熵潮将领、三段文本、一个主线目标。 */
export type ChapterLore = {
  topicId: string
  act: string
  node: string
  chapterTitle: string
  epigraph: string
  intro: string[]
  victory: string
  defeat: string
  objective: string
  boss: string
  /** 这一章的敌方主频段，波次据它加权。 */
  dominant: EnemyBand
}

const LORE: ChapterLore[] = [
  {
    topicId: 'ch01', act: 'act1', node: '绪论灯塔', chapterTitle: '绪论：通信系统与基本概念',
    epigraph: '一切从「信源发出、信宿收到」这八个字开始。',
    intro: [
      '绪论灯塔是七座灯塔里最老的一座，也是第一座暗掉的。',
      '熵潮没有形状，它先抹掉了「信噪比」「带宽」「误码率」这些最基本的词。',
      '指挥官，把第一张知识卡插进基座——从这里，把相干性重新点亮。',
    ],
    victory: '绪论灯塔重新亮起。你第一次看清了潮水的边界。',
    defeat: '绪论灯塔又暗了。别急，先把基本概念重新排一遍。',
    objective: '守住绪论灯塔，别让噪声潮耗尽相干核心',
    boss: '无名之噪', dominant: 'noise',
  },
  {
    topicId: 'ch02', act: 'act1', node: '频谱栈桥', chapterTitle: '确知信号：频谱与相关',
    epigraph: '时域里纠缠的波形，在频域里各归其位。',
    intro: [
      '频谱栈桥横跨在确知信号之上，傅里叶曾在这里把每一条波形拆成谐波。',
      '熵潮把卷积与自相关搅成一团，栈桥的相位一节节错开。',
      '用放大与滤波把谱线钉回原位，别让混叠尖峰从两侧漫上来。',
    ],
    victory: '频谱归位，栈桥重新共鸣。你听见了帕塞瓦尔定理的低音。',
    defeat: '谱线散了。回到时域，再变换一次。',
    objective: '在混叠尖峰成群抵达前守住频谱栈桥',
    boss: '折谱者', dominant: 'alias',
  },
  {
    topicId: 'ch03', act: 'act1', node: '随机回廊', chapterTitle: '随机过程：白噪声与统计描述',
    epigraph: '不能预测单个样本，但能算准整片海。',
    intro: [
      '随机回廊里没有一条确定的曲线，只有均值、方差与功率谱。',
      '白噪声潮是熵潮的本尊，它铺满每一个自由度。',
      '别跟它赌单次判决——用编码塔把整片统计描述稳稳兜住。',
    ],
    victory: '平稳性回来了。各态历经的回廊重新可以通行。',
    defeat: '方差又发散了。统计描述要从头搭。',
    objective: '顶住白噪声主潮，护住随机回廊',
    boss: '高斯之主', dominant: 'noise',
  },
  {
    topicId: 'ch04', act: 'act1', node: '信道峡口', chapterTitle: '信道：衰落、多径与容量',
    epigraph: '香农给了一条上限，熵潮想把它压成零。',
    intro: [
      '信道峡口是所有链路的咽喉，多径与频率选择性衰落在这里叠成深谷。',
      '乘性干扰不像噪声那样能靠加大功率压过去，得靠阵列与分集。',
      '把阵列塔布成光环，让相邻的知识点互相撑腰。',
    ],
    victory: '峡口容量回到香农限附近。第一幕，收复。',
    defeat: '深衰落吞掉了链路。分集没架够，再试一次。',
    objective: '在深衰落里守住信道峡口的容量',
    boss: '多径之影', dominant: 'fade',
  },
  {
    topicId: 'ch05', act: 'act2', node: '调制台', chapterTitle: '模拟调制：AM / DSB / SSB / FM',
    epigraph: '把消息驮上载波，才走得远。',
    intro: [
      '调制台曾把声音驮上载波送过整片大陆，如今边带被潮水撕开。',
      '调制度、门限效应、预加重去加重，每一个词都是一门炮。',
      '用调制塔的溅射把成片的杂波一起清掉。',
    ],
    victory: '包络重新完整。逆潮，从调制台开始。',
    defeat: '门限以下，全是噪声。把增益提上来。',
    objective: '在门限效应之上守住调制台',
    boss: '边带撕裂者', dominant: 'burst',
  },
  {
    topicId: 'ch06', act: 'act2', node: '眼图哨所', chapterTitle: '数字基带传输：眼图与码间串扰',
    epigraph: '眼睛张得越大，判决越有把握。',
    intro: [
      '眼图哨所盯着每一位码元，奈奎斯特准则在这里就是城墙。',
      '码间串涌把眼睛一层层压闭，升余弦滚降是最后一根梁。',
      '滤波塔的净化能把串扰一点点擦掉。',
    ],
    victory: '眼图张开了。抽样判决再没有犹豫。',
    defeat: '眼睛闭上了。均衡器还没到位。',
    objective: '压住码间串扰，别让眼图闭合',
    boss: '闭眼者', dominant: 'isi',
  },
  {
    topicId: 'ch07', act: 'act2', node: '键控要塞', chapterTitle: '数字带通传输：2ASK / 2FSK / 2PSK',
    epigraph: '幅度、频率、相位，三种把 0 和 1 送出去的办法。',
    intro: [
      '键控要塞的每一次相干解调，都是一次和噪声的贴身肉搏。',
      '误码率曲线是这里的作战地图，星座点是阵地。',
      '同步塔的连锁能把失锁的敌人一串串拽回来。',
    ],
    victory: '判决门限稳住了。要塞的旗，是 2PSK 的相位。',
    defeat: '星座转起来了，先夺回载波同步。',
    objective: '在相干解调里守住键控要塞',
    boss: '反相将军', dominant: 'offset',
  },
  {
    topicId: 'ch08', act: 'act2', node: '星座方阵', chapterTitle: '新型数字带通：QAM 与 OFDM',
    epigraph: '一个点里塞进更多比特，一群子载波扛起整条带宽。',
    intro: [
      '星座方阵是整条链路上最密的阵地：16QAM、64QAM、OFDM 子载波层层叠叠。',
      '欧氏距离是这里的护城河，峰均比与循环前缀是软肋。',
      '这一章知识点最精，把高稀有度的卡拼成一条协同链。',
    ],
    victory: '星座各归其位，子载波重新正交。方阵亮如棋盘。',
    defeat: 'EVM 飘了，格雷码也救不回来。重整映射。',
    objective: '守住星座方阵的欧氏距离',
    boss: '峰均比巨兽', dominant: 'alias',
  },
  {
    topicId: 'ch09', act: 'act2', node: '最佳接收坞', chapterTitle: '最佳接收：匹配滤波与最大似然',
    epigraph: '在噪声里，最优不是更响，是更会听。',
    intro: [
      '最佳接收坞里没有蛮力，只有匹配滤波与最大似然判决。',
      '输出信噪比的最大值是这里的唯一信条。',
      '放大塔配编码塔，把每一次抽样都算到最值。',
    ],
    victory: '最小错误概率达成。第二幕，收复。',
    defeat: '似然比算偏了。回到先验概率。',
    objective: '用最优接收守住最佳接收坞',
    boss: '似然篡夺者', dominant: 'burst',
  },
  {
    topicId: 'ch10', act: 'act3', node: '信源闸', chapterTitle: '信源编码：率失真与压缩',
    epigraph: '说得越少，越要说得准。',
    intro: [
      '信源闸管着整片大陆的「话该怎么说」，率失真是它的天平。',
      '熵潮想让冗余与失真一起泛滥，把码率压到崩溃。',
      '编码塔的修复，是这里唯一能续上的相干度。',
    ],
    victory: '率失真的天平重新平衡。终章，开始。',
    defeat: '失真越了界。先把冗余留够。',
    objective: '守住信源闸的率失真边界',
    boss: '冗余吞噬者', dominant: 'burst',
  },
  {
    topicId: 'ch11', act: 'act3', node: '纠错长城', chapterTitle: '差错控制：汉明码与卷积码',
    epigraph: '允许出错，但不允许不知道错在哪。',
    intro: [
      '纠错长城由汉明码、卷积码与维特比译码一块块砌成。',
      '最小距离是墙高，编码增益是墙厚，自由距离是最后一道关。',
      '这是编码学派的主场，把同学派塔连成协同长链。',
    ],
    victory: '伴随式归零，所有可纠错误都被挡在墙外。',
    defeat: '错误超出了纠错能力。加长约束长度。',
    objective: '在编码增益之上守住纠错长城',
    boss: '突发误码王', dominant: 'burst',
  },
  {
    topicId: 'ch12', act: 'act3', node: '正交高地', chapterTitle: '正交编码与伪随机序列',
    epigraph: '彼此正交，就能在同一片频谱里各说各话。',
    intro: [
      '正交高地上，m 序列、沃尔什码与 CDMA 把用户分开又合起来。',
      '本原多项式与抽头是这里的密钥，扩频增益是护盾。',
      '阵列塔的光环与同步塔的连锁，能把整片高地织成一张网。',
    ],
    victory: '自相关峰值锐利如针，旁瓣沉到噪声底。',
    defeat: '正交性被破坏了。检查本原多项式。',
    objective: '守住正交高地的扩频增益',
    boss: '失序者', dominant: 'fade',
  },
  {
    topicId: 'ch13', act: 'act3', node: '相干核心', chapterTitle: '同步原理：载波、位与帧同步',
    epigraph: '当所有时钟对齐，熵潮就再无处可藏。',
    intro: [
      '相干核心是十三条链路汇聚的地方，锁相环是它的心脏。',
      '载波同步、位同步、帧同步，三层一旦全对齐，整张网就会同时亮起。',
      '最后一战：把七座灯塔、780 张知识卡，全部接到同一个时钟上。',
    ],
    victory: '捕捉、跟踪、锁定。相干核心亮起，熵潮退去。信号大陆，重归相干。',
    defeat: '失锁了。回到鉴相器，把相位差重新压回零。',
    objective: '三层同步全部达成，点亮相干核心',
    boss: '熵潮本尊', dominant: 'offset',
  },
]

/** 章节剧情按 TOPICS 顺序对齐，缺一章就报错——不让剧情与词表悄悄脱节。 */
export const CHAPTER_LORE: ChapterLore[] = TOPICS.map((topic) => {
  const lore = LORE.find((one) => one.topicId === topic.topicId)
  if (!lore) throw new Error(`剧情缺章：${topic.topicId}`)
  return { ...lore, chapterTitle: topic.title }
})

export function chapterLore(topicId: string): ChapterLore {
  return CHAPTER_LORE.find((one) => one.topicId === topicId) ?? CHAPTER_LORE[0]
}

/** 序章对话：三条，打字机逐句放。 */
export type DialogueLine = { who: string; side: 'left' | 'right'; text: string }
export const PROLOGUE: DialogueLine[] = [
  { who: '旁白', side: 'left', text: '信号大陆曾有七座知识灯塔，由十三条信道链连成一张网。' },
  { who: '旁白', side: 'left', text: '后来「熵潮」来了——噪声、失真、误码、失锁，把链路一寸寸吞掉。' },
  { who: '灯塔守望者', side: 'right', text: '指挥官，八本书还在。780 个知识点，就是 780 座能重新点亮的塔。' },
  { who: '灯塔守望者', side: 'right', text: '从绪论灯塔开始，把相干性，一寸一寸夺回来。' },
]

/** 尾声：通关 13 章后。 */
export const EPILOGUE: DialogueLine[] = [
  { who: '旁白', side: 'left', text: '十三条链路全部亮起，七座灯塔的光第一次汇到同一处。' },
  { who: '灯塔守望者', side: 'right', text: '熵潮没有消失，它只是又退回了噪声底——知识还在，就能一直守下去。' },
]

/** 任务种类：主线（每章通关）、支线（打法约束）、挑战（硬指标）。 */
export type MissionKind = 'main' | 'side' | 'challenge'
export type Mission = {
  id: string
  title: string
  desc: string
  kind: MissionKind
  /** 奖励星尘（结算加成）。 */
  reward: number
}

/** 每章三条任务：主线固定，支线/挑战按章号从池子里现算，13 章不重样。 */
const SIDE_POOL = [
  '部署覆盖三个不同学派的塔，凑出学派协同',
  '在知识检定里答对至少一题，并成功释放一次主动技能',
  '全程不上编码塔，靠伤害硬清所有波次',
  '把一张塔升到三级，看它的现算读数涨多少',
  '让 2 格内的阵列塔与放大塔叠出光环增益',
  '用天敌克制累计命中 6 次以上',
  '在剩余相干度 ≥ 80% 时进入最后一波',
  '部署覆盖四个不同学派的塔，组成联合防线',
  '连续三次知识检定全对，触发连击加成',
  '出售过一座塔，并累计部署 2 张塔',
  '前三波不漏过任何敌人',
  '用连锁塔一次跳到 4 个目标',
  '点亮本章三种以上不同塔类',
]
const CHALLENGE_POOL = [
  '剩余相干度 ≥ 90%',
  '知识检定正确率 100%（至少答 2 题）',
  '波次全清且核心零漏过',
  '达成 5 连击以上的连锁',
  '全程不使用主动技能',
  '用不超过 6 张塔通关',
  '天敌克制命中 ≥ 20 次',
  '三星通关本章',
]

export function chapterMissions(topicId: string): Mission[] {
  const index = Math.max(0, TOPICS.findIndex((one) => one.topicId === topicId))
  return [
    {
      id: `${topicId}-main`,
      title: chapterLore(topicId).objective,
      desc: '守住相干核心，清完本章全部波次',
      kind: 'main',
      reward: 2,
    },
    {
      id: `${topicId}-side`,
      title: SIDE_POOL[index % SIDE_POOL.length],
      desc: '支线：换一种打法，也能赢',
      kind: 'side',
      reward: 1,
    },
    {
      id: `${topicId}-challenge`,
      title: CHALLENGE_POOL[index % CHALLENGE_POOL.length],
      desc: '挑战：给老练的指挥官',
      kind: 'challenge',
      reward: 1,
    },
  ]
}

/** 跨章成就：进度由 siege.ts 的战报汇总纯函数判定。 */
export type Achievement = { id: string; name: string; desc: string; glyph: string }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-light', name: '第一缕相干', desc: '通关任意一章', glyph: '✦' },
  { id: 'seven-books', name: '七塔同盟', desc: '单局部署覆盖七个学派', glyph: '❖' },
  { id: 'all-classes', name: '六艺俱全', desc: '单局用上六类知识塔', glyph: '✺' },
  { id: 'perfect-quiz', name: '对答如流', desc: '单局知识检定全对且不少于 3 次', glyph: '◎' },
  { id: 'no-leak', name: '滴水不漏', desc: '单局零漏过通关', glyph: '⛨' },
  { id: 'flawless', name: '完好如初', desc: '剩余相干度 100% 通关', glyph: '✧' },
  { id: 'chain-master', name: '连锁宗师', desc: '达成 6 连击以上', glyph: '⌁' },
  { id: 'half-continent', name: '半壁光复', desc: '累计通关 7 章', glyph: '◐' },
  { id: 'coherent', name: '重归相干', desc: '通关全部 13 章', glyph: '✵' },
  { id: 'codex-full', name: '图鉴大成', desc: '图鉴里检视过 100 张知识卡', glyph: '▤' },
]

/** 波次数与每波敌人数：章号越靠后越硬，13 章 8→12 波，纯函数现算。 */
export function waveCount(topicId: string): number {
  const index = Math.max(0, TOPICS.findIndex((one) => one.topicId === topicId))
  return 8 + Math.floor(index / 4)
}

export function waveSize(topicId: string, wave: number): number {
  const index = Math.max(0, TOPICS.findIndex((one) => one.topicId === topicId))
  return 5 + wave + Math.floor(index / 3)
}

/** 阵营/塔类/频段的查表小工具，页面与引擎共用。 */
export function factionOf(id: string): Faction {
  return FACTIONS.find((one) => one.id === id) ?? FACTIONS[0]
}
export function towerClassOf(id: TowerClass): TowerClassSpec {
  return TOWER_CLASSES.find((one) => one.id === id) ?? TOWER_CLASSES[0]
}
export function enemyBandOf(band: EnemyBand): EnemySpec {
  return ENEMY_BANDS.find((one) => one.band === band) ?? ENEMY_BANDS[0]
}

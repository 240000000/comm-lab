/**
 * 知识点：比「章」再细一层的入口。
 *
 * 一章一屏能讲清一个道理，但教材里一章往往分五六节。R150 起把入口从「每章两档」
 * 扩成「每节一屏」：一条注册项就是一份完整配置——一句疑问句、一组真参数、一个
 * 调得出来的反例，和章那层是同一套判据（能调出反例才算仿真，只能看就是动画）。
 *
 * 两条硬规矩：
 * 1. `params` 与 `failParams` 必须是该章真有的参数键（多一个字就是静默落回默认档，
 *    这是第 5、10、13 章都栽过的坑），测试里逐条比对 `chapter.params`；知识点自己的
 *    滑块走 `controls`，不进章参数表，这样「每屏 2 到 4 个参数」那条断言才不会被撑破。
 * 2. `status: 'model'` 表示「配置齐了、模型还没写」，此时不进任何入口——注册表里
 *    躺着的是待办清单，不是假装能点的按钮。执行对话补完 compute 分支后改成 'ready'，
 *    测试会立刻要求它「默认档不 failed、反例档 failed」，过不了就翻不回来。
 */
import {
  chapterByNo,
  KNOWLEDGE_CONTROLS,
  type CourseParam,
  type KnowledgeModelKind,
} from "../core/course.ts";

/** 'ready' 能点开；'model' 只有元数据，等模型补齐。 */
export type KnowledgeStatus = "ready" | "model";

export type KnowledgePoint = {
  /** 地址栏里的 `kp=`，形如 `6-isi`：章号 + 短名，跨章不重复即可。 */
  id: string;
  /** 属于哪一章：路由与面板分组都靠它。 */
  no: number;
  /** 面板与按钮上的名字，短到能塞进一行。 */
  title: string;
  /** 这一屏开头那句疑问句，与章那层同一写法。 */
  question: string;
  /** 打开就是这组参数：必须是「站得住」的那一档。 */
  params: Record<string, number>;
  /** 「让它失效」按钮跳到的反例档。 */
  failParams: Record<string, number>;
  /** 反例该让哪个读数怎么变，一句实话，验收时对着它看。 */
  failNote: string;
  status: KnowledgeStatus;
  /** 有专属物理模型的知识点带这一项：没有就走章那层的 compute。 */
  model?: KnowledgeModelKind;
  /** 专属模型自己的滑块（不出现在章参数表里）。 */
  controls?: CourseParam[];
};

/**
 * 第 2 章「确知信号」：一条波形能在图上算出来的东西——能量、功率、谱密度、
 * 自相关、时宽带宽、旁瓣、谱线、卷积。八条都能调反例：口径用错、单位写错、
 * 或者干脆把物理关系记反（窄脉冲更费带宽）。
 */
const CH2: KnowledgePoint[] = [
  {
    id: "2-energy",
    no: 2,
    title: "能量该按 |X|² 加还是按 |X| 加",
    question: "同一段脉冲，能量从时域算和从频域算为什么必须相等？",
    params: { tau: 1.5, shape: 0, ebasis: 0 },
    failParams: { ebasis: 1 },
    failNote:
      "把 |X| 当功率谱相加，能量只剩 0.080，比真值 1.500 少 94.7%——帕塞瓦尔要的是平方。",
    status: "ready",
    model: "sig-energy",
    controls: KNOWLEDGE_CONTROLS["sig-energy"],
  },
  {
    id: "2-power",
    no: 2,
    title: "平均功率要除以什么",
    question: "周期信号的平均功率，为什么换多长的窗都不变？",
    params: { tau: 1.5, shape: 0, pbasis: 0 },
    failParams: { pbasis: 1 },
    failNote: "不除窗长，窗内 3.000 就被当成功率，比真值 0.375 大 8 倍。",
    status: "ready",
    model: "sig-power",
    controls: KNOWLEDGE_CONTROLS["sig-power"],
  },
  {
    id: "2-psd",
    no: 2,
    title: "能量谱与功率谱密度差一项",
    question: "同一个 |X|²，凭什么有时叫能量谱、有时叫功率谱密度？",
    params: { tau: 1.5, shape: 0, psdbasis: 0 },
    failParams: { psdbasis: 1 },
    failNote:
      "功率谱不除周期，峰值 2.25 和能量谱一模一样，本该差的 6.02 dB 没了。",
    status: "ready",
    model: "sig-psd",
    controls: KNOWLEDGE_CONTROLS["sig-psd"],
  },
  {
    id: "2-auto",
    no: 2,
    title: "自相关从哪个谱反变换",
    question: "自相关与功率谱互为傅氏对，那反变换该喂 |X|² 还是 |X|？",
    params: { tau: 1.5, shape: 0, abasis: 0 },
    failParams: { abasis: 1 },
    failNote: "用 |X| 反变换，R(0) 只剩 2.559，峰值跑偏、曲线也不再左右对称。",
    status: "ready",
    model: "sig-auto",
    controls: KNOWLEDGE_CONTROLS["sig-auto"],
  },
  {
    id: "2-narrow",
    no: 2,
    title: "窄脉冲是省带宽还是费带宽",
    question: "把脉冲做窄一点，占的带宽会跟着窄吗？",
    params: { tau: 1.5, shape: 0 },
    failParams: { tau: 0.2 },
    failNote:
      "脉宽压到 0.2 ms，主瓣从 0.38 kHz 撑到 2.13 kHz：窄脉冲更费带宽。",
    status: "ready",
    model: "sig-narrow",
    controls: KNOWLEDGE_CONTROLS["sig-narrow"],
  },
  {
    id: "2-sidelobe",
    no: 2,
    title: "想压旁瓣得换形状",
    question: "旁瓣压不下去，是不是把幅度调小就行？",
    params: { tau: 1.5, shape: 1 },
    failParams: { shape: 0 },
    failNote: "矩形脉冲第一旁瓣只压到 −12.9 dB，邻道一有信号就漏进来。",
    status: "ready",
    model: "sig-sidelobe",
    controls: KNOWLEDGE_CONTROLS["sig-sidelobe"],
  },
  {
    id: "2-line",
    no: 2,
    title: "谱线隔多远一根",
    question: "周期信号的谱为什么是一根根线，间隔由什么决定？",
    params: { tau: 1.5, shape: 0, tbasis: 0 },
    failParams: { tbasis: 1 },
    failNote:
      "毫秒当秒算，谱线间隔写成 250.0 kHz，比真值 0.250 kHz 大 1000 倍。",
    status: "ready",
    model: "sig-line",
    controls: KNOWLEDGE_CONTROLS["sig-line"],
  },
  {
    id: "2-conv",
    no: 2,
    title: "卷积把宽度怎么样",
    question: "两个一样宽的矩形卷起来，结果有多宽？",
    params: { tau: 1.5, shape: 0, cbasis: 0 },
    failParams: { cbasis: 1 },
    failNote: "按宽度相乘算成 2.3 ms，实际卷积出来宽 3.0 ms——宽度是相加的。",
    status: "ready",
    model: "sig-conv",
    controls: KNOWLEDGE_CONTROLS["sig-conv"],
  },
  {
    id: "2-sine",
    no: 2,
    title: "正弦的谱只有两根线",
    question: "一根正弦信号的频谱长什么样，和脉冲串差在哪儿？",
    params: { kpsw: 0, kpsa: 6, kpsf: 2, kpst: 0.5, kpsp: 1 },
    failParams: { kpsw: 0, kpsa: 6, kpsf: 2.5, kpst: 0.5, kpsp: 1 },
    failNote:
      "f0 = 2.5 kHz 而 T = 1 ms，f0·T = 2.5 不是整数：谱线落在 1/T 的整数倍之间，这根正弦接不回一个周期。",
    status: "ready",
    model: "signal-spectrum",
    controls: KNOWLEDGE_CONTROLS["signal-spectrum"],
  },
  {
    id: "2-pulse",
    no: 2,
    title: "谱线间隔由周期定",
    question: "周期矩形脉冲串的谱线间隔和包络第一零点各由什么决定？",
    params: { kpsw: 1, kpsa: 6, kpsf: 2, kpst: 0.4, kpsp: 2 },
    failParams: { kpsw: 1, kpsa: 6, kpsf: 2, kpst: 2, kpsp: 1.5 },
    failNote:
      "脉宽 2.0 ms 比周期 1.5 ms 还长，占空比 1.33 > 1：这串脉冲画不出来，包络公式也就不成立。",
    status: "ready",
    model: "signal-spectrum",
    controls: KNOWLEDGE_CONTROLS["signal-spectrum"],
  },
];

/**
 * 第 6 章先拆五条。其中三条（频谱、均衡抽头、部分响应）在 R152 补上了物理模型：
 * 它们各自带 `model` 与 `controls`，点开时走 `computeKnowledgePoint`——章那层的
 * `computeEye` 一字未动，老入口 `?no=6&preset=b` 的 1.24 / 0.193 因此不变。
 */
/* ---------- 第 1 章：绪论。八条全是「概念本身能不能算」的具体化 ---------- */
const CH1: KnowledgePoint[] = [
  {
    id: "1-sample",
    no: 1,
    title: "平均信息量要多少样本",
    question: "平均信息量是算出来的还是量出来的，样本少的时候它准吗？",
    params: { p: 0.125, sample: 2, basis: 0 },
    failParams: { p: 0.01, sample: 0, basis: 0 },
    failNote:
      "稀有事件只有 1%、样本又只有 1 千，相对标准误顶到 26%，测出来的平均在真值附近大幅晃动",
    status: "ready",
    model: "info-sample",
    controls: KNOWLEDGE_CONTROLS["info-sample"],
  },
  {
    id: "1-entropy",
    no: 1,
    title: "熵到不了 log₂M",
    question: "符号数加到 16，熵就能顶到 4 bit 吗？",
    params: { sym: 1, p: 0.25 },
    failParams: { sym: 1, p: 0.9 },
    failNote: "主符号占到 90%，熵从 2.000 掉到 0.63，只剩等概上限的 31%",
    status: "ready",
    model: "entropy-peak",
    controls: KNOWLEDGE_CONTROLS["entropy-peak"],
  },
  {
    id: "1-mutual",
    no: 1,
    title: "误码一半就没信息",
    question: "交叉概率到了 0.5，收到的东西还能告诉你发了什么吗？",
    params: { q: 0.01 },
    failParams: { q: 0.5 },
    failNote: "交叉概率拉到 0.50，条件熵顶到 1 bit，互信息归零，观察等于没观察",
    status: "ready",
    model: "bsc-mutual",
    controls: KNOWLEDGE_CONTROLS["bsc-mutual"],
  },
  {
    id: "1-nyquist",
    no: 1,
    title: "带宽至少是符号率一半",
    question: "每秒想传 8 千个码元，至少要留多宽的频带？",
    params: { rate: 8, bw: 8 },
    failParams: { rate: 8, bw: 2 },
    failNote:
      "带宽压到 2 kHz，只有 Rs/2 = 4 kHz 的一半，余量变成 −2 kHz，码元尾巴必然叠上来",
    status: "ready",
    model: "nyquist-band",
    controls: KNOWLEDGE_CONTROLS["nyquist-band"],
  },
  {
    id: "1-snr",
    no: 1,
    title: "S/N 与 Eb/N0 差多少",
    question: "同一个链路，为什么两种信噪比读数能差出 6 dB？",
    params: { snr: 10, bw: 64, rate: 16, unit: 0 },
    failParams: { snr: 10, bw: 64, rate: 16, unit: 1 },
    failNote:
      "口径切成「直接当每比特」，读数停在 10.0 dB，比换算值 16.0 dB 少 6.0 dB",
    status: "ready",
    model: "snr-unit",
    controls: KNOWLEDGE_CONTROLS["snr-unit"],
  },
  {
    id: "1-quant",
    no: 1,
    title: "量化位数定死信噪比",
    question: "采样采得再准，量化位数少了会不会白搭？",
    params: { bits: 12 },
    failParams: { bits: 6 },
    failNote:
      "位数从 12 降到 6，理论 SQNR 从 74.0 dB 掉到 37.9 dB，台阶高从 0.00049 涨到 0.03125",
    status: "ready",
    model: "quant-ceiling",
    controls: KNOWLEDGE_CONTROLS["quant-ceiling"],
  },
  {
    id: "1-capacity",
    no: 1,
    title: "速率不能超过容量",
    question: "带宽和信噪比都够，速率是不是就能随便提？",
    params: { bw: 64, snr: 20, rate: 100 },
    failParams: { bw: 64, snr: 20, rate: 496 },
    failNote:
      "速率提到 496 kb/s，超出容量 426 kb/s 共 70 kb/s，香农说这速率不可能无差错",
    status: "ready",
    model: "shannon-limit",
    controls: KNOWLEDGE_CONTROLS["shannon-limit"],
  },
  {
    id: "1-rate",
    no: 1,
    title: "快是用能量换的",
    question: "功率不变，传快十几倍，误码率会涨到什么程度？",
    params: { snr: 10, bw: 64, rate: 64 },
    failParams: { snr: 10, bw: 64, rate: 1024 },
    failNote:
      "速率从 64 提到 1024 kb/s，每比特信噪比掉到 −2.0 dB，误码率涨到 10⁻¹ 量级",
    status: "ready",
    model: "rate-ber",
    controls: KNOWLEDGE_CONTROLS["rate-ber"],
  },
];

const CH6: KnowledgePoint[] = [
  {
    id: "6-spec",
    no: 6,
    title: "基带信号的频谱",
    question: "滚降压到最小，带宽是省了，可旁瓣还压得住吗？",
    params: {
      alpha: 0.35,
      eyeSnrDb: 20,
      multipath: 0,
      timing: 0,
      symbolRate: 10,
    },
    failParams: {
      alpha: 0.05,
      eyeSnrDb: 20,
      multipath: 0,
      timing: 0,
      symbolRate: 10,
    },
    failNote: "滚降趋近 0 时频谱边沿变成刀切，第一旁瓣掉不下去",
    model: "spectrum",
    controls: KNOWLEDGE_CONTROLS.spectrum,
    status: "ready",
  },
  {
    id: "6-isi",
    no: 6,
    title: "码间串扰",
    question: "采样时刻偏 0.1 个码元，相邻码元还分得开吗？",
    params: { alpha: 0.5, eyeSnrDb: 20, multipath: 0, timing: 0.1 },
    failParams: { alpha: 0.5, eyeSnrDb: 20, multipath: 0, timing: 0.45 },
    failNote: "偏到 0.45 个码元，眼图整个闭上、峰值 ISI 冲到 0.82",
    status: "ready",
  },
  {
    id: "6-eye",
    no: 6,
    title: "眼图",
    question: "信噪比掉到 4 dB，眼高还剩多少？",
    params: { alpha: 0.35, eyeSnrDb: 20, multipath: 0, timing: 0 },
    failParams: { alpha: 0.35, eyeSnrDb: 4, multipath: 0, timing: 0 },
    failNote: "噪声把眼图糊成一片，眼高从 1.70 跌到 0.30",
    status: "ready",
  },
  {
    id: "6-eq",
    no: 6,
    title: "均衡",
    question: "抽头只剩 1 个的时候，多径拖尾还压得住吗？",
    params: {
      alpha: 0.35,
      eyeSnrDb: 20,
      multipath: 1,
      timing: 0,
      echo: 0.6,
      taps: 5,
    },
    failParams: {
      alpha: 0.35,
      eyeSnrDb: 20,
      multipath: 1,
      timing: 0,
      echo: 0.6,
      taps: 1,
    },
    failNote: "抽头不够长，拖尾越过抽头长度后均衡反而不动",
    model: "equalizer",
    controls: KNOWLEDGE_CONTROLS.equalizer,
    status: "ready",
  },
  {
    id: "6-pr",
    no: 6,
    title: "部分响应",
    question: "拿带宽换码率，噪声被放大几倍？",
    params: { alpha: 0.5, eyeSnrDb: 20, multipath: 0, timing: 0, response: 0 },
    failParams: {
      alpha: 0.5,
      eyeSnrDb: 20,
      multipath: 0,
      timing: 0,
      response: 3,
    },
    failNote: "变坏档把峰值压到 0、噪声放大 2.45 倍，「不归零」的代价一次全付",
    model: "partial-response",
    controls: KNOWLEDGE_CONTROLS["partial-response"],
    status: "ready",
  },
  {
    id: "6-linecode",
    no: 6,
    title: "码型与长连零",
    question: "一长串 0 传过去，收端的位定时从哪儿来？",
    params: { lcode: 1 },
    failParams: { lcode: 0 },
    failNote:
      "AMI 遇到 7 个连零，中间一段电平一直是 0、没有跳变可用，位定时会漂",
    model: "line-code",
    controls: KNOWLEDGE_CONTROLS["line-code"],
    status: "ready",
  },
  {
    id: "6-longzero",
    no: 6,
    title: "一串长连零怎么传",
    question: "序列 1011000000000101 用 AMI 传，中间 9 个连零会不会把位定时饿死？换成 HDB3 又变成什么样？",
    params: { kpbw: 45061, kpbwl: 16, kpbc: 1, kpbcd: 0, kpbbr: 2400 },
    failParams: { kpbc: 0 },
    failNote:
      "AMI 碰上 9 个连零，中间九个码元全是 0 电平、一次跳变都没有，收端抽不出位定时",
    model: "linecode-waveform",
    controls: KNOWLEDGE_CONTROLS["linecode-waveform"],
    status: "ready",
  },
  {
    id: "6-nyquist",
    no: 6,
    title: "奈奎斯特上限",
    question: "给定带宽 B，符号率最多能顶到多少？",
    params: { kpb: 4, kpbaud: 8 },
    failParams: { kpb: 2, kpbaud: 8 },
    failNote:
      "带宽压到 2 kHz 还硬送 8 kBd，越界那部分只能让相邻码元的拖尾落进采样点",
    model: "nyquist-isi",
    controls: KNOWLEDGE_CONTROLS["nyquist-isi"],
    status: "ready",
  },
  {
    id: "6-antinoise",
    no: 6,
    title: "单极性与双极性",
    question: "同样传一个比特，单极性为什么更怕噪声？",
    params: { kpebn0: 13, kpbase: 0 },
    failParams: { kpebn0: 13, kpbase: 1 },
    failNote:
      "门限挪到 A/2 后判决距离只剩一半，同一条曲线上要 13.5 dB 才能压到 1e−6",
    model: "baseband-ber",
    controls: KNOWLEDGE_CONTROLS["baseband-ber"],
    status: "ready",
  },
];

/**
 * 第 7 章（数字带通传输）的登记表。
 *
 * 只有「相位误差的代价」这条能直接用章里现成的 `computeBandpass` 立住：
 * 它的 failed 判据是 `scheme !== 1 && phaseDeg >= 40 && |gainDb| < 0.5`，
 * 所以默认档不红、相位偏到 45° 必红。其余四条要带宽/频带利用率、单极性代价、
 * 差分译码这类现成读数里没有的量，先登记 `model`，补完 compute 再翻 `ready`。
 */
const CH7: KnowledgePoint[] = [
  {
    id: "6-shape",
    no: 6,
    title: "过零点间距决定能传多快",
    question: "理想低通 H(ω) 截止频率 B = 10 kHz，码元间隔 T = 50 μs，问第一过零点在哪、最大无 ISI 码元速率是多少？",
    params: { kpbbh: 0, kpbbb: 10, kpbba: 0, kpbbt: 50 },
    failParams: { kpbbt: 40 },
    failNote: "T 压到 40 μs，速率 25 kBd 超过理想低通撑得住的 20 kBd：过零点间距对不上，相邻码元压进采样点，眼图闭上。",
    model: "baseband-response",
    controls: KNOWLEDGE_CONTROLS["baseband-response"],
    status: "ready",
  },
  {
    id: "6-rolloff",
    no: 6,
    title: "无 ISI 速率的上限",
    question: "升余弦 H(ω)，B = 10 kHz、滚降 α = 0.5，码元间隔 T = 100 μs，问最大无 ISI 速率与当前余量？",
    params: { kpbbh: 2, kpbbb: 10, kpbba: 0.5, kpbbt: 100 },
    failParams: { kpbbh: 2, kpbbb: 10, kpbba: 0.5, kpbbt: 70 },
    failNote: "T 压到 70 μs，速率 14.29 kBd 超过升余弦的 13.33 kBd（2B/(1+α)）：滚降多花的带宽在这里变成速率上限。",
    model: "baseband-response",
    controls: KNOWLEDGE_CONTROLS["baseband-response"],
    status: "ready",
  },
  {
    id: "7-band",
    no: 7,
    title: "带宽与频带利用率",
    question: "同样的比特率，2FSK 为什么占两倍带宽？",
    params: { scheme: 0, ebn0Db: 8, phaseDeg: 0, symbolRateBd: 10 },
    failParams: { scheme: 1, ebn0Db: 8, phaseDeg: 0, symbolRateBd: 10 },
    failNote: "FSK 两条支路各占 2Rb，频带利用率直接砍半",
    model: "band-width",
    controls: KNOWLEDGE_CONTROLS["band-width"],
    status: "ready",
  },
  {
    id: "7-rolloff",
    no: 7,
    title: "信道带宽够不够用",
    question:
      "比特率 4800 b/s，用 M = 4、α = 0.5 的 MPSK，要占多宽的频带？α 拉到 1 呢？",
    params: { kpbwrb: 4800, kpbwm: 4, kpbwa: 0.5, kpbwch: 4000 },
    failParams: { kpbwa: 1 },
    failNote:
      "α = 1 时带宽从 3600 Hz 涨到 4800 Hz，4000 Hz 的信道塞不下，多出 800 Hz。",
    model: "bw-rolloff",
    controls: KNOWLEDGE_CONTROLS["bw-rolloff"],
    status: "ready",
  },
  {
    id: "7-ask",
    no: 7,
    title: "单极性的 3 dB",
    question: "同样的 Eb/N0，2ASK 为什么比 2PSK 差 3 dB？",
    params: { scheme: 0, ebn0Db: 8, phaseDeg: 0, thresholdShift: 0 },
    failParams: { scheme: 0, ebn0Db: 8, phaseDeg: 0, thresholdShift: 0.2 },
    failNote: "单极性判决门限吊在 A/2，噪声方差减半的便宜占不到，3 dB 白丢",
    model: "band-ask",
    controls: KNOWLEDGE_CONTROLS["band-ask"],
    status: "ready",
  },
  {
    id: "7-gain",
    no: 7,
    title: "相对 2FSK 的增益",
    question: "2PSK 省下的 3.01 dB 是怎么算出来的？",
    params: { scheme: 2, ebn0Db: 8, phaseDeg: 0 },
    failParams: { scheme: 1, ebn0Db: 8, phaseDeg: 0 },
    failNote: "切到 FSK 基准，增益归零：两条曲线落在同一条 Q(√γ) 上",
    model: "band-gain",
    controls: KNOWLEDGE_CONTROLS["band-gain"],
    status: "ready",
  },
  {
    id: "7-diffcode",
    no: 7,
    title: "差分码与相位差",
    question: "绝对码 011010 送进 2DPSK，差分码 b_n 是什么？为什么收端只认相位差就不怕载波反相？",
    params: { kpbw: 26, kpbwl: 6, kpbc: 3, kpbcd: 0, kpbbr: 1200 },
    failParams: { kpbc: 3, kpbcd: 1 },
    failNote:
      "改回绝对编码就退化成 2PSK：收端载波一反过来，0 和 π 分不清，整段数据全反",
    model: "linecode-waveform",
    controls: KNOWLEDGE_CONTROLS["linecode-waveform"],
    status: "ready",
  },
  {
    id: "7-power",
    no: 7,
    title: "链路预算：功率掉在哪儿",
    question: "发射 30 dBm、两端天线各 10 dBi、2 GHz 传 10 km，接收机还剩多少功率，够不够解调？载波 A = 10 V 时的功率又是多少？",
    params: { kplpt: 30, kpla: 10, kplgt: 10, kplgr: 10, kplf: 2, kpld: 10, kplt: 290, kplb: 100, kplnf: 2 },
    failParams: { kpld: 40000 },
    failNote:
      "距离拉到 40000 km，自由空间损耗多出 72 dB，接收功率掉到 −140 dBm 上下，载噪比连 10 dB 门限都够不着",
    model: "power-link",
    controls: KNOWLEDGE_CONTROLS["power-link"],
    status: "ready",
  },
  {
    id: "7-phase",
    no: 7,
    title: "相位误差的代价",
    question: "相位参考错了 40°，那 3 dB 还剩多少？",
    params: { scheme: 2, ebn0Db: 8, phaseDeg: 0 },
    failParams: { scheme: 2, ebn0Db: 8, phaseDeg: 45 },
    failNote: "cos 45° 的平方只剩 0.5，3 dB 优势被吃光、曲线和 2FSK 打平",
    status: "ready",
  },
  {
    id: "7-dpsk",
    no: 7,
    title: "差分的代价",
    question: "省掉相干载波，2DPSK 要多付几 dB？",
    params: { scheme: 3, ebn0Db: 8, phaseDeg: 0 },
    failParams: { scheme: 3, ebn0Db: 2, phaseDeg: 0 },
    failNote: "差分译码把错误成对扩散，低信噪比下实测点整条偏离理论曲线",
    model: "band-dpsk",
    controls: KNOWLEDGE_CONTROLS["band-dpsk"],
    status: "ready",
  },
  {
    id: "7-coherent",
    no: 7,
    title: "相干与非相干",
    question: "省掉载波恢复换成包络检波，代价是几个 dB？",
    params: { kpebn0: 13, kpdet: 0 },
    failParams: { kpebn0: 13, kpdet: 1 },
    failNote: "非相干在 13 dB 时误码率 2.32e−5，追平相干要多花 0.71 dB",
    model: "coherent-gap",
    controls: KNOWLEDGE_CONTROLS["coherent-gap"],
    status: "ready",
  },
  {
    id: "7-mfsk",
    no: 7,
    title: "MFSK 的带宽账",
    question: "多进制多占的带宽，到底换来了什么？",
    params: { kpm: 0, kpbit: 10 },
    failParams: { kpm: 3, kpbit: 10 },
    failNote:
      "16FSK 的占用带宽是 2FSK 的两倍（M·Rs/2 随 M 涨），频率资源紧时这条路走不通",
    model: "mfsk-band",
    controls: KNOWLEDGE_CONTROLS["mfsk-band"],
    status: "ready",
  },
  {
    id: "7-qpsk",
    no: 7,
    title: "QPSK 的功率标价",
    question: "同带宽塞两倍比特，为什么不算白拿？",
    params: { kpebn0: 10, kpqbasis: 0 },
    failParams: { kpebn0: 10, kpqbasis: 1 },
    failNote: "把 QPSK 每比特能量当成和 2PSK 一样，就漏掉了 3.01 dB 的功率代价",
    model: "qpsk-gap",
    controls: KNOWLEDGE_CONTROLS["qpsk-gap"],
    status: "ready",
  },
  {
    id: "7-pe",
    no: 7,
    title: "给定 Eb/N0，误码率是这么多",
    question:
      "Eb/N0 = 11 dB 时 2PSK 的理论误码率是多少？要压到 1e−5 还差几 dB？",
    params: { kpebn0: 11, kptarget: -5 },
    failParams: { kpebn0: 8 },
    failNote: "8 dB 时误码率 1.91e−4，比目标 1e−5 差 1.59 dB 才够。",
    status: "ready",
    model: "ber-answer",
    controls: KNOWLEDGE_CONTROLS["ber-answer"],
  },
  {
    id: "7-threshold",
    no: 7,
    title: "先验一变，门限就得挪开中点",
    question:
      "OOK 相干接收，发「1」的概率 0.9、幅度 2 V、噪声 0.3 V，最佳判决门限是多少伏？",
    params: { kpooka: 2, kpooks: 0.3, kpookp: 0.5 },
    failParams: { kpooka: 2, kpooks: 0.3, kpookp: 0.9 },
    failNote:
      "P(1)=0.9 时最佳门限掉到 0.901 V，仍按中点 1 V 判，误码率从 2.46e−4 涨到 4.29e−4，白付 1.75 倍。",
    status: "ready",
    model: "ook-threshold",
    controls: KNOWLEDGE_CONTROLS["ook-threshold"],
  },
  {
    id: "7-phases",
    no: 7,
    title: "QPSK 的四个相位怎么排",
    question:
      "8 位比特 10110001 按格雷映射送进 QPSK，四个符号的相位依次是多少？",
    params: { kppmb: 177, kppmm: 0, kppmg: 1 },
    failParams: { kppmb: 177, kppmm: 0, kppmg: 0 },
    failNote:
      "自然映射时 10 与 11 的相位挨着、编码却差两位：判错一位就从 270° 跳到对角。格雷映射把相邻相位排成只差一位。",
    status: "ready",
    model: "phase-map",
    controls: KNOWLEDGE_CONTROLS["phase-map"],
  },
];

/**
 * 第 8 章拆五条。`computeQam` 的判红条件是 `mod === 3 && theoryBer > 0.01`，
 * 所以能直接用现成 compute 立住的只有「阶数越高越脆」与「256QAM 的余量」两条；
 * 滚降、每阶代价、抽样偏离三条各缺一个读数，先登记 `model` 等补模型。
 */
const CH8: KnowledgePoint[] = [
  {
    id: "8-fragile",
    no: 8,
    title: "阶数越高越脆",
    question: "同样的 12 dB，16QAM 还行，256QAM 为什么就崩了？",
    params: { mod: 1, ebn0Db: 12, alpha: 0.35 },
    failParams: { mod: 3, ebn0Db: 12, alpha: 0.35 },
    failNote: "同样的 C/N 摊到 256 个点上，每个点只分到 1/16 的判决距离",
    status: "ready",
  },
  {
    id: "8-headroom",
    no: 8,
    title: "256QAM 的余量",
    question: "256QAM 要把 Eb/N0 抬到多少才撑得住？",
    params: { mod: 3, ebn0Db: 20, alpha: 0.35 },
    failParams: { mod: 3, ebn0Db: 12, alpha: 0.35 },
    failNote: "抬回 12 dB，误码率从 5.05e-4 掉到 5.20e-2，星座点开始互相串门",
    status: "ready",
  },
  {
    id: "8-rolloff",
    no: 8,
    title: "滚降换带宽",
    question: "滚降系数从 0.35 压到 0.05，省下来的带宽真能省下来吗？",
    params: { mod: 1, ebn0Db: 12, alpha: 0.35 },
    failParams: { mod: 1, ebn0Db: 12, alpha: 0.05 },
    failNote:
      "α 压到 0.05：理论只要 10.5 kHz，实做出来 14.1 kHz，超出 15% 的频谱模板",
    model: "qam-bandwidth",
    controls: KNOWLEDGE_CONTROLS["qam-bandwidth"],
    status: "ready",
  },
  {
    id: "8-penalty",
    no: 8,
    title: "每上一阶要几 dB",
    question: "16QAM 换 64QAM，同一条误码率要多花几 dB？",
    params: { mod: 1, ebn0Db: 12, alpha: 0.35 },
    failParams: { mod: 2, ebn0Db: 12, alpha: 0.35 },
    failNote: "64QAM 每上一阶要 4.35 dB，超过 4 dB 的工程预算",
    model: "qam-penalty",
    controls: KNOWLEDGE_CONTROLS["qam-penalty"],
    status: "ready",
  },
  {
    id: "8-mc",
    no: 8,
    title: "实测点落在理论线上",
    question: "两万个符号的实测点，凭什么说它是照着理论曲线走的？",
    params: { mod: 1, ebn0Db: 12, alpha: 0.35 },
    failParams: { mod: 1, ebn0Db: 6, alpha: 0.35 },
    failNote: "6 dB 下实测 4.24e-2 比理论 2.79e-2 高 52%，点掉出了 3σ 抽样带",
    model: "qam-mc",
    controls: KNOWLEDGE_CONTROLS["qam-mc"],
    status: "ready",
  },

  {
    id: "8-papr",
    no: 8,
    title: "子载波越多，峰越高",
    question: "256 个子载波并排传，功放为什么不敢贴饱和点用？",
    params: { subs: 0 },
    failParams: { subs: 3 },
    model: "ofdm-papr",
    failNote:
      "反例把子载波排到 256 个，最坏峰均比 24.1 dB，比功放留的 12 dB 回退还高 12 dB",
    status: "ready",
    controls: KNOWLEDGE_CONTROLS["ofdm-papr"],
  },
  {
    id: "8-efficiency",
    no: 8,
    title: "每赫兹能塞几个比特",
    question: "二十兆赫的带宽，凭什么装下四十兆的比特？",
    params: { mod: 1, alpha: 0.35 },
    failParams: { mod: 0, alpha: 0.35 },
    model: "band-efficiency",
    failNote:
      "反例用 QPSK：每赫兹只剩 1.48 bit，20 MHz 满打满算 29.6 Mb/s，够不到 40 Mb/s",
    status: "ready",
    controls: KNOWLEDGE_CONTROLS["band-efficiency"],
  },
  {
    id: "8-cp",
    no: 8,
    title: "循环前缀吃掉多少速率",
    question: "循环前缀把符号前面又抄了一遍，这笔时间花得值吗？",
    params: { cp: 0 },
    failParams: { cp: 2 },
    model: "cp-cost",
    failNote: "反例把前缀拉到 1/2，有效载荷只剩 66.7%，三成时间白送",
    status: "ready",
    controls: KNOWLEDGE_CONTROLS["cp-cost"],
  },
];
const CH9: KnowledgePoint[] = [
  {
    id: "9-sample",
    no: 9,
    title: "采样时刻的代价",
    question: "采样点偏了 0.2 个码元，白丢多少 dB？",
    params: { wave: 0, dt: 0.2, ebn0Db: 8 },
    failParams: { wave: 0, dt: 0.4, ebn0Db: 8 },
    failNote:
      "偏到 0.4 个码元，ρ 掉到 0.60，4.44 dB 白送掉，采样点信噪比只剩 6.6 dB",
    status: "ready",
  },
  {
    id: "9-wave",
    no: 9,
    title: "换波形不变的是什么",
    question: "换一种波形，峰值信噪比为什么一点不动？",
    params: { wave: 0, dt: 0, ebn0Db: 8 },
    failParams: { wave: 2, dt: 0, ebn0Db: 8 },
    failNote:
      "半正弦能量只有 0.500，峰值信噪比掉 3.0 dB——差的不是形状，是能量没归一化",
    model: "match-wave",
    controls: KNOWLEDGE_CONTROLS["match-wave"],
    status: "ready",
  },
  {
    id: "9-rho",
    no: 9,
    title: "归一化相关与失配损失",
    question: "滤波器没错，凭什么采样一偏就丢 dB？",
    params: { wave: 0, dt: 0.1, ebn0Db: 8 },
    failParams: { wave: 0, dt: 0.45, ebn0Db: 8 },
    failNote: "偏到 0.45 Ts 时 ρ 只剩 0.55，−20·log10ρ = 5.19 dB 白送掉",
    model: "match-rho",
    controls: KNOWLEDGE_CONTROLS["match-rho"],
    status: "ready",
  },
  {
    id: "9-mf",
    no: 9,
    title: "匹配滤波器的形状",
    question: "滤波器的形状凭什么由发送波形自己决定？",
    params: { wave: 1, dt: 0, ebn0Db: 8, mfKind: 0 },
    failParams: { wave: 1, dt: 0, ebn0Db: 8, mfKind: 1 },
    failNote:
      "换成矩形滤波器，峰高从 1.000 掉到 0.866（−13%），峰位也从 0.51 Ts 挪到 0.99 Ts",
    model: "match-filter",
    controls: KNOWLEDGE_CONTROLS["match-filter"],
    status: "ready",
  },
  {
    id: "9-ber",
    no: 9,
    title: "Eb/N0 与误码率",
    question: "Eb/N0 抬 3 dB，误码率能降几个数量级？",
    params: { wave: 0, dt: 0, ebn0Db: 8 },
    failParams: { wave: 0, dt: 0, ebn0Db: 4 },
    failNote:
      "掉回 4 dB，理论误码率涨到 1.25e-2——每 80 个比特就错一个，判决基本靠猜",
    model: "match-ber",
    controls: KNOWLEDGE_CONTROLS["match-ber"],
    status: "ready",
  },

  {
    id: "9-threshold",
    no: 9,
    title: "门限为什么落在正中间",
    question: "等概双极性的判决门限，凭什么就是零？",
    params: { kpoff: 0 },
    failParams: { kpoff: 0.6 },
    model: "decide-threshold",
    failNote: "反例把门限挪 0.6σ，误码率从 1.92e−4 涨到 3.89e−2，差 202 倍",
    status: "ready",
    controls: KNOWLEDGE_CONTROLS["decide-threshold"],
  },
  {
    id: "9-rxband",
    no: 9,
    title: "接收滤波器不是越宽越好",
    question: "带宽多给一点不是更保险吗？",
    params: { kprxB: 1 },
    failParams: { kprxB: 0.6 },
    model: "rx-bandwidth",
    failNote:
      "反例把带宽压到信号带宽的 0.6 倍，损失 4.44 dB：连带信号高频分量一起削掉了",
    status: "ready",
    controls: KNOWLEDGE_CONTROLS["rx-bandwidth"],
  },
  {
    id: "9-integrate",
    no: 9,
    title: "积分窗只能开一个码元",
    question: "相关器为什么非要在正好一个码元里积分？",
    params: { kpwin: 1 },
    failParams: { kpwin: 1.5 },
    model: "integrate-window",
    failNote:
      "反例把积分窗拉到 1.5 个码元，信噪比掉 1.76 dB：码元结束后只积到噪声",
    status: "ready",
    controls: KNOWLEDGE_CONTROLS["integrate-window"],
  },
];

const CH10: KnowledgePoint[] = [
  {
    id: "10-alias",
    no: 10,
    title: "抽样率与混叠",
    question: "抽样率降到 2 倍最高频率以下，多出来的那些频率是哪来的？",
    params: { fs: 4, bits: 8, compand: 0 },
    failParams: { fs: 1.2, bits: 8, compand: 0 },
    failNote: "fs 掉到 1.2 倍时混叠误差 142.1%——重建波形和原波形已经不是一条线",
    status: "ready",
  },
  {
    id: "10-quant",
    no: 10,
    title: "量化位数与 6.02n + 1.76",
    question: "每多一位量化，信噪比为什么刚好涨 6 dB？",
    params: { bits: 8 },
    failParams: { bits: 6 },
    failNote:
      "6 位时半个台阶 0.0156 超过满量程 1%，弱信号整块落进同一档——SQNR 数字 39.1 dB 还贴着公式，绝对质量已经不够用",
    model: "quant-step",
    controls: KNOWLEDGE_CONTROLS["quant-step"],
    status: "ready",
  },
  {
    id: "10-compand",
    no: 10,
    title: "A 律压扩的代价",
    question: "压扩是为小信号准备的，那关掉它小信号会掉多少？",
    params: { compand: 1, bits: 8 },
    failParams: { compand: 0, bits: 8 },
    failNote:
      "关掉压扩，0.1 的小信号只剩均匀量化的 29.1 dB（A 律是 38.2 dB），增益栏直接判红",
    model: "compand-gain",
    controls: KNOWLEDGE_CONTROLS["compand-gain"],
    status: "ready",
  },
  {
    id: "10-pcm",
    no: 10,
    title: "PCM 码率与信道预算",
    question: "把抽样率和位数一起拉满，码率会涨到多少？",
    params: { fs: 4, bits: 8 },
    failParams: { fs: 8, bits: 12 },
    failNote:
      "fs 8 倍、12 位时码率 96.0 kb/s，压过 64 kb/s 的话音信道——离预算那一栏变成 +32.0",
    model: "pcm-rate",
    controls: KNOWLEDGE_CONTROLS["pcm-rate"],
    status: "ready",
  },
  {
    id: "10-dpcm",
    no: 10,
    title: "差分与预测编码",
    question: "相邻样点那么像，为什么还要每个都传 8 位？",
    params: { spc: 32, bits: 8 },
    failParams: { spc: 8, bits: 8 },
    failNote:
      "每周期只采 8 点时残差上界涨到 0.765，差分只省 2.8 dB——「相邻样点很像」这个前提没了，差分就不划算",
    model: "dpcm-gain",
    controls: KNOWLEDGE_CONTROLS["dpcm-gain"],
    status: "ready",
  },
  {
    id: "10-noise",
    no: 10,
    title: "量化噪声不看你信号大小",
    question: "把信号调小一半，量化信噪比为什么掉 6 dB？",
    params: { bits: 8, amp: 1 },
    failParams: { bits: 8, amp: 0.02 },
    failNote:
      "信号只剩满量程的 2%，量化噪声却一点没缩，信噪比掉到 16 dB，小信号被台阶淹掉",
    status: "ready",
    model: "quant-noise",
    controls: KNOWLEDGE_CONTROLS["quant-noise"],
  },
  {
    id: "10-tdm",
    no: 10,
    title: "复用的路数是拿带宽换的",
    question: "八路语音复接已经占了 128 kHz，再翻到三十二路会怎样？",
    params: { fs: 4, bits: 8, mux: 8 },
    failParams: { fs: 4, bits: 8, mux: 32 },
    failNote:
      "三十二路复接要 512 kHz，超出 256 kHz 的预算，路数翻倍带宽就翻倍，时分复用省不了",
    status: "ready",
    model: "tdm-load",
    controls: KNOWLEDGE_CONTROLS["tdm-load"],
  },
  {
    id: "10-hold",
    no: 10,
    title: "零阶保持把高频压掉一截",
    question: "DAC 出来明明是阶梯波，为什么高频端会矮一截？",
    params: { hold: 0.2 },
    failParams: { hold: 0.45 },
    failNote:
      "信号跑到抽样率的 45%，零阶保持的 sinc 把它压掉 3 dB 以上，接收端不补就失真",
    status: "ready",
    model: "hold-aperture",
    controls: KNOWLEDGE_CONTROLS["hold-aperture"],
  },
  {
    id: "10-minrate",
    no: 10,
    title: "抽样频率最低取多少",
    question: "信号最高频率 4 kHz，抽样频率最低取多少？取 6 kHz 会怎样？",
    params: { kpfmax: 4, kpfs: 10 },
    failParams: { kpfs: 6 },
    failNote:
      "取 6 kHz 低于 8 kHz 下限，副本压进原频谱 2.0 kHz，重叠区里分不清是原信号还是副本。",
    status: "ready",
    model: "sample-spec",
    controls: KNOWLEDGE_CONTROLS["sample-spec"],
  },
  {
    id: "1-baud",
    no: 1,
    title: "码元速率和信息速率差着一个 log₂M",
    question:
      "每秒发 8 千个符号、每个符号 8 个比特，码元速率和信息速率各是多少？加到 16 路还塞得下吗？",
    params: { kpfs: 8, bits: 8, mux: 1, kpratec: 1 },
    failParams: { mux: 16 },
    failNote:
      "16 路时总码率 1024 kb/s，折半要 512 kHz，比 256 kHz 预算多 256 kHz——把 8 kBd 当成 8 kb/s 就会少算 8 倍",
    status: "ready",
    model: "rate-budget",
    controls: KNOWLEDGE_CONTROLS["rate-budget"],
  },
  {
    id: "10-budget",
    no: 10,
    title: "多路复用要占多宽的信道",
    question:
      "每路 8 kHz 抽样、8 bit 量化，4 路复用，需要多宽的信道？加到 16 路还行吗？",
    params: { kpfs: 8, bits: 8, mux: 4, kpratec: 1 },
    failParams: { mux: 16 },
    failNote:
      "16 路时总码率 1024 kb/s，折半要 512 kHz，比 256 kHz 预算多 256 kHz。",
    status: "ready",
    model: "rate-budget",
    controls: KNOWLEDGE_CONTROLS["rate-budget"],
  },
];
const CH11: KnowledgePoint[] = [
  {
    id: "11-single",
    no: 11,
    title: "纠一位的边界",
    question: "多传 3 个校验位，为什么只能纠 1 位错？",
    params: { level: 0, errors: 1 },
    failParams: { level: 0, errors: 2 },
    failNote:
      "e = 2 时正确率掉到 0.0%：21 个双错模式一个也没落在零校正子上，全被纠成别的码字，纠完离原码字还差 3 位",
    status: "ready",
  },
  {
    id: "11-block",
    no: 11,
    title: "给生成多项式写出全部码字",
    question:
      "给 g(x) = x³ + x + 1，(7,4) 循环码的 16 个码字是哪些？最小码重和纠错能力是多少？错 3 位还能还原吗？",
    params: { kpbn: 7, kpbk: 4, kpbe: 0 },
    failParams: { kpbe: 3 },
    failNote:
      "错 3 位超出 (7,4) 码能纠的 1 位：收端按最近码字还原，会纠成另一个合法码字，错得不留痕迹。",
    status: "ready",
    model: "block-cyclic",
    controls: KNOWLEDGE_CONTROLS["block-cyclic"],
  },
  {
    id: "11-conv",
    no: 11,
    title: "多一个寄存器只多零点几 dB",
    question:
      "(2,1,3) 卷积码的生成多项式 g1 = 111、g2 = 101，输入 1011 的输出序列是什么？状态数和编码增益各是多少？",
    params: { kpcn: 0, kpcb: 11, kpcbl: 4, kpcr: 3 },
    failParams: { kpcn: 0, kpcb: 11, kpcbl: 4, kpcr: 5 },
    failNote:
      "约束长度只取 3 时，R·d_free = 0.5×5 = 2.5，编码增益 3.98 dB，比要求的 5 dB 差 1.02 dB：寄存器少了，状态数只有 4 个，这一点增益补不上信道缺口。",
    status: "ready",
    model: "convolutional-code",
    controls: KNOWLEDGE_CONTROLS["convolutional-code"],
  },
  {
    id: "11-tcm",
    no: 11,
    title: "约束长度拉满还是差一口气",
    question:
      "把约束长度从 3 一路加到 9，状态数从 4 涨到 256，编码增益能涨到多少？够不够 8 dB？",
    params: { kpcn: 4, kpcb: 45, kpcbl: 6, kpcr: 7 },
    failParams: { kpcn: 4, kpcb: 45, kpcbl: 6, kpcr: 8 },
    failNote:
      "N = 9 时 d_free 才 12，R·d_free = 6，编码增益 7.78 dB：状态数是 N = 3 时的 64 倍，增益只多 3.80 dB，离 8 dB 还差 0.22 dB。",
    status: "ready",
    model: "convolutional-code",
    controls: KNOWLEDGE_CONTROLS["convolutional-code"],
  },
  {
    id: "11-bucket",
    no: 11,
    title: "校正子桶怎么装下 2^k 个模式",
    question: "8 个校正子，凭什么装得下 64 个错误模式？",
    params: { level: 0, errors: 1 },
    failParams: { level: 0, errors: 2 },
    failNote:
      "重量不超过 2 时最满的桶挤了 4 个候选（1 个单错 + 3 个双错）：解码器只认翻一位那个最近邻，剩下三个真发生就被推到更远的地方",
    model: "ham-bucket",
    controls: KNOWLEDGE_CONTROLS["ham-bucket"],
    status: "ready",
  },
  {
    id: "11-miscorrect",
    no: 11,
    title: "错两位比不纠还糟",
    question: "错两位为什么会被「救」到更远的地方？",
    params: { level: 0, errors: 1 },
    failParams: { level: 0, errors: 2 },
    failNote:
      "21 个双错模式一个也没纠回原样，全被翻到离原码字 3 位的地方——比不纠（本来只差 2 位）还远",
    model: "ham-miscorrect",
    controls: KNOWLEDGE_CONTROLS["ham-miscorrect"],
    status: "ready",
  },
  {
    id: "11-silent",
    no: 11,
    title: "静默放行的边界",
    question: "错三位时，解码器为什么可能一声不吭？",
    params: { level: 0, errors: 2 },
    failParams: { level: 0, errors: 3 },
    failNote:
      "35 个三错模式里有 7 个本身就是合法码字，校正子算出来是 0：收端认为没有错，一声不吭交出去，离真码字还差 3 位",
    model: "ham-silent",
    controls: KNOWLEDGE_CONTROLS["ham-silent"],
    status: "ready",
  },
  {
    id: "11-interleave",
    no: 11,
    title: "交织把一片错摊成一条一位",
    question: "突发错了连着四位，凭什么一个只会纠一位的码还救得回来？",
    params: { level: 0, inter: 4, burst: 4 },
    failParams: { level: 0, inter: 1, burst: 4 },
    failNote:
      "交织深度只有 1，四位突发全砸在同一条码字上，超过能纠的 1 位，救不回来",
    status: "ready",
    model: "ham-interleave",
    controls: KNOWLEDGE_CONTROLS["ham-interleave"],
  },
  {
    id: "11-rate",
    no: 11,
    title: "纠错是拿码率换的",
    question: "多传校验位换来纠错，这份代价在能量上怎么算？",
    params: { level: 2 },
    failParams: { level: 0 },
    failNote:
      "(7,4) 码率只有 0.571，每比特能量掉 2.43 dB，纠一位错的代价是 2 dB 以上的功率",
    status: "ready",
    model: "ham-rate",
    controls: KNOWLEDGE_CONTROLS["ham-rate"],
  },
  {
    id: "11-parity",
    no: 11,
    title: "奇偶校验只认奇数位错",
    question: "同时错两位，校验和为什么一点没变？",
    params: { werr: 1 },
    failParams: { werr: 2 },
    failNote: "两位一起翻，校验位奇偶不变，接收端认为没错——偶数位错全漏",
    status: "ready",
    model: "parity-check",
    controls: KNOWLEDGE_CONTROLS["parity-check"],
  },
  {
    id: "11-crc",
    no: 11,
    title: "CRC 的检错上限是突发长度",
    question: "错了 12 位，16 位 CRC 为什么还一个不落？",
    params: { crcbits: 2, crcburst: 12 },
    failParams: { crcbits: 1, crcburst: 12 },
    failNote:
      "校验位只剩 8 位，12 位的突发超过了它的次数：长度超过 r 的突发不再有整除保证，漏检率跳到 2⁻⁸ = 0.391%——检错能力按突发长度标定，不是按错了几个比特",
    status: "ready",
    model: "crc-burst",
    controls: KNOWLEDGE_CONTROLS["crc-burst"],
  },
  {
    id: "11-distance",
    no: 11,
    title: "码距决定能纠几位",
    question: "两个码字最少差 3 位，这套码能纠几位错？错 2 位会怎样？",
    params: { kpdmin: 3, kperr: 1 },
    failParams: { kperr: 2 },
    failNote: "错 2 位超过 t = 1，落进邻居码字的球里，收端会把它纠成那个码字。",
    status: "ready",
    model: "code-distance",
    controls: KNOWLEDGE_CONTROLS["code-distance"],
  },
];

const CH12: KnowledgePoint[] = [
  {
    id: "12-auto",
    no: 12,
    title: "自相关为什么只有两个值",
    question: "m 序列的自相关，为什么只取 1 和 −1/N 两个值？",
    params: { level: 3, tau: 0, taps: 0 },
    failParams: { level: 0, tau: 0, taps: 1 },
    failNote:
      "换成非本原抽头，周期掉到 6，自相关立刻摊成 1 / 0.3333 / −0.3333 三个台阶——两值性质不是序列「长得随机」给的，是最大长度线性反馈给的",
    status: "ready",
  },
  {
    id: "12-period",
    no: 12,
    title: "抽头选错，周期就短一截",
    question: "反馈多项式换一个，周期凭什么从 127 掉到 35？",
    params: { level: 3, tau: 0, taps: 0 },
    failParams: { level: 3, tau: 0, taps: 1 },
    failNote:
      "1+x+x³+x⁴+x⁷ 不可约却不是本原多项式：周期只有 35，自相关摊成 6 个台阶（−0.6 到 1），最大旁瓣 0.2000 对照理论 −0.0286 直接判红",
    status: "ready",
  },
  {
    id: "12-balance",
    no: 12,
    title: "一个周期里 1 比 0 多一个",
    question: "为什么每个周期里 1 的个数恰好比 0 多一个？",
    params: { level: 2, tau: 0, taps: 0 },
    failParams: { level: 2, tau: 0, taps: 1 },
    failNote:
      "n=6 非本原抽头下周期只剩 9，1 比 0 多 3 个（平衡性 3）——「多一个」只在最大长度序列上成立",
    status: "ready",
  },
  {
    id: "12-walsh",
    no: 12,
    title: "正交码凭什么互不干扰",
    question: "Walsh 码靠什么做到两两正交、相关为零？",
    params: { worder: 1, wcode: 1 },
    failParams: { worder: 1, wcode: 0 },
    failNote:
      "两个用户都拿 0 号码字时逐项相乘全是 +1、内积等于自相关 8，相关器分不开这两路——反例抽掉的是「不同用户不同码字」这条前提（记一笔：两个非零码字之间，循环移位下互相关并非全零，所以「失步」不能当反例；0 号码字是全 +1，对它怎么移位都还是 0）",
    status: "ready",
    model: "walsh-orth",
    controls: KNOWLEDGE_CONTROLS["walsh-orth"],
  },
  {
    id: "12-init",
    no: 12,
    title: "全零初态会把 m 序列锁死",
    question: "寄存器初态全零，为什么输出一直是零？",
    params: { seqinit: 0 },
    failParams: { seqinit: 1 },
    failNote:
      "初态 0000 时反馈是零异或零，状态永远停在 0000，实测周期 0 拍而不是 15 拍——不是跑得慢，是根本不动",
    status: "ready",
    model: "seq-init",
    controls: KNOWLEDGE_CONTROLS["seq-init"],
  },
  {
    id: "12-prim",
    no: 12,
    title: "抽头不是随便挑的",
    question: "四个寄存器全参与反馈，周期为什么只有 5 拍？",
    params: { seqpoly: 0 },
    failParams: { seqpoly: 1 },
    failNote:
      "抽头 [4,3,2,1] 对应的多项式不是本原的，实测周期只有 5 拍：状态空间被切成几段短循环，跑不满 15",
    status: "ready",
    model: "seq-primitive",
    controls: KNOWLEDGE_CONTROLS["seq-primitive"],
  },
  {
    id: "12-mseq",
    no: 12,
    title: "本原多项式一个周期里有几个 1",
    question: "3 级移存器用 1 + x + x³ 反馈，一个周期里 1 和 0 各几个？",
    params: { kpn: 3, kpg: 5, kpinit: 4, kpk: 1 },
    failParams: { kpn: 3, kpg: 7, kpinit: 4, kpk: 1 },
    failNote:
      "1 + x + x² + x³ 不是本原的：3 级本该跑满 7 拍，实测只跑 4 拍就回到初态，1 只有 2 个——状态被切成短循环，当不了 m 序列",
    status: "ready",
    model: "pn-sequence",
    controls: KNOWLEDGE_CONTROLS["pn-sequence"],
  },
  {
    id: "12-gold",
    no: 12,
    title: "Gold 族的互相关峰值随阶数降",
    question: "阶数越高，多用户之间的干扰为什么越小？",
    params: { gorder: 2 },
    failParams: { gorder: 0 },
    failNote:
      "阶数只有 5 时 Gold 族 33 条、互相关峰值 9/31 = 29.0%，峰值占到序列长度一成以上，多用户干扰太显眼",
    status: "ready",
    model: "gold-family",
    controls: KNOWLEDGE_CONTROLS["gold-family"],
  },
  {
    id: "12-cdma",
    no: 12,
    title: "码分多址的容量就是扩频因子",
    question: "扩频因子 128，为什么最多只能有 128 个用户？",
    params: { sf: 1, users: 64 },
    failParams: { sf: 1, users: 256 },
    failNote:
      "256 个用户挤进 128 条正交码的信道：多出来的人只能复用码字，干扰达到信号的 1.99 倍，相关器分不开了",
    status: "ready",
    model: "cdma-capacity",
    controls: KNOWLEDGE_CONTROLS["cdma-capacity"],
  },
];

const CH13: KnowledgePoint[] = [
  {
    id: "13-budget",
    no: 13,
    title: "功率预算卡在哪一项",
    question: "1 GHz、1000 km、40 dBm、两端各 20 dBi，接收功率与载噪比是多少？发射功率降到 0 dBm 还够不够？",
    params: { kplpt: 40, kpla: 10, kplgt: 20, kplgr: 20, kplf: 1, kpld: 1000, kplt: 290, kplb: 10, kplnf: 2 },
    failParams: { kplpt: 0, kpld: 40000 },
    failNote:
      "发射功率降到 0 dBm、距离又拉到 40000 km：接收功率只剩 −190 dBm 上下，载噪比离 10 dB 门限差一大截",
    model: "power-link",
    controls: KNOWLEDGE_CONTROLS["power-link"],
    status: "ready",
  },
  {
    id: "13-gain",
    no: 13,
    title: "增益超过 2 就散架",
    question: "环路增益给到 2 以上，相位为什么反而越追越远？",
    params: { k: 0.6, theta0: 2, sigma: 0 },
    failParams: { k: 2.4, theta0: 2, sigma: 0 },
    failNote:
      "K = 2.4 时 |1 − K| = 1.40 > 1，每走一步误差就被放大 1.4 倍：60 步走完残余 1.027，判定「发散，无稳态」——稳定条件是 0 < K < 2，不是「增益越大追得越快」",
    status: "ready",
  },
  {
    id: "13-speed",
    no: 13,
    title: "增益太小，稳却追不上",
    question: "增益压到 0.05，为什么 60 步还进不了判定带？",
    params: { k: 0.2, theta0: 2, sigma: 0 },
    failParams: { k: 0.05, theta0: 2, sigma: 0 },
    failNote:
      "K = 0.05 时每步只缩 5%，60 步后|θ| 还剩 0.188，连 ±0.02 的判定带都没进，收敛步数报「—」——稳（不发散）和快（追得上）是两件事，K = 0.2 能在 24 步锁住，再小就来不及",
    status: "ready",
  },
  {
    id: "13-noise",
    no: 13,
    title: "噪声把残余顶起来",
    question: "噪声一直灌进来，末段残余为什么收不到 0？",
    params: { k: 0.6, theta0: 2, sigma: 0.1 },
    failParams: { k: 0.6, theta0: 2, sigma: 0.6 },
    failNote:
      "把 σ 抬到 0.6，理论稳态残余 0.655 弧度已经越过 0.5——不是噪声调大了让它变红，是「sin θ ≈ θ」这一步从那里开始不成立；实测 0.484 只是这 60 步恰好没赶上滑周",
    status: "ready",
    model: "pll-noise",
    controls: KNOWLEDGE_CONTROLS["pll-noise"],
  },
  {
    id: "13-detect",
    no: 13,
    title: "「锁住」是怎么判的",
    question: "屏幕上那句「锁住」，凭什么说它锁住了？",
    params: { k: 0.6, theta0: 2, sigma: 0 },
    failParams: { k: 0.6, theta0: 2, sigma: 0.3 },
    failNote:
      "σ = 0 时固定窄带与自适应带给出同一个答案（第 7 步进带、之后不再出来）；σ 一开到 0.3，进 ±0.02 带之后又出去 6 次，窄带判法说「没锁住」，而跟着噪声长的带 ±0.98 里一次都没出去——两种判法打架，才是这条要讲的事",
    status: "ready",
    model: "pll-detect",
    controls: KNOWLEDGE_CONTROLS["pll-detect"],
  },
  {
    id: "13-costas",
    no: 13,
    title: "科斯塔斯环的相位模糊",
    question: "科斯塔斯环锁住了，为什么还可能整圈反相？",
    params: { k: 0.4, theta0: 1, sigma: 0 },
    failParams: { k: 0.4, theta0: 2, sigma: 0 },
    failNote:
      "从 2 弧度出发已经越过 π/2 这个不稳定点，θ 顺势滑到 π 才停：本地载波反了 180°，I 路判决全部取反——同一路数据，锁得住和锁得对是两回事；从 1 弧度出发就是落在 0 的无模糊情形",
    status: "ready",
    model: "costas-ambiguity",
    controls: KNOWLEDGE_CONTROLS["costas-ambiguity"],
  },
  {
    id: "13-frame",
    no: 13,
    title: "帧同步码短一位，虚警翻一倍",
    question: "帧头只有 8 位，为什么接收机老认错帧？",
    params: { syncbits: 16 },
    failParams: { syncbits: 8 },
    failNote:
      "同步码 8 位时虚警 2⁻⁸ = 3.91e-3，平均一百来帧就撞一次假帧头——帧同步的可靠度是拿帧头开销换的",
    status: "ready",
    model: "frame-sync",
    controls: KNOWLEDGE_CONTROLS["frame-sync"],
  },
  {
    id: "13-barker",
    no: 13,
    title: "巴克码的旁瓣只有一格",
    question: "13 位巴克码，主瓣 13、旁瓣最大 1，为什么这就是群同步想要的形状？",
    params: { kpblen: 13, kpbert: 1, kpbpe: 0.01, kpbthr: 6, kpbwin: 4 },
    failParams: { kpblen: 5, kpbthr: 3, kpbwin: 16 },
    failNote:
      "码缩到 5 位，排除力只剩 (1/2)^5，16 个同步窗口一乘，假同步概率到 50%——巴克码再漂亮也顶不住窗口堆得多",
    status: "ready",
    model: "barker-sync",
    controls: KNOWLEDGE_CONTROLS["barker-sync"],
  },  {
    id: "13-group",
    no: 13,
    title: "门限抬到主瓣之上就再也同步不上",
    question: "把判决门限调到比主瓣还高，看着更保险，为什么一个同步码也认不出？",
    params: { kpblen: 7, kpbert: 0, kpbpe: 0.02, kpbthr: 4, kpbwin: 1 },
    failParams: { kpblen: 7, kpbthr: 9, kpbwin: 1 },
    failNote:
      "主瓣 R(0) = 7 压不过门限 9：门限卡在主瓣上方，任何位移都判不出同步，漏同步率 100%——门限要卡在主瓣和旁瓣之间",
    status: "ready",
    model: "barker-sync",
    controls: KNOWLEDGE_CONTROLS["barker-sync"],
  },  {
    id: "13-timing",
    no: 13,
    title: "位定时偏一点，信噪比掉一截",
    question: "采样偏 0.2 个码元，为什么白丢 4 dB？",
    params: { bterr: 0.02 },
    failParams: { bterr: 0.2 },
    failNote:
      "偏 0.2 Ts 时积分窗只有 60% 压在信号上，信噪比损失 4.44 dB——超过 0.1 Ts 之后这条曲线就陡了",
    status: "ready",
    model: "timing-loss",
    controls: KNOWLEDGE_CONTROLS["timing-loss"],
  },
  {
    id: "13-carrier",
    no: 13,
    title: "平方环把噪声翻倍还留 π 模糊",
    question: "平方环锁得又快又稳，为什么还要用科斯塔斯环？",
    params: { loopkind: 1 },
    failParams: { loopkind: 0 },
    failNote:
      "平方环先平方再取相位：相位抖动翻倍，且 φ 与 φ+π 平方后一样——相位模糊 π，解调比特可能整串反相",
    status: "ready",
    model: "carrier-loop",
    controls: KNOWLEDGE_CONTROLS["carrier-loop"],
  },
  {
    id: "13-sync",
    no: 13,
    title: "同步没对准，Eb/N0 白丢",
    question: "Eb/N0 给到 20 dB，相位偏 45 度，为什么等效信噪比只剩 17 dB？",
    params: { kpsebn: 20, kpseps: 0.5, kpsphi: 5, kpsalp: 0.35 },
    failParams: { kpsebn: 20, kpseps: 0.5, kpsphi: 45, kpsalp: 0.35 },
    failNote:
      "相位偏 45 度，cos φ = 0.707，投影损失 3.01 dB：Eb/N0 标称 20 dB，等效只剩 16.99 dB，误码率差了一个数量级",
    status: "ready",
    model: "sync-error",
    controls: KNOWLEDGE_CONTROLS["sync-error"],
  },
  {
    id: "13-capacity",
    no: 13,
    title: "带宽和信噪比能换来多少速率",
    question: "10 kHz 带宽、20 dB 信噪比，这条信道最高能无差错传多少 kb/s？",
    params: { bw: 10, snr: 20, rate: 48 },
    failParams: { bw: 10, snr: 20, rate: 80 },
    failNote:
      "10 kHz、20 dB 的香农容量只有 66.6 kb/s：要 80 kb/s 差 13.4 kb/s，只能加带宽、提信噪比或降速率",
    status: "ready",
    model: "shannon-limit",
    controls: KNOWLEDGE_CONTROLS["shannon-limit"],
  },
];

/** 第 3 章《随机过程》：八个知识点，每个都从章里那三条观测曲线的统计量出发。 */
const CH3: KnowledgePoint[] = [
  {
    id: "3-gaussout",
    no: 3,
    title: "经过系统之后还剩什么",
    question: "输入均值 0、标准差 1 V 的高斯过程，过 Y = aX + b（a = 2、b = 1 V）：输出均值、标准差各是多少？a 取 0 会怎样？",
    params: { kprpmu: 0, kprpsg: 1, kprpa: 2, kprpb: 1, kprpm: 0, kprprc: 1, kprpbw: 10, kprpn0: 1, kprps: 1 },
    failParams: { kprpa: 0 },
    failNote: "a 取 0 时输出被压成一根线，方差与功率都是 0，随机过程退化成常数",
    model: "random-process",
    controls: KNOWLEDGE_CONTROLS["random-process"],
    status: "ready",
  },
  {
    id: "3-psd",
    no: 3,
    title: "噪声功率落在哪一段",
    question: "N₀ = 1 nW/Hz 的白噪声过理想带通（带宽 10 kHz），输出功率多少？信号只有 0.05 mW 时信噪比还剩几 dB？",
    params: { kprpmu: 0, kprpsg: 1, kprpa: 2, kprpb: 0, kprpm: 2, kprprc: 1, kprpbw: 10, kprpn0: 1, kprps: 0.05 },
    failParams: { kprpm: 2, kprpbw: 10, kprps: 0.05, kprpn0: 20 },
    failNote: "N₀ 从 1 抬到 20 nW/Hz，输出噪声功率 0.2 mW 压过 0.05 mW 的信号，信噪比落到 −6 dB",
    model: "random-process",
    controls: KNOWLEDGE_CONTROLS["random-process"],
    status: "ready",
  },
  {
    id: "3-sigma",
    no: 3,
    title: "观测越长，时间平均就越好用",
    question: "样本数翻十倍，估计的起伏能缩到几分之一？",
    params: { kind: 0, timeIndex: 3, k: 100 },
    failParams: { kind: 2 },
    failNote:
      "非平稳档的均值自己在漂，时间平均的散布不再是 1/√N，实测与理论差出一大截",
    status: "ready",
    model: "proc-sigma",
    controls: KNOWLEDGE_CONTROLS["proc-sigma"],
  },
  {
    id: "3-ensemble",
    no: 3,
    title: "一条曲线凭什么代表整体",
    question: "随手抓一条曲线的时间平均，能代替同一时刻的集平均吗？",
    params: { kind: 0, timeIndex: 3, k: 100 },
    failParams: { kind: 2 },
    failNote:
      "非平稳档的集平均随时间漂，单条曲线的时间平均追不上它，差远超 3σ_T",
    status: "ready",
    model: "proc-ensemble",
    controls: KNOWLEDGE_CONTROLS["proc-ensemble"],
  },
  {
    id: "3-drift",
    no: 3,
    title: "前后两段像不像，就是平稳性的试纸",
    question: "同一段观测，为什么前后两半的均值对不上？",
    params: { kind: 0, timeIndex: 3 },
    failParams: { kind: 2 },
    failNote:
      "非平稳档加了线性漂移，前后两段均值差远超 3σ_T，平稳这个前提当场破功",
    status: "ready",
    model: "proc-drift",
    controls: KNOWLEDGE_CONTROLS["proc-drift"],
  },
  {
    id: "3-acf",
    no: 3,
    title: "相关时间：隔多久还像同一个值",
    question: "自相关要掉到 1/e，得隔多少个样本？",
    params: { kind: 1, timeIndex: 3 },
    failParams: { kind: 0 },
    failNote:
      "白噪声相邻样本不相关，自相关一步就掉到 0，相关时间与一阶低通的 ρ^m 完全对不上",
    status: "ready",
    model: "proc-acf",
    controls: KNOWLEDGE_CONTROLS["proc-acf"],
  },
  {
    id: "3-gauss",
    no: 3,
    title: "高斯过程：两个矩就定完了",
    question: "为什么高斯过程只要均值和方差就够描述全部统计特性？",
    params: { kind: 0, timeIndex: 3 },
    failParams: { kind: 2 },
    failNote:
      "非平稳档的取值分布偏离钟形曲线，均值也压不到 0，一阶二阶矩定完全部特性这句就不成立",
    status: "ready",
    model: "proc-gauss",
    controls: KNOWLEDGE_CONTROLS["proc-gauss"],
  },
  {
    id: "3-rayleigh",
    no: 3,
    title: "窄带噪声的包络是瑞利的",
    question: "两路高斯噪声合成的包络，为什么不再是高斯的？",
    params: { rbasis: 0 },
    failParams: { rbasis: 1 },
    failNote:
      "只取 I 路绝对值就丢了正交分量，均值从 1.253 掉到 0.798，分布退化成半正态",
    status: "ready",
    model: "proc-rayleigh",
    controls: KNOWLEDGE_CONTROLS["proc-rayleigh"],
  },
  {
    id: "3-white",
    no: 3,
    title: "白噪声的自相关只有零点",
    question: "为什么白噪声的自相关是一根冲激、谱是一条平线？",
    params: { kind: 0, timeIndex: 3 },
    failParams: { kind: 1 },
    failNote:
      "一阶低通档的相邻样本相关系数接近 0.9，自相关不再是一根冲激，谱也不是平的",
    status: "ready",
    model: "proc-white",
    controls: KNOWLEDGE_CONTROLS["proc-white"],
  },
  {
    id: "3-filter",
    no: 3,
    title: "噪声过系统，方差会被放大",
    question: "白噪声过一阶低通，输出方差为什么反而变大？",
    params: { fbasis: 0, timeIndex: 3 },
    failParams: { fbasis: 1 },
    failNote:
      "把输出方差当成输入方差，等于漏掉 1/(1−ρ²) ≈ 2.75 这一项，输出信噪比会差 4.4 dB",
    status: "ready",
    model: "proc-filter",
    controls: KNOWLEDGE_CONTROLS["proc-filter"],
  },
];

const CH4: KnowledgePoint[] = [
  {
    id: "4-nf",
    no: 4,
    title: "噪声系数为什么不能直接相加",
    question: "两级各 2 dB 和 4 dB，链路总噪声系数是 6 dB 吗？",
    params: { nfbasis: 0 },
    failParams: { nfbasis: 1 },
    failNote:
      "直接相加得 6.00 dB，Friis 级联只有 2.04 dB，后级的噪声被第一级 20 dB 增益压掉了",
    status: "ready",
    model: "nf-cascade",
    controls: KNOWLEDGE_CONTROLS["nf-cascade"],
  },
  {
    id: "4-coherence",
    no: 4,
    title: "多径把信道切成了很多块",
    question: "时延展宽 10 微秒时，100 kBd 的信号还落在平坦区里吗？",
    params: { kpdelay: 1, kprate: 100 },
    failParams: { kpdelay: 10 },
    failNote:
      "相干带宽掉到 20.0 kHz，比 100 kBd 还窄，不同频率分量各衰各的，成了频率选择性衰落",
    status: "ready",
    model: "coherence-band",
    controls: KNOWLEDGE_CONTROLS["coherence-band"],
  },
  {
    id: "4-doppler",
    no: 4,
    title: "跑起来信道就一直在变",
    question: "120 km/h 时相干时间还剩多少，够发完一帧吗？",
    params: { kpspeed: 10, kpframe: 10 },
    failParams: { kpspeed: 120 },
    failNote:
      "多普勒 266.7 Hz、相干时间 1.59 ms，比 10 ms 一帧还短，帧头估的信道到帧尾就不作数了",
    status: "ready",
    model: "doppler-spread",
    controls: KNOWLEDGE_CONTROLS["doppler-spread"],
  },
  {
    id: "4-friis",
    no: 4,
    title: "距离放进公式前先看单位",
    question: "1 km、900 MHz 的自由空间损耗是多少 dB？",
    params: { kpdist: 1, kpfreq: 900, frbasis: 0 },
    failParams: { frbasis: 1 },
    failNote:
      "把 1 km 当成 1000 m 代进公式，损耗凭空多出 60 dB，链路预算直接错一个量级",
    status: "ready",
    model: "friis-loss",
    controls: KNOWLEDGE_CONTROLS["friis-loss"],
  },
  {
    id: "4-shadow",
    no: 4,
    title: "阴影衰落靠余量硬扛",
    question: "阴影标准差 10 dB 时，3 dB 余量够挡住 99% 的中断吗？",
    params: { kpsigma: 4, kpmargin: 10 },
    failParams: { kpsigma: 10, kpmargin: 3 },
    failNote:
      "3 dB 只有 0.3 个标准差，中断率 38.21%，要压到 1% 得给到 23.3 dB 余量",
    status: "ready",
    model: "shadow-outage",
    controls: KNOWLEDGE_CONTROLS["shadow-outage"],
  },
  {
    id: "4-equalizer",
    no: 4,
    title: "均衡器要做多长",
    question: "拖尾摊到 5 个符号上时，一个抽头还够用吗？",
    params: { kpdelay: 1, kprate: 100 },
    failParams: { kpdelay: 5, kprate: 1024 },
    failNote:
      "τ 抵得上 5.12 个符号周期，一个抽头盖不住主峰，最少要 7 个抽头才追得上拖尾",
    status: "ready",
    model: "equalizer-taps",
    controls: KNOWLEDGE_CONTROLS["equalizer-taps"],
  },
  {
    id: "4-diversity",
    no: 4,
    title: "两路独立接收值多少钱",
    question: "两路分集能把 9.52% 的中断压到多少？",
    params: { kpbranch: 2 },
    failParams: { kpbranch: 1 },
    failNote:
      "只有一路时中断 9.52%，再多发射功率也还是沿同一条瑞利曲线走，得分集才肯降",
    status: "ready",
    model: "diversity-gain",
    controls: KNOWLEDGE_CONTROLS["diversity-gain"],
  },
  {
    id: "4-thermal",
    no: 4,
    title: "−174 只是每赫兹的底噪",
    question: "接收带宽 1 MHz 时，热噪声功率还是 −174 dBm 吗？",
    params: { kpband: 1000, tnbasis: 0 },
    failParams: { tnbasis: 1 },
    failNote:
      "带宽 1 MHz 要再抬 60 dB，实际热噪声是 −114.0 dBm，漏掉带宽项等于凭空乐观 60 dB",
    status: "ready",
    model: "thermal-noise",
    controls: KNOWLEDGE_CONTROLS["thermal-noise"],
  },

  {
    id: "4-horizon",
    no: 4,
    title: "视距能通多远",
    question: "地球是圆的，50 m 的基站加上 10 m 的手机，视距能覆盖 40 km 吗？",
    params: { h1: 50, h2: 10, reqd: 40, vbasis: 0 },
    failParams: { h1: 50, h2: 10, reqd: 40, vbasis: 1 },
    failNote:
      "把地球半径当成真值，两端合计 36.5 km，够不到 40 km——折射要按 4/3 等效半径算，系数从 3.57 变 4.12",
    status: "ready",
    model: "radio-horizon",
    controls: KNOWLEDGE_CONTROLS["radio-horizon"],
  },
  {
    id: "4-teq",
    no: 4,
    title: "噪声系数换成噪声温度",
    question:
      "噪声系数 3 dB 的接收机，等效噪声温度是多少、1 MHz 带宽里噪声多大？",
    params: { t0: 290, nf: 3, bwm: 1, tebasis: 0 },
    failParams: { t0: 290, nf: 3, bwm: 1, tebasis: 1 },
    failNote:
      "把 F 的 dB 数直接当开尔文温度，Tₑ 只剩 3.0 K，噪声功率被算低 20 dB",
    status: "ready",
    model: "noise-temp",
    controls: KNOWLEDGE_CONTROLS["noise-temp"],
  },
  {
    id: "4-capacity",
    no: 4,
    title: "连续信道的容量由谁定",
    question: "连续信道的容量由哪几个参量决定？现在这条线上还剩多少余量？",
    params: { bw: 64, snr: 20, rate: 100 },
    failParams: { bw: 64, snr: 20, rate: 496 },
    failNote:
      "带宽 64 kHz、S/N 20 dB 时容量只有 426 kb/s，速率硬提就翻过那条线",
    status: "ready",
    model: "shannon-limit",
    controls: KNOWLEDGE_CONTROLS["shannon-limit"],
  },
  {
    id: "4-link",
    no: 4,
    title: "一条链路算到底",
    question:
      "发射 30 dBm、5 km 的 2.4 GHz 链路，1 MHz 带宽能拿到 10 dB 载噪比吗？",
    params: { pt: 30, kpdist: 5, kpfreq: 2400, bwm: 1, nf: 3, lbbasis: 0 },
    failParams: { pt: 30, kpdist: 5, kpfreq: 2400, bwm: 1, nf: 3, lbbasis: 1 },
    failNote:
      "噪声只按 1 Hz 算、忘了乘带宽，C/N 被算成 87 dB，真实值只有 27 dB",
    status: "ready",
    model: "link-budget",
    controls: KNOWLEDGE_CONTROLS["link-budget"],
  },
];

const CH5: KnowledgePoint[] = [
  {
    id: "5-amindex",
    no: 5,
    title: "调制度压到 1 以内才不翻",
    question: "调制度 1.4 时，包络检波器读到的还是消息形状吗？",
    params: { m: 0.6 },
    failParams: { m: 1.4 },
    failNote:
      "m 超过 1 之后包络最低点变负、相位翻转，检波输出把翻转读成一个凹口",
    status: "ready",
    model: "am-index",
    controls: KNOWLEDGE_CONTROLS["am-index"],
  },
  {
    id: "5-modpower",
    no: 5,
    title: "调制度抬一点，功率就上去了",
    question: "调制指数 0.5 的单音 AM，总功率比载波多几成？",
    params: { kpamt: 0, kpamc: 10, kpamm: 0.5, kpama: 5, kpaml: 50, kpamf: 1, kpamd: 5, kpamn: 0.01, kpamch: 20 },
    failParams: { kpamm: 1.5 },
    failNote: "m 超过 1：包络过零点翻转，检波输出把翻转读成两倍频的音频",
    status: "ready",
    model: "analog-mod",
    controls: KNOWLEDGE_CONTROLS["analog-mod"],
  },
  {
    id: "5-fmband",
    no: 5,
    title: "调频拿带宽换信噪比",
    question: "Δf = 5 kHz、f_m = 1 kHz 的调频，占多宽、制度增益多少？",
    params: { kpamt: 3, kpamc: 10, kpamm: 0.5, kpama: 5, kpaml: 50, kpamf: 1, kpamd: 5, kpamn: 0.01, kpamch: 20 },
    failParams: { kpamt: 3, kpamd: 75 },
    failNote: "Δf 拉到 75 kHz，卡森带宽 152 kHz 顶进 20 kHz 的信道：β 换来的信噪比，全被带宽吃掉了",
    status: "ready",
    model: "analog-mod",
    controls: KNOWLEDGE_CONTROLS["analog-mod"],
  },
  {
    id: "5-dsbssb",
    no: 5,
    title: "单边带正好省一半带宽",
    question: "消息最高 1.5 kHz，单边带占的带宽也是 3 kHz 吗？",
    params: { dbbasis: 0 },
    failParams: { dbbasis: 1 },
    failNote: "按 2fm 给 SSB 算带宽，3.0 kHz 里有一半是空的",
    status: "ready",
    model: "dsb-ssb",
    controls: KNOWLEDGE_CONTROLS["dsb-ssb"],
  },
  {
    id: "5-envrc",
    no: 5,
    title: "检波 RC 有上下两个边界",
    question: "包络检波的 RC 取 200 µs，会跟上包络还是跟上载波？",
    params: { kprc: 50 },
    failParams: { kprc: 200 },
    failNote:
      "RC 超过 1/(2πfm) = 106.1 µs，电容放电太慢，输出走成一条斜线切进包络",
    status: "ready",
    model: "envelope-rc",
    controls: KNOWLEDGE_CONTROLS["envelope-rc"],
  },
  {
    id: "5-carson",
    no: 5,
    title: "卡森带宽里那两个边带",
    question: "β = 2 的调频信号，只按两倍频偏给带宽够不够？",
    params: { beta: 2, cabasis: 0 },
    failParams: { cabasis: 1 },
    failNote: "只算 2Δf = 6.0 kHz，比卡森带宽少了两个第一边带",
    status: "ready",
    model: "carson",
    controls: KNOWLEDGE_CONTROLS["carson"],
  },
  {
    id: "5-gain",
    no: 5,
    title: "调频的制度增益是 3β²(β+1)",
    question: "β = 0.5 时按 3β² 算出的制度增益，为什么差得远？",
    params: { beta: 2, gbbasis: 0 },
    failParams: { gbbasis: 1 },
    failNote: "3β² = 12.0 倍，真值是 3β²(β+1) = 36.0 倍，漏掉 (β+1)",
    status: "ready",
    model: "fm-gain",
    controls: KNOWLEDGE_CONTROLS["fm-gain"],
  },
  {
    id: "5-pre",
    no: 5,
    title: "预加重的转折要落在带内",
    question: "预加重 RC 取 200 µs，调频的三角噪声真的被压下去了吗？",
    params: { kppre: 200 },
    failParams: { kppre: 20 },
    failNote:
      "RC 太小、转折 7.96 kHz 已经高过消息最高频 1.5 kHz，整段消息都没被提升",
    status: "ready",
    model: "preemphasis",
    controls: KNOWLEDGE_CONTROLS["preemphasis"],
  },
  {
    id: "5-threshold",
    no: 5,
    title: "调频的高增益只在门限以上",
    question: "输入信噪比掉到 12 dB 时，调频输出还按制度增益往上算吗？",
    params: { beta: 2, snrIn: 25 },
    failParams: { beta: 2, snrIn: 8 },
    failNote: "输入 8 dB 低于门限 14.75 dB，输出按 2.5 dB/dB 陡降",
    status: "ready",
    model: "fm-threshold",
    controls: KNOWLEDGE_CONTROLS["fm-threshold"],
  },
  {
    id: "5-amfm",
    no: 5,
    title: "弱信号下 AM 反而赢",
    question: "同样的 8 dB 输入，AM 和 FM 谁的输出信噪比高？",
    params: { m: 0.6, beta: 2, snrIn: 25 },
    failParams: { m: 0.6, beta: 2, snrIn: 4 },
    failNote:
      "输入 4 dB 远低于门限 14.8 dB，FM 只剩 −7.3 dB，反被 AM 的 −1.2 dB 压过一截",
    status: "ready",
    model: "am-vs-fm",
    controls: KNOWLEDGE_CONTROLS["am-vs-fm"],
  },
];

export const KNOWLEDGE_POINTS: KnowledgePoint[] = [
  ...CH1,
  ...CH2,
  ...CH3,
  ...CH4,
  ...CH5,
  ...CH6,
  ...CH7,
  ...CH8,
  ...CH9,
  ...CH10,
  ...CH11,
  ...CH12,
  ...CH13,
];

/** 登记了几条（含 `model`）。面板脚注报账用，别拿它当「能点几个」。 */
export const KNOWLEDGE_TOTAL = KNOWLEDGE_POINTS.length;

/** 其中已能点开几条：`model` 那几条只是待办，不算入口。 */
export const KNOWLEDGE_READY = KNOWLEDGE_POINTS.filter(
  (item) => item.status === "ready",
).length;

/** 某章能点开的知识点（`model` 那几条不返回，按钮不该点着没反应）。 */
export function knowledgeForChapter(no: number): KnowledgePoint[] {
  return KNOWLEDGE_POINTS.filter(
    (item) => item.no === no && item.status === "ready",
  );
}

/** 按 id 取一条能点开的；`model` 与不存在的 id 都返回 null。 */
export function knowledgeById(id: string | null): KnowledgePoint | null {
  if (!id) return null;
  const hit = KNOWLEDGE_POINTS.find((item) => item.id === id);
  return hit && hit.status === "ready" ? hit : null;
}

/** 从地址栏取 `kp=`：只做字符串清洗，认不认这条由 knowledgeById 定。 */
export function readKnowledgeId(query: string | null): string | null {
  const id = (query ?? "").trim();
  return /^[0-9]+-[a-z]+$/.test(id) ? id : null;
}

/** 某章注册了几条（含 `model`）：面板上写「5 条里 2 条能点」用的是这个数。 */
export function knowledgeCount(no: number): number {
  return KNOWLEDGE_POINTS.filter((item) => item.no === no).length;
}

/** 该知识点的完整参数：章默认值打底，再盖上知识点自己那几键。 */
export function pointParams(
  no: number,
  point: KnowledgePoint,
): Record<string, number> {
  const chapter = chapterByNo(no);
  if (!chapter) return { ...point.params };
  return { ...chapter.defaults, ...point.params };
}

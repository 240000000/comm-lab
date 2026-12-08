// 一学期怎么用：16 周排课，与 docs/works-intro.md 第五节同源。
// 每行只放仓库里真实存在的点，页面与文档不一致时以这里为准。

export type SemesterScreen = {
  pack: string;
  id: string;
};

export type SemesterWeek = {
  from: number;
  to: number;
  topic: string;
  screens: SemesterScreen[];
  homework: string;
  ask: string;
};

export type SemesterMilestone = {
  week: number;
  text: string;
};

export const SEMESTER_WEEKS: SemesterWeek[] = [
  {
    from: 1,
    to: 1,
    topic: "通信系统组成、为什么用正弦",
    ask: "如果只用正弦波，为什么不能让两个系统同时用同一个频率？",
    screens: [{ pack: "comm", id: "comm-shannon" }],
    homework: "讲清「为什么不能只要正弦」",
  },
  {
    from: 2,
    to: 3,
    topic: "傅里叶级数与频谱、能量与功率",
    ask: "方波前五项拼出来，为什么在跳变点附近总是多出一个小尖？",
    screens: [
      { pack: "comm", id: "2-sine" },
      { pack: "comm", id: "2-line" },
    ],
    homework: "画出方波前五项并说清吉布斯",
  },
  {
    from: 4,
    to: 5,
    topic: "抽样与重建、量化",
    ask: "抽样率刚好等于两倍最高频率时，重建还差什么？",
    screens: [{ pack: "comm", id: "comm-pcm" }],
    homework: "交一张「量化噪声随比特数」的截图",
  },
  {
    from: 6,
    to: 6,
    topic: "线性调制（DSB/SSB/AM）",
    ask: "DSB 和 AM 的功率差，最后是谁在买单？",
    screens: [{ pack: "comm", id: "comm-am" }],
    homework: "比较三种调制的占用带宽",
  },
  {
    from: 7,
    to: 7,
    topic: "调频与卡森公式",
    ask: "卡森公式里那个 2，是从哪一步冒出来的？",
    screens: [
      { pack: "comm", id: "comm-fm" },
      { pack: "comm", id: "5-carson" },
    ],
    homework: "估算给定 Δf 下的带宽",
  },
  {
    from: 8,
    to: 9,
    topic: "基带传输、码间干扰、眼图",
    ask: "眼图闭上时，码元到底错在哪个位置？",
    screens: [
      { pack: "comm", id: "6-isi" },
      { pack: "comm", id: "6-nyquist" },
    ],
    homework: "调到「眼图最开」并记下滚降系数",
  },
  {
    from: 10,
    to: 11,
    topic: "带通调制、误码率",
    ask: "同样的平均功率，为什么 16QAM 比 QPSK 更容易错？",
    screens: [
      { pack: "comm", id: "7-pe" },
      { pack: "comm", id: "8-rolloff" },
    ],
    homework: "给出 16QAM 在 12 dB 的理论误码率",
  },
  {
    from: 12,
    to: 12,
    topic: "最佳接收与匹配滤波",
    ask: "匹配滤波器为什么偏偏在采样时刻信噪比最大？",
    screens: [
      { pack: "comm", id: "9-mf" },
      { pack: "comm", id: "9-ber" },
    ],
    homework: "解释「相关器等价于匹配滤波」",
  },
  {
    from: 13,
    to: 13,
    topic: "信源编码与熵",
    ask: "熵是下界，可为什么霍夫曼码常常达不到它？",
    screens: [
      { pack: "comm", id: "comm-shannon" },
      { pack: "comm", id: "1-entropy" },
    ],
    homework: "对一段英文估熵，说清为什么压不到 0",
  },
  {
    from: 14,
    to: 14,
    topic: "信道编码入门",
    ask: "码率 1/2 的卷积码，凭什么能纠错？",
    screens: [
      { pack: "comm", id: "11-distance" },
      { pack: "comm", id: "2-conv" },
    ],
    homework: "用汉明距解释「纠一位错」",
  },
  {
    from: 15,
    to: 15,
    topic: "多载波与循环前缀",
    ask: "循环前缀明明是冗余，为什么反而让系统更抗多径？",
    screens: [{ pack: "comm", id: "8-cp" }],
    homework: "说明 CP 为什么能吃多径",
  },
  {
    from: 16,
    to: 16,
    topic: "复盘与答辩",
    ask: "把一学期的线串起来：从信源到信道，哪一步损失最大？",
    screens: [],
    homework: "把任意一屏讲给没学过的人听",
  },
];

export const SEMESTER_MILESTONES: SemesterMilestone[] = [
  { week: 4, text: "能独立解释「抽样定理为什么是 2B」" },
  { week: 11, text: "能自己算一次误码率，并与屏幕上的读数对上" },
  { week: 16, text: "能把一屏讲给没学过的人听" },
];

export function weekLabel(week: SemesterWeek): string {
  return week.from === week.to ? `第 ${week.from} 周` : `第 ${week.from}—${week.to} 周`;
}

export function screenOf(pack: string, id: string): SemesterScreen {
  return { pack, id };
}

/** 学期里出现过的屏幕，按出现顺序去重。 */
export function screensOf(weeks: SemesterWeek[]): SemesterScreen[] {
  const seen = new Set<string>();
  const out: SemesterScreen[] = [];
  for (const week of weeks) {
    for (const screen of week.screens) {
      const key = `${screen.pack}/${screen.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(screen);
    }
  }
  return out;
}

/** 16 周是否连续覆盖，给测试与文档用。 */
export function weeksCover(fromWeek: number, toWeek: number): boolean {
  if (fromWeek < 1 || toWeek < fromWeek) return false;
  return SEMESTER_WEEKS.every((week) => week.from >= fromWeek && week.to <= toWeek);
}

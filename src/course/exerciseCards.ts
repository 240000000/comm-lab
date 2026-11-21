import type { KnowledgeModelKind } from "../core/course.ts";

/** 验收答案卡：一个题型挑一道真题，题干给的数量就是滑块位置，读出来的数就是答案。
 *  期望值全部是手算闭式解（note 里写式子），不是从屏幕上抄回来的。 */
export type ExerciseCard = {
  exercise: string;
  model: KnowledgeModelKind;
  params: Record<string, number>;
  note: string;
  answers: string[];
};

export const EXERCISE_CARDS: ExerciseCard[] = [
  {
    exercise: "2-9",
    model: "signal-spectrum",
    params: { kpsw: 0, kpsa: 6, kpsf: 2, kpst: 0.5, kpsp: 1 },
    note: "正弦只有 ±f0 两根线，幅度 A/2 = 3 V",
    answers: ["±2.0 kHz", "3.00 V"],
  },
  {
    exercise: "3-1",
    model: "random-process",
    params: { kprpmu: 0, kprpsg: 1, kprpa: 2, kprpb: 1, kprpm: 0, kprprc: 1, kprpbw: 10, kprpn0: 1, kprps: 1 },
    note: "Y=2X+1：均值 2·0+1、方差 4·1；RC 低通输出功率 N0/(4RC)=1/(4·1)",
    answers: ["0.250 mW", "6.02 dB"],
  },
  {
    exercise: "5-1",
    model: "analog-mod",
    params: { kpamt: 0, kpamc: 10, kpamm: 0.5, kpama: 5, kpaml: 50, kpamf: 1, kpamd: 5, kpamn: 0.01, kpamch: 20 },
    note: "AM：P = A0²/(2R)(1+m²/2) = 1/(100)·1.5、B = 2fm、G = 2m²/(2+m²)",
    answers: ["1.125 W", "2.0 kHz", "0.22"],
  },
  {
    exercise: "6-3",
    model: "baseband-response",
    params: { kpbbh: 0, kpbbb: 10, kpbba: 0, kpbbt: 50 },
    note: "理想低通：第一过零点 1/(2B) = 50 μs、最大无 ISI 速率 2B = 20 kBd",
    answers: ["50.0 μs", "20.00 kBd"],
  },
  {
    exercise: "6-7",
    model: "linecode-waveform",
    params: { kpbw: 45061, kpbwl: 16, kpbc: 1, kpbcd: 0, kpbbr: 2400 },
    note: "1011000000000101 有 4 个连零的段，HDB3 每段换成 000V/B00V 后最长连零 ≤ 3",
    answers: ["替换后最长连零 3 个"],
  },
  {
    exercise: "7-3",
    model: "power-link",
    params: { kplpt: 30, kpla: 10, kplgt: 10, kplgr: 10, kplf: 2, kpld: 10, kplt: 290, kplb: 100, kplnf: 2 },
    note: "载波功率 P = A²/2 = 100/2，与发射功率、增益、距离无关",
    answers: ["50.00 W"],
  },
  {
    exercise: "7-6",
    model: "ber-answer",
    params: { kpebn0: 11, kptarget: -5 },
    note: "2PSK 的理论误码率 Pe = Q(√(2Eb/N0))，11 dB 时在 1e-7 量级",
    answers: ["2.61e-7"],
  },
  {
    exercise: "7-16",
    model: "bw-rolloff",
    params: { kpbwrb: 2400, kpbwm: 2, kpbwa: 0, kpbwch: 4000 },
    note: "2PSK 2400 b/s、α=0：主瓣带宽 2Rs = 4800 Hz、实际占用 Rs = 2400 Hz",
    answers: ["4800 Hz", "2400 Hz"],
  },
  {
    exercise: "10-1",
    model: "sample-spec",
    params: { kpfs: 10, kpfm: 4 },
    note: "奈奎斯特下限 2f_max = 8 kHz，当前 10 kHz 不混叠",
    answers: ["8.0 kHz"],
  },
  {
    exercise: "10-2",
    model: "rate-budget",
    params: { kpfs: 8, kpbits: 8, kpmux: 2 },
    note: "单路 8·8 = 64 kb/s，2 路复用 128 kb/s，取 8 kHz 抽样要 128 kHz",
    answers: ["128.0 kHz"],
  },
  {
    exercise: "11-3",
    model: "code-distance",
    params: { kpdmin: 4, kperr: 1 },
    note: "d_min=4 能纠 ⌊(4−1)/2⌋ = 1 位、检 3 位",
    answers: ["1 位"],
  },
  {
    exercise: "11-8",
    model: "block-cyclic",
    params: { kpbn: 7, kpbk: 4, kpbe: 0 },
    note: "(7,4) 循环码：2^4 = 16 个码字，d_min = 3，t = 1",
    answers: ["16 个", "3 位"],
  },
  {
    exercise: "11-16",
    model: "convolutional-code",
    params: { kpcn: 0, kpcb: 11, kpcbl: 4, kpcr: 0 },
    note: "(2,1,3)：2^(N−1) = 4 个状态、d_free = 5、增益 10lg(1/2·5) = 3.98 dB",
    answers: ["4 个", "3.98 dB"],
  },
  {
    exercise: "12-1",
    model: "pn-sequence",
    params: { kpn: 3, kpg: 5, kpinit: 4, kpk: 1 },
    note: "1 + x + x³ 是本原多项式：周期 2³−1 = 7、平衡性 4 个 1 / 3 个 0",
    answers: ["7 拍", "4 / 3"],
  },
  {
    exercise: "13-4",
    model: "barker-sync",
    params: { kpblen: 13, kpbert: 1, kpbpe: 0.01, kpbthr: 6, kpbwin: 4 },
    note: "13 位巴克码：主瓣 13、旁瓣 1、峰旁比 13:1",
    answers: ["13", "1"],
  },
  {
    exercise: "13-3",
    model: "sync-error",
    params: { kpsebn: 20, kpseps: 0.5, kpsphi: 30, kpsalp: 0.35 },
    note: "相位差 30°：损失 −20lg cos30° = 1.25 dB、眼开 cos30° = 0.8660",
    answers: ["1.25 dB", "0.8660"],
  },
];



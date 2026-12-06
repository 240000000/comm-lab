import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { viewOfPoint, pointOf } from "../src/content/engine.ts";
import { qFunction } from "../src/core/ber.ts";
import type { CoursePack } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../public/content/", import.meta.url));
const packs = new Map<string, CoursePack>();

function packOf(id: string): CoursePack {
  const hit = packs.get(id);
  if (hit) return hit;
  const loaded = JSON.parse(readFileSync(root + id + "/course.json", "utf8")) as CoursePack;
  packs.set(id, loaded);
  return loaded;
}

/** 按给定参数算一遍，取指定读数；读数取不到就让测试失败。 */
function read(pack: string, kp: string, overrides: Record<string, number>, label: string): number {
  const view = viewOfPoint(pointOf(packOf(pack), kp), overrides);
  const row = view.readouts.find((one) => one.label === label);
  assert.ok(row, `${pack}/${kp} 没有读数「${label}」`);
  const value = Number(String(row.value).replace(/[^\d.eE+-]/g, ""));
  assert.ok(Number.isFinite(value), `${pack}/${kp}/${label} 读出来不是数：${row.value}`);
  return value;
}

function near(actual: number, expected: number, tol: number, where: string): void {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${where}：读数 ${actual}，按公式应为 ${expected}（容差 ${tol}）`,
  );
}

test("期望值：卡森带宽、调频指数、制度增益按公式复算", () => {
  const df = 5;
  const fm = 1;
  near(read("comm", "5-fmband", { df, fm }, "卡森带宽"), 2 * (df + fm), 0.05, "卡森带宽");
  near(read("comm", "5-fmband", { df, fm }, "调频指数 β"), df / fm, 0.005, "调频指数");
  near(read("comm", "5-fmband", { df, fm }, "制度增益"), 3 * (df / fm) ** 2 * (df / fm + 1), 0.5, "制度增益");
});

test("期望值：矩形脉冲串的谱线间隔、第一零点、占空比、零点前的线数", () => {
  const T = 2;
  const tau = 0.5;
  near(read("comm", "2-pulse", { T, tau }, "谱线间隔"), 1 / T, 0.005, "谱线间隔");
  near(read("comm", "2-pulse", { T, tau }, "包络第一零点"), 1 / tau, 0.02, "包络第一零点");
  near(read("comm", "2-pulse", { T, tau }, "占空比"), tau / T, 0.005, "占空比");
  near(read("comm", "2-pulse", { T, tau }, "零点前有几根线"), Math.floor(T / tau), 0, "零点前的线数");
});

test("期望值：PCM 码率、量化电平数、量化信噪比", () => {
  const fs = 8;
  const bits = 8;
  near(read("comm", "10-pcm", { fs, bits }, "码率"), fs * bits, 0.05, "码率");
  near(read("comm", "10-pcm", { fs, bits }, "量化电平数"), 2 ** bits, 0, "量化电平数");
  near(read("comm", "10-pcm", { fs, bits }, "量化信噪比"), 6.02 * bits + 1.76, 0.01, "量化信噪比");
});

test("期望值：m 序列的周期上限与一周期里 1 的个数", () => {
  near(read("comm", "12-mseq", {}, "满周期上限（非零状态数）"), 2 ** 3 - 1, 0, "周期上限");
  near(read("comm", "12-mseq", {}, "一周期里 1 的个数"), 2 ** (3 - 1), 0, "一周期里 1 的个数");
});

test("期望值：纠错能力 floor((d−1)/2)、检错能力 d−1、还差的距离", () => {
  const dmin = 7;
  const need = 2;
  near(read("comm", "11-miscorrect", { dmin, need }, "能纠几位"), Math.floor((dmin - 1) / 2), 0, "能纠几位");
  near(read("comm", "11-miscorrect", { dmin, need }, "能检几位"), dmin - 1, 0, "能检几位");
  near(read("comm", "11-miscorrect", { dmin, need }, "还差的距离"), Math.max(0, 2 * need + 1 - dmin), 0, "还差的距离");
});

test("期望值：科斯塔斯环的稳态相差与锁定点个数", () => {
  const theta0 = 1;
  near(read("comm", "13-costas", { theta0 }, "稳态相差"), (theta0 * 180) / Math.PI, 0.05, "稳态相差");
  near(read("comm", "13-costas", { theta0 }, "锁定点个数"), 2, 0, "锁定点个数");
  near(read("comm", "13-costas", { theta0 }, "模糊角度"), 180, 0, "模糊角度");
});

test("期望值：平方环的噪声倍数与信噪比代价", () => {
  near(read("comm", "13-carrier", { loopkind: 0 }, "所选环路的噪声倍数"), 2, 0, "噪声倍数");
  near(read("comm", "13-carrier", { loopkind: 0 }, "信噪比代价"), 10 * Math.log10(2), 0.005, "信噪比代价");
});

test("期望值：相关样本的方差放大倍数与漏项代价", () => {
  const rho = 0.6;
  const gain = 1 / (1 - rho ** 2);
  near(read("comm", "3-filter", { rho }, "方差放大倍数"), gain, 0.005, "方差放大倍数");
  near(read("comm", "3-filter", { rho }, "漏掉这一项会差"), 10 * Math.log10(gain), 0.005, "漏项代价");
});

test("期望值：DPCM 的预测增益与等效比特", () => {
  const corr = 0.95;
  const gain = 10 * Math.log10(2 / (1 - corr));
  near(read("comm", "10-dpcm", { corr }, "预测增益"), gain, 0.005, "预测增益");
  near(read("comm", "10-dpcm", { corr }, "等效多几比特"), gain / 6.02, 0.005, "等效多几比特");
});

test("期望值：RC 充电的时间常数与三个时间点", () => {
  const R = 2;
  const C = 1;
  near(read("circuit", "circuit-rc", { R, C }, "时间常数 τ"), R * C, 0.005, "时间常数");
  near(read("circuit", "circuit-rc", { R, C }, "到 63% 用时"), R * C, 0.005, "63% 用时");
  near(read("circuit", "circuit-rc", { R, C }, "到 95% 用时"), 3 * R * C, 0.005, "95% 用时");
  near(read("circuit", "circuit-rc", { R, C }, "进稳态（5τ）"), 5 * R * C, 0.005, "5τ");
});

test("期望值：16QAM 的星座阶数与每符号所需 SNR", () => {
  const k = 4;
  near(read("comm", "8-fragile", { k }, "星座阶数"), 2 ** k, 0, "星座阶数");
  near(read("comm", "8-fragile", { k }, "需要的每符号 SNR"), 10 * Math.log10((2 ** k - 1) / 3), 0.05, "所需 SNR");
});

test("期望值：理论误码率就是 Q(√(2Eb/N0))，实测线是它的 1.5 倍", () => {
  const ebn0Db = 10;
  const expected = qFunction(Math.sqrt(2 * 10 ** (ebn0Db / 10)));
  near(read("comm", "8-mc", { ebn0Db }, "理论误码率"), expected, expected * 0.02, "理论误码率");
  near(read("comm", "8-mc", { ebn0Db }, "差多少倍"), 1.5, 0.005, "差多少倍");
});

test("期望值：窗长决定频率分辨率，窗里有几个周期", () => {
  const T = 2;
  const f0 = 1;
  near(read("dsp-downey", "td-spec", { T, f0 }, "频率分辨率 1/T"), 1 / T, 0.005, "频率分辨率");
  near(read("dsp-downey", "td-spec", { T, f0 }, "一个窗里有几个周期"), T * f0, 0.005, "窗内周期数");
});

test("期望值：平衡序列里一个周期 1 比 0 多一个", () => {
  // taps = 5 时周期是 7，读数按画出来的窗口统计；画两个周期就该多 2。
  const len = 14;
  near(read("comm", "12-balance", { len }, "1 比 0 多几个"), len / 7, 0, "1 比 0 多的个数");
});

test("闸门自检：把一处公式改错一位，期望值就会红", () => {
  // 这条不验内容包，验的是「闸门真的咬得住」：构造一个被改坏的读数，
  // 确认它算出来的数跟期望值不同——否则上面 35 条期望值可能只是摆设。
  const point = pointOf(packOf("comm"), "5-fmband");
  const broken = {
    ...point,
    readouts: point.readouts.map((one) =>
      one.label === "卡森带宽" ? { ...one, expr: "2*(df + 2*fm)" } : one,
    ),
  };
  const view = viewOfPoint(broken, { df: 5, fm: 1 });
  const row = view.readouts.find((one) => one.label === "卡森带宽");
  assert.ok(row, "改坏的读数也要能算出来");
  const value = Number(String(row.value).replace(/[^\d.eE+-]/g, ""));
  assert.notEqual(value, 12, "改坏之后仍然算出 12，说明这条期望值没咬住");
  near(value, 2 * (5 + 2 * 1), 0.05, "改坏之后的新值");
});

const PI = Math.PI;

test("期望值（signals）：采样率、采样间隔与混叠频率", () => {
  const f0 = 3;
  const fs = 20;
  near(read("signals", "sig-sampling", { f0, fs }, "奈奎斯特率"), 2 * f0, 0.005, "奈奎斯特率");
  near(read("signals", "sig-sampling", { f0, fs }, "采样间隔"), 1000 / fs, 0.005, "采样间隔");
  near(read("signals", "sig-sampling", { f0, fs }, "混叠后的频率"), Math.abs(f0 - Math.round(f0 / fs) * fs), 0.005, "混叠频率");
});

test("期望值（signals）：两条矩形卷积的峰值、平顶与底宽", () => {
  const A = 2;
  const T1 = 1;
  const T2 = 2;
  near(read("signals", "sig-conv", { A, T1, T2 }, "峰值"), A * A * Math.min(T1, T2), 0.005, "峰值");
  near(read("signals", "sig-conv", { A, T1, T2 }, "平顶宽度"), Math.abs(T1 - T2), 0.005, "平顶宽度");
  near(read("signals", "sig-conv", { A, T1, T2 }, "底宽"), T1 + T2, 0.005, "底宽");
});

test("期望值（signals）：一阶 RC 的 10 kHz 增益与斜线估计", () => {
  const fc = 1;
  near(read("signals", "sig-rc", { fc }, "3 dB 带宽"), fc, 0.005, "3 dB 带宽");
  near(read("signals", "sig-rc", { fc }, "10 kHz 处增益"), 20 * Math.log10(1 / Math.sqrt(1 + (10 / fc) ** 2)), 0.01, "10 kHz 增益");
  near(read("signals", "sig-rc", { fc }, "斜线在那儿的估计"), 20 * Math.log10(Math.min(1, fc / 10)), 0.01, "斜线估计");
});

test("期望值（dsp）：量化台阶、最大误差与量化信噪比", () => {
  const b = 8;
  const A = 1;
  near(read("dsp", "dsp-quant", { b, A }, "量化台阶 q"), A / 2 ** (b - 1), 1e-4, "量化台阶");
  near(read("dsp", "dsp-quant", { b, A }, "最大量化误差"), A / 2 ** b, 1e-4, "最大量化误差");
  near(read("dsp", "dsp-quant", { b, A }, "量化信噪比"), 6.02 * b + 1.76, 0.05, "量化信噪比");
});

test("期望值（dsp）：FIR 的群时延、奈奎斯特增益、直流增益", () => {
  const N = 7;
  near(read("dsp", "dsp-fir", { N }, "群时延"), (N - 1) / 2, 0.005, "群时延");
  near(read("dsp", "dsp-fir", { N }, "奈奎斯特处增益"), Math.abs(Math.sin((PI * N) / 2)) / N, 0.005, "奈奎斯特增益");
  near(read("dsp", "dsp-fir", { N }, "直流增益"), 1, 0.005, "直流增益");
});

test("期望值（downey）：方波各次谐波幅度与基波周期", () => {
  const A = 2;
  const f0 = 2;
  near(read("dsp-downey", "td-signal", { A, f0 }, "基波幅度"), A, 0.005, "基波幅度");
  near(read("dsp-downey", "td-signal", { A, f0 }, "三次谐波幅度"), A / 3, 0.005, "三次谐波");
  near(read("dsp-downey", "td-signal", { A, f0 }, "五次谐波幅度"), A / 5, 0.005, "五次谐波");
  near(read("dsp-downey", "td-signal", { A, f0 }, "基波周期"), 1 / f0, 0.005, "基波周期");
});

test("期望值（downey）：白噪声的均方与 RMS", () => {
  const A = 1;
  near(read("dsp-downey", "td-noise", { A }, "均方值 A²/3"), (A * A) / 3, 1e-4, "均方值");
  near(read("dsp-downey", "td-noise", { A }, "RMS"), A / Math.sqrt(3), 1e-4, "RMS");
  near(read("dsp-downey", "td-noise", { A }, "若按正弦 A²/2"), (A * A) / 2, 1e-4, "正弦均方");
});

test("期望值（downey）：平均 w 个样本，RMS 掉 √w、dB 掉 10log10(w)", () => {
  const w = 16;
  const sigma = 1;
  near(read("dsp-downey", "td-conv", { w, sigma }, "平滑后 RMS"), sigma / Math.sqrt(w), 0.005, "平滑后 RMS");
  near(read("dsp-downey", "td-conv", { w, sigma }, "降了几倍"), Math.sqrt(w), 0.005, "降了几倍");
  near(read("dsp-downey", "td-conv", { w, sigma }, "换算成 dB"), -10 * Math.log10(w), 0.005, "dB");
});

test("期望值（circuit）：串联谐振的 f0、Q 与带宽", () => {
  const L = 100;
  const C = 100;
  const R = 50;
  const f0 = 159.155 / Math.sqrt(L * C);
  const q = (1000 / R) * Math.sqrt(L / C);
  near(read("circuit", "circuit-rlc", { L, C, R }, "谐振频率 f0"), f0, 0.01, "谐振频率");
  near(read("circuit", "circuit-rlc", { L, C, R }, "品质因数 Q"), q, 0.01, "品质因数");
  near(read("circuit", "circuit-rlc", { L, C, R }, "3 dB 带宽"), f0 / q, 0.005, "3 dB 带宽");
});

test("期望值（mit6003）：方波谐波幅度与截断误差上限", () => {
  const n = 5;
  const A = 1;
  near(read("mit6003", "mit-fs", { n, A }, "基波幅度"), (4 * A) / PI, 0.005, "基波幅度");
  near(read("mit6003", "mit-fs", { n, A }, "第 n 次谐波"), (4 * A) / (PI * n), 0.005, "第 n 次谐波");
  near(read("mit6003", "mit-fs", { n, A }, "截断误差上限"), (4 * A) / (PI * (n + 1)), 0.005, "截断误差");
});

test("期望值（mit6003）：离散频率 Fold 与方波卷积宽度", () => {
  const w = 4;
  near(read("mit6003", "mit-dt", { w }, "折叠后 |ω−2π|"), Math.abs(w - 2 * PI), 0.005, "折叠频率");
  const t1 = 2;
  const t2 = 3;
  near(read("mit6003", "mit-conv", { t1, t2 }, "输出宽度"), t1 + t2, 0.005, "输出宽度");
  near(read("mit6003", "mit-conv", { t1, t2 }, "输出峰值"), Math.min(t1, t2), 0.005, "输出峰值");
  near(read("mit6003", "mit-conv", { t1, t2 }, "面积"), t1 * t2, 0.005, "面积");
});

test("期望值（mit6003）：负反馈的闭环增益、压缩比与环路增益", () => {
  const A = 20;
  const B = 0.2;
  near(read("mit6003", "mit-fdbk", { A, B }, "闭环增益"), A / (1 + A * B), 0.005, "闭环增益");
  near(read("mit6003", "mit-fdbk", { A, B }, "增益压缩比"), 1 / (1 + A * B), 0.005, "压缩比");
  near(read("mit6003", "mit-fdbk", { A, B }, "环路增益 AB"), A * B, 0.005, "环路增益");
});

test("期望值：R318 补的读数——脉冲串基波与方波基波", () => {
  const A = 2;
  const tau = 0.5;
  const T = 2;
  near(read("comm", "2-pulse", { A, tau, T }, "基波幅度（近似）"), (2 * A * tau) / T, 1e-4, "脉冲串基波幅度");
  near(read("comm", "2-line", { A }, "方波基波幅度"), (4 * A) / Math.PI, 0.01, "方波基波幅度");
});

test("期望值：R318 补的读数——信道余量与码率占比", () => {
  const df = 5;
  const fm = 1;
  const bch = 20;
  near(read("comm", "5-fmband", { df, fm, bch }, "信道余量（卡森之外还剩多少）"), bch - 2 * (df + fm), 1e-4, "信道余量");
  const fs = 8;
  const bits = 8;
  const chan = 64;
  near(read("comm", "10-pcm", { fs, bits, chan }, "码率占信道的比例"), (fs * bits) / chan, 1e-4, "码率占比");
});

test("期望值：R318 补的读数——初态、初始电流、幅度", () => {
  const seed = 5;
  near(read("comm", "12-mseq", { seed }, "初态"), seed, 0, "m 序列初态");
  near(read("comm", "12-balance", { seed }, "用的初态"), seed, 0, "平衡序列初态");
  const R = 2;
  const U = 6;
  near(read("circuit", "circuit-rc", { R, U }, "初始电流"), U / R, 1e-4, "初始电流");
  const A = 2;
  near(read("dsp-downey", "td-spec", { A }, "幅度"), A, 0, "td-spec 幅度");
});

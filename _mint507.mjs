import { writeFileSync, mkdirSync } from "node:fs";

const points = [
  {
    id: "dsp-nyquist",
    no: 21,
    title: "采样率低于两倍最高频，正弦会折到哪",
    question: "采样定理说采样率要大于两倍最高频率。如果偏要低于它，采样点看起来像什么频率？",
    params: [
      { key: "f0", label: "信号频率", min: 10, max: 200, step: 1, unit: "kHz", default: 100 },
      { key: "fs", label: "采样率", min: 20, max: 300, step: 1, unit: "kHz", default: 250 },
    ],
    figure: {
      xLabel: "采样率（kHz）",
      yLabel: "看起来的频率（kHz）",
      from: "20",
      to: "300",
      count: 281,
      curves: [{ label: "采样点连出来的频率", expr: "abs(f0 - floor(f0/fs + 0.5)*fs)" }],
      markerX: "fs",
      markerLabel: "当前采样率",
    },
    readouts: [
      { label: "看起来的频率", expr: "abs(f0 - floor(f0/fs + 0.5)*fs)", unit: "kHz", digits: 1 },
      { label: "两倍最高频", expr: "2*f0", unit: "kHz", digits: 1 },
      { label: "离 Nyquist 门槛还差", expr: "fs - 2*f0", unit: "kHz", digits: 1, warnWhen: "fs < 2*f0" },
    ],
    conclusion:
      "采样率低于两倍信号频率时，采样点逐点连起来像另一个更低的频率，这就是混叠。门槛 2fmax 只跟最高频有关，跟带宽无关；带通信号可以按带宽另算门槛。",
    fail: { params: { fs: 120 }, note: "把采样率压到 120 kHz，低于 200 kHz 的门槛，混叠就出现了。" },
  },
  {
    id: "dsp-circular",
    no: 22,
    title: "圆周卷积要补到多长才等于线性卷积",
    question: "用 N 点 DFT 做卷积，点数不够时结果跟线性卷积差在哪？补零要补到多少？",
    params: [
      { key: "N", label: "DFT 点数", min: 8, max: 64, step: 1, unit: "点", default: 32 },
      { key: "M", label: "序列长度", min: 2, max: 32, step: 1, unit: "点", default: 8 },
    ],
    figure: {
      xLabel: "DFT 点数",
      yLabel: "混叠项的幅度",
      from: "8",
      to: "64",
      count: 57,
      curves: [{ label: "圆周卷积里混进的尾巴", expr: "abs(sin(3.14159*N/(N+M-1)))" }],
      markerX: "N + M - 1",
      markerLabel: "线性卷积长度",
    },
    readouts: [
      { label: "线性卷积长度", expr: "N + M - 1", unit: "点", digits: 0 },
      { label: "圆周卷积长度", expr: "N", unit: "点", digits: 0 },
      { label: "至少还缺几个零", expr: "M - 1", unit: "点", digits: 0, warnWhen: "N < M + 4" },
    ],
    conclusion:
      "N 点圆周卷积把超出 N 的部分折回来，叠加在开头。只有把点数补到 N+M−1（或更大）再变换，圆周卷积才和线性卷积逐点相等；补零不是提高分辨率，是把折回来的尾巴让开。",
    fail: { params: { N: 8, M: 8 }, note: "只给 8 点 DFT，尾巴折回来撞在原序列上。" },
  },
  {
    id: "dsp-roc",
    no: 23,
    title: "极点在内还是在外，决定因果系统稳不稳",
    question: "同样的 H(z) 表达式，极点落在单位圆内和圆外，收敛域和稳定性各是什么？",
    params: [{ key: "a", label: "极点位置 a", min: 0.1, max: 1.2, step: 0.01, unit: "", default: 0.8 }],
    figure: {
      xLabel: "频率（归一化）",
      yLabel: "半径",
      from: "0",
      to: "3.14",
      count: 201,
      curves: [
        { label: "极点半径 |a|", expr: "abs(a)" },
        { label: "单位圆", expr: "1" },
      ],
    },
    readouts: [
      { label: "极点半径", expr: "abs(a)", unit: "", digits: 2 },
      { label: "到单位圆的余量", expr: "1 - abs(a)", unit: "", digits: 2, warnWhen: "abs(a) >= 1" },
    ],
    conclusion:
      "因果系统的收敛域在极点半径之外。极点半径小于 1 时收敛域包住单位圆，系统稳定；等于 1 临界振荡；大于 1 单位圆落在收敛域外，有界输入也给出无界输出。",
    fail: { params: { a: 1.05 }, note: "把极点推到 1.05，因果实现下单位圆已经在收敛域外面。" },
  },
  {
    id: "dsp-zeropad",
    no: 24,
    title: "补零只把谱线加密，不会把主瓣变窄",
    question: "FFT 补零能让两根靠得很近的谱线分开吗？主瓣宽度和谱线间隔分别由什么决定？",
    params: [
      { key: "L", label: "窗长", min: 64, max: 512, step: 64, unit: "点", default: 256 },
      { key: "K", label: "补零倍数", min: 1, max: 8, step: 1, unit: "倍", default: 4 },
    ],
    figure: {
      xLabel: "窗长（点）",
      yLabel: "归一化宽度",
      from: "64",
      to: "512",
      count: 449,
      curves: [
        { label: "主瓣宽度 0.89/L", expr: "0.89/L" },
        { label: "谱线间隔 1/(L·K)", expr: "1/(L*K)" },
      ],
    },
    readouts: [
      { label: "主瓣宽度（归一化）", expr: "0.89/L", unit: "", digits: 4 },
      { label: "谱线间隔（归一化）", expr: "1/(L*K)", unit: "", digits: 5 },
      { label: "分辨率（归一化）", expr: "1/L", unit: "", digits: 4, warnWhen: "1/L > 0.01" },
    ],
    conclusion:
      "补零改变的是谱线密度，不是窗的形状。主瓣宽度由窗长和窗型决定，补零只让峰值更容易落在谱线上、看起来更平滑；真正要把两根谱线分开，只能加长窗。",
    fail: { params: { L: 64 }, note: "窗只有 64 点，主瓣宽度是 256 点时的四倍。" },
  },
  {
    id: "dsp-picket",
    no: 25,
    title: "谱线没落在 bin 上，读数低了多少",
    question: "信号频率落在两根 DFT 谱线正中间时，测到的幅度会掉多少？这个损失由什么决定？",
    params: [
      { key: "delta", label: "离最近谱线的距离", min: 0.05, max: 0.95, step: 0.05, unit: "bin", default: 0.1 },
      { key: "N", label: "窗长", min: 16, max: 256, step: 16, unit: "点", default: 64 },
    ],
    figure: {
      xLabel: "离谱线的距离（bin）",
      yLabel: "读数（相对幅度）",
      from: "0.05",
      to: "0.95",
      count: 91,
      curves: [{ label: "读数", expr: "abs(sin(3.14159*delta)/(N*sin(3.14159*delta/N)+1e-12))" }],
    },
    readouts: [
      { label: "读数损失", expr: "20*log10(abs(sin(3.14159*delta)/(N*sin(3.14159*delta/N)+1e-12)))", unit: "dB", digits: 2, warnWhen: "20*log10(abs(sin(3.14159*delta)/(N*sin(3.14159*delta/N)+1e-12))) < -3" },
      { label: "相对幅度", expr: "abs(sin(3.14159*delta)/(N*sin(3.14159*delta/N)+1e-12))", unit: "", digits: 3 },
    ],
    conclusion:
      "矩形窗的谱线是 sinc 形状。频率落在两根谱线正中间时读数掉到 0.637 倍（约 −3.9 dB），这就是栅栏效应；加窗能压旁瓣，但主瓣变宽，损失曲线也跟着变。",
    fail: { params: { delta: 0.5 }, note: "频率正好卡在两根谱线中间，损失最大。" },
  },
  {
    id: "dsp-welch",
    no: 26,
    title: "分段平均：方差降下来，分辨率让出去",
    question: "把一段长数据切成几段分别做谱、再平均，方差和频率分辨率各怎么变？",
    params: [
      { key: "L", label: "每段长度", min: 64, max: 1024, step: 64, unit: "点", default: 256 },
      { key: "K", label: "分段数", min: 1, max: 16, step: 1, unit: "段", default: 8 },
    ],
    figure: {
      xLabel: "分段数",
      yLabel: "相对量",
      from: "1",
      to: "16",
      count: 16,
      curves: [
        { label: "谱估计方差（∝1/K）", expr: "1/x" },
        { label: "分辨率（∝1/L）", expr: "1/L" },
      ],
    },
    readouts: [
      { label: "方差因子", expr: "1/K", unit: "", digits: 3 },
      { label: "分辨率（归一化）", expr: "1/L", unit: "", digits: 4 },
      { label: "总共覆盖点数", expr: "L*K", unit: "点", digits: 0, warnWhen: "1/L > 0.01" },
    ],
    conclusion:
      "周期图的方差几乎不随长度下降；分成 K 段平均能把方差压到 1/K，代价是每段变短、主瓣变宽，分辨率降低。Welch 做的是这笔交换：要平滑就少分辨，要分辨就少平均。",
    fail: { params: { L: 64 }, note: "每段只有 64 点，平均换来的平滑代价是分辨率掉到 1/64。" },
  },
  {
    id: "dsp-minphase",
    no: 27,
    title: "最小相位：同样的幅频，能量为什么挤在前面",
    question: "两个系统幅频响应完全一样，一个最小相位、一个最大相位，冲激响应的能量分布差在哪？",
    params: [{ key: "a", label: "零点位置 a", min: 0.1, max: 0.9, step: 0.05, unit: "", default: 0.5 }],
    figure: {
      xLabel: "零点位置 a",
      yLabel: "首样本能量占比",
      from: "0.1",
      to: "0.9",
      count: 81,
      curves: [
        { label: "最小相位", expr: "1/(1+x*x)" },
        { label: "最大相位", expr: "x*x/(1+x*x)" },
      ],
    },
    readouts: [
      { label: "最小相位首样本占比", expr: "1/(1+a*a)", unit: "", digits: 3 },
      { label: "最大相位首样本占比", expr: "a*a/(1+a*a)", unit: "", digits: 3 },
      { label: "能量晚到的程度", expr: "a*a/(1+a*a)", unit: "", digits: 3, warnWhen: "a*a/(1+a*a) > 0.4" },
    ],
    conclusion:
      "把 H(z)=(1−a·z⁻¹) 写成最小相位，零点在单位圆内，冲激响应 h[0]=1、h[1]=−a，能量集中在开头；写成最大相位 h[0]=−a、h[1]=1，能量被拖到后面。幅频相同，群时延和能量聚集不同。",
    fail: { params: { a: 0.9 }, note: "a 越靠近 1，最大相位把能量拖得越后。" },
  },
  {
    id: "dsp-bandpass",
    no: 28,
    title: "带通采样：门槛不是两倍载波，是两倍带宽",
    question: "中心 100 MHz、带宽 20 MHz 的带通信号，能直接用 120 MSPS 采吗？门槛到底怎么算？",
    params: [
      { key: "f0", label: "中心频率", min: 90, max: 140, step: 1, unit: "MHz", default: 100 },
      { key: "B", label: "带宽", min: 10, max: 40, step: 1, unit: "MHz", default: 20 },
      { key: "fs", label: "采样率", min: 40, max: 200, step: 1, unit: "MHz", default: 120 },
    ],
    figure: {
      xLabel: "采样率（MHz）",
      yLabel: "折叠后的中心（MHz）",
      from: "40",
      to: "200",
      count: 161,
      curves: [{ label: "折叠中心", expr: "abs(f0 - floor(f0/fs + 0.5)*fs)" }],
      markerX: "fs",
      markerLabel: "当前采样率",
    },
    readouts: [
      { label: "折叠后的中心", expr: "abs(f0 - floor(f0/fs + 0.5)*fs)", unit: "MHz", digits: 1 },
      { label: "两倍带宽", expr: "2*B", unit: "MHz", digits: 0 },
      { label: "采样率减两倍带宽", expr: "fs - 2*B", unit: "MHz", digits: 0, warnWhen: "fs < 2*B" },
    ],
    conclusion:
      "带通采样把高频段搬到一个中频上，只要采样率大于两倍带宽、且折叠后不落到负频，就不丢信息。门槛由带宽决定而不是载波：20 MHz 带宽用 120 MSPS 足够，用 40 MSPS 也能采，但中频会折叠到 20 MHz。",
    fail: { params: { fs: 40, B: 25 }, note: "采样率 40 MSPS 已经低于两倍带宽 50 MHz。" },
  },
  {
    id: "dsp-wiener",
    no: 29,
    title: "自相关和功率谱是一对傅里叶变换",
    question: "AR(1) 过程的自相关按 ρ^|k| 衰减，它的功率谱长什么样？ρ 越大谱峰高多少？",
    params: [{ key: "rho", label: "相关系数 ρ", min: 0, max: 0.95, step: 0.05, unit: "", default: 0.5 }],
    figure: {
      xLabel: "归一化频率",
      yLabel: "功率谱",
      from: "0",
      to: "3.14",
      count: 201,
      curves: [{ label: "S(f)", expr: "1 + rho*rho - 2*rho*cos(x)" }],
    },
    readouts: [
      { label: "峰谷比", expr: "pow((1+rho)/(1-rho+1e-9),2)", unit: "", digits: 2 },
      { label: "低频谱值", expr: "pow(1-rho,2)", unit: "", digits: 3 },
      { label: "谱峰尖锐程度", expr: "pow((1+rho)/(1-rho+1e-9),2)", unit: "", digits: 2, warnWhen: "rho > 0.9" },
    ],
    conclusion:
      "维纳–辛钦定理：自相关序列和功率谱是一对傅里叶变换。ρ^|k| 的自相关变换出来是洛伦兹形的谱 S(f)=1+ρ²−2ρcos(2πf)；ρ 越接近 1，谱峰越尖、峰谷比 (1+ρ)²/(1−ρ)² 越大，等效带宽越窄。",
    fail: { params: { rho: 0.95 }, note: "ρ=0.95 时峰谷比已经到 1521，谱线几乎全挤在低频。" },
  },
  {
    id: "dsp-coherent",
    no: 30,
    title: "相干积累与非相干积累：一个 10logN，一个 5logN",
    question: "重复 N 次测量再平均，信噪比能提升多少？相干和非相干差在哪？",
    params: [{ key: "N", label: "积累次数", min: 2, max: 256, step: 2, unit: "次", default: 64 }],
    figure: {
      xLabel: "积累次数",
      yLabel: "信噪比增益（dB）",
      from: "2",
      to: "256",
      count: 255,
      curves: [
        { label: "相干积累 10logN", expr: "10*log10(x)" },
        { label: "非相干积累 5logN", expr: "5*log10(x)" },
      ],
    },
    readouts: [
      { label: "相干积累增益", expr: "10*log10(N)", unit: "dB", digits: 2 },
      { label: "非相干积累增益", expr: "5*log10(N)", unit: "dB", digits: 2 },
      { label: "增益是否够 10 dB", expr: "10*log10(N)", unit: "dB", digits: 2, warnWhen: "10*log10(N) < 10" },
    ],
    conclusion:
      "相位对齐再相加，信号幅度涨 N 倍、噪声功率只涨 N 倍，信噪比涨 10logN dB；只做幅度或功率相加（非相干），信噪比只涨 5logN dB。100 次相干积累约 20 dB，非相干只有 10 dB。",
    fail: { params: { N: 4 }, note: "只积累 4 次，相干增益才 6 dB，还没到 10 dB。" },
  },
];


const whens = {
  "dsp-nyquist": "fs < 2*f0",
  "dsp-circular": "N < M + 4",
  "dsp-roc": "abs(a) >= 1",
  "dsp-zeropad": "1/L > 0.01",
  "dsp-picket": "20*log10(abs(sin(3.14159*delta)/(N*sin(3.14159*delta/N)+1e-12))) < -3",
  "dsp-welch": "1/L > 0.01",
  "dsp-minphase": "a*a/(1+a*a) > 0.4",
  "dsp-bandpass": "fs < 2*B",
  "dsp-wiener": "rho > 0.9",
  "dsp-coherent": "10*log10(N) < 10",
};
for (const p of points) if (p.fail) p.fail.when = whens[p.id];

const bundle = {
  format: "commlab-points",
  version: 1,
  source: { packId: "dsp", packTitle: "数字信号处理 · 程佩青《数字信号处理》", course: "数字信号处理（程佩青）", textbook: "程佩青《数字信号处理》" },
  points,
};
mkdirSync("build/exchange", { recursive: true });
writeFileSync("build/exchange/dsp-10.commlab-points.json", JSON.stringify(bundle, null, 2) + "\n", "utf8");
console.log("已写 build/exchange/dsp-10.commlab-points.json，" + points.length + " 个点");

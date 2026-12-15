# 对话 464 · R619 数字信号处理（换教材）扩充 10 点

## 需求
- Goal「继续扩增，知道每门课程都有100个知识点为止」第 10 轮。
- 本轮目标：dsp-downey（数字信号处理换教材）50→60 点。

## 过程
- 读 dsp-downey 现有 50 点，选 10 个不重复主题：Welch 平均、带通采样、一阶 IIR 群延迟、调频带宽、漏积分器、满度 ADC SNR、三阶交调、双线性预畸变、Blackman 窗、一阶 LPC。
- 写 `D:\harness\work\gen-dspd-r619.mjs` 生成 10 份草稿到 `tmp-dspd-r619`；首轮 4/10 通过，修复滑块未进图（L/fs、B、fs、N）、探针 a=1 除零（max(...,1e-6)）、双线性 f_a 读数写错后 10/10 通过五项检查并 `--write`。
- 写盘后 dsp-downey 50→60，全站 497（red 490 / curveOnly 7 / noReadout 0）；index 与 R298 自动更新；联动文档同步并跑门禁与发布流程。

## 结果
R619 完成：`public/content/dsp-downey/course.json` +10 个数字信号处理（换教材）知识点（no 51–60），`R298-反例体检.md` 497 条全合格，主页/作品介绍/说明/测试数字统一为 497 与数字信号处理（换教材）60 个。

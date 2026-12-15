# 对话 450 · R605

## 需求
继续按内容包框架扩充除通信原理外的课本知识点，本轮做数字信号处理（程佩青）。

## 过程
- 读 R267 规范、`scripts/content-batch.ts` 与《数字信号处理（程佩青）》现有 30 个点，避开重复（现有已有量化/窗/FFT/IIR/FIR/采样量化的基本题）。
- 写 10 个新点（no 31–40）：梳状滤波与差分器 `dsp-comb`、ΣΔ 噪声整形 `dsp-sigma-delta`、切比雪夫起伏 `dsp-cheb`、冲激不变法混叠 `dsp-imp-inv`、匹配滤波器 `dsp-matched`、群时延与相位延迟 `dsp-group-delay`、二阶陷波器 `dsp-notch`、采样时钟抖动 `dsp-jitter`、sinc 插值截断 `dsp-sinc-interp`、加窗等效噪声带宽 `dsp-enbw`。
- 体检排错：`dsp-notch` 的 |H| 在探针 r=1、w0=1、x=1 时分母为 0 → NaN，改成极点距离乘积形式并用 `min(r,0.98)` 夹住；w0 默认改 1.6 对齐档位。
- `content-batch --write` 写盘（+10 → 40 点），自动重生 R298 与数字覆盖表、迁移账本；R267 课程分布表 30→40 并追加 10 个点名与 R605 判据表。
- 全站数字联动：README 三处（362）、works-intro:87（362 屏 / 355 屏真红）、App 首页 lede 与 hero-note、LimitsPage、home-copy 断言；重录 R516 交换包演示（"第 41 个知识点"变化）。

## 结果
dsp 30→40 点，总知识点 352→362；全站真红 355 屏、曲线 7 屏、无读数 0 屏；1028 测试、227 条断言、lint 0 警告、build 通过。

## 失败与弯路
- `dsp-notch` 的 NaN 不是区间问题而是试算探针全 1：数学上 r→1 时零点与极点重合，0/0；夹住 r 即可。
- PowerShell 直接 `>` 重定向 Node 输出会得到 UTF-16/乱码，必须用 `cmd /c ... > file` 才拿到正确 UTF-8。
- 改完内容后 home-copy 与 exchange-demo 测试会因数字/编号变化先红，需同步断言与重录演示。

## 下一步
按书章节顺序继续：dsp-downey（30）、mit6003（30）、image（30）、circuit（30），每本各 10 个点；每轮沿用 content-batch 流程并同步全站数字与文档。

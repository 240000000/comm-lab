# 对话 463 · R618 信号与系统扩充 10 点

## 需求
- Goal「继续扩增，知道每门课程都有100个知识点为止」第 9 轮。
- 本轮目标：signals（信号与系统）50→60 点。

## 过程
- 读 signals 现有 50 点，选 10 个不重复主题：频谱泄漏、圆周卷积、欠采样折叠、RC 高通、相时延与群时延、单边指数频谱、下采样、插值上采样、线性相位 FIR 时延、时钟抖动。
- 写 `D:\harness\work\gen-signals-r618.mjs` 生成 10 份草稿到 `tmp-signals-r618`；首轮 content-batch 报 10 份缺顶层 `pack`，补上 `"pack": "signals"` 后 10/10 通过五项检查并 `--write`。
- 写盘后 signals 50→60，全站 487（red 480 / curveOnly 7 / noReadout 0）；index 与 R298 自动更新；联动文档同步并跑门禁与发布流程。

## 结果
R618 完成：`public/content/signals/course.json` +10 个信号与系统知识点（no 51–60），`R298-反例体检.md` 487 条全合格，主页/作品介绍/说明/测试数字统一为 487 与信号与系统 60 个。

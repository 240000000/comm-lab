# 对话 481 · R636 数字信号处理扩充 10 点

## 需求
- Goal「继续扩增，知道每门课程都有100个知识点为止」第 27 轮。
- 本轮目标：dsp（数字信号处理·程佩青）80→90 点。

## 过程
- 读 dsp 现有 80 点，选 10 个不重复主题：重叠相加、μ-law 压扩、二阶 AR 谱、卡尔曼增益、格型滤波器、Blackman-Tukey 谱估计、希尔伯特变换、归一化 LMS、Costas 环、DC blocker。
- 写 `D:\harness\work\gen-dsp-r636.mjs` 生成 10 份草稿到 `tmp-dsp-r636`；首轮 9/10 通过，dcblocker 时间常数在探针 α=1 处除零，加 `max(1-alpha,1e-4)` 后 10/10 五项检查通过并 `--write`。
- 写盘后 dsp 80→90，全站 667（red 660 / curveOnly 7 / noReadout 0）；index 与 R298 自动更新；联动文档同步并跑门禁与发布流程。

## 结果
R636 完成：`public/content/dsp/course.json` +10 个数字信号处理知识点（no 81–90），`R298-反例体检.md` 667 条全合格，主页/作品介绍/说明/测试数字统一为 667 与数字信号处理（程佩青）90 个。

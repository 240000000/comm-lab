# 对话 476 · R631 数字信号处理（换教材）扩充 10 点

## 需求
- Goal「继续扩增，知道每门课程都有100个知识点为止」第 22 轮。
- 本轮目标：dsp-downey（数字信号处理，Proakis & Manolakis）70→80 点。

## 过程
- 读 dsp-downey 现有 70 点，选 10 个不重复主题：Goertzel 单频检测、重叠保留法、多相分解、LMS 自适应滤波、实倒谱回声、希尔伯特/解析信号、CIC 抽取滤波、Kaiser 窗、谱通量/谱质心、Chirp-z。
- 写 `D:\harness\work\gen-dspd-r631.mjs` 生成 10 份草稿到 `tmp-dspd-r631`；首轮 9/10 通过，Chirp-z 默认 M=N 令反例条件在正例为真，改默认 M=128 后 10/10 通过五项检查并 `--write`。
- 写盘后 dsp-downey 70→80，全站 617（red 610 / curveOnly 7 / noReadout 0）；index 与 R298 自动更新；联动文档、测试、门禁与发布流程。

## 结果
R631 完成：`public/content/dsp-downey/course.json` +10 个数字信号处理知识点（no 71–80），`R298-反例体检.md` 617 条全合格，主页/作品介绍/说明/测试数字统一为 617 与数字信号处理（换教材）80 个。

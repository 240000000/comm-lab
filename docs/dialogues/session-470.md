# 对话 470 · R625 数字信号处理（换教材）扩充 10 点

## 需求
- Goal「继续扩增，知道每门课程都有100个知识点为止」第 16 轮。
- 本轮目标：dsp-downey（数字信号处理·换教材）60→70 点。

## 过程
- 读 dsp-downey 现有 60 点，选 10 个不重复主题：Levinson–Durbin、AR 谱、维纳去卷积、RLS、噪声整形、DDS、CORDIC、IQ 校准、CMA、Farrow。
- 写 `D:\harness\work\gen-dspd-r625.mjs` 生成 10 份草稿到 `tmp-dspd-r625`；首轮全部因 figure.from/to 用数字、4 份 question 不以「？」结尾被拦，改成字符串并补问号后 10/10 五项检查通过并 `--write`。
- 写盘后 dsp-downey 60→70，全站 557（red 550 / curveOnly 7 / noReadout 0）；index 与 R298 自动更新；联动文档同步、门禁与发布流程继续。

## 结果
R625 完成：`public/content/dsp-downey/course.json` +10 个数字信号处理（换教材）知识点（no 61–70），`R298-反例体检.md` 557 条全合格，主页/作品介绍/说明/测试数字统一为 557 与数字信号处理（换教材）70 个。

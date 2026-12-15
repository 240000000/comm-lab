# 对话 468 · R623 信号与系统扩充 10 点

## 需求
- Goal「继续扩增，知道每门课程都有100个知识点为止」第 14 轮。
- 本轮目标：signals（信号与系统）60→70 点。

## 过程
- 读 signals 现有 60 点，选 10 个不重复主题：希尔伯特变换与解析信号、带通采样、短时傅里叶变换、匹配滤波器、拉普拉斯初值定理、无失真传输、冲激串采样、时宽带宽积、汉宁窗、一阶 Sigma-Delta。
- 写 `D:\harness\work\gen-signals-r623.mjs` 生成 10 份草稿到 `tmp-signals-r623`；首轮 content-batch 全部报横轴 from/to 空表达式，把 figure.from/to 改成字符串表达式后 10/10 五项检查通过并 `--write`。
- 写盘后 signals 60→70，全站 537（red 530 / curveOnly 7 / noReadout 0）；index 与 R298 自动更新；联动文档同步、门禁与发布流程继续。

## 结果
R623 完成：`public/content/signals/course.json` +10 个信号与系统知识点（no 61–70），`R298-反例体检.md` 537 条全合格，主页/作品介绍/说明/测试数字统一为 537 与信号与系统 70 个。

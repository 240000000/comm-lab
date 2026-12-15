# 对话 459 · R614 信号与系统扩充 10 点

## 需求
- Goal「继续扩增」第 5 轮：继续给知识点包补点。
- 本轮目标：signals（信号与系统）40→50 点。

## 过程
- 读 signals 现有 40 点（ids：sig-sampling、…、sig-step-impulse），选 10 个不重复主题：相位裕度、延迟线梳状、ENOB、同频叠加、串联 RLC、占空比有效值、三角波谐波、维纳-辛钦、拍频、过采样。
- 写 `D:\harness\work\gen-signals-r614.mjs` 生成 10 份独立草稿到 `tmp-signals-r614`；content-batch 一次 10/10 通过五项检查，`--write` 写盘。
- 写盘后 signals 40→50，全站 447（red 440 / curveOnly 7 / noReadout 0）；index 与 R298 自动更新；联动文档同步并跑门禁与发布流程。

## 结果
R614 完成：`public/content/signals/course.json` +10 个信号与系统知识点（no 41–50），`R298-反例体检.md` 447 条全合格，主页/作品介绍/说明/测试数字统一为 447 与信号与系统 50 个。新知识点全部通过五项检查，含反例读数与参数签名校验。

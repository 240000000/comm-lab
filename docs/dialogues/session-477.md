# 对话 477 · R632 电路分析扩充 10 点

## 需求
- Goal「继续扩增，知道每门课程都有100个知识点为止」第 23 轮。
- 本轮目标：circuit（电路分析）70→80 点。

## 过程
- 读 circuit 现有 70 点，选 10 个不重复主题：MOSFET 共源放大器、共源共栅 Cascode、BJT 特征频率 fT、石英晶振、LDO 线性稳压、电源抑制比 PSRR、运放噪声、热阻与结温、二极管反向恢复、L 型阻抗匹配。
- 写 `D:\harness\work\gen-circuit-r632.mjs` 生成 10 份草稿到 `tmp-circuit-r632`；首轮 9/10，L 型匹配在默认 RL=R0 时 Q=0、L 恒为 0 致频率滑块不进图，改参数名为 freq 并加独立参考曲线后 10/10 通过五项检查并 `--write`。
- 写盘后 circuit 70→80，全站 627（red 620 / curveOnly 7 / noReadout 0）；index 与 R298 自动更新；联动文档同步并跑门禁与发布流程。

## 结果
R632 完成：`public/content/circuit/course.json` +10 个电路分析知识点（no 71–80），`R298-反例体检.md` 627 条全合格，主页/作品介绍/说明/测试数字统一为 627 与电路分析 80 个。

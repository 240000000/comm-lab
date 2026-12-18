# session-514：R669 答题卡自动绘图新增眼图

用户：继续项目（提交放到最后一天）。

## 本轮做了什么

- 背景：R663 给答题卡（助教看图解题）加了 `constellation` 星座图；LimitsPage 的 labs now 写着「波形 + 四档星座图；眼图与频谱图正在补」。
- `src/answer/diagram.ts`：`DIAGRAM_KINDS` 加 `eye`；新增 `EyeDiagram { kind, alpha }`、`raisedCosinePulse(t, alpha)`（与课程视图同一公式：sinc·cos/(1−(2αt)²)，奇点取 (π/4)sinc）、`EYE_SYMBOLS`（16 个 ±1，覆盖连号与翻转）、`eyeTraces(alpha, symbols, samples=32)`（返回 symbols.length−2 条轨迹，每条 65 点，t∈[−1,1] 相对码元中心）、`eyeFootnote`；`parseDiagram` 对 eye 只收 0≤alpha≤1 的数（NaN/字符串/null 全拒）。
- `src/labs/AnswerDiagram.tsx`：新增 `drawEye`（720×420 画布：±1 电平实线、−1T/0/+1T 虚线、轨迹同色半透明叠画、标题「眼图 · 升余弦 α = 0.35」）、`draw`/`footnoteOf`/aria-label/图注分支（「横轴是相对时间（码元）…理想无噪声」）。
- `src/answer/provider.ts`：提示词改「四种形状」，加 D 项眼图规格与 alpha 范围；「频谱图、原理框图别编」保留。
- `src/labs/LimitsPage.tsx`：labs now 与 next 改为「波形 + 四档星座图 + 眼图；频谱图与原理框图仍在补」。
- `tests/diagram.test.ts`：新增 1 条（alpha=0/0.35/1 通过，−0.1/1.1/'0.35'/null/NaN 拒绝；脉冲 h(0)=1、整数点≈0；15 条轨迹、65 点、中心值等于对应符号；底注含 α）。

## 验证

- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1068 条全过；`npm run build` 通过；`npm run check:docs` 238 条断言全过。
- 文档：5 份现行文档测试数 → 1068；tech-report 体积句 → JS 216.06 kB / gzip 80.94 kB / CSS 91,955 B。

## 仍缺（如实记录）

- 频谱图、原理框图仍不在自动绘图白名单里；提示词让模型省略。

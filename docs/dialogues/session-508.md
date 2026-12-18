# session-508：R663 答题卡自动绘图新增星座图

用户：都做吧（A–F 候选清单全部推进）。

## 本轮做了什么

- 背景：答题卡（助教看图解题）的 `diagram` 白名单只有 `psk-time`（2ASK/2PSK/2DPSK）与 `fsk-time`（2FSK）两种时域波形；题目要星座图时提示词让模型省略，界面上就没有图。LimitsPage 的 labs 小节写着「星座图与眼图的自动绘制…更多调制样式的图正在补」。
- `src/answer/diagram.ts`：`DIAGRAM_KINDS` 加 `constellation`；新增 `ConstellationDiagram { kind, order: 2|4|16|64 }`、`CONSTELLATION_ORDERS`、`CONSTELLATION_NAMES`、`constellationPoints(order)`（2 点为 ±1 实轴；4/16/64 为 n×n 奇整数格点）、`constellationFootnote(spec)`；`parseDiagram` 对 constellation 只收 2/4/16/64 四档，其余整份 null。
- `src/labs/AnswerDiagram.tsx`：新增 `drawConstellation`（520×420 画布，I/Q 轴、虚线格网、理想星座点、标题）；`draw` 与 `footnoteOf` 分支接入；图注三条：底注 + 「横轴 I、纵轴 Q…理想点，判决门限在相邻点中线」+（无码元信息）。
- `src/answer/provider.ts`：提示词由「两种形状」改「三种形状」，新增 C 项星座图规格与 order 取值；「眼图、频谱图、框图别编」保留。
- `src/labs/LimitsPage.tsx`：labs 的 now 加一条自动绘图能力；next 改为「眼图与频谱图正在补」。
- `tests/diagram.test.ts`：新增 1 条（四档合法、五种非法、BPSK/16QAM 格点与底注）。

## 验证

- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1060 条全过；`npm run build` 通过；`npm run check:docs` 238 条断言全过。
- 文档：5 份现行文档测试数 → 1060；tech-report 体积句 → JS 213.02 kB / gzip 79.76 kB / CSS 91,068 B。

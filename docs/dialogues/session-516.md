# session-516：R671 答题卡自动绘图新增原理框图

用户：继续项目（任务都是优化项目，按你的做、不用停）。

## 本轮做了什么

- 背景：R670 之后 LimitsPage 的 labs now 写着「…频谱图；原理框图仍在补」。
- `src/answer/diagram.ts`：`DIAGRAM_KINDS` 加 `block`；新增 `BlockChain = 'digital' | 'baseband'`、`BlockDiagram { kind, chain }`、`BLOCK_CHAINS`、`blockChain(spec)`（digital 九格：信源→信源编码→信道编码→调制→信道→解调→信道译码→信源译码→信宿；baseband 六格：信源→码型变换→信道→接收滤波→抽样判决→信宿）、`blockFootnote`；`parseDiagram` 只收两种 chain，其余整份 null。
- `src/labs/AnswerDiagram.tsx`：`drawBlock`（980×300 画布：等宽方框 + 箭头 + 信道上方噪声箭头与「噪声」标注 + 标题）；`draw`/`footnoteOf`/aria-label/图注分支。
- `src/answer/provider.ts`：提示词改「六种形状」，加 F 项框图规格；最后一句改为「其他图形（星座轨迹、计算框图等）不要编」。
- `src/labs/LimitsPage.tsx`：labs now 与 next 改为「六类自动绘图（波形/星座/眼图/频谱/框图），其他图形如实省略」。
- `tests/diagram.test.ts`：新增 1 条（digital/baseband 合法、pcm/缺 chain 拒绝、九格/六格名称与底注）。

## 验证

- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1070 条全过；`npm run build` 通过；`npm run check:docs` 238 条断言全过。
- 文档：5 份现行文档测试数 → 1070；tech-report 体积句 → JS 218.27 kB / gzip 81.67 kB / CSS 91,955 B。

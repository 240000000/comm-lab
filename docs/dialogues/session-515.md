# session-515：R670 答题卡自动绘图新增频谱图

用户：继续项目（任务都是优化项目，按你的做、不用停）。

## 本轮做了什么

- 背景：R669 之后 LimitsPage 的 labs now 写着「波形 + 四档星座图 + 眼图；频谱图与原理框图仍在补」。
- `src/answer/diagram.ts`：`DIAGRAM_KINDS` 加 `spectrum`；新增 `SpectrumDiagram { kind, modulation: 'am'|'dsb'|'ssb', carrierHz, messageHz, m }`、`SPECTRUM_MODULATIONS`、`SpectrumLine`、`spectrumLines(spec)`（AM：载波 1 + 双边带 m/2；DSB-SC：双边带；SSB：只上边带；按频率升序）、`spectrumFootnote`（带宽 2fm / SSB 为 fm）；`DIAGRAM_LIMITS` 加 freq 20–5000、m 0.1–1.5；`parseDiagram` 校验三种调制与范围。
- `src/labs/AnswerDiagram.tsx`：`drawSpectrum`（720×420：频率轴、杆状谱线 + 圆点 + 频率刻度、标题「AM 频谱 · fc = 1000 Hz · fm = 100 Hz」）；`draw`/`footnoteOf`/aria-label/图注分支（横轴频率、纵轴幅度、杆高 1 载波 / m/2 边带）。
- `src/answer/provider.ts`：提示词改「五种形状」，加 E 项频谱图规格；保留「原理框图别编」。
- `src/labs/LimitsPage.tsx`：labs now 与 next 改为「… + AM/DSB-SC/SSB 单音频谱图；原理框图仍在补」。
- `tests/diagram.test.ts`：新增 1 条（三种调制解析、fm/越界/m 越界拒绝、谱线角色与幅度、底注带宽）。

## 验证

- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1069 条全过；`npm run build` 通过；`npm run check:docs` 238 条断言全过。
- 文档：5 份现行文档测试数 → 1069；tech-report 体积句 → JS 217.24 kB / gzip 81.32 kB / CSS 91,955 B。

## 说明

- 频谱图只做单音调幅类（AM / DSB-SC / SSB），FM 频谱（贝塞尔边带）未做。

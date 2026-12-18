# R658 theory 补齐全站 767 屏

## 需求

R657 落地 theory 字段时只首批补了 15 屏，余下 752 屏未补。本轮把 767 屏全部补齐，并加测试锁住覆盖。

## 过程

- 读取 7 个内容包的 752 个未补点，按字段现状分工：
  - `definition`：直接取该屏结论句（`conclusion`）；28 屏结论超过 120 字，逐条压缩成一句（circuit-3phase、circ-bode、circ-sparam、circ-tpad、circuit-acmax、circuit-mesh、circuit-rect、circuit-class-b、circuit-bjt-switch、comm-guard、comm-jitter、comm-mimo、comm-linkbudget、comm-ofdm、comm-evm、comm-puncture、dsp-bilinear、dsp-allpass、dsp-lms、dsp-notch、img-pyramid、img-motion、mit-recon、mit-timescale、sig-rms、sig-corr、sig-hilbert、sig-sigma-delta）。
  - `formula`：取读数 `hint.formula`（剩余 752 屏里 251 屏有；全书 266 屏带公式）。
  - `magnitude`：用 `viewOfPoint` 按默认参数现算 answer 读数，写成「默认参数下，<读数>=<值>」。
- `public/content/{comm,signals,dsp,dsp-downey,circuit,mit6003,image}/course.json` 写回 theory；全量 `validatePack` 0 问题，字段均 ≤120 字。
- `tests/content-pack.test.ts` 新增覆盖测试：767 屏都有 theory，definition/formula/magnitude 非空且 ≤120 字。
- `docs/tech-report.md` 9.2 把「首批 15 屏、其余逐步补」改写为全站覆盖并说明来源；5 份现行文档测试数 1048 → 1049。

## 结果

- `npm test`：1049 条全过（新增 1 条）。
- `npm run check:docs`：238 条断言全过。
- `tsc/lint/build` 全过。
- theory 覆盖 767/767；带 formula 266 屏、带 magnitude 767 屏。

## 改动

- `public/content/*/course.json`（7 包）
- `tests/content-pack.test.ts`
- `README.md`、`docs/tech-report.md`、`docs/works-intro.md`、`docs/preview.md`、`docs/评语对照.md`
- `docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-503.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。

## 遗留

- 可选的 `hardware` 段仍未落地。
- 752 屏的 definition 取自结论句，非逐屏重新撰写；后续如需更严格的「定义」措辞可再逐屏润色。

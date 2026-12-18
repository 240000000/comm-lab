# session-512：R667 theory.definition 润色 15 条

用户：都做吧（A–F 候选清单全部推进）。

## 本轮做了什么

- 背景：F 项「752 条从结论句派生的 definition 润色」。先做质量扫描：全部 767 条 definition 长度 23–120 字（中位 65），只有 1 条含「这里」指代、没有过短条目；用「以 把/拖/参数/曲线/你/这屏/如果… 开头」筛出 15 条更像结论/祈使句而非定义的条目。
- 这 15 条逐条改写为「概念是……」的定义式（保留原意与量级数字，均 ≤120 字）：8-papr、4-diversity、dsp-polyphase、dsp-minphase、td-fir、td-welch、td-fm-carson、img-sharpen、img-avg-frames、img-laplacian、img-superres、mit-laplace、mit-roc、sig-fm、sig-fvt。
- 其余 752 条保持原样（均为带主语的陈述句，通读抽样质量可接受）；未改动 theory 的 formula / magnitude。

## 验证

- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1066 条全过（含 767 屏 theory 覆盖与 ≤120 字断言）；`npm run build` 通过；`npm run check:docs` 238 条断言全过。
- 文档数字不变（仍 1066 测试），体积句不变（仅改 JSON 数据）。

## 说明

- 这是一次「按可检查的坏味道筛出再改」的润色，不是 752 条全部重写；剩余条目若后续逐屏看到不合适，直接改对应 course.json 的 theory.definition 即可。

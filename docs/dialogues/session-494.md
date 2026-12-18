# R649 767 个知识点各一份交互规格（全站 767）

## 需求

用户指出所有知识点的交互「千篇一律」：都是滑块加曲线加读数，只是换文案；要求 767 个知识点每个都有自己的交互规格，不要再靠同一套页面换皮。

## 过程

- 先撤回上一版被否掉的「换主题/侧栏」方案，回到 R648 基线，避免在错误方向上继续叠。
- 定义 `interactionOf(point, packId)`：按内容数据给每个点分配一种交互原语，并生成该点自己的标签与提示；全站 767 个点无遗漏。
- 五种原语：
  - `drag-marker`：图上直接拖竖线改参数；绑定 `figure.markerX` 对应的参数，拖拽时隐藏该参数的滑块。
  - `compare`：默认档与失效档并排；桌面两列、窄屏一列。
  - `sweep`：单参数点加「自动扫一遍」，参数从 min 扫到 max。
  - `bit-flip`：序列点渲染可点的 0/1 比特条，点哪一位就显示哪一位。
  - `matrix-probe`：矩阵点可把鼠标移到/点中任意格子，高亮行列并显示格子值。
- `CourseChart` 增加 `onPickX`：画布变成横轴取点器，用 `valueFromX` 把指针位置换成参数值。
- 包页书目默认折起，先看到实验台；点「换教材 / 换知识点」再展开。
- 生成 `docs/criteria/R649-交互规格.json`：767 行，逐点记录 kind/label/param/hint。

## 结果

- `npm test`：1042 条，1042 通过，0 失败。
- `npm run check:docs`：238 条断言，0 处不符。
- 真页：题型 19/19、点击 12/12、助教链路通过；五种交互实测见 `docs/criteria/R649-真页交互.md`。
- 极值档 767 点全量结果见 `docs/criteria/R649-极值档.json`。

## 改动

- `src/content/interactions.ts`（新增）、`src/labs/chartPick.ts`（新增）
- `src/labs/CourseChart.tsx`、`src/labs/PackPage.tsx`、`src/App.tsx`、`src/App.css`
- `tests/interaction-spec.test.ts`（新增）
- `docs/criteria/R649-交互规格.json`、`docs/criteria/R649-真页交互.md`、`docs/criteria/R649-极值档.json`
- `README.md`、`docs/works-intro.md`、`docs/tech-report.md`、`docs/preview.md`、`docs/评语对照.md`、`docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-494.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。
- `npm run smoke:pages`、`npm run smoke:clicks`、`npm run smoke:dock`。
- `node scripts/spot-extremes.mjs --out docs/criteria/R649-极值档.json`。
- 五种交互真页探针：拖标记线 8→16 dB、矩阵格提示、比特选中、对照双图、扫参 1→10。

## 遗留

- 主视频仍是 R149 时期内容。
- 国赛报名、网盘与 B 站外部材料仍需更新。

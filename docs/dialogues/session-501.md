# R656 本机课包进入首页/换课滑块与内容反空壳体检（全站）

## 需求

用户问还有哪些要优化。检查发现：本机导入的课包只会在课包页合并，首页「换一门课」、课程页底部换课滑块和课程入口卡仍只读仓库清单，导入后看不到。

## 过程

- `packs.ts` 新增 `mergePackEntries(manifest, local)`，本机包排前、同 id 以本机为准；课包页、首页书架、课程页换课滑块、课程入口卡统一用它。
- 首页/换课余量数改为「仓库 + 本机」一起现算；本机包也会出现在换课滑块里。
- 新增 `tests/content-groundtruth.test.ts` 两项反空壳断言：
  - 767 个知识点的 fail 预设必须真的让视图失效、读数报警、结论无 `{{占位符}}`；
  - 每个滑块拉到上下限，至少要有一头能牵动可见视图。
- 这份测试是外部 groundTruth 思路的落地，跑通后作为固定闸门。

## 结果

- `npm test`：1046 条全过（新增 2 条）。
- `npm run check:docs`：238 条断言全过。
- `tsc/lint/build` 全过。

## 改动

- `src/content/packs.ts`（mergePackEntries）
- `src/labs/PackPage.tsx`、`PackShelf.tsx`、`PackSwitcher.tsx`、`PackEntryCard.tsx`
- `tests/content-groundtruth.test.ts`（新增）
- `README.md`、`docs/tech-report.md`、`docs/works-intro.md`、`docs/preview.md`、`docs/评语对照.md`（1046/142）
- `docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-501.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。
- 首页/课程底部换课能看到本机导入的包（有本机包时）。

## 遗留

- 主视频仍是 R149 时期内容。
- 国赛报名、网盘与 B 站外部材料仍需更新。

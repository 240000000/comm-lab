# R657 内容包新增 theory 理论要点字段（定义·公式·量级）

## 需求

技术报告 9.2 写「下一步给每个点补 theory 字段（尚未落地）」：原图复现不了时，导入方至少拿到定义、公式与量级。本轮把字段落地：schema 类型与校验、视图透传、页面渲染、搜索、交换格式文档与首批内容。

## 过程

- `src/content/schema.ts`：新增 `PackTheory` 接口（`definition` 必填；`formula`、`magnitude` 可选），`PackPoint.theory?` 挂上；`validatePack` 校验 theory 要是对象、definition 非空、各字段不超过 120 字、多余键报错。
- `src/core/course.ts`：`CourseView.theory?`；`src/content/engine.ts`：`viewOfPoint` 透传 `point.theory`。
- `src/labs/PackPage.tsx`：读数区之后新增「理论要点」块（定义 / 公式 / 量级）；`src/App.css` 加 `.pack-theory` 样式。
- `src/content/packs.ts`：`searchText` 纳入 theory 三个字段，搜定义也能命中。
- `scripts/content-scaffold.ts`：模板的 theory 由字符串改为对象，生成的新包过校验。
- 内容数据：7 个包共 15 个代表点补 theory（通信原理主线 9 屏：comm-shannon、comm-isi、comm-eye、comm-sync、7-channel、comm-link、comm-eq、comm-capacity、comm-qfunc；其余 6 包各 1 屏：sig-sampling、dsp-quant、td-signal、circuit-rc、mit-fs、img-level）。量级数字取自引擎默认读数（如 C=69.2 kb/s、EVM 8.7%、残余误差 0.00781）。
- 测试：`tests/content-pack.test.ts` 新增 2 条（校验拒收用例与视图透传/搜索）。
- 文档：`docs/tech-report.md` 9.2「尚未落地」改为已落地说明；`docs/交换格式.md` 字段表补 `theory` 行；5 份现行文档的测试数 1046 → 1048。

## 结果

- `npm test`：1048 条全过（新增 2 条）。
- `npm run check:docs`：238 条断言全过。
- `tsc/lint/build` 全过。

## 改动

- `src/content/schema.ts`、`src/content/engine.ts`、`src/content/packs.ts`、`src/core/course.ts`
- `src/labs/PackPage.tsx`、`src/App.css`
- `scripts/content-scaffold.ts`
- `public/content/{comm,signals,dsp,dsp-downey,circuit,mit6003,image}/course.json`
- `tests/content-pack.test.ts`
- `README.md`、`docs/tech-report.md`、`docs/works-intro.md`、`docs/preview.md`、`docs/评语对照.md`、`docs/交换格式.md`
- `docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-502.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。

## 遗留

- theory 目前覆盖 15 / 767 屏，其余屏逐步补。
- 可选的 `hardware` 段仍未落地。

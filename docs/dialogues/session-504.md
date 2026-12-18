# R659 实验结果导出：CSV 与 PNG（实验台）

## 需求

LimitsPage 里写着「一次实验的结果目前只看当页，导出成图片或表格已排进下一步」。本轮把四个实验台的当前结果导出落下来：QAM / 卷积码 / OFDM / 任务模式都能导出表格，有图的页还能导出 PNG。

## 过程

- 新增 `src/course/resultExport.ts`（纯函数）：`resultCsv` 把 `{label,value}` 行生成两列 CSV（逗号/引号/换行按 RFC 4180 转义）；`stackLayout` 算多张画布竖拼的版面（等宽居中、留白、图间留缝）。
- 新增 `src/labs/ResultExport.tsx`：`导出表格 CSV`（UTF-8 BOM + Blob 下载）与 `导出图片 PNG`（取 `main.lab canvas` 可见画布，拼到深色 `#0b1220` 底上 toBlob 下载）；`exportImage=false` 时不渲染图片按钮（任务模式没有画布）。导出全在本机，不上传。
- 四个页面挂上组件：
  - `QamPage.tsx`：调制、Es/N0、统计样本、BER/SER 及计数、EVM、种子与实际种子。
  - `ConvPage.tsx`：Eb/N0、信息位数、噪声、译码方式、手动翻位、四行比特串、错位数、自由距离、纠错能力、种子。
  - `OfdmPage.tsx`：CP、延时、符号数、种子、有/无 CP 的 SER/计数/EVM、延时是否在 CP 内。
  - `MissionPage.tsx`：得分、五题各自作答与判定（仅 CSV）。
- `src/App.css` 加 `.result-export` / `.result-export-btn` / `.result-export-note` 样式；`LimitsPage.tsx` 的 labs 节把导出从 next 挪进 now。
- 新增 `tests/result-export.test.ts` 4 条：CSV 输出、转义、空表、拼接版面。
- 文档：5 份现行文档测试数 1049→1053、测试文件数 142→143；build 后 CSS 体积句 90,236→90,609 B。

## 结果

- `npm test`：1053 条全过（新增 4 条，测试文件 143）。
- `npm run check:docs`：238 条断言全过。
- `tsc/lint/build` 全过（build 210.22 kB / gzip 78.71 kB / CSS 90,609 B）。

## 改动

- 新增 `src/course/resultExport.ts`、`src/labs/ResultExport.tsx`、`tests/result-export.test.ts`
- `src/labs/QamPage.tsx`、`ConvPage.tsx`、`OfdmPage.tsx`、`MissionPage.tsx`、`src/labs/LimitsPage.tsx`、`src/App.css`
- `README.md`、`docs/tech-report.md`、`docs/works-intro.md`、`docs/preview.md`、`docs/评语对照.md`
- `docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-504.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。

## 遗留

- PNG 为多张画布竖拼（不含页面上的文字读数，读数在 CSV 里）；任务模式无画布只导出 CSV。

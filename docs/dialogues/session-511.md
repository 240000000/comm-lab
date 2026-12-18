# session-511：R666 书架容量提示与批量清理

用户：都做吧（A–F 候选清单全部推进）。

## 本轮做了什么

- 背景：LimitsPage 的 books 小节 next 写着「导出与清理目前按书一本一本做，批量管理与容量提示正在补」；书架面板 ShelfPanel 只能逐本「清除原件 / 删除本机副本」。
- `src/course/shelf.ts`：新增 `ShelfFootprint` 与 `shelfFootprint(books, pdfBytes)`（total/imported/originals/originalBytes；默认书不计原件，坏数据不计数）、`SHELF_BYTES_WARN = 500 * 1024 * 1024`、`shelfSpaceHint`（仅超线时返回一句警告）。
- `src/course/shelfStore.ts`：新增 `clearAllPdfs()`（逐本 closeBook → deletePdf → 清空 pdfBytes）与 `removeImportedBooks()`（删掉全部非默认书，activeId 回落默认，清掉它们的 pdfBytes，并落盘 deleteBook/saveActive）。
- `src/labs/ShelfPanel.tsx`：props 加 `onClearAllPdfs`、`onRemoveImported`；列表下方在「有原件或导入过书」时渲染 `.shelf-batch` 行：`本机书架 N 本（导入 M 本）· 原文件 K 份，共 X MB`，超线时显示警告，并给出「清除全部原件」「清空导入的书」两个按钮。
- `src/App.tsx` 接上两个回调；`src/App.css` 加 `.shelf-batch` 样式；`src/labs/LimitsPage.tsx` 的 books next 改写。
- `tests/shelf.test.ts`：新增 1 条（120 MB 不提醒、超 500 MB 提醒、默认书带坏数据不计数）。

## 验证

- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1066 条全过；`npm run build` 通过；`npm run check:docs` 238 条断言全过。
- 文档：5 份现行文档测试数 → 1066；tech-report 体积句 → JS 215.22 kB / gzip 80.53 kB / CSS 91,247 B。

## 未做（与 E 组其余两项的边界）

- 整章 OCR：依赖浏览器里跑 tesseract.js 逐页识别整章，单章页数多、耗时长，且本环境无法真开浏览器跑 OCR 验收，本轮未动。
- 13 章导语预生成录音：需要 TTS 生成 13 条中文音频文件并随包发布，本环境没有可用的中文 TTS 引擎，本轮未动。

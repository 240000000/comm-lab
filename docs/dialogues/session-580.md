# R735 扫描版课本一键 OCR · 真书从占位草稿到 27 屏可交互点

## 背景

R734 只让「带正文字层」的课本走模型一键。用户拿真书《离散数学-电子版（仅供学习使用）》重试后仍不认：
> 重新导入《离散数学》后可玩项目还是0，你根本没有做到由课本直接变成可交互知识点。

实测这本 PDF 61,317,870 B、270 页、10 章（第1章 命题逻辑…第10章 形式语言和自动机初步），整本扫描件；抽查 10 页文字层 0 字符。R734 的路径因此只落 R727 目录占位草稿；而且书架「可玩 N」只数内置课程映射（`shelf.ts` 的 `billOf` → `isPlayable`），`llm-<bookId>` 本机包永远不算进去，所以导入的书只显示「可玩 0」。

## 根因

1. `bookSectionsForModel` 依赖 `chapter.body.text`，扫描版没有正文 → `importFile` 走 `saveDraft()`（10 屏 y=kx、TODO 占位）。
2. 本地 OCR 链原本只在 `CoursePage.tsx` 进入课程视图时才跑（`recognizeChapterHeads`），书架导入时没有触发；而且 OCR 完不会回头触发 LLM。
3. 书架 `ShelfPanel` 的 `可玩` 只来自 `billOf(book).playable`；模型屏已存本机内容包，却不计入。
4. `checkpoint.ts` 在单项体检计算中直接让 `viewOfPoint`/`evaluateExpr` 抛错（例如模型写 `to <= from` 时 `横轴区间不成立`），一个坏点会拖垮整批 `filterLlmPoints`。

## 复现

1. 书架勾「用模型把文字稿 / 课本正文一键做成可交互屏」，导入《离散数学-电子版（仅供学习使用）》PDF。
2. 书架那本显示 `10 章 · 可玩 0 · 未覆盖 10`，「进入」后换课里只有 `draft-…` 占位草稿。
3. 探针复现：`readBookFile` 能认出 10 章与页码，但 `bookSectionsForModel` 返回 null；在页面里跑 `ocrBookForModel` 后 `bookSectionsForModel` 得到 44,766 字，再跑 `generateFromText` 得到 27 个过体检的点。

## 修复

- 新增 `src/content/ocr-book.ts`：`bookNeedsOcr(book)` 判断没有正文字层且有页码的章；`ocrBookForModel(book, blob, onProgress)` 先读 `scanCache`，未命中再调 `chapterOcr.recognizeChapterHeads`（同源 tesseract 语言包，每章头/中/尾 ≤3 页、≤13 章，原 PDF 只在本机解析、不上传），`chapterBody.attachOcrBodies` 后返回带正文的书；OCR 失败或 0 章可用文字如实返回原因，不假装成功。浏览器依赖只走动态 import，不进首屏。
- `src/App.tsx`：`importFile` 在 `llmAuto` 且 `bookSectionsForModel(result.book)` 为空、有页码章时先进入 OCR 阶段（同样占 `llmBusyRef`/`llmBusy`，提示 `扫描版没有文字层，正在本机 OCR 第 x/y 章（第 n 章，原 PDF 不上传）…`），成功后 `importBook` 写回书架、以更新后的 `currentBook` 重新切 sections；OCR 后模型成功则不落 R727 草稿，OCR/模型失败仍退回目录草稿并在消息里说清。`saveDraft` 改用当前书。
- `src/labs/ShelfPanel.tsx` + `App.css`：挂载时读 `listLocalPacks()`，按 `bookLocalPackIds(book.id)[1]`（`llm-…`）取模型包点数；书架行显示 `可玩 {bill.playable + model} 屏`，有模型屏时追加 `· 模型 ${model} 屏 · 待复核` 与 `看模型屏 →`（`#/pack?id=…`）。`/` 目录等原有交互不变。
- `src/content/checkpoint.ts`：默认/反例/接线检查包 try/catch，抛错（如横轴区间不成立）转成单点 `error` 项（`体检时算不了…`）；`内部异常不往外抛，单点拒收、其余批照走`。
- 文档：README、works-intro、tech-report（含隐私四类请求句与体积/测试数）、content-pipeline §5、plan-content-llm 新增 `L5 扫描版课本也走一键（R735）`、LimitsPage 边界句；本轮新增 `tests/ocr-book.test.ts`、补 `tests/llm-book-text.test.ts`、`tests/llm-derive.test.ts`、`tests/draft-from-book.test.ts`。

## 验证

- `npx tsc -b` 0；`npm run lint` 0 warnings / 0 errors（389 files）；`npm test` 1313 tests / 1313 pass / 0 fail（18.0 s）；`npm run build`：`assets/index-BfevcpnN.js` 234.63 kB（gzip 87.48 kB），`assets/index-DZvE8z7W.css` 131,464 B。
- 真书全流程探针（Edge CDP 独立 profile，页面里跑真实模块 + 真端点 + 同源 IndexedDB）：`《离散数学-电子版》` 270 页，OCR 认出 10/10 章、44,766 字（首次约 2 分 19 秒，页采样为每章头/中/尾）；模型 20 批，产出 27 屏过五项体检、53 点没过体检，整链约 187 s（含 OCR 缓存命中）；`getLocalPack('llm-probe-discrete')` 读回 27 个点，示例「成真赋值的十进制脚码」「握手定理」「前缀码」。
- 坏点场景：模型产出越界横轴区间（`0..0`）不再抛崩整批，只记该点问题（单测 `tests/llm-derive.test.ts` 固住）。
- 边界：OCR 字样有噪声（如「合十 间 疆」）；模型屏均带「模型生成，待人工复核」；真书 10 章、27 屏的覆盖不承诺每章都成；OCR 只跑本地，外发的是 OCR 出的章节文字。

## 未完成

- 未在用户的真实浏览器 profile 里点一次完整导入（探针用独立 Edge profile：完整模块 + 真端点 + IndexedDB，但与用户已有旧书数据无关；重新导入即可触发 OCR）。
- 已导入的旧扫描书不会自动补 OCR（当前只在重新导入时触发；进入课程页的 CoursePage OCR 仍独立存在）。
- 未让模型逐张读扫描图；OCR 噪声与物理公式识别偏差仍可能出现，只靠五项体检拒掉结构/默认/反例/接线有问题的点。

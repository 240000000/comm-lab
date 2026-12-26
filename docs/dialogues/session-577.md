# R732 课本正文也走一键全自动 · 导入 PDF 就能让模型做成可拖屏

## 背景

R730 的玩家侧一键只认 Markdown / TXT 文字稿；导入课本（R727）即便 PDF 抽出了正文字层，也只按章生成本机占位草稿——用户得先手工把正文粘成文字稿，再导一次。这一轮把 R727 的正文字层直接接到 R730 的模型通道：勾选后用同一套 `generateFromText` 生成、五项体检、待复核标注与存本机。

## 做法

- `src/content/draftFromBook.ts`：新增 `LLM_BOOK_TEXT_LIMIT = 60_000` 与 `bookTextForModel(book, limit?)`——逐章拼 `【章标题】\n正文`（空的章跳过），超上限按字数截断并返回 `truncated`，没有正文字层返回 `null`；章标题沿用 `chapterTitleOf`。
- `src/App.tsx`：`runLlm(args, waiting)` 封装动态加载 `llm-browser.ts`、等待、报错与结果，统一写 `llmNote`；新增 `llmBusyRef / llmBusy` 防同一时间跑两单（`importFile` 入口再挡一次）。`importFile` 抽出 `saveDraft()` 收尾：等待文案写明字数 / 章数 / 端点；`run.ok` 为真就存本机内容包，为假才退回 R727 的 TODO 占位草稿；截断时追加一句「正文太长，只送了前 N 字（x/y 章）」；扫描版没有正文字层时明说并只按目录出草稿。
- `src/labs/ShelfPanel.tsx`：新 `llmBusy` 禁用文件入口与「载入示例教材」；勾选文案改为「用模型把文字稿 / 课本正文一键做成可交互屏（需先配模型端点）」；说明与底部承诺句补上带正文字层的课本、6 万字上限、退回目录草稿三层。
- 文案同步：`src/content/import-kind.ts`、`src/content/llm-browser.ts`、`src/labs/LimitsPage.tsx`；README / content-pipeline / plan-content-llm（新增 L3）/ works-intro / tech-report / 评语对照。

## 诚实边界

- 默认不勾不外发；勾了才把正文交给 `public/answer-config.json` 配的端点。
- 6 万字是字，不是字节；超了只送前段并在面板明说，不假装送全。
- 扫描版没抽出正文字层就不送：只按目录出占位草稿，不编内容。
- 模型离线（offline）、0 点放行或出错，退回 R727 目录草稿，不假装生成成功。
- 生成的屏仍逐屏标注「待人工复核」，只存本机内容包，不碰仓库里的 8 个真包。

## 验证

- 新增 `tests/llm-book-text.test.ts`：5 条（无正文返回 null、按章拼标题跳空章、上限截断标 truncated、常量 60000、App/ShelfPanel 接线）；`tests/llm-browser.test.ts` 标签断言同步。
- `npm test`：1298 条 / 169 文件全过；`npm run lint` 0 警告；`npx tsc -b` 0；`npm run build` 232.74 kB、gzip 86.83 kB。
- `npm run check:docs`：240 条断言 0 不符（1298 / 169 / 232.74 / 86.83 已同步）。

## 未完成

- 真模型端点端到端走一遍（本轮只有 fake transport 与单测）。
- 整本书分段送模型未做：单次 6 万字上限就是上限。

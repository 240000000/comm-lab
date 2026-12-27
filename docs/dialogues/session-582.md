# R737 无书签文字层教材的章节识别

## 背景

- R736 后一键生成能为扫描版课本做 OCR + 模型生成；用户要求下载其他课本只用来测试、不放进项目，并持续换书测试、修问题再复测，到 13:30 停。
- 两本外部 OCR 教材放在 `D:\harness\work\testbooks`（不进仓库）：《概率论与数理统计》427 页、20,356,360 B、sha256 `E0B6DCA1CA8F61F57B419A192B041FB30769CA9439CDBF39E22C5F1E768442BA`；《高等数学上册》442 页、17,996,479 B、sha256 `C574B603824ECDE9F9BAD75C8E3444C53A43A4474F005B25E2A9E291101D793E`。
- 两书都没有可用章节书签，但页面有 OCR 文字层（不是纯扫描页）；旧文字层兜底认不出完整章表，导入失败。

## 根因

- `pageText` 把一页所有 `item.str` 直接 `join('')` 成一行，`chaptersFromTextLines` 只认行首「第N章 / Chapter N」：整页正文被当成章标题，后续章丢失，页码也拿不到。
- 书签和文字层的目录行带点线、行尾页码，正文页眉又重复章名且可能带页码前缀，直接按行 grep 会误认。
- 新扫描 `return chaptersFromTextPages(doc)` 放在 `try/finally` 里但没 `await`，`finally` 立即 `loadingTask.destroy()`；浏览器 pdf.js 报 `Error: Transport destroyed`（`getPage(1)` 响应回来时 transport 已销毁），`getPage(2)` 的 Promise 永远不返回。

## 复现

- `D:\harness\work\probe-new-fallback.mjs`（Node legacy pdfjs，逐页按 `hasEOL` 重建行）：概率论 427 页 → 14 章（p12/41/71/101/130/139/160/187/233/279/293/309/328/344）；高数上 442 页 → 7 章（p14/86/138/197/237/287/310），都跳过目录行。
- 修前浏览器 `D:\harness\work\probe-testbook-import.mjs` 对两书返回导入失败；新扫描上线后日志：`[outline] page 1 / 427` → `[outline] page failed 1 Error: Transport destroyed` → `[outline] page 2 / 427` → 30 s 超时。Node 同书跑完整本 427 页仅 1.3 s。

## 修复

- `src/course/pdfOutline.ts`：`PdfPage` 的 items 增加 `hasEOL?`；新增 `pageLines`（有不换行标记时逐行重建，没有时整页一行以保持旧测试桩语义）、`isTocLine`（点线或行尾数字页码）、`chapterFromBodyLine`（去页眉页码前缀、认章号）、`chaptersFromTextPages`（扫全书，按章号去重取首次出现页）。
- 默认 `readOutline` 兜底改走 `chaptersFromTextPages`，注入 `loadPageText` 的测试路径仍走旧 `scanTextLayer`；书签仍是第一优先。另加 `return await chaptersFromTextPages(doc)`，让扫描在 `finally` 销毁 `loadingTask` 前完成。
- `tests/pdfOutline.test.ts` 新增两个用例：无书签 OCR 教材按 `hasEOL` 逐行抓正文标题（跳过目录点线、去页眉页码前缀）；延迟 `getPage` 验证 `loadingTask.destroy` 要等逐页扫描跑完。

## 验证

- `npx tsc -b` 0；`npm run lint` 0 warnings / 0 errors；`tests/pdfOutline.test.ts` 15/15；全量 `npm test` 1316 tests / 1316 pass / 0 fail；`npm run build`：`dist/assets/index-ZqnTfGs9.js` 234.63 kB / gzip 87.47 kB，css 131,464 B。
- 浏览器导入（`probe-testbook-import.mjs`）：概率论 9.9 s、14 章、正文各章最多 30,000 字；高数上 8.5 s、7 章；两书全文均为 text-layer、`needsOcr=false`。整本 `readPdfText` 对概率论 427 页抽到 367,885 字（6.6 s）。
- 真浏览器 UI 端到端（`probe-r738-ui.mjs`，Edge 独立 profile，PDF 为高数上）：首页 → 扩展模式 → 勾选一键生成 → 导入；353 s，18 批读完前 60,000 字（2/7 章）并补修，47 屏过体检、21 点未过、1 批没答成；书架 `7 章 · 可玩 47（模型 47 屏待复核） · 未覆盖 7`，模型链接 `#/pack?id=llm-imported-1`，进入后 47 个知识点、首屏 3 个 canvas 与 2 个 range 输入。

## 未完成

- docs（README / works-intro / tech-report / content-pipeline / plan-content-llm L7 / rounds / INDEX / 本存档）更新、commit/tag R737、push 与交付物待做。
- 模型包出现「第七章 微分方程」出处，但本次只送了前 2/7 章，疑似越界/幻觉引用；21 点未过体检、1 批失败也待下一轮测试归因。
- 60,000 字上限下只送前两章，导致高数上后半本没内容覆盖；换书复测时继续观察。

## 后续更正（R738）

- 上文 UI 的 47 屏是正文错配产物：新解析的章条目漏带 `chapterNo`，`pageRanges` 又按 `chapter.no ?? -1` 作键，7 章全取到第七章的页。R738 已修（条目带 `chapterNo` / `depth`，切页按章列表下标），高数上重跑 UI 为 48 屏、12 点未过、3 批没答成；详见 `session-583.md`。

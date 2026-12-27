# 计划：把「导入课本直接做成可交互项目」做到全自动

> 承接 R728 半自动流水线。用户问「怎么才能做到全自动」，选定「两个都要，先 L1 再 L2」。
> 本稿只定接口、数据流与边界，不含未验证的结论。

## 判断依据（代码事实）

- 框架吃的是结构化课包 JSON，不是 PDF 原文：`.json` 走 `parsePointsExchange → validatePack → saveLocalPack → #/pack`；`.pdf` 走 `book` 分支，止于 R727 的按章占位草稿。
- R728 补的是「正文等式 → PackPoint」映射层（`derive.ts`），但仍要人把公式写成整行等式、且只认白名单语法；扫描区间、反例阈值、量纲是派生默认值。
- **项目已有可选模型层范式** `src/answer/provider.ts`：OpenAI 兼容多模态、要求只回 JSON、端点读 `public/answer-config.json`（key 放同源转发层，仓库不出现）、无端点返回 `status:'offline'`、有 `AnswerMeta` 标注「模型算的别当本地算的」、`extractJson` 抠三种 JSON 包裹、`MODEL_TIMEOUT_MS=30_000`。
- 硬约束：`expr.ts` 绝不 `eval`/`new Function`，只认白名单函数与参数变量；`checkPoint` 五项体检判**形式**（结构 / id 唯一 / 默认不红 / 反例必红且有读数标红 / 参数拨 min·max 画布签名变化），**判不了物理正确性**。

## 结论：全自动能自动掉的是「生产」，自动不掉的是「判定对不对」

把 R728 里「人补语义」那一层交给多模态模型，输出 `commlab-points`，再过同款五项体检自动过滤。
模型幻觉出一个能过体检的荒谬公式，体检照样放行——所以生成物必须带「模型生成，待人工复核」标注，
且不能悄悄并进仓库 8 个真包（会改 780 点口径）。这是诚实边界，不是待办。

## L1 作者侧全自动（先做，R729）

改 CLI / 脚本 + 可选配置，玩家侧一行不改，仍是纯前端、离线可用。

1. `src/content/llm-provider.ts`：可注入模型层（纯函数优先）
   - `LLM_SYSTEM_PROMPT`：只回一个 `commlab-points` JSON；逐字段说明 `PackPoint` 必填项与五项体检要求；限定 `expr.ts` 白名单语法；要求 `origin` 写回章名；要求给出 `question`（以「？」结尾）与 `fail`。
   - `buildLlmBody(request)`：纯函数，`response_format: json_object`、`temperature 0.2`、user 里给教材正文 + 目标包上下文（包 id / 课程 / 教材 / 已有点 id 与 no，供避让）。
   - `LlmTransport` 接口 + `askLlm(transport, request)`：构造 body → 调 transport → `extractJson` 抠 JSON → 返回 `{status:'ok', payload, meta}` / `offline` / `error`。
   - `defaultLlmTransport`：端点从 `--endpoint` 或 `COMMLAB_LLM_ENDPOINT` 读，key 从 `COMMLAB_LLM_KEY` 读（不写进仓库），`AbortController` 超时；没端点明确 `offline`，**绝不拿内置答案冒充**。
   - 测试用 fake transport 注入，不联网。
2. `src/content/llm-derive.ts`：模型回复 → 放行点
   - `parseLlmBundle(payload)`：复用 `parsePointsExchange(JSON.stringify(payload))` 的外壳校验（format / version / source.packId / points）。
   - `reviewPoint(point)`：加 `LLM_REVIEW_MARK` 到 `tradeoffs`（已有则去重），保留 `origin`。
   - `filterLlmPoints(bundle, packId, packs)`：逐点 `checkPoint` 五项体检，放行才 `reviewPoint`，不合格逐条给原因。
3. `scripts/content-llm.ts`（`npm run content:llm`）：串起来
   - 参数 `--source <教材文本/PDF 抽取文本> --pack <id> [--out <草稿目录>] [--exchange <*.json>] [--endpoint] [--model] [--fake <json 回复>]`。
   - `--fake` 只用于测试/演练：注入一段假模型回复，明确标注不是真模型输出。
   - 输出 `content:batch` 能吃的草稿目录与首页能导入的 commlab-points 交换文件；不写真包。
   - 无端点且无 `--fake` → 明确 offline 报错退出；体检 0 放行 → 不写空交换文件。
4. 测试 `tests/llm-derive.test.ts` + `tests/fixtures/llm-reply.json`：请求体、离线/错误透传、`extractJson`、外壳校验、标注、体检放行与拦截、fake 端到端、交换文件往返、CLI 接线。

## L2 玩家侧一键（后做，R730）

复用 L1 的模型层与 `llm-derive`，在首页导入面板加「上传教材 → 调模型 → 生成即玩」：
- 端点复用 `answer/provider.ts` 的 `resolveEndpoint()`（`public/answer-config.json` / `VITE_ANSWER_ENDPOINT`）；
- 处理 `offline`（降级到 R727 占位草稿）、`timeout`、`parse`、`http` 四类状态与 30s 超时；
- 生成的屏带 `LLM_REVIEW_MARK`，落 `saveLocalPack` 的本机内容包，不碰仓库真包；
- 面板写明「需配置模型端点；教材正文会发到你配置的端点」，把隐私与联网说清。

## L3 课本正文也走一键（R732）

L2 只覆盖了文字稿；R732 把它接到 R727 的课本正文字层上：

- `bookTextForModel(book)` 逐章拼 `【章标题】\n正文`，空章跳过；默认上限 `LLM_BOOK_TEXT_LIMIT = 60_000` 字，超出如实截断并标 `truncated`，等待文案写明字数 / 章数与「会发到你配置的端点」。
- R732 时有正文字层才送模型；只有目录的扫描版照旧只出 R727 占位草稿，并明说「没抽出正文字层」。R735 起扫描版在勾选后先在本机 OCR 各章开头几页再送（原 PDF 不上传），见 L5。
- 模型返回没放行（offline / error / 0 点）才退回目录草稿；放行就与文字稿同路存本机内容包，待复核标注不变。
- 同一时间只跑一单：`llmBusy` 挡住导入与「载入示例」入口。
- 仍不碰仓库 8 个真包，不承诺「读懂教材」。

## L4 真模型实测后的加固（R734）

R732 落地后拿真实端点跑样例教材：整本 4,422 字一次送，模型默认开思考，约 31 秒无输出被网关 504、客户端 30 秒超时，界面退回 R727 目录草稿（用户看到的「10 个空知识点」）。R734 不改产品入口，只修这条真模型链路：

- 默认关思考：`buildLlmBody` 带 `thinking: { type: "disabled" }`，`askLlm` 遇到含 `thinking` 的错误（如 400）去掉该字段重试一次；真实端点整本从超时降到十余秒。
- 分批送：`LLM_BATCH_CHARS = 3_600`、`LLM_BATCH_POINTS = 4`；`buildLlmBatches` 按章切正文（长章在换行处切、带【标题】、短章合批、跳过空章），`generateFromText` 逐批调用并把已收下的 id / 读数名 / 起始编号带到下一批，逐批 `onProgress` 回报「正在让模型读第 i/M 批…」；单批失败记下继续，全部失败才报错，0 屏放行不存空包。
- 提示词护栏：`from`/`to`、`markerX`、`readouts.expr`、`warnWhen`、`fail.when` 必须是表达式字符串；`fail.when` 只能引用 `fail.params`、写比较式（默认参数算 0、反例非 0，如 `m > 16`，不写 `fs - 2*fm` 这种残差）；`fail.params` 从滑块 min 起按 step 取合法档位；每个参数至少进一条曲线或 markerX；`ln`/`log10` 自变量须为正、开方内非负、除数不为 0。
- 模型数字宽容：`coerceFigureNumbers` 在体检前把 `from`/`to`/`markerX` 的数字转成字符串（图表区间本身就允许数字；5 项体检的判据不变）。
- 体检探针：`checkExpr` 原先用全 1 变量试算，`1/(m-1)`、`ln(1)` 这类在 1 处为奇点却全程合法的式子会被误报；改为先 1 后 2 两次试算，两次都失败才判不是有限数。
- 接线：`draftFromBook.bookSectionsForModel` 保留 60,000 字总上限并标 `truncated`，`bookTextForModel` 委托它；App 把 sections 交给 `generateFromText` 并把 `onProgress` 打到书架提示行。
- 真实端点实测：`sample-textbook.pdf`（4,422 字）分两批（2,606 + 1,828 字），8 个点收下 6 个（首批 8.4 s 200 收 2、次批 8.4 s 200 收 4），`validatePack` 无错；2 个被拒的原因是 `warnWhen` 与 `fail` 不一致、一个滑块只进了读数。仍不承诺每点都过：未过者写进结果文案，待复核标注保留。
## L5 扫描版课本也走一键（R735）

真书《离散数学-电子版（仅供学习使用）》61 MB、270 页、10 章，扫描件没有文字层。R734 在书架勾选后走 `bookSectionsForModel` 拿不到字，只落 R727 目录占位草稿，书架还显示「可玩 0」，用户认为根本没把课本变成可交互点。R735 不碰真包与云端上传原 PDF，只补「扫描版课本 → 本机 OCR → 同一套一键模型链」：

- 新增 `src/content/ocr-book.ts`：`bookNeedsOcr(book)` 判没有任何 `chapter.body.text.trim()` 且有页码的章；`ocrBookForModel(book, blob, onProgress)` 先读 `scanCache`，没有再调 `chapterOcr.recognizeChapterHeads`（同 CoursePage 的 tesseract，每章头/中/尾 ≤3 页、最多 13 章、走同源语言包，原 PDF 不上传）；`attachOcrBodies` 后 `importBook` 写回书架，再交给 `bookSectionsForModel` 分批送模型。OCR 失败或 0 章可用字就照目录草稿并在消息里说清。
- `App.tsx` 课本分支：`currentBook` 可被 OCR 结果替换；OCR 阶段同样占 `llmBusy`/禁用导入入口，onProgress 写书架提示；扫描版走完 OCR 后不重复建草稿，只有模型失败/0 屏才退回 R727。
- 书架口径（`ShelfPanel.tsx`）：读 `listLocalPacks()`，把该书的 `llm-<bookId>` 包屏数加进「可玩 N」（旁边显示「模型 M 屏 · 待复核」和 `#/pack?id=…` 的「看模型屏 →」直达链接）；内置课程映射的 `bill.playable` 仍单独算，不再让导入教材永远显示「可玩 0」。
- `checkpoint.ts`：把默认/反例/接线的心算放 `try/catch`，坏点（如 `to <= from` 的「横轴区间不成立」或死滑块）记成单点体检问题，不让一个坏点抛崩整批 `filterLlmPoints`。
- 真书 UI 端到端实测：OCR 10/10 章、44,766 字（约 141 s；原文噪声大如「合十 间 疆」但主题可辨）；模型 20 批约 180 s，31 屏过体检、49 点没过；整链约 321 s。书架的「可玩」口径从 0 变为模型屏数，`llm-probe-discrete` 本机包页可直达。测试只钉行为与接线，不承诺 OCR 零误字或每点都对。

## L6 提高一键生成的通过率（R736）

- 问题：真书（离散数学，OCR 后 44,766 字）20 批里大量点被五项体检拒：`figure.count` 写 2~6（体检只收 8..2001）；默认参数已经标红（把反例档位当默认值）；参数只出现在读数里（`!p || q` 在 p 默认 0 时 q 被屏蔽也算没进图）；`fail.params` 拿正常合法值充当反例；表达式混进三元式与 ∀∃→。
- 提示词（`src/content/llm-provider.ts`）：count 必写 120~600 的整数（建议 161）；默认参数下 `fail.when` 必须为 0；每个滑块要有真实画面影响；`fail.params` 必须是真坏档（恒真式没坏档就换数值题或不输出）；只用 ASCII 运算符、禁三元式与量词；输出前 6 条自查。
- 流程（`src/content/llm-browser.ts`）：每批过完体检后，把被拒的点带着具体原因（`- id：原因`）和原稿 JSON 拼成「修错单」，同一批再问模型一次（保留 id/no，不带已过点）；补修过了体检就并入本批，仍不过才丢；已过的点只增不减，补修回复解析失败也不拖垮别批；`existingIds` 排除已过点防重复。
- 实测（`离散数学-电子版`，OCR 缓存命中，44,766 字，20 批）：这轮 53 屏过五项体检、23 个点最终未过、1 批没答成，总耗时约 254 秒（20 批 + 17 轮补修）；同书 R735 的 UI 端到端为 31 屏。体检只判形式、不判物理正确；全部仍带「模型生成，待人工复核」。

## L7 无书签文字层教材的章节识别（R737）

- 问题：两本外部 OCR 教材（《概率论与数理统计》427 页、《高等数学上册》442 页，均无可用章书签）走文字层兜底时，`pageText` 把一页逐段拼成一行，`chaptersFromTextLines` 只命中开头的章名，后面的章全丢（整页正文被当成章名，page=null）；同时 `readOutline` 的 `return chaptersFromTextPages(doc)` 没 await，finally 先销毁 loadingTask，浏览器里第 1 页报 `Transport destroyed`、第 2 页挂起。
- 修复（`src/course/pdfOutline.ts`）：`pageLines` 按 item `hasEOL` 重建行（没有 hasEOL 的测试桩仍整页一行）；`isTocLine` 跳过点线与行尾页码；`chapterFromBodyLine` 去页眉页码前缀后认「第N章 / Chapter N」；`chaptersFromTextPages` 扫全书、按章号去重取首次页；书签仍优先；`return await chaptersFromTextPages(doc)` 让 finally 等扫描跑完。
- 验证：`tests/pdfOutline.test.ts` 15/15（新增无书签逐行识别、延迟销毁两个用例），全量 1316 测试 / 170 文件，tsc/lint 0；build `index-ZqnTfGs9.js` 234.63 kB / gzip 87.47 kB、css 131,464 B。浏览器导入：概率论 427 页 14 章约 9.9 s，高数上 442 页 7 章约 8.5 s（整本文字层，needsOcr=false）；高数上真 UI E2E：勾选一键→6 万字（前 2/7 章）18 批 + 补修，47 屏过体检、21 点未过、1 批没答成，353 s，书架 7 章 · 可玩 47（待复核）。（R738 更正：这次 47 屏的正文错配到第七章，不能当验证数据，见 L8。）
- 边界：只抓正文/页眉里的章标题行，不保证坏 OCR 的章号（如 `$二章`）能认出；目录页个别 OCR 噪声行可能漏过过滤，靠「按章号去重取首次出现」兜底；扫描版无文字层仍走 OCR。

## L8 正文切页要和章对上（R738）

- 现象：R737 高数上 UI 生成 47 屏，所有点 `origin.chapter` 都是「第七章 微分方程」，但 `bookSectionsForModel` 只送前 2 章（60,000 字）。先怀疑模型幻觉；抓 `b.chapters` 与正文才发现 7 章正文全是第七章（p310–442）的 30,000 字。
- 根因：`chaptersFromTextPages` 构造的条目只有 `rawTitle` / `page`，漏了 `chapterNo`（解析时 `chapterFromBodyLine` 已经认出章号但没带出去）；`chapterBody.pageRanges` 用 `chapter.no ?? -1` 作 Map 键，7 章撞到同一个 `-1`，最后写入的第七章区间覆盖全部。
- 修复：`chaptersFromTextPages` 写回 `depth: 0, chapterNo: no`；`chapterBody.pageRanges` 改为按章在 `book.chapters` 里的下标返回数组（仍按起始页排序算范围），`attachTextLayer` 用同一个下标取页段，不再依赖章号唯一。
- 回归：`tests/pdfOutline.test.ts` 增用例检查三章各有自己的正文、`chapterNo` 1/2/3、`depth` 0；`tests/coverage-body.test.ts` 增「章号全为 null 也按列表顺序切页、不互串」；定向 21/21，全量 1318/1318。
- 验证：`tsc` / lint 为 0；build `index-CtIuQ3Rg.js` 234.63 kB / gzip 87.49 kB、css 131,464 B；高数上重跑 UI 约 6 分钟（18 批 + 补修）：48 屏过体检、12 点未过、3 批没答成，书架 7 章 · 可玩 48；48 个点 `origin.chapter` 全落所送前两章（第一章 20 / 第二章 28）。
- 高数下新书首测（5 章，18 批）：39 屏、29 点未过、1 批没答成，书架 5 章 · 可玩 39（待复核），出处尚未再核对。
- 更正：R737 的 47 屏 / 353 s 是正文错配产物，作废；R737 的解析器与 await 修复仍有效。

## 门禁顺序（不可反）

`check-docs.mjs` 的「轮次表行数 == `git tag -l` 数」「轮次表 tag 必须在 tag 列表」与 `commit-format.test.ts` 的
「一轮一提交（提交数 == tag 数）」决定了顺序：**先 commit + 打 annotated tag，再复跑 check:docs**。
其余门禁：`npm test` / `npm run lint` / `npx tsc -b` / `npm run build`（build 会改 `dist/sizes.json`，
体积句与 `R244-数字覆盖.md` 要跟着重生成）。交付物按 tag 重出两份 PDF 与作品包 zip，最后 push。

## 明确不做

- 不把模型生成点并进 `public/content/` 的 8 个真包（守住 780 点口径与「作者审定」分层）。
- 不在仓库里放端点密钥，不把教材 PDF 默认发给任何第三方。
- 不承诺「一键读懂教材」：正确性判定不可自动，只能靠体检把形式错误挡在门外 + 待复核标注。

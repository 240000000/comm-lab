# R734 课本正文一键生成修复 · 关思考 / 分批 / 提示词护栏 / 数字宽容 / 体检双探针

## 背景
用户实测 R732 的「用模型把文字稿 / 课本正文一键做成可交互屏」：在书架勾选后导入《离散数学》类 PDF，等了很久只得到 10 屏 R727 占位草稿（曲线 y=kx、读数「草稿占位读数」、理论要点 TODO），不是可交互知识点。用户原话：「它现在也就只能是识别到内容，并不能做出可交互知识点」「等了一会儿后有了 10 点知识点，但是内容很空」。

## 根因（真实端点实测）
- 端点 `https://comm-lab-answer.netlify.app/.netlify/functions/answer` 校验 Origin（无 Origin → 403「不允许的来源」）；模型 `deepseek-flash` 默认开思考。
- 样例教材 4,422 字一次送：思考太久，约 31 秒无输出被 Netlify 504（Inactivity Timeout），客户端 `LLM_TIMEOUT_MS = 30_000` 也超时 → `generateFromText` 失败 → App `saveDraft()` 存 R727 目录草稿，即用户看到的那 10 屏。
- 即使不超时：模型把 `figure.from/to` 写成数字 0/20 → checkExpr 报「表达式是空的」；`fail.when` 写成残差式（如 `fs - 2*fm`）默认参数就非零；`1/(m-1)`、`ln(1)` 在 checkExpr 的全 1 探针处命中奇点被误判「不是有限数」。
- 关思考 + 分批后单点约 4 秒、整本两批各约 8 秒；但初始提示词下通过率低（3/8、1/8 波动），继续加固提示词与体检才到 6/8。

## 复现
- 书架勾选「用模型把文字稿 / 课本正文一键做成可交互屏」→ 导入带正文的课本 PDF → 占位草稿 10 屏（R727 `draftPackFromBook`）。
- Node 探针（fetch 带 `Origin: http://localhost:5173`）直接打真实端点：整本一次送，31 s 收到 Netlify 504 HTML；`thinking: {type:'disabled'}` 后整本 19.7 s、限 6 点 11.6 s 返回。

## 修复
- `src/content/llm-provider.ts`：`LlmRequest.maxPoints?`；`buildLlmBody` 加 `thinking: { type: "disabled" }`，instruction 加「本批最多生成 N 个点」；`askLlm` 遇含 `thinking` 的报错去掉该字段重试一次；系统提示补：from/to 也是字符串表达式，markerX/readouts.expr/warnWhen/fail.when 必须是字符串，fail.when 只引用 fail.params 且写比较式（默认 0、反例非 0），fail.params 从 min 起按 step 取合法档位，每个参数至少进一条曲线或 markerX，ln/log10 自变量 >0、开方内非负、除数不为 0。
- `src/content/llm-browser.ts`：`LLM_BATCH_CHARS = 3_600`、`LLM_BATCH_POINTS = 4`；`LlmSection/LlmBatch/buildLlmBatches` 切批（带【标题】、长章切块、短章合批、跳过空章）；`BrowserRequestArgs` 增 existingNos/startNo/maxPoints；`generateFromText` 逐批请求，累计 accepted / existingIds / existingNos，`onProgress` 实时回报；单批失败继续，0 屏才报错；多批累计后统一 `validatePack` + `saveLocalPack`。
- `src/content/llm-derive.ts`：`coerceFigureNumbers` 把数字 from/to/markerX 转字符串后再 `checkPoint`；其余体检判据不变。
- `src/content/draftFromBook.ts`：`bookSectionsForModel` 按章切出 section（总上限 `LLM_BOOK_TEXT_LIMIT = 60_000`，truncated 如实标注），`bookTextForModel` 委托它。
- `src/App.tsx`：`runLlm` 收 sections 与 `onProgress` 并透传 `generateFromText`；`importFile` 改为 `bookSectionsForModel(result.book)`、结果/进度写 `llmNote`，失败才 `saveDraft()`。
- `src/content/expr.ts`：`checkExpr` 试算先全 1、失败再全 2，两次都失败才返回错误（消除奇点误报）。

## 验证
- 测试：`tests/llm-browser.test.ts` 2 条（分批、existingNos/startNo/maxPoints）、`tests/llm-derive.test.ts` 2 条（thinking 关闭 + 重试、数字 from/to 宽容）、`tests/llm-book-text.test.ts` 1 条（bookSectionsForModel 截断）、`tests/expr.test.ts` 1 条（奇点双探针）→ 1300 → 1306 测试 / 169 文件。
- 真端点探针（Node fetch 带 `Origin: http://localhost:5173`，`sample-textbook.pdf` 4,422 字分 2 批 2,606 + 1,828 字）：8 点收 6，`validatePack` 无错；未过 2 点：`warnWhen` 与 `fail` 不一致、滑块只进读数。临时探针不入库。
- 口径：测试数 1300→1306（16 处：README 4 / preview 1 / tech-report 7 / works-intro 3 / 评语对照 1）；体积句 231.31/86.31 → 231.38/86.32 kB；`R244-数字覆盖.md` 随体积句重生。

## 未完成
- 真模型仍未 100% 过检：8 点过 6，个别点因 warnWhen/fail 语义被拒；提示词还可继续收敛「反例参数一致」。
- 真实模型产物没有写进仓库 8 个真包（仍只存浏览器本机包，标「模型生成，待人工复核」）。

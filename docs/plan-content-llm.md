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
- 有正文字层才送模型；只有目录的扫描版照旧只出 R727 占位草稿，并明说「没抽出正文字层」。
- 模型返回没放行（offline / error / 0 点）才退回目录草稿；放行就与文字稿同路存本机内容包，待复核标注不变。
- 同一时间只跑一单：`llmBusy` 挡住导入与「载入示例」入口。
- 仍不碰仓库 8 个真包，不承诺「读懂教材」。

## 门禁顺序（不可反）

`check-docs.mjs` 的「轮次表行数 == `git tag -l` 数」「轮次表 tag 必须在 tag 列表」与 `commit-format.test.ts` 的
「一轮一提交（提交数 == tag 数）」决定了顺序：**先 commit + 打 annotated tag，再复跑 check:docs**。
其余门禁：`npm test` / `npm run lint` / `npx tsc -b` / `npm run build`（build 会改 `dist/sizes.json`，
体积句与 `R244-数字覆盖.md` 要跟着重生成）。交付物按 tag 重出两份 PDF 与作品包 zip，最后 push。

## 明确不做

- 不把模型生成点并进 `public/content/` 的 8 个真包（守住 780 点口径与「作者审定」分层）。
- 不在仓库里放端点密钥，不把教材 PDF 默认发给任何第三方。
- 不承诺「一键读懂教材」：正确性判定不可自动，只能靠体检把形式错误挡在门外 + 待复核标注。

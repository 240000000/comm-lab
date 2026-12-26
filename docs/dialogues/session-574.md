# R729 作者侧全自动 · 模型产整屏，体检过滤 + 待复核标注

## 背景
用户接着 R728 问「那怎么才能做到全自动呢」，并在四档里选了「两个都要，先 L1 再 L2」。本轮先落地 L1（作者侧全自动），L2（玩家侧一键）留到下一轮。

先把结论说准：**全自动的技术路径存在，能自动掉的是「生产」，自动不掉的是「正确性判定」**。

代码事实核查时发现一个改变判断的东西：项目里已经有可选模型层 `src/answer/provider.ts`——OpenAI 兼容多模态、题目截图直传、系统提示要求只回 JSON、端点读 `public/answer-config.json`（key 放同源转发层，仓库不出现）、没配端点返回 `status: 'offline'`、还用 `AnswerMeta` 标注「模型算的别当本地算的」、`extractJson` 抠裸 JSON / ```json 包裹 / 前后夹客套话三种、`MODEL_TIMEOUT_MS = 30_000`。所以上一轮说的「纯前端、无联网」应当更正为「默认纯前端、可选接模型」，全自动不用重造后端与密钥体系。

硬约束没变：`expr.ts` 绝不 `eval`/`new Function`，只认 `EXPR_IDENTIFIERS` 那一组白名单函数与常量；`checkPoint` 五项体检判的是**形式**——结构、id 全站唯一、默认不红、反例必红且有读数标红、每个参数拨 min/max 画布签名变化，**判不了公式是否等于教材、量纲与阈值是否合物理**。模型一本正经编一个能过体检的荒谬公式，体检照样放行。

## 做法

**`src/content/llm-provider.ts`（可注入模型层，纯函数优先）**
- `LLM_SYSTEM_PROMPT`：只回一个 commlab-points JSON；逐字段说明 `PackPoint` 必填项（id/no/title/question 以「？」结尾/params/figure/readouts/conclusion/fail）与可选字段（origin、handsOn、tradeoffs、theory、hardware）；列出 `expr.ts` 白名单函数；讲清五项体检口径；明写「教材正文里没有的公式不要编，拿不准的量纲与阈值明写待人工确认」。
- `buildLlmBody(request)`：纯函数，`response_format: { type: 'json_object' }`、`temperature: 0.2`，user 里给教材正文 + 目标包上下文（包 id / 课程 / 教材 / 全站已有 id / 已用 no / 建议起始编号）供模型避让。
- `LlmTransport` 接口 + `askLlm(transport, request)`：构造 body → 调 transport → `extractJson` 抠 JSON → 返回 `ok/offline/error`，带 `LlmMeta`（model / ms / tokens）。
- `defaultLlmTransport({ endpoint, key, timeoutMs })`：fetch + `AbortController` 超时，key 只进 `Authorization` 头不进 body；没端点每次返回 offline。`fakeLlmTransport(content)` 供演练。
- 端点/key 由调用方给（CLI 从 `--endpoint` 与 `COMMLAB_LLM_ENDPOINT` / `COMMLAB_LLM_KEY` 读），`src/` 不碰 `process`——这是 tsc 抓出来的：浏览器 tsconfig 无 node types，`process` 直接报错，改成纯参数后 L2 浏览器侧也能复用同一模块。

**`src/content/llm-derive.ts`（模型回复 → 放行点）**
- `parseLlmBundle(payload, expectedPackId?)`：复用 `parsePointsExchange(JSON.stringify(payload))` 的外壳校验，一处管 format / version / source.packId / points；可选 `expectedPackId` 不许模型偷偷换包。
- `reviewPoint(point)`：给 `tradeoffs` 加 `LLM_REVIEW_MARK = "模型生成，待人工复核"`，去重、截到 3 条以内（`validatePack` 口径），保留 `origin`。
- `filterLlmPoints(bundle, packId, packs)`：逐点跑同款 `checkPoint` 五项体检，放行才标注，不过的逐条给原因，不做第二套判据、不因「是模型生成的」放宽门槛。

**`scripts/content-llm.ts`（`npm run content:llm`）**
串起：读清单/目标包 → 构造 `LlmRequest` → transport（fake 或 default）→ `askLlm` → `parseLlmBundle` → `filterLlmPoints` → 写 `content:batch` 能吃的草稿目录（`--out`）与首页能导入的 commlab-points（`--exchange`）。
- 无端点且无 `--fake`：明说离线并退出，提示改用半自动流水线，绝不拿内置内容冒充模型作答。
- `--fake` 只供测试/演练，输出标注「注入回复，非真模型」。
- 0 放行的点不写空交换文件；`--out` 不许落在 `public/content/` 里。
- 报告里给出模型元信息、放行数、拦截原因、放行点的体检明细（反例红读数、死滑块）。

## 验证
- `tests/llm-derive.test.ts` 11 条：系统提示与请求体、fake/离线/错误透传、```json 包裹与 parse 错误、key 只进请求头、外壳校验与不许换包、待复核标注去重、五项体检放行与拦截、`--fake` 端到端（输出能进首页导入链路）、CLI 接线与演练交换文件。
- 测试抓到一个真 bug：`buildLlmBody` 误写 `context.text`（`LlmPackContext` 没这个字段），教材正文根本没进请求；改成 `request.text` 后请求体带上了 `N = m^n`。
- `tests/fixtures/llm-reply.json`：2 个合法点（取自 R728 已过体检的派生草稿）+ 1 个故意坏点（question 没问号）→ 放行 2 拦 1；`content:batch --dir docs/drafts-llm` dry-run 报「2 份可写 0 份要改」；交换文件 `parsePointsExchange` 0 warnings、`importPointsBundle` 2 新增、`validatePack` 0 问题。
- 门禁：1286 测试 / 167 文件全过，240 断言 0 不符，lint 0 warnings，tsc 0，build 229.93 kB、gzip 85.69 kB（新模块不进浏览器 bundle，符合「作者侧」定位）。
- 口径同步：README 命令表补 `content:llm`、测试数 1275→1286 与文件数 166→167 共 16 处、体积句 85.7→85.69、`R244-数字覆盖.md` 随 README 行号重生成；README / works-intro / LimitsPage 边界句、`docs/content-pipeline.md` 流水线第 4 步、轮次表 R729 行、INDEX 分节、设计稿 `docs/plan-content-llm.md`。

## 边界与未完成
- 公式对不对仍不可自动判定：每屏都带「模型生成，待人工复核」，生成物不并进仓库 8 个真包（守住 780 点口径与「作者审定」分层），交付形态是本机草稿/交换文件，导入即玩。
- 玩家侧仍纯前端、离线可用：没配模型端点就退回 R728 半自动。端点、密钥、成本、时延（30 s 上限）与教材正文外发的隐私由配置者自己承担。
- `docs/books/example-equations.llm-points.json` 是 `--fake` 注入回复生成的演练产物，**不是真模型输出**；`docs/drafts-llm/`、`docs/drafts-derived/`、`docs/drafts-digital/` 按项目历史不入库。
- 未完成：L2 玩家侧一键（首页导入面板直连、复用 `answer/provider.ts` 的 `resolveEndpoint()`、offline 降级到 R727 占位草稿、待复核标注与四类错误提示），以及 R729 的交付物与推送。

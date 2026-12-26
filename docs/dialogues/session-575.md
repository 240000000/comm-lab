# R730 玩家侧一键全自动 · 勾一下就能把文字稿做成可拖屏

## 背景
用户上一轮选了「两个都要，先 L1 再 L2」。R729 已落地作者侧全自动（`content:llm`），本轮把同一条链搬进浏览器，做到首页「上传文字稿 → 调模型 → 生成即玩」。

设计取舍：不把联网/密钥变成硬依赖。项目核心卖点是「打开浏览器就行、纯前端、离线可用」，所以做成**可选勾选**：书架面板加一个默认关闭的开关，勾了才把文字稿正文发到配置的模型端点。没配端点（默认没有 `public/answer-config.json`）就明说离线，其余导入照旧不发正文。这也照 `answer/provider.ts` 的既有范式：配置驱动 + 同源转发层放 key + 无端点 offline + 诚实标注。

## 做法

**`src/content/llm-browser.ts`（新增，动态加载）**
- 纯函数：`localPackIdOf(bookId)` → `llm-<slug>`（与 schema / 交换格式同一口径）；`emptyPackFor(packId, bookTitle)` 造一个空壳目标包（体检需要「目标包」才能查结构）；`buildBrowserRequest(args)` 把文字稿、认出的章名、全站已有 id、起始编号与模型名拼成 `LlmRequest`；`packOfAccepted(empty, points)` 组成本机课包并写「N 屏可拖，模型生成，待人工复核」副标题。
- `browserLlmTransport(endpoint, timeoutMs)`：POST 到配置的端点，分 30 s 超时、403 不允许的来源（提示换回 4173 端口或加白名单）、非 2xx、无 JSON 四类；content 用 `llm-provider.ts` 导出的 `contentText` 取，与作者侧同一口径。
- `generateFromText(args)` 编排：`resolveEndpoint()` 查端点 → 读 `loadManifest()` 并用 `loadPack` 拉全站 8 个包（五项体检要查 id 全站唯一）→ `askLlm` → `parseLlmBundle(payload, packId)` 校外壳且不许模型换包 → `filterLlmPoints(bundle, packId, [...packs, empty])` 逐点体检 → `packOfAccepted` → `validatePack` → `saveLocalPack`。任何一步失败给一句人话，不静默降级、不拿内置内容冒充。

**接线**
- `App.tsx`：加 `llmAuto` / `llmNote` 两个 state；`importTextFile` 先按原逻辑把书放进书架，勾了才 `await import('./content/llm-browser')` 动态加载整条链，调 `generateFromText` 并用 `noteStorage` 与 `llmNote` 回报。动态 import 是刻意的——`llm-browser.ts` 静态 import 了 `answer/provider.ts`，若从 App 顶层静态引入会把它拉进首屏包。
- `ShelfPanel.tsx`：props 加 `llmAuto` / `llmNote` / `onToggleLlmAuto`，勾选框与一句隐私说明（「正文会发到 public/answer-config.json 配的端点」），状态回显 `llmNote`；把原来「只读你的目录，不读正文」改成「默认只读目录、不读正文」，勾选时才外发，避免自相矛盾。
- `import-kind.ts` 文字稿 hint 补一句；`llm-provider.ts` 的 `contentText` 改为导出供复用。

**边界**
- 默认不勾 → 离线可用；勾选即意味着正文外发，面板写明；没端点 → offline 说人话；0 放行 → 不生成空包；每屏带「模型生成，待人工复核」；生成物只进本机内容包，不碰仓库 8 个真包（守住 780 点口径）。
- 五项体检仍只判形式，判不了公式是否等于教材、量纲与阈值是否合物理；「全自动」止于可玩草稿，不等于作者审定。玩家侧与作者侧共用 `llm-provider.ts` / `llm-derive.ts`，没有第二套体检。

## 验证
- `tests/llm-browser.test.ts` 7 条：本机包 id 规整、空壳包与请求体（查重上下文/起始编号/正文/章名）、放行点组包过 `validatePack`、`browserLlmTransport` 正常/403/502/超时四类、没配端点如实离线、分流提示与接线（App 动态 import、ShelfPanel 勾选与隐私句、计划稿 L2 节）。
- 门禁：1293 测试 / 168 文件全过，240 断言 0 不符，lint 0 warnings，tsc 0，build 231.41 kB、gzip 86.29 kB（比 R729 增约 1.5 kB，是面板文案与 `import-kind` 提示进主包；模型链本身在懒加载块里）。
- 口径同步：测试数 1286→1293、文件数 167→168 共 16 处；体积句 229.93/85.69 → 231.41/86.29；`R244-数字覆盖.md` 随体积句重生成；README / works-intro / LimitsPage 边界句、`docs/content-pipeline.md` 第 5 步、轮次表 R730 行、INDEX 分节。

## 未完成
- 推送：R729 与 R730 的推送此前两次均 `Connection reset by 20.205.243.160 port 443`（R728 也这样，R727 那批曾成功），远端仍停在 `1858a526`；网络恢复后一条 `git push origin main R730` 可把 R729/R730 两次提交与两个 tag 一起带上。
- 交付物：按 R730 重出两份 PDF 与作品包 zip，更新 `deliverables/交付清单.md`。
- 真模型端到端：本机没有可用端点与密钥，`--fake` 注入回复与离线/错误分支已验证；真端点下的公式质量仍需人工抽检（这正是「待人工复核」标注存在的原因）。

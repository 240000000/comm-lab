# R728 课本正文的等式派生 · 补上「正文→公式」那一层

## 背景
用户问「我说的框架是把导入的课本直接做成可交互项目，这个能实现吗」，并在四档里选了「半自动流水线」。

先把判断说清：框架把**数据**变成可交互项目是真的，但吃的是结构化课包 JSON，不是 PDF 原文。`.json` 走 `parseExchange → validatePack → saveLocalPack → #/pack`，导入完立刻能拖；`.pdf` 走 `book` 分支，只到可读的书与 R727 的按章占位草稿（`draftFromBook.ts`，公式与反例 TODO）。中间缺的是「课本正文 → 结构化 PackPoint」这一层。

不能纯自动的根因是硬约束：`expr.ts` 绝不 `eval`、只认白名单函数；`checkPoint` 五项体检要求默认不红、反例必红且读数标红、每个参数拨到 min/max 画布签名要变——这些物理语义 PDF 里没有。`content:ingest` 注释直说「公式、参数、图、读数、反例仍由人补」，`content:formulas` 抽出公式后也要求「先人工确认再填」。R726 的 13 屏正是「草稿 → 五项体检 → content:batch --write」这条人工+体检路径做出来的。

## 做法
现有零件其实齐全，差一个「公式 → 参数/读数/fail 判据」的映射层：
- `formulas.extractEquations` 能把整行等式抽成 `{raw, name, expr}`，`expr` 只含 ASCII 数学字符，正好是 `expr.ts` 白名单语法的子集。
- `expr.ts` 新增导出 `EXPR_IDENTIFIERS`（函数名 + 常量名集合），让映射层与求值器共用一个真相源。
- 新 `src/content/derive.ts`（纯函数）：`variablesOf` 词法提变量、`replaceIdentifier` 只替完整 token、`equationSections` 按标题切段后逐段抽等式、`derivePoint` 把变量折成滑块、等式折成曲线与读数、扫描区间折成反例、`deriveDraftPoints` 按章批量派生并分配合法 id/no。
- 新 `scripts/content-derive.ts` 串起 `--outline`（content:ingest 的章骨架）、`extractEquations`、映射层、`checkPoint` 五项体检；`--out` 出 `content:batch` 能吃的草稿目录，`--exchange` 出首页能导入的 commlab-points 文件。本命令不写真包。

一屏的映射规则（能解释才派生）：
- 变量集排除白名单函数/常量；含 `x`（与横轴重名）、超过 3 个变量、非白名单语法 → 给原因，不派生。
- 参数：每个变量一个滑块，扫描区间 1..8 step 1 default 2，label 明写「扫描区间」。
- 曲线：第一个变量替换成横轴 `x`，其余变量保留 → 真实函数形状随参数变化；`markerX` 写第一个变量，保证它拨到 min/max 时画布签名变化（体检第 5 项）。
- 读数：主读数用原等式（全参数变量）、`answer: true`，反例时跟随 failed 标红（体检第 4 项）。
- 反例：`when: "<第一个变量> > 6"`、`params: {<第一个变量>: 8}`，默认 2 不红、上界红。
- 结论/题干/theory/fail.note 全部带「派生草稿」标记，明写扫描区间与量纲待人工确认。

## 验证
- `docs/books/example-equations.md`：八条真实等式（`m^n`、`2^n`、`ceil(log2(n))`、`c*v*v*f/1000`、`tclk - tsu - tpd`、`vref/(2^n - 1)`、`6.02*n + 1.76`、`f/2^n`），按三章分节。
- `content:derive` 报告「等式 8 条，派生 8 份，五项体检放行 8 份」；`content:batch --dir docs/drafts-derived` 报「8 份可写，0 份要改」。
- 交换文件 `docs/books/example-equations.commlab-points.json`：`pointsBundleOf` 8 个点、`parsePointsExchange` 0 warnings、`importPointsBundle` 8 新增、`validatePack` 0 问题——首页导入即玩的链路通。
- `tests/derive.test.ts` 9 条（变量识别、只替完整 token、按标题切段、不派生的原因、真实公式映射、批量 id/no/origin、同款五项体检、交换格式往返、CLI 接线）→ 1275 测试 / 166 文件；240 断言 0 不符；tsc/lint 0；build 229.93 kB、gzip 85.7 kB。
- 口径连锁：README 命令表补 `content:derive`，测试数 1266→1275、文件数 165→166 同步到 README/tech-report/works-intro/preview/评语对照，体积句 229.89→229.93，`R244` 随 README 行号重生成；README「一本书」条目、works-intro §7、LimitsPage 边界句同步说清新能力与待确认项；轮次表 R728 行、INDEX 分节、本存档、设计稿 `docs/plan-content-derive.md`。

## 边界与未完成
- 公式是真的，扫描区间、反例阈值与量纲是「派生草稿」默认值，需要人工确认后才有教学意义；不是「读懂了教材」。
- 不把派生点并进仓库 8 个真包（会改 780 点口径、触发 18 份硬编码测试）。交付形态是本机内容包草稿/交换文件，导入即玩；要进包走 `content:batch --write`，随之需同步口径门禁。
- 只认「每行一个等式、左边符号、右边 ASCII 数学字符」；LaTeX 环境、行内夹中文的公式、图片公式不认，仍走 `content:formulas` 的人工确认路径。
- 交换格式里的 `no` 从目标包现有最大编号 +1 起，避免 `validatePack` 的编号唯一性拦下；CLI 已处理，测试里也按同款 `startNo` 复验。

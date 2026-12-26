# 计划：把课本正文的等式派生成可交互草稿（R728 设计稿）

## 目标
补上「课本正文 → 结构化 PackPoint」这一层：导入教材后，除了章骨架与 TODO 占位草稿，
还能从正文里认出的等式派生出**带真实公式、能拖、过五项体检**的候选点；
不放行的一律给原因，不伪造公式。保持纯前端与「缺的是内容不是框架」的诚实边界。

## 现状零件（复用，不重写）
- `src/content/formulas.ts` 的 `extractEquations`：把整行等式抽成 `{ raw, name, expr }`，
  `expr` 只含 ASCII 数学字符，正好是 `expr.ts` 白名单语法的子集。
- `src/content/expr.ts`：`checkExpr` 校验语法与变量；绝不 eval。
- `src/content/checkpoint.ts` 的 `checkPoint` / `checkPassed`：五项体检（结构、唯一、默认不红、
  反例必红且读数标红、参数接进画布）。
- `scripts/book-import.ts` 的 `skeleton`：合法 PackPoint 的最小范式。
- `scripts/content-batch.ts`：草稿目录（`{pack, ...point}` 的 `.json`）→ 体检 → `--write` 落盘。
- `src/content/exchange-points.ts` 的 `POINTS_FORMAT` / `parsePointsExchange`：
  `commlab-points` 交换格式，首页导入后立刻能玩。
- `scripts/content-ingest.ts`：`--source` → `*.outline.json` 章骨架 + TODO 草稿。

## 映射规则（能解释才派生）
一条等式 `y = f(a, b, ...)` → 一屏：
- 变量：词法提取标识符，排除白名单函数/常量；含 `x`（与横轴重名）或超过 3 个变量 → 给原因，不派生。
- 参数：每个变量一个滑块，扫描区间 1..8 step 1 default 2，label 明写「扫描区间（草稿）」。
- 曲线：第一个变量替换成横轴 `x`，其余变量保留 → 真实函数形状随参数变化。
- markerX：第一个变量，保证它拨到 min/max 时画布签名变化（体检第 5 项）。
- 读数：主读数用原等式（全参数变量），`answer: true`；反例时跟随 failed 标红（体检第 4 项）。
- 反例：`when: "<第一个变量> > 6"`，`params: {<第一个变量>: 8}`，默认 2 不红、上界红。
- 结论 / 题干 / theory / fail.note 全部带「派生草稿」标记，明写扫描区间与量纲待人工确认。

## 新增文件
- `src/content/derive.ts`：纯函数 `variablesOf` / `replaceIdentifier` / `equationSections` /
  `derivePoint` / `deriveDraftPoints`；只产出 point 与「不派生的原因」。
- `scripts/content-derive.ts`：`content:derive` CLI，串 `extractEquations` → 映射 → `checkPoint`
  过滤 → 输出草稿目录（喂 `content:batch`）与 `commlab-points` 交换文件（喂首页导入）。
- `tests/derive.test.ts`：变量提取/替换、章归段、体检放行、不能派生的原因、交换格式往返。

## 验证与门禁
- 用含真实等式的教材文本端到端：派生 → `content:batch --dir <out>` dry-run 全过 →
  `parsePointsExchange` 能读、`planPointImport` 能算出并入计划。
- 不把派生点写进仓库 8 个真包（会改 780 点口径、触发 18 份硬编码测试），
  交付形态是「本机内容包草稿 / 交换文件」，导入即玩。
- 顺序：`npm test` → `check:docs` → `lint` → `tsc -b` → `build` → commit + tag `R728`
  → 复跑 `check:docs` → 交付物按 R728 重出 → push。

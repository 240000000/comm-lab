# R733 修掉「删书之后草稿包还在」· 删书连带清本机派生包

## 背景
用户实测：「导入了一本《离散数学》课本，我在扩展模式里把它清除了，但在换一门课这个视图里却仍然存在」。

## 根因
- 导入一本课本会在书架落一条 `imported-N`；R727 起还会按章生成草稿包 `draft-imported-N`，R730/R732 勾了模型再加 `llm-imported-N`，都写进本机内容包库（IndexedDB `comm-lab-local-packs`）。
- 扩展模式书架的「删除本机副本」（`shelfStore.removeBookById`）与「清空导入的书」（`removeImportedBooks`）只改书架库（books / PDF）；`localPacks.ts` 的 `removeLocalPack` 有定义但全仓 0 个调用，`listLocalPacks()` 的清单缓存也没有被作废。
- 「换一门课」（首页 `PackShelf` / 内容包页 `PackSwitcher`）把 `listLocalPacks()` 与清单并排展示，于是删掉的书派生的草稿/模型包仍列在那里。

## 复现
preview 构建产物真页（CDP）：首页扩展模式 → 载入示例教材 → 书架 2 本 → 点「删除本机副本」→ 书架回 1 本 → `#/pack` 的换课切换器仍列「通信原理示例教材 · 按章生成的交互草稿 13 个知识点」；IndexedDB 里 `draft-imported-1` 仍在。

## 修复
- `src/content/localPacks.ts`：新增 `bookLocalPackIds(bookId)`（与 `draftPackId` / `localPackIdOf` 同规则给出 `draft-<slug>`、`llm-<slug>`）与 `removeBookLocalPacks(bookId)`（先作废清单缓存，再逐个 `removeLocalPack`）；独立导入的课包（没有这两个前缀，如本机 `digital-electronics`）不动。
- `src/course/shelfStore.ts`：`removeBookById` 与 `removeImportedBooks` 各自 `void removeBookLocalPacks(...)`；书架面板删书、课程页删书、清空导入的书都走这两个函数，一次覆盖。`clearPdf` / `clearAllPdfs` 只删原件不删书，保持不变。
- 语义：删书 = 删书架目录与原件 + 按它生成的草稿包/模型包；独立导入的课包与仓库真包不受影响。

## 测试
- `tests/local-pack.test.ts` 加 2 条：① `bookLocalPackIds` 与 `draftPackId` / `localPackIdOf` 对 `imported-1`、`imported-12`、`Imported 3`、`书-1` 逐一对齐，且不含独立包 id；② 静态接线：`shelfStore.ts` 两处删除入口都调用 `void removeBookLocalPacks(`，`localPacks.ts` 有实现。→ 1298 → 1300 测试 / 169 文件不变。
- 门禁：`npx tsc -b` 0、`npm run lint` 0、`npm test` 1300 全过、`npm run check:docs` 240 断言 0 不符、`node scripts/gen-number-audit.ts --check` 最新、`npm run build` 通过。
- 口径：测试数 1298→1300（16 处：README 4 / preview 1 / tech-report 7 / works-intro 3 / 评语对照 1）；体积句 232.74/86.83 → 231.31/86.31 kB（`localPacks` 被拆成 1,855 B 的公共 chunk 供主页与课程页共用，主包反而小 1.43 kB）；`R244-数字覆盖.md` 随体积句重生。

## 真页复验（preview 构建产物）
- 载入示例教材 → IndexedDB `draft-imported-1`；点「删除本机副本」→ `dbKeys=[]`、`#/pack` 不再出现「按章生成的交互草稿」与「通信原理示例教材」。
- 导入 `example-equations.commlab-points.json`（本机包 `digital-electronics`）→ 再载入示例教材 → 点「清空导入的书」→ `dbKeys=['digital-electronics']`（独立课包保留）、派生包清掉、换课页不再有草稿、书架回到 1 本。

## 未完成
- 真模型端到端沿用 R732：本机仍无可用端点与密钥。

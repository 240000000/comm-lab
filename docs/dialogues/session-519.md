# session-519：R674 公式抽取 P2——纯文本等式草稿

用户：继续优化项目。

## 本轮做了什么

- 背景：`docs/framework-review.md` 的 P2「公式半自动抽取：从 PDF/讲义正文里抽 `y = …` 形式，生成 expr 草稿，仍走 content:new 的五项检查」尚未落地；`formulas.ts` 目前只认 `\( ... \)` 行内公式。
- `src/content/formulas.ts`：新增 `EquationDraft { raw, name, expr }` 与 `extractEquations(text)`——逐行处理，去掉 md 列表符号（- * ·）与编号前缀（1. / 1、），去句尾标点；在行内找单个 `=`，左边须匹配 `^[A-Za-z][A-Za-z0-9_()'′\[\]]{0,11}$`，右边只收 ASCII 数学字符（字母数字 _ + - * / ^ ( ) . , 空白 [ ]）、长度 2–80、无第二个 `=`；带中文或 `==` 的行自然落选；按原行去重、最多 50 条。
- `scripts/content-formulas.ts`：加 `--equations` 开关，在公式清单后打印「从纯文本里认出 N 条整行等式草稿（人工确认后再走 content:new）」；用法注释同步。
- `tests/content-formulas.test.ts`：新增 2 条（`y = a*x + b`、`- H(s) = 1 / (1 + sRC)`、`2. x[n] = x[n-1] + u[n]；` 命中；含中文、`if a = b`、`==`、空右值、`z = 中文`、重复行跳过；60 行只返 50 条、超长右值不收）。

## 验证

- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1074 条全过；`npm run build` 通过；`npm run check:docs` 238 条断言全过。
- 文档：5 份现行文档测试数 → 1074；构建体积未变（219.15 / 82.01 / 92,078），scripts 侧代码不进 bundle。

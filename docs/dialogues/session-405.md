# 会话记录 · R558 答题卡「常见错法」

目标：回应评语二「只解决作者的一个特定问题」——学生答错时，页面要能指出错在哪、并把人送到能自己拨一遍的那一屏。

改动：

- `src/answer/bank.ts`：新增 `Misstep` 类型与 `BankProblem.missteps`，容量题、m 序列题各写两条。
- `src/labs/SolvePage.tsx`：关键步骤后渲染 `.solve-missteps`（错法 / 为什么错 / 去第 N 章看这一屏）。
- `src/labs/solve-page.css`：新增错法块样式。
- `tests/answer-missteps.test.ts`：两条用例（结构完整、容量题数字可复算）。
- `docs/tech-report.md` 8.6 与 `docs/评语对照.md` 第二节各补一句。

读数：1003 测试 / 131 文件 / 224 断言；构建 `index-KX4s2hyB.js` 193.28 kB（gzip 73.09 kB）、主 css 72,001 B。

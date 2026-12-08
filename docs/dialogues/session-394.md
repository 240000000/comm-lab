# R544 · 路径页的反例体检

目标：评语「不通用」的反面——让人一眼看出这套实验里哪些屏真会失效、哪些只是陪衬。审计表早就有这些数字，但读者要翻 PDF 才看得到。

做法：`src/content/counterexamples.ts` 新增 `counterSummary(packs)`，返回每包的 `red`（反例档真让读数变红的屏）、`curveOnly`（只推曲线、读数不变的屏）、`noReadout`（没有读数的屏）。`src/labs/PathPage.tsx` 在学习路径的每份包下渲染一行「反例体检」。

实现坑：第一版 `red: mine.length - curveOnly` 把没有读数的屏也算进红，合成四屏的测试报 3≠2；改成 `red` 独立过滤（`row.red.some(line => line !== "曲线（读数不变）")`）后通过。

验收：`tests/path-counter-summary.test.ts` 2 条通过；`npm test` 992；`npm run lint` 0；`npm run build` 正常。README 路径行、技术报告 8.7 各补一句；文档里的测试数同步到 992 / 125 文件，check:docs 0 不符。

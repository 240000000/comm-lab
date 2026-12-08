# R545 · 8.1 的两库按需加载

目标：回应「只解决作者问题」的反面——把实现说明里最容易被误读的一处写清：首屏到底加载了什么。

做法：在 8.1 依赖表后加一段：首屏只下载主包；pdfjs 阅读器与 worker 约 1.7 MB、tesseract wasm 核心 2.9 MB 与中文语言包 1.7 MB 按需加载，第一次导入 PDF 或打开答题页才下载。数字取自构建产物（`pdf-u4qR8H7p.js` 444,320 B、`pdf.worker.min-CIqJB0yW.mjs` 1,271,915 B、`tesseract-core-lstm.wasm` 2,871,085 B、`chi_sim.traineddata.gz` 1,718,768 B）。

同时修一处真错：8.1 的可访问性表八行相加是 513，正文与合计行原先写 514。

实现坑：数字审计脚本把新段落判成「像实测值但没有断言」，需在 `scripts/gen-number-audit.ts` 的 JUDGED 里写明「构建体积随依赖版本变，不设断言」，再重跑生成命令。

验收：992 测试 / 125 文件；check:docs 224 断言 0 不符；数字覆盖表 16 行不核 / 3 行已上断言；lint 0；build 正常。

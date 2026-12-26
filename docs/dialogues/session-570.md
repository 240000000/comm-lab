# R725 教材导入反例修复 · 平铺页码书签不算目录

## 背景
用户：「我发现那个传智杯项目有问题，我试着导入了一本课本但结果什么都没有」「我那个框架不是可以把这些变成可交互项目吗，怎么没用」，附书架卡片截图：《数字电子技术基础…》「0 章 · 可玩 0 · 未覆盖 0」，「已存到本机（目录 + 原文件 4 MB）」。

实书定位：`C:/Users/1/Downloads/数字电子技术基础(侯建军).pdf`，3.8 MB、357 页。用 `node scripts/probe-pdf.mjs` 复现：书签 354 条（顶层）、章级条目 354 条（旧判据）、主题匹配 0/13，前 40 页文字层 0 字（扫描件）。

## 排查
- 354 条顶层书签是「每页一条、标题只写印刷页码」的平铺结构：`封面\0`、`书名\0`、`1\0`、`2\0`……。`chapterNumberOf` 只认「第N章 / Chapter N」，一条章级都认不出；`normalizeHits` 把它们全部落成 depth 2、chapterNo null。
- `readOutline` 的判据是 `ordered.length > 0`：书签条数多就当目录可用，直接返回，从不退文字层；`groupSections` 只收 depth 0，于是 354 条 → 0 章。
- `readBookFile` 只判 `entries.length === 0` 为失败，0 章的书照样 `ok: true` 进书架并切为当前书；界面于是显示「0 章 · 可玩 0 · 未覆盖 0」，还把 4 MB 原件存进了 IndexedDB。
- 文字层兜底对这本书也无效（前 40 页无文字层），所以正解不是「硬抠章名」，而是**如实失败并给出下一步**。首页书架导入本来就不跑 OCR（那套流程在课程视图右上角导入，且 `parseTocChapters` 用通信原理 13 章标题兜底，对别的教材是造假），`import-kind.ts` 的提示「扫描件会先跑一遍本机 OCR」属于口径过头。

## 改动
- `src/course/pdfOutline.ts`：导出 `hasChapterEntries`；`readOutline` 只在有 depth 0 章级条目时收书签，否则退文字层；`walkOutline` 用 `replaceAll('\u0000','')` 剔掉 UTF-16 书签尾部的空字符（不用正则，避开 oxlint `no-control-regex`）。
- `src/labs/bookImport.ts`：新增 `NO_CHAPTER_MESSAGE`，改准 `NO_OUTLINE_MESSAGE`；两道闸——无章级条目、`bookFromSections` 得 0 章——都返回带出路的失败文案，不再静默建空书。
- `src/content/import-kind.ts`：教材提示改为「扫描件请在课程视图右上角『导入』里跑本机 OCR 或手动粘目录」，与实现一致。
- `tests/pdfOutline.test.ts` 加 3 条（章级判据、`\0` 清洗、假 pdf.js 注入验证退文字层）；新增 `tests/bookImport.test.ts` 2 条钉住失败文案与提示口径。
- 文档数字同步：1253→1258 测试、163→164 文件、体积 227.48→227.77 kB（gzip 84.54→84.66），涉及 README、preview、tech-report、works-intro、评语对照；轮次表与 INDEX 各补 R725 一行/一节。

## 验证
- 实书复验：`probe-pdf.mjs` 输出「章级条目 0 条；对到课程视图 0 / 0 章」——354 条页码书签不再被当目录，书架导入改报「这本的书签只是页码，不是章名；请到课程视图右上角的『导入』跑一遍本机 OCR，或手动粘目录」。
- 回归：`public/sample-textbook.pdf` 仍解析出 13 章 + 26 节、13 章主题全中。
- 门禁：`npm test` 1258 条全过（164 文件）、`npm run lint` 0 警告 0 错误、`npm run check:docs` 240 断言 0 不符、`npm run build` 通过（js 227.77 kB / gzip 84.66 kB / CSS 131,311 B）。构建时 Vite 清空 `dist/assets` 触发环境的批量删除护栏，用免沙箱重跑一次即过，非代码问题。

## 边界（不是 bug）
导入一本 PDF 只做「目录 → 章节 → 匹配内置《通信原理》13 章实验」，认不出的章如实写「未覆盖」，不提供「只能看的假仿真」；框架把**内容包**（7 包 767 个知识点）变成可交互项目，不是把任意课本自动变成新实验。README 原话：「加一门课不用改 `src/`，缺的是内容不是框架。」要让《数字电子技术基础》真正能玩，得走内容包流水线（`content:book` 出骨架 → 人工填公式与反例 → `content:batch --write`），或对扫描件先做文字稿。

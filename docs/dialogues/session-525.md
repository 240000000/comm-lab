# R680 学习闭环：学习报告 + 项目任务卡（借鉴 OpenMAIC 的复盘与 PBL）

## 需求

用户问「还有要借鉴完善的内容吗」——对照 OpenMAIC 的「测验 → 报告 → 复盘」与「PBL 项目式学习」，在保持 comm-lab 纯静态、确定性现算、零后端的前提下，把学习闭环补完整：
1) 学习报告页：汇总本机进度、掌握度、近 7 天押题、最近错题，并给出下一步推荐，可导出 Markdown / CSV。
2) 项目任务卡页：把一屏知识点派生成 3 张 PBL 小项目（角色、情境、步骤、4 条验收清单、交付物），打勾状态存本机。

## 过程

- 新增 `src/course/studyReport.ts`：`buildStudyReport({ packs, records, mistakes, now })` 复用 `pathOf / overallOf / masteryOf / packProgress / recentActivity`；`nextSteps` 顺序为「到点复习 → 各包下一屏 → 错题重做」；`reportMarkdown` / `reportCsv`（复用 resultCsv 转义）；`relativeDay` / `formatReportTime` 不依赖 locale。
- 新增 `src/labs/ReportPage.tsx`（`#/report`）：总览四卡、7 天柱条、下一步列表、每包进度条、最近错题；下载 Markdown/CSV（CSV 带 UTF-8 BOM）、复制全文、刷新数据；空状态引导。
- 新增 `src/course/project.ts`：`pickProjectPoints` 等距挑 3 屏（优先有 fail + theory + 可算读数）；`projectBriefOf` 现算默认读数、反例读数、fail.note、公式/定义/量级，生成 4 条验收项（default / fail / theory / transfer）；`projectBriefs`、`projectMarkdown`、`parseProjectStore` / `toggleCheck` / `projectProgress`。
- 新增 `src/labs/ProjectPage.tsx`（`#/project?id=…`）：课包页签（含本机导入包）、项目卡、验收清单打勾与进度条、复制任务卡、清空本包打勾。
- 路由 `router.ts` 加 `report` / `project`；`App.tsx` 懒加载两页并在页脚加入「学习报告」；`PathPage` 顶部加入「学习报告 →」；`App.css` 追加两页样式；`LimitsPage` 新增「学习闭环」小节并补页脚链接。
- 测试：`tests/study-report.test.ts` 3 条、`tests/project.test.ts` 6 条、`tests/router.test.ts` +2 条 → 1079 → 1090；测试文件 145 → 147。
- 文档数字同步 5 份现行文档（1079→1090、145 个文件→147），技术报告体积句改为 222.46 kB / gzip 82.82 kB / CSS 102,399 B。

## 结果

- `npm test` 1090 全过、`check:docs` 238 断言 0 不符、tsc / lint / build 全过。
- 全站 7 包 × 3 张项目卡 = 21 张，全部字段非空、无 undefined/NaN；报告对空数据与有数据两种情形都能出可读文本。

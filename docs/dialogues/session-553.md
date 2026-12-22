# R708 按反馈扩写功能内容；表格居中、题注改「表N  内容」

## 需求

- 用户（2026-12-22 14:03）：「表格要居中，表格的题注是“表1  内容”这样的形式」
- 用户（2026-12-22 14:04）：「然后作品介绍和技术报告内容是不是有点少啊，我的项目有那么多功能，你可以多讲一些其他功能的」

## 设计

- docs/tech-report.md 增补：§2.1 首页导览与路由、§2.2 五类交互/作者取舍/对照档反例、§2.3 塔防共享入口、§4.1 教材导入四关、§4.2 助教、新增 §4.4 学习闭环与辅助页面、§6.3 上手步骤与依赖、新增 §6.7 响应式与无障碍、§7.3 局限、新增 §8.7 内容管线与 §8.8 交换格式。
- docs/works-intro.md 增补：新增 §3.6 辅助页面、§4.5 内容管线与验收证据；修正重复措辞。
- scripts/make-pdf.mjs：table 改 display: table、width: auto、margin auto（覆盖 pandoc 默认 display:block）、单元格居中；题注改「表N  内容」居中（正则扣出编号与标题，双空格用 &nbsp; 保留，pre-wrap）。
- scripts/check-docs.mjs：表题规则改认「表N  标题」，逐表编号 1–9 与表数一致。

## 测试

- node scripts/gen-number-audit.ts：12 行不核、3 行已上断言。
- node scripts/check-docs.mjs：241 断言 0 不符；表题 9 条、表格 9 张、图题 6 条、图 11 张；轮次表 699 行 = git tag 699；提示 coverage「延时超过 CP 时」已按原文补回 docs/tech-report.md:221。
- npm run lint 0 warning 0 error；npm test 1217 通过。
- 重出 PDF 并目视：技术报告 19 页 2,527,127 B，表 1 居中、题注「表1  13 章…」；作品介绍 9 页 1,419,642 B。

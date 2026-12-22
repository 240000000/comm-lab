# R710 作品介绍补回功能配图，修复图题渲染

## 需求

- 用户（2026-12-22）：「可以，逻辑上可以把图和文字分开，可以多放图」

## 设计

- `docs/works-intro.md`：图 1 的 alt 改为「图 1  三层结构与数据流：静态数据经纯函数计算，再驱动页面、练习与文档断言」并删去重复的「图注：」段；首页组织段后补 `![图 2  首页扩展模式：书架、功能模块与逐章覆盖](images/home-extra.png)`；3.1 节末补 `![图 3  课程视图：左侧 13 章目录与右侧一屏交互界面](images/course-view.png)`；3.4、3.5 两处悬空「图注：」并入正文。
- `scripts/make-pdf.mjs`：pandoc 输入格式由 `gfm` 改为 `gfm+implicit_figures`，让 `![图题](...)` 生成 `<figure><figcaption>`，PDF 上真正显示图题（此前 alt 只是 alt）。
- `docs/criteria/R244-数字覆盖.md` 随 works-intro 改动重生成（11 行不核、3 行已上断言）。

## 测试

- `node scripts/gen-number-audit.ts --check`：通过。
- `node scripts/check-docs.mjs`：240 断言 0 不符；表题 9 条、图题 6 条。
- `npm test`：1217 测试全部通过，fail 0。
- 重出 PDF（tag R710）：技术报告 18 页、作品介绍 9 页；pymupdf 提取到「图 1 …」「图 2 …」「图 3 …」图题，渲染作品介绍第 4 页目检图题居中。

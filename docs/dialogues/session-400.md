# 会话 400 · R550 站内「评语与回应」页

用户：「继续传智杯的项目，看看还缺什么」。

先给出缺口清单（报名窗口、视频、评语未彻底解决的部分），随后把 docs/评语对照.md 的三节搬进产品：新增 src/content/review.ts（三节数据）与 src/labs/ReviewPage.tsx（复用 limits 样式），接进 src/router.ts 与 src/App.tsx，页脚加「评语与回应」入口；README 路由表与评语对照文档同步。

闸门：997 测试 / 127 文件 / 224 断言 / lint 0；build 后文档体积同步。

# R548 · 手机 375 宽全屏漫游

目标：补上「手机端只自动抓三页」这个缺口，把全部屏在窄屏上过一遍。

做法：抄 `scripts/spot-mobile.mjs` 的 CDP 骨架写 `scripts/spot-mobile-points.mjs`：从 `public/content/*/course.json` 读出七包三百四十二屏，加上八个非实验台页面与七个包页，共 357 页；无头 Edge 按 375×812 逐页导航，量 `document.documentElement.scrollWidth` 与 `innerWidth`，并记录越界元素。

结果：357 页横向溢出 0 页；结果 JSON 存 `docs/archive/R548-手机全屏漫游.json`。README 脚本表加 `npm run spot:points`，技术报告 8.1 加一段说明。

验证：check:docs 224 断言 0 不符；数字审计重跑。

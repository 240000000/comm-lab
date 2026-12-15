# 对话 453 · R608 数字图像处理扩充 10 点

## 需求

目标 goal-ebce55ea「扩充知识点」第 2 轮：非通信原理六包里数字图像处理（冈萨雷斯）还是 30 点，按 content-batch 路线补到 40 点，并走完文档联动、门禁、归档、tag 与重出 PDF/打包。

## 过程

- 写 `D:\harness\work\tmp-img.mjs` 生成 10 份草稿（no 31–40）：`img-psnr`、`img-pad`、`img-log`、`img-dither`、`img-separable`、`img-bilinear`、`img-kernel-norm`、`img-color-depth`、`img-stitch`、`img-rotate`，每题 2 滑块 + 3 读数、带 fail 反例档。
- `node --experimental-strip-types scripts/content-batch.ts --dir D:/harness/work/tmp-img --write` 五检全过，写入 `public/content/image/course.json`（30→40 点），`public/content/index.json` 同步，R298 反例体检自动重生。
- 文档联动：`README.md` 3 处（392 个知识点、数字图像处理 40 个、电路分析/数字图像处理拆开写）、`docs/works-intro.md:87`（392 屏 / 385 屏真红 / 7 屏曲线）、`src/App.tsx` lede 与 hero-note、`src/labs/LimitsPage.tsx:30`、`tests/home-copy.test.ts` 改 392/40；`docs/criteria/R267-内容包规范.md` 行 120 改 40 并补 R608 判据附录；`docs/tech-report.md` 体积句改 207.35 kB / gzip 77.81 kB。
- counterSummary 复算：total 392，red 385，curveOnly 7，noReadout 0（signals 35 / dsp 40 / dsp-downey 40 / circuit 30 / mit6003 40 / image 40 / comm 160+7）。

## 结果

`npx tsc -b` 过；`npm run lint` 0 警告 / 0 错误（317 文件）；`npm test` 1037 条全过；`npm run build` 通过（index 207.35 kB / gzip 77.81 kB、css 84,951 B）；`node scripts/check-docs.mjs` 229 条断言 0 不符。commit 与 tag R608 已推；重出技术报告（30 页）与作品介绍（9 页）并 pack 更新 deliverables；全站 392 个知识点（385 真红 / 7 曲线 / 0 无读数）。

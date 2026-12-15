# 对话 452 · R607

## 需求

继续「扩充知识点」目标：按内容包框架把 MIT 6.003 从 30 点扩到 40 点，同步全站数字、文档与测试，并按仓库发布流程发版（R607）。

## 过程

- `D:\harness\work\tmp-mit.mjs` 生成 10 份草稿（no 31–40）：`mit-diff`、`mit-sensitivity`、`mit-allpass`、`mit-bwtr`、`mit-convdisc`、`mit-dftp`、`mit-iir`、`mit-zero`、`mit-zerostate`、`mit-bandpass`；`node --experimental-strip-types scripts/content-batch.ts --dir D:/harness/work/tmp-mit --write` 五检全过写入 `public/content/mit6003/course.json`，`public/content/index.json` 同步，R298 反例体检自动重生（382 条全合格）。
- 修错：`mit-iir` 的 `1/(1 - alpha)` 在体检探针 α=1 时算出 Infinity → 改成 `1/max(1 - alpha, 0.02)` 与 `3/max(...)`。
- 文档联动：R267 行 119 MIT 30→40（并修掉该行「）、频率响应级联」的多余顿号/括号）+ 文末 R607 判据附录；README 三处、works-intro:87（382 屏 / 375 屏真红 / 7 屏曲线）、App lede 与 hero-note（MIT 四十个点）、LimitsPage、tests/home-copy.test.ts 改 382/40；`counterSummary` 复算确认真红 375、曲线 7、无读数 0。
- 体积句同步：build 后 `docs/tech-report.md:479` 207.32→207.34 kB、gzip 77.81→77.8 kB，过 build-size 断言。

## 结果

`npx tsc -b` 过、`npm run lint` 0 警告 / 0 错误（317 文件）、`npm test` 1037 条全过、`npm run build` 通过（index 207.34 kB / gzip 77.8 kB、css 84,951 B）、`node scripts/check-docs.mjs` 228 条断言 0 不符。commit 与 tag R607 已推；重出技术报告（30 页）与作品介绍（9 页）并 pack 更新 deliverables；全站 382 个知识点（375 真红 / 7 曲线 / 0 无读数）。

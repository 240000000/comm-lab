# 对话 457 · R612 Think DSP 扩充 10 点

## 需求

目标 goal-e07fd1e9「继续扩增」第 3 轮：在 R611 全站 417 点基础上，把 Think DSP（Downey）包 40→50 点，按 content-batch 路线补 10 个并走完文档联动、门禁、归档、tag 与重出 PDF/打包。

## 过程

- 草稿脚本 D:\harness\work\gen-dspd-r612.mjs 生成 10 份（id：td-gauss、td-rectpulse、td-allpass、td-preemph、td-oversample、td-dcblock、td-chirp-compress、td-linphase、td-highshelf、td-resonator）；content-batch --write 五检全过，写进 public/content/dsp-downey/course.json（no 41–50），index.json 与 R298 反例体检自动重生（0 不合格）。
- 排错：td-allpass 在默认探针（全参数=1）下出现除零 NaN/Infinity，曲线与读数加 +1e-9 与 max(1−a,1e-9) 后通过。
- 文档联动：README 三处（427、换教材 50）、works-intro:87（427 屏 / 420 屏真红 / 7 屏曲线）、App lede 与 hero-note、LimitsPage、tests/home-copy.test.ts 改 427/50；R267 Downey 行 40→50 并补 R612 判据附录；tech-report 体积句按 build 清单更新。
- counterSummary 复算：comm 160 红 + 7 曲线，signals 40、dsp 50、dsp-downey 50、circuit 40、mit6003 40、image 40，合计 427 点 / 420 真红 / 7 只推曲线 / 0 无读数。

## 结果

tsc 过；lint 0 警告 / 0 错误（317 文件）；npm test 1037 条全过；build 207.39 kB（gzip 77.81 kB）/ CSS 84,951 B；check-docs 233 条断言、0 不符；commit 与 tag R612 已推；重出技术报告 30 页、作品介绍 9 页，pack 更新 deliverables；全站 427 个知识点。

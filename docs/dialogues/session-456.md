# 对话 456 · R611 数字信号处理（程佩青）扩充 10 点

## 需求

目标 goal-e07fd1e9「继续扩增」第 2 轮：在 R610 全站 407 点基础上，把数字信号处理（程佩青）包 40→50 点，按 content-batch 路线补 10 个并走完文档联动、门禁、归档、tag 与重出 PDF/打包。

## 过程

- 草稿脚本 D:\harness\work\tmp-dsp2-build-611.mjs 生成 10 份（id：dsp-iq-imbalance、dsp-cordic、dsp-nco-spur、dsp-coef-quant、dsp-limit-cycle、dsp-fft-guard、dsp-cic-bitgrowth、dsp-differentiator、dsp-fractional-delay、dsp-decim-order）；content-batch --write 五检全过，写进 public/content/dsp/course.json（no 41–50），index.json 与 R298 反例体检自动重生（0 不合格）。
- 文档联动：README 三处（417、程佩青 50）、works-intro:87（417 屏 / 410 屏真红 / 7 屏曲线）、App lede 与 hero-note、LimitsPage、tests/home-copy.test.ts 改 417/50；R267 数字信号处理程佩青行 40→50 并补 R611 判据附录；tech-report 体积句保持 207.39 kB / 77.81 kB / 84,951 B。
- counterSummary 复算：comm 160 红 + 7 曲线，signals 40、dsp 50、dsp-downey 40、circuit 40、mit6003 40、image 40，合计 417 点 / 410 真红 / 7 只推曲线 / 0 无读数。

## 结果

tsc 过；lint 0 警告 / 0 错误（317 文件）；npm test 1037 条全过；build 207.35 kB（gzip 77.8 kB）/ CSS 84,951 B；check-docs 233 条断言、0 不符；commit 与 tag R611 已推；重出技术报告 30 页、作品介绍 9 页，pack 更新 deliverables；全站 417 个知识点。

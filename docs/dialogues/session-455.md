# 对话 455 · R610 信号与系统扩充 5 点

## 需求

目标 goal-ebce55ea「扩充知识点」第 6 轮：非通信原理六包里仅信号与系统（奥本海姆）还是 35 点，按 content-batch 路线补 5 个到 40 点，并走完文档联动、门禁、归档、tag 与重出 PDF/打包。

## 过程

- 草稿脚本在 tmp-signals 生成 5 份（id：sig-integrator、sig-moving-avg、sig-quantization、sig-rcpulse、sig-step-impulse）；content-batch --write 五检全过，写进 public/content/signals/course.json（no 36–40），index.json 与 R298 反例体检自动重生。
- 文档联动：README 三处、works-intro:87（407 屏 / 400 屏真红 / 7 屏曲线）、App lede 与 hero-note、LimitsPage、tests/home-copy.test.ts 改 407/40；R267 信号与系统 35→40 并补 R610 判据附录；tech-report 体积句保持 207.35 kB / 77.8 kB。
- counterSummary 复算：comm 160 红 + 7 曲线，signals 40、dsp 40、dsp-downey 40、circuit 40、mit6003 40、image 40，合计 407 点 / 400 真红 / 7 只推曲线 / 0 无读数。

## 结果

tsc 过；lint 0 警告 / 0 错误（317 文件）；npm test 1037 条全过；build 207.35 kB（gzip 77.8 kB）/ CSS 84,951 B；check-docs 229 条断言、0 不符；commit 与 tag R610 已推；重出技术报告 30 页、作品介绍 9 页，pack 更新 deliverables；全站 407 个知识点。

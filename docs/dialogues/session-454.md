# 对话 454 · R609 电路分析扩充 10 点

## 需求

目标 goal-ebce55ea「扩充知识点」第 4 轮：非通信原理六包里电路分析（邱关源）还是 30 点，按 content-batch 路线补到 40 点，并走完文档联动、门禁、归档、tag 与重出 PDF/打包。

## 过程

- 草稿脚本 tmp-circuit.mjs 在 D:\harness\work 生成 10 份（id：circuit-acmax、circuit-caps、circuit-delta3、circuit-energy、circuit-mesh、circuit-opdiff、circuit-parres、circuit-rect、circuit-srctrans、circuit-ydelta）；content-batch --write 五检全过，写进 public/content/circuit/course.json（no 31–40），index.json 与 R298 反例体检自动重生。
- 文档联动：README 三处、works-intro:87（402 屏 / 395 屏真红 / 7 屏曲线）、App lede 与 hero-note、LimitsPage、tests/home-copy.test.ts 改 402/40；R267 电路分析 30→40 并补 R609 判据附录；tech-report 体积句保持 207.35 kB / 77.81 kB。
- counterSummary 复算：comm 160 红 + 7 曲线，signals 35、dsp 40、dsp-downey 40、circuit 40、mit6003 40、image 40，合计 402 点 / 395 真红 / 7 只推曲线 / 0 无读数。
- 排错：ckt-opdiff 的 R2 默认 20 不在档位 → min 改 10；ckt-rect 波形系数在探针全 1 时分母 (Um−Vf) 为 0 → 改 max(Um - Vf, 0.001)/pi。

## 结果

tsc 过；lint 0 警告 / 0 错误（317 文件）；npm test 1037 条全过；build 207.35 kB（gzip 77.81 kB）/ CSS 84,951 B；check-docs 229 条断言、0 不符；commit 与 tag R609 已推；重出技术报告 30 页、作品介绍 9 页，pack 更新 deliverables；全站 402 个知识点。

# R647 评审修复与交付口径统一（全站 767）

## 需求

按 WorkBuddy 的 H1–H4 清单修正 comm-lab 的文档口径、check-docs 覆盖、打包模板残留与交付物目录；视频不动，后续重制。

## 过程

- 统一 README、评语对照、技术报告、作品介绍的数字与离线口径：767 知识点、760 反例、只推曲线 7、1037 测试、238 文档断言；README 的 136 条检索条目与 167 路由表知识点改写。
- docs/preview.md 的 tag 从 R140 改到 R647；docs/评语对照.md 纳入 check-docs，并增加中文数字断言（新增 5 条至 238）。
- pack.mjs 在 git archive 后删除 comm-lab/docs/提交说明.md，sourceFiles 同步扣减，并加自检禁止模板出现。
- deliverables 只保留当前版本三件，旧 zip/PDF 归档到 deliverables/archive/，主视频保留原地；补交付清单.md。

## 结果

- check:docs 通过 238 条断言；npm test 1037 通过；tsc/lint 无错；build 通过。
- 新 zip 不再包含带占位符的 docs/提交说明.md；交付物目录只剩当前三件与视频。

## 改动

- README.md、docs/评语对照.md、docs/preview.md、docs/tech-report.md、docs/works-intro.md、docs/content-pipeline.md、scripts/check-docs.mjs、scripts/pack.mjs、docs/rounds.md、docs/dialogues/INDEX.md、docs/dialogues/session-492.md
- deliverables 归档

## 验证

- npm test、npm run check:docs、npm run lint、npm run build、pack 自检全部通过。

## 遗留

- 主视频按用户要求不处理，之后重制。

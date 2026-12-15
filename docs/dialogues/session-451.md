# 对话 451 · R606

## 需求

R606 收尾两件事：① Downey《Think DSP》扩点改动（30→40 点）尚未提交，补完文档数字与全站联动；② 落地 Ohmwork 两个借鉴项——内容包「本册挑战」题目（章末挑战题）与全站「术语/符号」常驻查询浮层，不新增依赖，不改首页四卡与 docs/works-intro 1.3 节。

## 过程

- 新模块：`src/course/challenge.ts`（从内容包 answer 读数拆值、2% 容差判分、Fisher-Yates 抽 5 题）；`src/labs/PackChallenge.tsx`（问答/看答案/答对统计/再来一组）；`src/course/glossary.ts`（词表校验 + 精确>前缀>包含检索）；`src/labs/GlossaryDock.tsx`（常驻浮层，Esc 关闭、状态提示、失败重试）；`public/content/glossary.json` 90 条（覆盖 7 个包，含 MIT 6.003 10 条）。`src/content/packs.ts` 增 `loadGlossary()`；App.tsx 挂浮层，PackPage 挂挑战块；CSS 追加样式。
- 文档联动：R267 dsp-downey 30→40 + R606 判据附录；R298 自动重生；README/preview/works-intro/tech-report 测试数 1028→1037、文件 136→138；tech-report 体积句 207.32 kB / gzip 77.81 kB / 84,951 B。
- 修错：GlossaryDock 的 sync setState-in-effect lint 警告改为事件处理器触发的 startLoad；`judgeChallenge(one, one.valueText)` 带单位会判错，测试改用 `String(one.value)`；check-docs 对带逗号数字会抓成 037，文档写 1037 不带逗号；`docs/tech-report.md:479` 体积句的手改与 build-size.test.ts 对齐。
- 新测试 9 条（tests/glossary.test.ts 5 + tests/challenge.test.ts 4）。

## 结果

`npx tsc -b`、`npm run lint` 0 警告 / 0 错误（317 文件）、`npm run build` 通过（index 207.32 kB / gzip 77.81 kB、css 84,951 B）、`npm test` 1037 条全过、`npm run check:docs` 227 条断言 0 不符。提交与 tag R606 已推；重出技术报告（30 页）与作品介绍（9 页），pack 包替换 deliverables。全站 372 个知识点，反例体检 372 条全合格。

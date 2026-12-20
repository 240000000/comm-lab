# R699 题目每次现抽：不再复用同一张卡的固定题

## 需求
用户反馈「答题的题目每次都要是随机的」。此前 `armQuiz` 直接拿「部署那张卡 / 遗物锚定屏 / 技能取的那张卡」的固定 `quiz`，同一张卡反复部署、同一遗物或技能永远出同一道题（CDP 探针里第 5、6 次部署就撞了同一道「单极点运放」）。

## 实现
- `siege.ts` `armQuiz` 改为**从全题库现抽**：`pool = codex.filter(c => c.quiz)`；索引 `hashId(seed:quizCount:tick:action.kind:cardId:lastQuizId) % pool.length`，用 seed 与操作序列做**确定性抽样**（同种子同操作逐位复现），并把抽到的那张卡的 `id` 记进 `pendingQuiz.cardId`（题目题干、教材锚点、洞察标记都跟着这一屏走）。
- 新增 `SiegeState.lastQuizId`（初值 `''`）：抽到与上一题相同则顺延到下一题，保证**不连出同题**。
- 原有 `quizTactic(pending.quiz, card)` / 弹窗「来自「xxx」」/ 标记归属自动跟随新的 `pendingQuiz.cardId`，无需改页面。

## 测试
- 改 1 条依赖「题=部署卡固定题」旧断言（洞察标记测试改从 `pendingQuiz.cardId` 取那一屏算标记）。
- 新增 `tests/siege.test.ts` 1 条（6 次部署题不重样、不连出同题、同种子复现、换种子换序列、题不再固定等于部署卡）+ `tests/siege-scenes.test.ts` 1 条（armQuiz 抽样/ lastQuizId 判据）。
- 真页 CDP 实测：连续 6 次部署弹出的题依次为 Reinhard 迁移 / 共基放大器 / NCO 相位 / 每上一阶要几 dB / 带通采样 / 连零太长——每题都不同。

## 门禁
tsc 0 / lint 0 警告 / **1209 测试**（162 文件）/ check:docs 238 断言 0 不符 / 运行时 25 站 / 窄屏 50/50 / 键盘 25 站全链路（`R699-手机真页.json`、`R699-键盘真页.json`）。5 份现行文档 1207→1209；体积句 gzip 83.58→83.59 kB、CSS 130,916 B 不变。commit + annotated tag R699，PDF/zip 重出、R698 三件归档、交付清单同步。

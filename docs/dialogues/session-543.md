# R698 全操作检定 · 塔位上限 · 星级消耗

## 需求
用户提三条玩法意见：
1. **部署装置、选取遗物、释放技能都应该进行答题**（之前只有部署/升级/通用技能挂检定，且每波只 2 次；选遗物和主将专属技不答题）。
2. **装置的部署应该有数量限制**（不然能把格子铺满，没有取舍）。
3. **不同星级的装置要有不同数量的消耗物**（星级越高越贵）。

## 实现
- **全操作检定**：
  - `deployTower` 去掉 `quizCharges > 0` 的门闩，改成**每次都挂** `armQuiz`（答完照常落塔）。
  - `pickRelic(state, codex, relicId)` 新签名：先挂知识检定，题目取自遗物锚定的那一屏（`relicAnchor(relic, codex)` 的 cardId）；入账体抽成 `applyPickRelic`。
  - `castHeroSkill` 也挂检定（与通用技能一致）；效果体抽成 `applyHeroSkill(next, codex)`。
  - `PendingAction` 新增 `{ kind: 'relic'; relicId }` 与 `{ kind: 'hero' }`，`answerQuiz` 里分发。
- **每波奖励额度**（`quizCharges` 新语义）：题总归要答，但只有前 `quizCharges` 次答对拿满额奖励（连击 +1、能量、洞察标记、答对强化本步）；之后答对只记 1 次答对、不再叠连击与能量。这样「软判决 +1 检定」「最大似然 +1 检定」「进阶词条 −2 检定」原有效果全部平移不废，也接住了数值膨胀。`nextWave` 重置额度时改为带遗物/进阶加成。
- **塔位上限**：`SiegeState.maxTowers = 6`；`canDeploy` 加 `state.towers.length >= state.maxTowers` 拒收。铺满后只能升级 / 出售 / 融合（融合两塔并一也腾位）。
- **星级消耗**（`codex.ts` `statsOf`）：`cost = 2 + rarity` → `rarity <= 2 ? 2 + rarity : rarity * 2`，即 ★3 / ★★4 / ★★★6 / ★★★★8 / ★★★★★10，星级越高越贵、同星同价。
- **页面**（`SiegePage.tsx` + `App.css`）：HUD 加「知识塔 n/6」与「奖励 N」；手牌卡在塔满时变灰并显示「塔位已满 n/6」（`.siege-card-full`）；遗物面板头写明「选定前有一道知识检定」；技能注记改为「部署装置 / 选遗物 / 放技能都要过知识检定」；检定弹窗眉标显示「本波奖励剩余 N」，额度为 0 时提示「只记账」。
- **测试**：新增 `tests/siege.test.ts` 3 条（塔位上限 / 星级消耗 / 全操作检定与额度）+ `tests/siege-scenes.test.ts` 1 条；按新行为改 4 条既有测试（专属技走 `answerQuiz`、遗物走 `pickRelic→answerQuiz`、场景 marker `pickRelic(s, c, id)` 等）。
- **真页 CDP 实测**：HUD 知识塔 0/6 → 逐座部署，每次弹「知识检定 · 答对强化这一步 · 本波奖励剩余 2/1/0」（额度 0 仍弹题）；满 6 座后手牌出现「塔位已满 6/6」，第 7 次点画布无弹窗、塔数不变。

## 门禁
tsc 0 / lint 0 警告 / **1207 测试**（162 文件）/ check:docs 238 断言 0 不符 / 运行时 25 站 0 问题 / 窄屏 50/50 / 键盘 25 站全链路（`R698-手机真页.json`、`R698-键盘真页.json`）。5 份现行文档 1203→1207；体积句 CSS 130,801→130,916 B、gzip 83.58 kB 不变。commit + annotated tag R698，PDF/zip 重出、R697 三件归档、交付清单同步。

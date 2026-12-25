# R711 答错作废、初始塔削弱、塔位 3 起每 2 波 +1

## 需求
用户三条：
1. **答对答错都能部署有问题** → 要么答错部署不了，要么答错有惩罚。
2. **初始装置各方面能力太强**。
3. **部署数量：初始上限 3，每 2 波上限 +1**。

## 实现
1. **答错作废 + 罚 2 带宽**（`siege.ts`）：
   - `answerQuiz` 的 `!right` 分支：`combo` 清零 + `bandwidth -= min(bandwidth, WRONG_QUIZ_FINE=2)`，日志写「检定答错 · 这一步作废（扣 2 带宽）· 正确答案：…」。
   - 只有 `right` 才执行 `pendingAction`（deploy / upgrade / relic / hero / skill 一律如此）。
   - **答对不再白送强化**：`applyDeploy/applyUpgrade/applySkill` 的 `boost` 参数传 `false`——塔落 1 级、升级 ×1.5、技能基础威力；「答对」只等于放行。
   - 文案：弹窗眉标「知识检定 · 答对才执行」；提示「答对：这一步执行，连击 +1、能量 +… ；答错：这一步作废并扣 2 带宽。」；技能注记「答对才放行并叠连击；答错这一步作废、扣 2 带宽」。
2. **初始塔削弱**（`codex.ts` `statsOf`）：
   - `power = 3 + rarity + round(bonus × 0.5)`（原 `6 + rarity×2 + bonus`）
   - `range = 1 + floor(rarity / 2)`（原 `2 + …`）
   - `cooldown = max(8, 30 - rarity × 3)`（原 `max(6, 26 - …)`，即更慢）
   - 3 星卡实测：power 4–16、range 2–3、冷却 18–25。
3. **塔位上限**：`TOWER_CAP_START = 3`（初始上限 3 座），`waveStep` 里每清偶数波 `maxTowers += 1`（8 波内 3→4→5→6）；HUD 标题写明「初始 3 座，每清 2 波 +1」。

## 测试 / 验证
- 改 6 条旧测试：部署校验（答对 1 级、答错不落塔并扣带宽）、平衡回归（改走真页的布阵期 preparing 再 launchWave 流程）、塔位上限（初始 3 + 偶数波 +1，奇偶判据）、R698 全操作检定（答错 0 塔 + 罚带宽）、R699 抽题（构造态给 `maxTowers: 99`）、R698 场景 marker（`maxTowers: TOWER_CAP_START`）。
- 新增 2 条：`R703 答错一律作废并罚 2 带宽…`（部署/遗物/答对 1 级 + 3 星卡基线）、场景 marker 1 条（`WRONG_QUIZ_FINE`/`TOWER_CAP_START`/`state.wave % 2 === 0`/文案不含「答错照常执行」）。
- 键盘闸门 `spot-keyboard.mjs` 的 siegeCheck 改「答错就重新选卡再试」循环（首次走真键盘 Tab 链；重试把焦点放选项再 Enter；答错后重新 focus canvas 才能按 1 选卡）；最多 30 次。
- 真包平衡抽样：不布塔 lost；每波 1 塔 won（core 106, 6 塔）；每波 2/3 塔 won。
- 门禁：tsc 0 / lint 0 警告 / **1219 测试** / check:docs 240 断言 / 运行时 25 站 / 窄屏 50/50 / 键盘 25 站（`R711-*.json`）。5 份文档 1217→1219；体积句 gzip 83.57→83.58 kB（CSS 131,311 不变）。
- commit + annotated tag **R711**（R703–R710 已被文档/视频轮次占用）；PDF/zip 重出、R710 三件归档、交付清单同步。

# R691 知识点深度融合：让 767 屏从背景文字变成数值来源、天赋与战术资源

## 需求
三段式改造的最后一段（R689 人物叙事 → R690 Roguelike 玩法层 → R691 知识点深度融合）。用户最初指出「知识点」与主流作品差距大；R690 的遗物 `lore` 还只是教学落点文字，检定题答对只给能量/连击，图鉴检视也只记个数不产生玩法差异。本轮把知识点真正接进数值、成长与战斗。

## 过程
- `src/course/insight.ts`（新）：三件事全部由 767 卡现算，不手填。
  - **天赋树** `insightTree(codex)`：六类塔各两阶（初阶看 2 屏、进阶看 5 屏）+ 三幕各一条（看 8 屏）= 15 节点；加成幅度用与 `codex.ts` 同源的 `magnitudeBonus` 从该组**代表屏真实读数** `reading` 的 log10 压缩派生；三幕分组与 `lore.ts` 的 `CHAPTER_LORE.act` 完全同源（ch01-04 / ch05-09 / ch10-13）。`insightBonus(codex, codexSeen)` 把图鉴已检视的屏折算成已解锁节点与一张 `InsightBonus` 表（全塔伤害、塔类伤害、射程、克制、检定能量、起始带宽、相干度上限、每波能量）。
  - **遗物教材锚点** `relicAnchor(relic, codex)`：按 `lore` 知识点词对 767 屏的标题/词条/协同标签打分，挑最贴合的一屏（哈希打破平手），卡面显示这一屏的真实读数与「去这一屏」入口，30 条遗物条条有锚点。
  - **检定战术** `quizTactic(quiz, card)`：六类塔映射六种互不重样的「洞察标记」（破甲 / 缓滞 / 连锁 / 护壳 / 回收 / 相干），答对哪一屏的题就拿到哪一屏对应的战术资源。
- `src/course/siege.ts`：`StartOptions` 加 `codexSeen`，`SiegeState` 加 `insight` / `tokens` / `tokenCap` / `pierce`；天赋加成落进开局带宽与相干度上限、`damageOf` 乘区、`towerFromCard` 射程、`answerQuiz` 能量、`waveStep` 每波能量；`answerQuiz` 答对额外产出洞察标记（上限 3）；新增 `canSpendToken` / `spendToken` 六种效果（8 秒破甲 ×1.25、6 秒全场减速、全场连锁伤害、全塔补盾、返还 14 带宽、8 秒 ×1.6 爆发），`stepSiege` 递减破甲计时。
- `src/labs/SiegePage.tsx`：侧栏新增「知识天赋」面板（15 节点、解锁进度、加成汇总、每节点教材锚点直达那一屏）；三选一遗物卡加「教材锚点 · 屏名 真实读数」；战斗 HUD 加洞察标记区（可点击消耗、显示破甲剩余时间）；检定弹窗预告「这一屏答对还会攒下 XX 洞察标记」；所有 `startSiege` 调用把 `save.codexSeen` 传进开局。
- `src/App.css`：补 `.siege-insight*` / `.siege-offer-anchor` / `.siege-tokens` / `.siege-token` / `.siege-quiz-token` 与侧栏五 tab 的字号调整。
- `scripts/spot-keyboard.mjs` 新增「知识点深度融合实操链路」：验战斗 HUD 洞察标记区、切到知识天赋验 15 节点 / 15 条教材锚点 / 解锁汇总，再 Tab 到锚点链接按 Enter 真跳去那一屏；`checked` 从 `rows.length + 4` 升到 `+5`。

## 踩过的坑
- 遗物实际是 **30 条**，R690 的存档/索引/轮次行写成了 29 条；本轮在写 `tests/insight.test.ts` 时由断言量出来，顺手把 R690 的四处表述全部订正。
- 天赋树初版三幕分组用了 `startsWith('ch0')` 之类的模糊匹配，会把 ch05-09 也算进第一幕；改成与 `CHAPTER_LORE.act` 同源的三个正则，并加一条单测逐章核对分组。
- `anchorOf` 初版用 `cards.includes(id)` 做 filter，天赋树每次重算会退化成 O(767×cards)；改成 Set 后 HUD 12fps 重算不再有压力。
- 场景判据里 `checked: rows.length + 4` 与 `next.insight.waveEnergy` 两处口径错（waveStep 用 `state`），随闸门升级一并修正。

## 结果
- 知识点 → 数值：30 条遗物条条锚定 767 屏真实读数，15 个天赋节点的加成由代表屏读数现算派生，图鉴检视真能改变开局资源与战斗乘区。
- 知识点 → 战术：答对检定按屏所属塔类产出六种可消耗洞察标记，检定题从「答对给能量」升级成战斗内战术资源。
- 测试：新增 `tests/insight.test.ts` 4 条、`tests/siege.test.ts` 追加 3 条、`tests/siege-scenes.test.ts` 补 1 条覆盖断言，`tests/keyboard-scenes.test.ts` 钉住新判据。tsc 0 / lint 0/0 / **1185 测试**（160 文件）/ check:docs 238 断言 0 不符。
- 真页证据：窄屏 50/50、键盘 25 站 + 弹窗 + 布阵 + 人物抉择 + Roguelike + 知识点融合全过（`docs/criteria/R691-手机真页.json`、`R691-键盘真页.json`）。
- 5 份现行文档 1177→1185、159→160 文件；体积句 gzip 83.59→83.57 kB、CSS 126,725→128,771 B。存档三件套、commit、annotated tag R691、PDF/zip 交付物重出与交付清单同步。

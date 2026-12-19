# R690 Roguelike 玩法层：把「标准塔防」补成有构筑、有路线、有周目的战役

## 需求
承接 R689 的三段式改造（人物叙事 → Roguelike 玩法层 → 知识点深度融合）。用户此前明确指出人物形象、故事情节、玩法、知识点与主流玩法游戏差距太大，要求放开做、做完之前不准停。本轮做第二段：**局内构筑与战役层**。

## 调研与定位
主流 Roguelike 的四个骨架零件：局内构筑（遗物被动改规则、每波三选一、Boss 遗物强但带负面）、看得见的下一手（敌人意图预告、Boss 特殊规则）、下一局不一样（进阶词条、树状分支路线、节点类型差异）、永久成长（局末分数换解锁点、逐档开池）。对照 R689 现状：编队与抉择只在**开局**改一次数值，一局之内没有成长；13 章是线性列表；难度固定；打完一局除了星数什么也不留下。

## 过程
- `src/course/relics.ts`（新）：29 条遗物，分 common / rare / boss 三档。每条带 `lore`（对应的教材知识点，如「最大功率传输」「OFDM 循环前缀」「维特比在网格图里挑路径」）与一个 15 类 `hook`；`relicBonus(ids)` 把所有规则改写汇总成**一张 RelicBonus 表**（damage/towerDamage/range/counter/quizEnergy/comboStep/waveBandwidth/waveEnergy/coreOnKill/energyRegen/costScale/splash/shieldOnWave/quizCharges/slowOnHit + drawbacks），引擎只读表、不散落 if-else。六条 Boss 遗物强但带明确负面（高阶 QAM 伤害 +35% 但相干度上限 −20、过采样核心克制 +0.3 但部署 +2 带宽、最大似然检定 +16 能量但敌方 +15% 血等）。`relicOffer` 按 seed 与波次确定性三选一、去已持有、同次不重复，只有精英/末波且已解锁的 Boss 遗物才进池。`UNLOCK_TIERS` 四档按分数逐档开 Boss 池（40 / 100 / 180 分解锁 1 / 2 / 3 条）。
- `src/course/campaign.ts`（新）：五类 Boss 特殊规则（禁塔 / 频段漂移 / 相位护壳 / 突发冲刺 / 溃堤），按 13 章确定性循环且每条写明可复现对策；`waveIntent` 现算下一波频段、数量、是否 Boss、对策与 seed 现算的侦察提示；`ASCENSIONS` 十档词条（起始带宽、敌方血量、检定次数、相干度上限、每波补给逐级收紧）；`campaignMap` 三幕树状路线（13 章分层、同层并列分支、`next` 指向下一层、末层固定 Boss 节点）；`NODE_KINDS` 七类节点与 `nodeSupply`（精英/篝火/补给站/检定/事件/ Boss 的开局补给差异）；`runScore` 把胜负、星数、波次、检定、击杀、难度与 Boss 遗物换算成解锁点。全部由 seed 与内容现算，不碰 Math.random。
- `src/course/siege.ts` 接入：`StartOptions` 扩为 team/choice/affinity/relics/ascension/nodeKind/bossPool；`SiegeState` 加 relics/relic/offer/elite/ascension/bossRule/nodeKind/enemyScale/bossPool。新增 `deployCost`（遗物改成本）、`canPickRelic` / `pickRelic`（只有波间能选，选完重算规则表、清 offer、负面立刻落 coreMax 与 enemyScale）；`damageOf` 挂克制/全伤/塔类专精/连击步长四个遗物乘区；`waveStep` 生成三选一并应用波次补给，`spawnStep` / `moveStep` / `killStep` / `answerQuiz` / `stepSiege` 分别应用 Boss 规则、误差扩散、回能量、检定收益、每 tick 能量再生。`SiegeSave` 加 unlockPoints / ascension / relicsSeen，`mergeSiegeRun` 合并分数换解锁点与遗物见闻，旧档兼容。
- `src/labs/SiegePage.tsx`：剧情区加十档进阶难度与永久解锁进度；战斗 HUD 加 `.siege-intel`（下一波意图 + 侦察提示 + 已持有遗物 chip + 进阶/Boss 规则）；波间出 `.siege-offer` 三选一遗物界面（稀有度、效果、知识点落点、代价都写清）；侧栏新增「远征路线」面板，用 `campaignMap` / `mapLayers` / `mapNodesOfLayer` / `NODE_KINDS` / `nodeSupply` 画三幕树状分支，点节点直接带补给开一局；结算用 `runScore` 换解锁点。手牌与提示里的部署成本改走 `deployCost`，不让遗物改了规则而 UI 还显示旧价。
- `src/App.css`：补 `.siege-intel` / `.siege-intent` / `.siege-relics` / `.siege-offer*` / `.siege-ascension` / `.siege-asc-*` / `.siege-route*` 整套样式与 600px 窄屏适配（遗物三选一改单列、难度词条改三列）。
- 真页闸门升级 `scripts/spot-keyboard.mjs`：新增「Roguelike 玩法层实操链路」——Tab+Enter 切一档进阶难度验说明变化、推进到战斗验敌人意图与侦察提示/进阶 Boss chip/开局无 offer、切到远征路线验 20 个节点与七类图例、Tab+Enter 真点一个节点带补给开出一局。`checked` 从 `rows.length + 3` 升到 `+4`。

## 踩过的坑
- R689 存档写了「两份 PDF 与交付包按 R689 重出」，但当时只生成了证据 JSON，未执行 `make-pdf.mjs` / `pack.mjs`；本轮统一按当前 tag 重出，不再留悬空表述。
- `nodeSupply('rest').core = 18` 一开始被 `core = min(coreMax, …)` 吃掉（开局 core 已满，篝火等于白给）。引擎测试「开局选项」直接把这条量出来：把补给落进 `coreMax` 并同步 `NODE_KINDS.rest.desc` 为「提高相干度上限 18 并回满」，节点类型的玩法说明才与真实数值一致。
- 场景清单判据里写了 `state.relic.energyRegen`，而引擎里是 `next.relic.energyRegen`（step 用 clone 后的 next）；改成精确的 `next.relic.energyRegen`。

## 结果
- 玩法：一局之内从三选一攒出一套遗物 build；Boss 规则、敌人意图、十档词条、20 节点树状分支、七类节点补给、局末分数解锁逐档开池都真生效。
- 测试：新增 `tests/relics.test.ts` 4 条、`tests/campaign.test.ts` 6 条，`tests/siege.test.ts` 追加 6 条引擎测试，`tests/siege-scenes.test.ts` 与 `tests/keyboard-scenes.test.ts` 各补一条覆盖断言。tsc 0 / lint 0/0 / **1177 测试**（159 文件）/ check:docs 238 断言 0 不符。
- 真页证据：窄屏 50/50、键盘 25 站 + 短片弹窗 + 塔防布阵 + 人物抉择 + Roguelike 玩法层全过（`docs/criteria/R690-手机真页.json`、`R690-键盘真页.json`）。
- 5 份现行文档 1160→1177、157→159 文件；体积句 gzip 83.58→83.59 kB、CSS 122,245→126,725 B。存档三件套、commit、annotated tag R690、PDF/zip 交付物重出与交付清单同步。

## 仍未做（交给 R691）
遗物/天赋与 767 屏真实读数挂钩（当前 `lore` 是教学落点文字，数值还没从 `viewOfPoint` 现算派生）、检定题从「答对给能量」升级成战斗内战术资源、图鉴检视解锁天赋树。

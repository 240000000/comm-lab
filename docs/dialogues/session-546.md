# R701 四项设计补齐：敌人特性、集火点、拦截闸、换手牌

## 需求
用户说「行，全部做完吧」——把上一轮列的四条待优化全做掉。

## 实现
1. **敌人行为特性**（`lore.ts` + `siege.ts`）：
   - `EnemyTrait = 'split' | 'phase' | 'dash'`，`EnemySpec.trait?`；`burst` 突发误码 → `split`（死亡时分裂 2 只 32% 血、不带特性的小号，速度 ×1.08）、`fade` 多径衰落 → `phase`、`offset` 频偏失锁 → `dash`，`noise/isi/alias` 仍是无特性基准。
   - `phaseScale(state, enemy)`：每 120 tick 一半时间减伤 45%（按 uid 哈希错相位，可预判）；`hurt` 里乘上。
   - `dash`：每 90 tick 里 30 tick 速度 ×1.75（moveStep 里判定）。
2. **集火点**：`SiegeState.focusUid`；`focusAtCell(state, cell)` 点路径格里的敌人切换标记（再点取消）；`targetInRange` 排序先看集火对象、再按 pos 最靠前；目标死亡/漏过自动清。
3. **拦截闸**：`SiegeBlocker { uid, cell, hp, maxHp }`，`BLOCKER_COST=4`、`BLOCKER_MAX=2`、`BLOCKER_HP=28`；`canPlaceBlocker`（仅布阵期/波间、路径格、不叠、带宽够）、`placeBlocker`、`removeBlocker`（退一半）。`moveStep`：敌人被拦在闸前每 tick 啃 0.35 耐久，啃穿继续走；`cloneState`/init 同步。
4. **换手牌**：`REDRAW_COST=3`、`canRedrawHand`、`redrawHand`（重抽整副 12 张、seed 随 uid/quizCount/tick 变）。
5. **图元 & 页面**：`BoardEnemy.trait/focus`、`Board.blockers`；`drawBoard` 画拦截闸（闸字方块+耐久条）、集火红圈、特性徽记（✂/◐/»）；手牌上方加工具行（重抽手牌按钮、拦截闸开关、提示），`activateCell` 先看放置态→再落点→没选卡时点敌人标集火；Esc 同时取消放置态。样式 `.siege-hand-tools/.siege-blocker-toggle/.siege-hand-note`。

## 测试
- `tests/siege.test.ts` +4（特性三条行为 / 集火排序与清除 / 拦截闸放置与拦停啃穿 / 换手牌），导出 `targetInRange`、`hurt`、`killStep` 供测试构造；`tests/siege-scenes.test.ts` +1（四层覆盖）。
- 平衡抽样（真包引擎）：不布塔 lost；每波 1 塔 / 2 塔 / 3 塔（满 6）都 won core 76 leaks 5；击杀数 71→85（分裂小号），平衡没崩。
- 门禁：tsc 0 / lint 0 警告 / **1216 测试**（162 文件）/ check:docs 238 断言 / 运行时 25 站 / 窄屏 50/50 / 键盘 25 站（`R701-*.json`）。5 份文档 1211→1216；体积句 CSS 131,043→131,311 B、gzip 83.58 不变。
- commit + annotated tag R701；PDF/zip 重出、R700 三件归档、交付清单同步。

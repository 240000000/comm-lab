# R715 补漏：射程遗物回溯、能量封顶、存档白名单、章节参数校验

## 背景
用户：「继续改，直到完全没有错误」。这一轮跑齐了之前不常跑的闸门（`smoke:pages` 19 题型、`click-audit` 12 条真页点击、`smoke:dock`、`spot:points`），再对存档/URL/边界路径做静态核对，补掉 5 处漏。

## 发现与实现
1. **射程类遗物不回溯已部署的塔**（`siege.ts` `applyPickRelic`）：`eye-diagram`（+0.5）、`hamming-window`（+0.8）、`wideband-array`（+1.4）写着「全塔射程」，但射程是部署时烘进 `tower.range` 的，波间拿到这些遗物时只在场的塔一律吃不到。现在拿到 `hook === 'range'` 的遗物会给所有已在场的塔加 `relic.value`；之后新部署的塔照旧从 `towerFromCard` 取（只加一次，不会二次叠加）。
2. **能量没有统一封顶**：`stepSiege` 自然回能、击杀、过波补给都是 `Math.min(120, …)`，唯独 `answerQuiz` 答对回能直接 `+=`，能量能涨到 130–140 以上；`overload`、`insight`、`upgrade` 退款同样未封顶。全部改为 `Math.min(120, …)`，能量上限 120 现在处处成立。
3. **存档里的队伍不做白名单**：`parseSiegeSave` / `mergeSiegeRun` 的 `team` 只按字符串截前 3 个，坏 id（手动改 localStorage、旧版本遗留）会被 `heroOf` 自动 fallback 成首位守望者，但仍占着编队位置，`toggleMember` 也会把它当有效成员计数。新增 `sanitizeTeam`：只留 `HEROES` 里存在的 id、去重、最多 3 个，一个不剩回退 `DEFAULT_TEAM`。
4. **章节参数白名单过宽**：`readTopic()` 用 `/^ch\d\d$/` 校验 `?ch=` 与本地存的章号，`#/siege?ch=ch99`、`?ch=ch00` 会通过校验进入一个不存在的章（内部索引全部回落到第 0 章，但标题/任务 id 用的是 ch99）；`isRun` 也放行 `ch99` 的历史记录。统一收紧为 `/^ch(0[1-9]|1[0-3])$/`，页面与存档两处一致。
5. **换章不清拦截闸放置态**：`enterChapter` 重置了选卡/选塔/准星，却漏了 `placingBlocker` 与 `cardNote`；上一章点开「拦截闸」后去地图换章，新章布阵期第一次点画布会意外落闸（扣 4 带宽）。现在换章一并清掉。

## 附带核对（未发现真问题）
- `click-audit` 首次在 `--base` 写成空格分隔（脚本只认 `--base=…`）时跑了自带 preview，OFDM「拖 CP 16→4」报一次没反应；改用正确的 `--base=http://localhost:5174/` 与默认 preview 各复跑一次都 12/12 通过，CDP 探针确认受控滑块走「原生 setter + input 事件」后读数与两张画布都变——是首跑冷缓存/时序抖动，不是页面缺陷。
- `smoke:pages` 19/19 题型默认不红 → 失效变红 → 回默认归零；`smoke:dock` 助教链路 8 页全通；三幕划分与洞察天赋树的幕分组一致（ch01–04 / 05–09 / 10–13）。

## 测试 / 验证
- 新增 3 条（`siege.test.ts`：射程遗物回溯且不二次叠加、答对回能封顶 120、存档队伍/章号白名单）+ 扩展 1 条场景源码闸门 → **1238 测试**全过。
- 门禁：tsc 0 / lint 0 / check:docs 240 断言 0 不符 / 运行时 25 站 / 窄屏 50/50 / 键盘 25 站 0 问题（`docs/criteria/R715-*.json`），`smoke:pages` 19/19、`click-audit` 12/12、`smoke:dock` 全通。
- 5 份文档 1234→1238；体积句不变（gzip 83.58 kB）。commit + tag **R715**；PDF/zip 重出、R714 zip 归档、交付清单同步。

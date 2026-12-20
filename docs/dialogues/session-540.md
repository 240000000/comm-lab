# R695 三条玩法缺陷：速度递增、布阵期放怪、战术暂停

## 需求
用户看我实战后指出三条体验缺陷：① 怪的移动速度太快，且速度和血量应随波次递增；② 怪物应该在玩家点「确定好了」之后才出现，不能一进战斗就刷，否则没时间部署；③ 怪物移动时也该能部署，且部署时画面静止、部署完成后恢复。

## 过程
- **根因核对**：`enemyOf` 里 `speed: spec.speed * 0.055` 是固定值，血量倒是随波次线性增长；`startSiege` 就把第一波 `spawnQueue` 生成好、`spawnTimer=30`，`beginBattle` 后仅 30 帧（0.5 秒）就刷怪——玩家根本来不及布塔。
- **速度递增**（引擎）：改成 `spec.speed * (0.04 + Math.min(wave,12) * 0.0045)`，第 1 波 0.0445（比原来慢）、第 8 波 0.076（明显更急），血量本来就随波次涨，两者同向。
- **布阵期放怪**（引擎 + 页面）：`SiegeState` 新增 `preparing` 字段；`beginBattle(state, prepare=false)` 加可选参数——默认 false 保持旧行为（24 处历史测试零改动），页面显式传 true 进布阵期；`stepSiege` 在 preparing 时完全冻结（tick/core/敌人都不动）；新增 `launchWave()` 由玩家点「放怪 · 开打第 N 波」触发，解除冻结、给 36 帧缓冲才刷怪。波间的 `nextWave` 不重复加门槛（已有确认按钮）。
- **战术暂停**（页面）：rAF loop 里 `planning = !!selRef.current || !!twRef.current`，选中手牌或塔时不调 `stepSiege`，但画布照画；落塔/取消选择后自动恢复。引擎层 `pendingQuiz`（检定弹窗）本来就冻结，二者自然衔接。
- **样式**：新增 `.siege-launch` 浮层（与 wave-banner 同款胶囊）+ 600px 窄屏静态化。
- **判据**：`tests/siege.test.ts` +2 条（布阵期冻结/放怪开刷/速度严格递增、血量随波次递增）；`tests/siege-scenes.test.ts` +1 条四层覆盖；`spot-keyboard.mjs` 的 siegeCheck 加「布阵期放怪按钮存在」断言。

## 踩坑
- 初版把 `nextWave` 也设成 preparing=true，会让波间重复加门槛；回滚成 false，波间确认还是靠原有按钮。
- 新测试断言 `launchWave(s)` 是 noop 写错了——s 本身就是待放怪状态，应该对已开打的 live 测重复放怪。
- 真页验证用 canvas 像素指纹哈希判断「画面是否在动」：未选卡在动、选卡冻结、落塔后恢复，三条都实测通过。浏览器 tab 在验证中断连，改用独立 headless Edge + CDP 探针完成实测。

## 结果
- 真页实测：进战斗出现「放怪 · 开打第 1 波 →」按钮、敌人 0；布阵期等 1.5 秒仍 0 敌人；点放怪后按钮消失、刷出 6 只。选卡后画面冻结、落塔答完检定后恢复。
- 门禁：tsc 0 / lint 0/0 / **1196 测试**（161 文件）/ check:docs 238 断言 0 不符 / 数字覆盖表 --check / 运行时 25 站 0 问题 / 窄屏 50/50 / 键盘 25 站全链路（含布阵期按钮）。
- 5 份现行文档 1193→1196；体积句 gzip 83.58→83.57 kB、CSS 128,980→129,407 B。存档三件套、commit、annotated tag R695、PDF/zip 交付物重出与交付清单同步。

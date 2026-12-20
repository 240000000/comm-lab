# R693 全站 bug 排查：抓出重复 section 与重复链接，把运行时巡检变成常态闸门

## 需求
用户说「再找找还有没有bug，彻底改完」。R692 的空白画布是用户上手才发现的，说明既有闸门有盲区：只验「功能对不对」，不验「页面有没有在悄悄报错」。本轮用三路排查——真页巡检、静态模式审查、交互态点击——把这类盲区bug找出来并固化成门禁。

## 过程
- **真页巡检**：写 CDP 探针走遍 25 站（18 路由 + 7 包页），抓 console.error / 未捕获异常 / Log.error / HTTP 4xx / 全透明 canvas / 空白正文。
  - 抓到 `#/limits` 两条 React 重复 key 错误：`key={section.id}` 拿到 `study` 两次。定位到 `src/labs/LimitsPage.tsx` 有整段「学习闭环」section（15 行）被一字不差复制两遍，页面上会显示两次。删掉重复段。
  - 顺带发现页脚「去学习报告」「去项目任务卡」各重复一次，删掉。
  - `#/search` 初始正文 96 字一度被判「几乎空白」，实测输入「香农」后 1 屏命中，确认是搜索页的正常初始态（只有搜索框），不是 bug；巡检里对搜索页放行。
- **静态模式审查**：全库扫静默 `catch {}`（5 处都是 localStorage 隐私模式降级，合理）、ref 取用时机（画布已修）、相邻重复代码行（rAF/循环里的相同语句属正常）、相邻同 id 数据块（无其它重复）、`!` 非空断言与除零（三处除零都有 `total > 0` 守卫）。
- **交互态巡检**：15 站各点前 3 个可见按钮，0 报错。
- **坏参数健壮性**：8 个畸形 URL（未知路由、不存在包 id、坏 kp/alt/NaN、ch=bogus、空 lesson 参数）全部正常降级，0 异常。
- **固化闸门**：临时探针整理成 `scripts/spot-runtime.mjs`（参数化 base/out、退出码、证据落盘），注册 `npm run spot:runtime`，判据覆盖重复 key、异常、404、空白画布。README 命令表登记新命令；README 插行导致数字覆盖表行号偏移，重跑 `gen-number-audit.ts` 重算。

## 结果
- 真 bug 两个，都已修：limits 重复「学习闭环」section（React 重复 key + 页面重复显示）、页脚重复链接。
- 新增 `tests/limits.test.ts` 4 条（section id 唯一、页脚链接唯一、now/next 非空、运行时闸门判据）；新增 `npm run spot:runtime` 常态门禁（25 站 0 问题，证据 `docs/criteria/R693-运行时真页.json`）。
- 门禁全绿：tsc 0 / lint 0/0 / **1191 测试**（161 文件）/ check:docs 238 断言 0 不符 / 数字覆盖表 --check 通过 / 运行时 25 站 0 问题 / 窄屏 50/50 / 键盘 25 站全链路 / smoke 三条全过。
- 5 份现行文档 1187→1191、160→161 文件；体积句 gzip 83.58→83.57 kB（CSS 128,920 B 不变）。存档三件套、commit、annotated tag R693、PDF/zip 交付物重出与交付清单同步。

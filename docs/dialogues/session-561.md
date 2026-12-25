# R716 全站跨页跳转补漏：point 参数别名、闯关带章直开、搜索页跟随地址

## 背景
用户把范围扩大到整个项目：「范围扩大到整个项目，继续改，直到完全没有错误」。这轮不再只看塔防，而是沿着「跨页跳转 + URL 参数」全站扫一遍，再把其余检查脚本补齐（`spot-mobile-points` 782 屏全屏漫游）。

## 发现与实现（均为跨页真 bug）
1. **五个页面的「去这一屏」全部落回包的第一屏**（`router.ts` `parsePackQuery`）：
   - 反例索引（`CounterexamplePage`）、学习日历（`CalendarPage`）、学习路径（`PathPage`）、项目任务卡（`ProjectPage` / `project.ts`）、学习报告（`ReportPage` / `studyReport.ts`）生成的链接都是 `#/pack?id=…&point=<屏 id>`；而 `parsePackQuery` 只读 `kp`，`point` 既不当知识点、还会被当成一个「非数字滑块参数」直接丢掉。点进去只落在课程包的第一屏，永远到不了那一屏。
   - 修：`parsePackQuery` 同时认 `kp` 与 `point`（`kp` 优先），并把 `point` 从滑块参数里剔除；课堂模式 `#/lesson` 共用同一解析，一并修好。`packHash` 仍输出 `kp`，不改历史链接。
2. **灯塔防线结算页「做本章闯关题 →」进不了那一章**（`ArcadePage.tsx`）：
   - 链接是 `#/arcade?ch=ch08`，页面 `readChapter()` 只把章号存进 `active`，`round` 仍为 `null`，于是照常渲染选关地图；`?ch=` 形同虚设。顺带 `readChapter` 的 `/^ch\d\d$/` 还会放行 `ch99`。
   - 修：章号白名单收紧为 `^ch(0[1-9]|1[0-3])$`；内容包读完且章号有效时直接 `gameRound(chapters, initialChapter)` 开这一章（选关/回选关照旧）。实测 `#/arcade?ch=ch08` 直接进「第 8 章 · 第 1/6 题」。
3. **已在搜索页时地址里的 `q` 变了，输入框与结果不跟着变**（`SearchPage.tsx`）：
   - 搜索页没有按 hash 设 key，也不听 `hashchange`；从术语浮层「搜全站屏幕 →」（`#/search?q=…`）或在同页改地址/前进后退时，输入框仍是挂载时那一版（空），页面停在「输入一个词开始」。
   - 修：加 `hashchange` 监听，把 `queryOf(window.location.hash)` 同步回输入框。实测 `#/search` 下把 hash 改成 `#/search?q=眼图` 立刻出「2 屏命中」且输入框为「眼图」。

## 附带核查
- 全站内部链接爬取（18 路 + 7 包页拿到的全部 `href="#/…"`）逐条核对参数名与路由：`#/course?no=&preset=&kp=&embed=`、`#/lesson?id=&kp=`、`#/project?id=`、`#/qam|conv|ofdm?…`、`#/limits?part=`、`#/search?q=`、`#/arcade?ch=`、`#/siege?ch=` 均对上；`#/pack` 与 `#/lesson` 由 App 用 `key={hash}` 重挂，包/课堂页自身无 hash 监听问题。
- `spot-mobile-points.mjs`：782 屏（7 包全部知识点）全屏漫游，横向溢出 0 页。

## 测试 / 验证
- 新增 4 条：`router.test.ts` 的 `point=` 别名（含与 `kp` 并存、课堂共用、不混进滑块参数）与搜索页 hash 同步源码判据；`arcade-scenes.test.ts` 的 `?ch=` 白名单与自动开局判据。
- 真页 CDP 探针（已删）：`#/pack?id=signals&point=sig-sampling` 标题为「抽样、卷积与一阶低通」；`#/arcade?ch=ch08` 出现 `.arcade-question` 且题头「第 8 章 · ch08」；`#/search` 下改 hash 出「2 屏命中」；控制台 0 异常。
- 门禁：tsc 0 / lint 0 / **1241 测试** / check:docs 240 断言 0 不符 / 运行时 25 站 / 窄屏 50/50 / 键盘 25 站 0 问题（`docs/criteria/R716-*.json`）；构建 js 224.63 kB、gzip 83.59 kB、CSS 131,311 B。
- 5 份文档 1238→1241；体积句 224.61→224.63 kB、gzip 83.58→83.59 kB。commit + tag **R716**；PDF/zip 重出、R715 zip 归档、交付清单同步。

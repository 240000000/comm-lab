# R719 包页交互路径复扫：坏地址夹取、跨包历史、全跳过恢复

## 背景
用户：「请继续完成未完成的任务」。接上一轮中断点（R719 只写了 `scripts/_probe_pack.mjs` 探针、没跑完也没提交），把 `PackPage` 的交互路径彻底扫一遍：先起 `--base=/comm-lab/` 的 preview（第一次漏了 base，资源 404 导致整页空白，探针全是 0/undefined；Git Bash 还会把 `--base=/comm-lab/` 做路径转换，需 `MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'`），再写三支 CDP 探针覆盖包页全部控件。

## 巡检覆盖（三支探针，0 控制台异常）
- `_probe_pack.mjs`：7 个教材 pill 切换、筛选框、100 个知识点逐个扫交互种类、换讲法、让它失效/回到默认、对照档、自动扫一遍、预测模式押注、复制本屏链接、课堂模式链接、导出知识点包、复习板排序。
- `_probe_pack2.mjs`：先往 `commlab.reviews.v1` 注入 5 条跨包到期记录，再走「今天先做这三屏」的换一把/换回来/回到最早那批/过一阵再说、学习报告 7 根柱条、复习板课程筛选与排序切换、导出进度、复习条目跳转、自动扫全过程、地址栏手敲与刷新复原、搜索回车、书目开合、换教材后状态残留。
- `_probe_pack3.mjs`：坏地址边界（alt 越界、参数极大/极小/0、未知 kp、未知 id）、跨包链接的历史行为、连点「换一把」直到计划为空。

## 发现并修掉的三个真缺陷
1. **坏地址参数不夹取，读数与滑块对不上**（`PackPage.tsx` / `interactions.ts`）：`seeded = { ...defaultsOf(point), ...query.params }` 把地址里的数值直接灌进读数，`fs=999999` 显示 999999 kHz、`fs=-9999` 显示负采样率，而 `<input type=range>` 自己把滑块夹在 max/min 上；未知键 `junk=-3` 也混进参数集；`alt=99` 时不显示任何讲法。修：新增纯函数 `clampQueryParams`（只认本屏参数键、逐个 `snapParam` 按 step 吸附并卡在 [min,max]、非有限值丢弃）与 `clampAlt`（越界回主视图），`seeded`/`altIndex` 改用它们；再加一个 `replaceState` 的规范化 effect，把坏地址改写成这一屏真实的短 hash。CDP 复验：`fs=999999`→`fs=40`、`fs=-9999`→`fs=4`、`alt=99`/`kp=not-exist`/`id=nope` 全部收敛成 `#/pack?id=signals&kp=sig-sampling`。
2. **跨包跳转抹掉当前这屏的历史**（`goTo`）：复习队列/学习报告里点别的包的链接时用 `window.location.replace(packHash(...))`，把当前历史项替换掉；从 signals 点去 comm 的「眼图」后按后退，会跳过 signals 直接回到更早的地址。改成 `window.location.assign(...)`（新增历史项）；为避免 oxlint 的 `react(immutability)` 规则误判组件内赋值 `window.location.hash`，用 assign 而非直接赋值。CDP 复验：后退回到 `#/pack?id=signals&kp=sig-sampling`。
3. **「换一把」全跳过后用户被卡死，空态还在冒充押过**（学习计划区）：`skipStack` 按天落盘，5 屏全换掉后 `plan.length === 0`，整个 `.study-plan` 区消失，连「换回来」「回到最早那批」也一起没了，空态却写「今天都押过一遍了——明天再来」——实际 5 屏都还欠着复习。修：新增独立恢复条（`skipStack.length > 0 && plan.length === 0`），写清「这 N 把都换完了 / 今天到点的屏是被换掉的，不是押过了」，并保留两个恢复按钮；顺带把 plan 非空时的「都换完了？从最早跳过的开始看」改准。CDP 复验：全跳过后恢复条出现、`backBtn: ["换回来","回到最早那批"]`。

## 测试 / 验证
- 新增 `tests/pack-query-clamp.test.ts` 8 条（键白名单、[min,max] 与 step 吸附、非有限值、与默认值合并、alt 越界、页面形状断言、跨包不再 replace、恢复条按钮）→ **1253 测试**（163 文件）。
- 门禁：tsc 0 / lint 0/0 / 1253 测试 / check:docs 240 断言 0 不符 / 运行时 25 站 / 窄屏 50/50 / 键盘 25 站 / 782 屏漫游 0 溢出 / smoke-pages 19 题型 / click-audit 12/12 / smoke-dock 助教链路；三支探针复跑 0 控制台异常。
- 5 份文档 1245→1253、162→163 文件；技术报告体积句 js 224.64→227.38 kB、gzip 83.59→84.49 kB；README/评语对照的断言数口径 238→240，数字覆盖表按生成脚本重出。
- 证据：`docs/criteria/R719-运行时真页.json`、`R719-手机真页.json`、`R719-键盘真页.json`。`R250-真页点击.md` 被 click-audit 改写，提交前按惯例还原。commit + tag **R719**；PDF/zip 重出、R718 zip 归档、交付清单同步。

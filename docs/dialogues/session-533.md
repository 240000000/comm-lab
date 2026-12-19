# R688 让塔防战场真的能用键盘打：从「查焦点链」升级到「实走布阵闭环」

## 需求
用户问「有需要优化改善的吗」。核查全站后确认基线全绿（1142 测试、lint 0/0、238 断言、交付包是 R687），并发现一处真死角：R687 新增的《熵潮 · 灯塔防线》是全站最大的新页面，但战场 canvas 只有 `onClick` / `onMouseMove`，键盘用户完全没法布阵；而 R685 刚把键盘 Tab 全链路做成真页闸门，闸门只量焦点链与焦点环，量不出「能 Tab 到，却根本玩不了」。按「继续优化项目、按你的做就行」的既定授权直接补掉，不停下来问。

## 过程
- 核查顺序：git 状态与最近 tag → 脚本清单与源码/测试规模 → TODO 占位与新增路由 → 三个真页闸门是否覆盖 arcade/siege → 跑 test/lint/check:docs 基线 → 查技术报告的「意图控制策略」与交付物时间戳。结论：路由、窄屏 50/50、键盘 25 站、意图控制章节（第七章）、R687 三份交付物都已到位，剩下的就是 canvas 键盘死角。
- 页面侧（`src/labs/SiegePage.tsx`）：canvas 加 `tabIndex={0}`、`onKeyDown`、`onFocus`，`aria-label` 补键位说明；新增 `cursorCell` 准星状态与 `cursorRef`（沿用 R687 的 effect 同步 ref 写法），把 `onCanvasClick` 的落子逻辑抽成 `activateCell(cell)`，鼠标点击与键盘 Enter 共用一条。方向键/WASD 在 12×8 网格里走准星，1–9 选手牌，Enter/空格落子，Escape 清选择；`.siege-key-live` 用 aria-live 播报「第几列、第几行」，`.siege-key-hint` 常驻写明键位。
- 图元侧（`src/course/siegeDraw.ts`）：`Board` 新增 `cursor` 图元，`BoardOptions` 新增 `cursorCell`；没有鼠标悬停时由准星顶上来算落点预览（`hoverCell ?? active`），鼠标仍在时优先悬停；越界格不画准星。`drawBoard` 末尾画虚线焦点框与四角实心角标，键盘用户看得见自己在哪一格。
- 样式（`src/App.css`）：`.siege-canvas:focus-visible` 三像素焦点环、`.siege-key-hint` 提示、`.siege-key-live` 视觉隐藏但保留播报。
- 闸门升级（`scripts/spot-keyboard.mjs`）：新增 `Cdp.key()` 发真实方向键/数字键（文本键用 rawKeyDown + char + keyUp，非文本键用 keyDown + keyUp）；新增「灯塔防线键盘布阵链路」——剧情阶段用点击快速推进，从 Tab 进战场起全程只用键盘：Tab 到 canvas → 验焦点环 → 数字键 1 选卡 → 两次方向键移准星并核对 aria-live → Enter → 知识检定弹窗 → Tab 到检定选项 + Enter 答题 → 断言塔数 +1、`checked` 从 26 升到 27。
- 踩过的坑：第一版判据把「Enter 后塔数立刻 +1」当成部署成功，实测 0→0。定位不是按键没送达，而是 `deployTower` 在 `quizCharges > 0` 时先挂知识检定，答完题才 `applyDeploy` 落塔；于是把判据改成完整闭环「Enter 唤起检定 → 键盘答题 → 落塔」。另外冷启动下 `.siege-page` 会先命中 loading 态，等待条件改为 `.siege-story-actions button`；两次方向键之间补 120 ms，避免 React 批处理把连续 keydown 并成一次。用 `tmp/kbd-probe.mjs` 注入 keydown 监听逐一确认 rawKeyDown / keyDown / 数字键 / Enter 都到达 canvas 后才定稿。
- 闸门判据同步：`tests/keyboard-scenes.test.ts` 加「实操链路判据不许删」，`tests/siege-scenes.test.ts` 加「canvas 可 Tab、准星与焦点环、闸门真走完一次布阵」，`tests/siege.test.ts` 加图元层「准星单独画框、没悬停时顶上来算预览、鼠标优先、越界不画」。删判据或删键盘实操都会在 `npm test` 里先红。

## 结果
- 塔防页现在能用键盘打完全场：选卡、移准星、落子、过知识检定、升级/出售、技能、Escape 取消，且画布上有可见焦点框与 aria-live 播报。
- 真页闸门 25 站 × 8 Tab + Shift+Tab + 短片弹窗链路 + 塔防键盘布阵链路全过，0 问题；窄屏 50/50 仍全过（新增提示与焦点环不改横向溢出）。证据 `docs/criteria/R688-手机真页.json`、`R688-键盘真页.json`。
- 门禁：tsc 0 / lint 0/0 / 1145 测试（155 文件）/ build / check:docs 238 断言 0 不符。5 份现行文档的测试条数 1142→1145 同步；轮次表补 R688 行（349 显示宽）；commit `feat(a11y)`、annotated tag R688；两份 PDF 与交付包按 R688 重出。

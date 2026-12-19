# R685 键盘 Tab 全链路：从人工走查变成真页闸门

## 需求

国赛清单里最后一条项目侧的低优先待办是「键盘 Tab 全链路走查」：窄屏部分 R684 已收口（`spot:mobile` 七包 + 16 路由 × 2 视口 = 46/46），键盘全链路仍写着「待人工过一遍」。人工走查不可复现、下轮加页又会漏，按 R684 同一思路把它变成一条起无头浏览器真按键的闸门，再用静态闸门钉住覆盖。

## 过程

- 先立前提：探针验证 CDP `Input.dispatchKeyEvent` 发真实 Tab 能移动 `activeElement`，且 `:focus-visible` 命中、计算样式里读得到 outline——「真页上量」可行，不用自己调 `.focus()` 假装按过键。
- 新建 `scripts/spot-keyboard.mjs`，复用 `spot-mobile.mjs` 的 Cdp 驱动形态：包清单现读 `public/content/index.json`（七包），`PAGES` 仍是除 pack 外的 16 个路由，每站按 8 次 Tab 再 1 次 Shift+Tab 回退。七类判据全在真页上量：首 Tab 落在站内交互元素且 `:focus-visible` 命中；每个焦点有看得见的提示；焦点不落在 display:none / visibility:hidden / aria-hidden / 零尺寸元素上；相邻两 Tab 不停在同一元素；每站至少 Tab 出 2 个站内焦点；回退到上一个焦点；首页链里出现主入口 `.cta-main`。
- 「焦点提示可不可见」不靠 CSS 猜：在页面里插一个同父、同 tag、同 class 但不会命中 `:focus`/`:focus-visible`/`:hover` 的克隆元素读常态样式，与焦点态比 borderColor / backgroundColor / color / boxShadow / outlineColor，有一项真变了才算有替代提示；outline 或 box-shadow 可见也算。这样 `outline: none` 又无替代的元素会被当场点名。
- 唯一标识用 DOM 结构路径（`TAG[n]/TAG[n]/...`）：QAM 页三个 `<summary>` 文案都是「这项怎么算」，最初用 tag|class|text 做 key 误报了两次「卡住」，换路径后同类同名不同元素不再误判，真卡住仍抓得到。
- 补一条完整键盘交互链：Tab 到 `.short-film-trigger` → `Enter`（CDP 要 `rawKeyDown` + `char('\r')` + `keyUp` 才触发默认 click）打开短片弹层 → 焦点进 `[role=dialog]` 的关闭叉 → `Escape` 关闭 → 焦点归还触发按钮。不量「弹窗内 Tab 循环」：原生 video 控件的焦点在 shadow DOM 里，`activeElement` 恒为 `<video>`，headless CDP 也不会把焦点在原生控件时按的 Escape 的 keydown 派发到 document，会误报成卡住/关不掉；这是探针实测过的 headless 特性，不是产品缺陷，故不改组件。
- 闸门当场量到 `.short-film-trigger` 与 `.short-film-close:focus-visible` 都把 `outline` 抹成 `none`，只靠边框/文字/5% 灰底变色，键盘用户很难看出停在哪。`src/App.css` 给二者补 `box-shadow: 0 0 0 2px var(--accent)`（hover 态不受影响），并在闸门里对这两类关键出入口收紧为「必须 outline 或 box-shadow 可见」。弹窗链路里关闭叉的焦点环因此真绿。
- 新增 `tests/keyboard-scenes.test.ts` 6 条静态闸门：包清单现读且七包齐、Route 除 pack 外全覆盖、hash 用 `parseHash` 解析得回预期路由且 ready 选择器在 JSX 里真出现过、七类判据与弹窗链路的源码标记没被删、全局 `:focus-visible` 焦点环在且无正值 tabIndex 且短片两处有 box-shadow 焦点环、`spot:keyboard` 注册进 package.json。
- `README.md` 命令表补 `spot:keyboard` 一行（`readme-commands.test.ts` 第 896 条当场拦下「脚本存在但 README 没提」），顺手把 `spot:mobile` 那条还停在 R684 之前的旧描述更新为七包 + 16 路由 × 2 视口 = 46 次。按闸门点名的 13 处行号同步 5 份现行文档 1101→1107、150→151，体积句随 build 改为 gzip 82.84 kB / CSS 102,910 B；README 加行导致行号漂移，重跑 `gen-number-audit.ts` 重生成数字覆盖表。

## 结果

- 证据 `docs/criteria/R685-键盘真页.json`：24 个检查点（23 站 × 8 Tab + Shift+Tab，加 1 条弹窗链路），0 问题；`spot:mobile` 复跑 46/46 确认 CSS 改动无窄屏回归。
- 五条门禁全过：`tsc -b` 0 错、`oxlint` 0/0、`npm test` 1107 全过（151 文件）、`npm run build` 成功、`check:docs` 238 断言 0 不符；`smoke:pages` 19/19、覆盖总账、反例体检、数字覆盖表均过。
- `rounds.md` 追加 R685 行（349 列宽）、`INDEX.md` 加 R685 节、新建本存档；随后 commit、打 R685 annotated tag、推送 main 与 tag，并按新 tag 重出交付物。

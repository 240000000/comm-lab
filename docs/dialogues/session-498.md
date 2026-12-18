# R653 修复换课不生效与知识点列表被折叠（课包页）

## 需求

用户反馈：换课滑块能看见，但点其他课程仍停在刚才的课程和知识点；进入其他课程只显示一个知识点，其余找不到。

## 过程

- 根因一：`#/pack?id=signals` 换到 `#/pack?id=image` 时，路由名仍然是 `pack`，`App` 的 `route` 没变，`PackPage` 不会重新渲染；地址栏变了，页面还停在旧包。
  - 修复：`App` 增加 `hash` 状态，hashchange 时同时更新；`PackPage` 以 `hash` 为 `key`，换包时整页重挂载，按新包的 `query` 初始化。
- 根因二：R649 把课包页书目默认折起，桌面用户只看到当前一屏，以为 100 个知识点都没了。
  - 修复：桌面默认展开书目（`window.innerWidth > 900`），窄屏仍默认折叠；点知识点后自动收起并滚回实验台。
- 真页复验（CDP）：
  - 课程页底部点「电路分析」→ `#/pack?id=circuit`，h1「电路分析 · 一阶与谐振」，列表 100 项，tree `flex`。
  - 课包页顶部点「数字图像处理」→ `#/pack?id=image`，h1「数字图像处理 · 灰度、伽马与模糊」，列表 100 项，tree `flex`。

## 结果

- `npm test`：1044 条全过。
- `npm run check:docs`：238 条断言全过。
- `npm run smoke:pages` 19/19、`smoke:clicks` 12/12、`smoke:dock` 通过。

## 改动

- `src/App.tsx`（hash key）
- `src/labs/PackPage.tsx`（桌面默认展开书目）
- `docs/tech-report.md`（产物字节）
- `docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-498.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。
- 换课/换包 CDP 实测见上。

## 遗留

- 主视频仍是 R149 时期内容。
- 国赛报名、网盘与 B 站外部材料仍需更新。

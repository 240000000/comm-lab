# R677 课包加载容错：单包失败不再拖垮整页（排课/路径/反例/搜屏）

## 需求

用户打开 `#/calendar` 时看到「排课表暂时没读出来」，过一会儿刷新又好了；要求找出所有类似的一次失败就整页判死的页面并改正。

## 过程

- 根因：排课页、学习路径、反例索引、全站搜屏都用 `Promise.all(全部课包)`；网络抖一下或某个包暂时 404，整页就进入 failed，没有重试。
- `packs.ts`：
  - `fetchJson` 增加一次自动重试（300 ms 后重试，仍保留 10 秒单次超时）。
  - 新增 `loadAllPacks()`：`Promise.allSettled` 逐包读，返回已读到的包与失败的包，不让单个包拖垮整页。
- 四个页面改用 `loadAllPacks()`：
  - 排课页：有包就先出表，缺包显示「有 N 个课包没读出来」+ 重试；全缺才显示失败。
  - 学习路径：同上，路径按已读包算，缺包提示 + 重试。
  - 反例索引：同上，索引按已读包算，缺包提示 + 重试。
  - 搜屏：索引按已读包建，缺包提示 + 重试。
- 统一 `.load-warning` 提示条样式。

## 结果

- `npm test`：1075 条全过。
- `npm run check:docs`：238 条断言 0 不符。
- `tsc/lint/build` 全过。
- 本地 `#/calendar` 正常显示 16 周排课表；单包失败时会显示部分结果和重试，不再整页卡死。

## 改动

- `src/content/packs.ts`
- `src/labs/CalendarPage.tsx`、`PathPage.tsx`、`CounterexamplePage.tsx`、`SearchPage.tsx`
- `src/App.css`
- `docs/tech-report.md`（产物字节）
- `docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-522.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。
- 本地 `/calendar`、`/path`、`/counterexamples`、`/search` 真页打开。

## 遗留

- 主视频仍是 R149 时期内容。
- 国赛报名、网盘与 B 站外部材料仍需更新。

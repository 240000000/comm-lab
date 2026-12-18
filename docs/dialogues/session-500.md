# R655 课包加载缓存与 IndexedDB 单例（课包页）

## 需求

用户反馈：切换课程时经常卡死，重试很多次才恢复。R654 只是加了超时，加载链路本身仍然每次换课都重跑。

## 过程

- 根因：每次换包都重新 `indexedDB.open`、重新 fetch 清单与课包；浏览器卡一下或 IndexedDB 被占用时，整个页面就停在「正在读内容包…」。
- 修复：
  - IndexedDB 改成单例连接，只打开一次；打开/事务 1.5 秒超时；超时或 `blocked` 后本会话直接跳过本机包，不再反复卡。
  - 本机包清单加内存缓存，导入/删除时失效。
  - 清单与课程包加 Promise 缓存；同一包第二次切换不再走网络。
  - `fetch` 加 10 秒 AbortSignal 超时。
- 真页复验：`#/course?no=12` 底部点「电路分析」→ 100 项；`#/pack?id=signals` 顶部点「数字图像处理」→ 100 项；标题、hash、书目同步。

## 结果

- `npm test`：1044 条全过。
- `npm run check:docs`：238 条断言全过。
- `tsc/lint/build` 全过。

## 改动

- `src/content/localPacks.ts`（单例 + 缓存 + 超时）
- `src/content/packs.ts`（清单/包 Promise 缓存 + fetch 超时）
- `docs/tech-report.md`（产物字节）
- `docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-500.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。
- 换课 CDP 实测；第二次切换复用缓存。

## 遗留

- 主视频仍是 R149 时期内容。
- 国赛报名、网盘与 B 站外部材料仍需更新。

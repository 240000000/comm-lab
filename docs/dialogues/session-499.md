# R654 内容包加载超时与 IndexedDB 降级（课包页）

## 需求

用户切换到 `#/pack?id=dsp` 后页面一直停在「正在读内容包…」，疑似卡死。

## 过程

- 课包加载链先读 IndexedDB 里的本机包，再读清单和仓库包；`indexedDB.open` 在部分浏览器/隐私模式/被占用时会一直不回调，导致 `status` 永远停在 loading。
- `localPacks` 的 `openDb()` 加 1.5 秒超时、`onblocked` 处理；`withStore()` 也加 1.5 秒超时和 `tx.onerror/onabort`，读不到本机包就直接跳过，不影响仓库包。
- `PackPage` 的加载改成 `Promise.race`：12 秒还没完成就显示「读内容包超时…」并给「重试」按钮，不再无限停在加载态。
- 真页复验：`#/course?no=12` 底部点「电路分析」→ `#/pack?id=circuit`；`#/pack?id=signals` 顶部点「数字图像处理」→ `#/pack?id=image`；两个包都显示 100 个知识点、书目展开。

## 结果

- `npm test`：1044 条全过。
- `npm run check:docs`：238 条断言全过。
- `tsc/lint/build` 全过。

## 改动

- `src/content/localPacks.ts`（IndexedDB 超时/降级）
- `src/labs/PackPage.tsx`（12 秒超时 + 重试）
- `docs/tech-report.md`（产物字节）
- `docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-499.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。
- 换课 CDP 实测：电路/图像各 100 项，标题与 hash 一致。

## 遗留

- 主视频仍是 R149 时期内容。
- 国赛报名、网盘与 B 站外部材料仍需更新。

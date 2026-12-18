# R652 课程下方换课滑块与内容包横条滚动条（课程视图/课包页）

## 需求

用户反馈：在课程界面下方看不到后续增加的课程，也无法切换课程；顶部内容包横条把后面的教材截掉，点击没有反应。

## 过程

- 新增 `PackSwitcher`：挂在 `#/course` 页面底部，读取 7 本教材清单，横向卡片 + 左右箭头 + 可见滚动条；点卡片切换：
  - 通信原理 → `#/course`
  - 其他教材 → `#/pack?id=<包>`
- 内容包页顶部 `.pack-strip` 不再隐藏滚动条，改成可见的 8px 主题色横条；后面的教材可以直接拖/滚到。
- 卡片用 `<button>` + `enterCourse()` 显式改 hash，避免“点了没反应”的点击落空。
- 底部换课区显示「7 本教材 · 主课程之外还有 6 门课」，数量读清单现算。

## 结果

- `npm test`：1044 条全过。
- `npm run check:docs`：238 条断言全过。
- `tsc/lint/build` 全过。
- 真页：`#/course?no=12` 滚动到底能看到 7 本教材，左右箭头可滚动，点「电路分析」切到 `#/pack?id=circuit`。

## 改动

- `src/labs/PackSwitcher.tsx`（新增）
- `src/labs/CoursePage.tsx`
- `src/App.css`
- `docs/tech-report.md`（产物字节）
- `docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-497.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。
- 真页走查：底部滑块、两条滚动条、卡片切换。

## 遗留

- 主视频仍是 R149 时期内容。
- 国赛报名、网盘与 B 站外部材料仍需更新。

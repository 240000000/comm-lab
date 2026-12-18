# R650 主课程 13 章接入交互规格（13 章 + 136 点）

## 需求

用户指出 `#/course` 主课程 13 章还是没有自己的交互，看起来和以前一样；要求主课程也按章/知识点做差异化，而不是只有 `#/pack` 课包页有。

## 过程

- 新增 `courseInteractionOf(chapter, point, view)`：13 章按章分配主交互，知识点按所在章 + 自己的控件分配。
  - 第 11、12 章：图上拖标记线（参数分别是 `errors`、`tau`）。
  - 第 1、2、3、10 章：自动扫参。
  - 第 4–9、13 章：并排对照。
- `ChapterScreen` 接入：
  - 顶部显示本屏交互标签与提示。
  - 对照档在桌面并排两张图，窄屏上下排。
  - 自动扫参按钮把第一个参数从 min 扫到 max。
  - 拖标记线时把该参数滑块换成「在图上左右拖竖线」的控制框，画布支持 `onPickX`。
  - 知识点按钮后面显示各自的交互标签。
- 生成 `docs/criteria/R650-课程交互规格.json`：149 行，149 条提示互不相同。

## 结果

- `npm test`：1044 条，1044 通过，0 失败。
- `npm run check:docs`：238 条断言，0 处不符。
- 真页：题型 19/19、点击 12/12、助教链路通过；主课程交互见 `docs/criteria/R650-主课程交互.md`。

## 改动

- `src/course/courseInteractions.ts`（新增）
- `src/labs/CoursePage.tsx`
- `tests/course-interaction.test.ts`（新增）
- `docs/criteria/R650-课程交互规格.json`、`docs/criteria/R650-主课程交互.md`
- `README.md`、`docs/tech-report.md`、`docs/works-intro.md`、`docs/preview.md`、`docs/评语对照.md`、`docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-495.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。
- `npm run smoke:pages`、`npm run smoke:clicks`、`npm run smoke:dock`。
- `docs/criteria/R650-课程交互规格.json` 现算 149 份规格。

## 遗留

- 主视频仍是 R149 时期内容。
- 国赛报名、网盘与 B 站外部材料仍需更新。

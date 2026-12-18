# R651 标注「并排对照」的点默认打开对照（全站）

## 需求

用户反馈：有的知识点标着「并排对照」，点开后却没有对照图。需要让标注与默认状态一致。

## 过程

- 根因：`interactionOf` / `courseInteractionOf` 的 `compareDefault` 按章号奇偶分配，奇数章的对照点默认关闭；标签写「并排对照」，用户点开只看到「对照档：关」，误以为没有实现。
- 修复：所有 `compare` 规格默认 `compareDefault: true`；知识点与章节的对照图点开即并排显示，仍可用按钮关掉。
- 两张规格表重新生成：R649 767 行、R650 149 行。
- 回归断言：新增「compare 规格必须默认打开」到两份交互测试。

## 结果

- `npm test`：1044 条，1044 通过。
- `npm run check:docs`：238 条断言，0 处不符。
- `#/course?no=7&kp=7-band` 实测：点开即显示「对照档：开」和双图。

## 改动

- `src/content/interactions.ts`、`src/course/courseInteractions.ts`
- `tests/interaction-spec.test.ts`、`tests/course-interaction.test.ts`
- `docs/criteria/R649-交互规格.json`、`docs/criteria/R650-课程交互规格.json`
- `docs/tech-report.md`（产物 gzip 字节）
- `docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-496.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。
- 真页 `#/course?no=7&kp=7-band` 与 `#/pack?id=signals&kp=sig-conv` 对照默认打开。

## 遗留

- 主视频仍是 R149 时期内容。
- 国赛报名、网盘与 B 站外部材料仍需更新。

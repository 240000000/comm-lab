# R678 课堂模式：一屏一讲 + 同学一问

## 需求

用户分享清华 OpenMAIC 开源项目（多智能体互动课堂）视频，问对 comm-lab 是否有用；对照后确认借鉴其「课堂节拍 + 同学提问」的形态，但保持 comm-lab 纯静态、确定性、零后端的路线，不接模型。用户：「行，那你赶快吧」。

> 编号说明：并行提交占用了 R676（CardArt aria-hidden 修复）与 R677（课包加载容错），本轮顺延为 R678。

## 过程

- `src/course/lesson.ts`（纯函数）：`lessonSteps(point)` 从这一屏已有字段派生 4–6 步课堂脚本——`question`（读题）→ `hint`（动手，取 handsOn[0] 或通用提示）→ `counterexample`（切到 `failPresetOf`，读数报红，`changes` 列出改动参数，旁白引用 `fail.note` 与当时 warn 读数）→ `conclusion`（回默认档，取 filled conclusion）→ `theory`（定义/公式/量级 + `hardware.constraint`，去句尾重复标点）→ `ask`（同学一问）。`lessonScript(point)` 输出编号讲稿。
- `src/course/peerAsk.ts`：`peerAskOf(point)` 确定性三选一——题干「同学问：如果把『参数』从 X 调到 Y，这一屏会怎么样？」，正确项「读数报红：<fail.note 截 42 字>」，两个常见错觉项；正确项位置按 id 字符和 %3 旋转；答后解释取 `fail.note`；无 fail 返回 null。
- `src/labs/LessonPage.tsx`：新页面 `#/lesson?id=<pack>&kp=<point>`——步骤条、讲稿卡（第 N/M 步、反例标签、变更参数 chips、盯住的读数、选择判分）、侧栏当前 `viewOfPoint` 读数（warn 标红、当前 readout 高亮）+ `CourseChart` 实时图（反例步虚线框）+ 参数 chips + 「下一屏课堂」；本地 `speechSynthesis` 朗读（手动/自动，无声时如实说明）；讲稿 `<details>` 可复制。
- 路由/入口：`router.ts` Route 加 `lesson`、`parseHash('/lesson')`；`App.tsx` 懒加载 LessonPage（`key={hash}`）；`PackPage` 操作区加「课堂模式」链接；`App.css` 加 `.lesson-*` 样式（900px 单栏断点）；`LimitsPage` 助教 now/next 补课堂模式说明与「多智能体课堂需端点、离线版不做」的边界。
- 测试：`tests/lesson.test.ts`（新文件，4 条）——六步顺序与字段来源、peerAsk 三选项与位置分布、7 包 767 屏全部可讲且无 NaN/undefined/空旁白、`#/lesson` 路由解析。

## 结果

- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1079 条全过（测试文件 144→145）；`npm run build` 通过；`npm run check:docs` 238 条断言 0 不符。
- 文档：5 份现行文档测试数 → 1079；tech-report 体积句 → JS 221.84 kB / gzip 82.64 kB / CSS 96,200 B。

## 验证

- `tests/lesson.test.ts` 4 条；全站 767 屏派生讲稿约 0.27 s。

## 遗留

- 多智能体自由讨论、语音预生成等依赖模型/服务端的能力不做。
- 交付物 PDF/zip 仍为 R667；重出前注意技术报告 31 页超 30 页红线。

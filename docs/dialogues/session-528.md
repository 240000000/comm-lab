# R683 学习报告导出图卡（SVG / PNG）

## 需求

承接 R680 的学习报告与 R681 的随堂挑战成绩：报告已经能导出 Markdown / CSV，但学生要贴进笔记、交给老师或分享时，缺一张能一眼看完的图卡。上一轮（R682）补完了技术报告的借鉴线并重出交付物，这一轮把「报告 →可分享图卡」补上。

## 过程

- 新增 `src/course/reportPoster.ts`：纯字符串拼一张 900 宽的 SVG，不碰 DOM，测试能直接断言文字与尺寸。内容全部来自 `StudyReport`——抬头与生成时间、四张总览卡（全站进度 / 掌握度 / 近 7 天押题 / 随堂挑战）、近 7 天柱（7 个底槽 + 有数据的柱）、下一步最多 4 条（复习 / 接着看 / 错题三种标签配色）、页脚错题本条数。`escapeXml` 挡住标题与错题原文里的尖括号引号，`clip` 按码点裁剪长文案，`reportPosterHeight` 随下一步条数变（380 + 46n + 40，封顶 4 条）。
- `src/labs/ReportPage.tsx`：加「下载 PNG 图卡」「下载 SVG 图卡」两个按钮。SVG 直接下载；PNG 走 Blob → Image → canvas（2 倍分辨率）→ `toBlob`，渲染失败、画布取不到、浏览器不给 Blob 与对象 URL 回收都写了降级提示，主路失败时提示改用 SVG。
- 新增 `tests/report-poster.test.ts` 3 条：尺寸/四张总览卡/7 天柱与报告对得上；XML 转义与 `<script>` 注入；高度封顶、空队列兜底、长文案裁剪与同输入逐字一致。
- 首跑 2 条红：测试把「due 已到、streak 1」的复习记录误当成「在学 1」，又假设空学习痕迹没有下一步。核对 `buildStudyReport` 的真实口径后改断言（实际是 `mastery {due:1, learning:0, mastered:0}`、`nextSteps` 仍推荐「接着看第一屏」），并另造 `nextSteps: []` 的报告专门覆盖兜底分支；没有为了迁就断言改实现。
- 按 `check:docs` 点名的 14 处行号同步 5 份现行文档的用例数（1094→1097）与测试文件数（148→149）；build 后 gzip 体积由 82.85 变 82.84 kB，体积句同步。

## 结果

- 五条门禁全过：`tsc -b` 0 错、`oxlint` 0/0、`npm test` 1097 全过、`npm run build` 成功、`check:docs` 238 断言 0 不符（轮次表行数与 tag 数一致）。
- `rounds.md` 追加 R683 行（349 列宽）、`INDEX.md` 加 R683 节、新建本存档；随后 commit、打 R683 annotated tag、推送 main 与 tag。

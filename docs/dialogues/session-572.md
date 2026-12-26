# R727 导入即生成 · 课本按章长出可拖草稿

## 背景
用户说「我想要做到上面的那些功能」，选了 A→C→B 全做。R726 把侯建军《数字电子技术基础》做成了第八个真内容包（九章 13 屏），C 把交付物按 R726 重出；本轮落 B——原来导入一本 PDF 只做「目录 → 章节 → 匹配内置《通信原理》13 章实验」，认不出的章写「未覆盖」，用户拿到一本新教材时除了那三个字什么也拖不了。

目标不是造假仿真，而是让「目录」再往前推一步：每一章生成一屏**合法、能拖、明确标着草稿**的知识点，公式与反例留给作者填。

## 做法
- 复用既有链路，不新造存储：`src/content/localPacks.ts` 的 IndexedDB 库、`listLocalPacks/getLocalPack` 已经被 PackShelf、PackSwitcher、PackPage、LessonPage、ProjectPage、PackEntryCard 读。草稿包写进去，换课页立刻能打开，`#/pack?id=draft-…` 能拖，本地包链路零改动。
- 新模块 `src/content/draftFromBook.ts` 只做纯函数：`draftPackId` 规整书架 id；`chapterTitleOf` 用目录原字标题、读不出退回章号；`draftPointOf` 按 `PackPoint` schema 出一屏；`draftPackFromBook` 把书折成 `CoursePack`，没有章就返回 `null`（宁可没有，也不给空壳）。
- `App.tsx` 的 `importFile` 在 `importBook` 成功后调 `saveLocalPack(draft)`，把草稿提示与原有的「只存目录 / 保存原文件」提示合并成一条 `noteStorage`，隐私模式存不下也如实说明，书照常进书架。
- 字段全部合法但内容全是占位：占位参数 `k`、曲线 `y=kx` 与 `y=x`、两条读数、结论/theory/fail.note 都带 `TODO`，`origin` 写回书名与章名，包 subtitle 写「N 章 → N 屏，可拖；公式与反例待填」。

## 改动
- 新增 `src/content/draftFromBook.ts`、`tests/draft-from-book.test.ts`（8 条）。
- `src/App.tsx` 接入草稿写入与提示；`src/content/import-kind.ts` 教材 hint 补「认出章后还会按章生成一份能拖的交互草稿（公式与反例待填）」；`src/labs/LimitsPage.tsx` 边界说明补草稿这句。
- README「一本书」条目、works-intro 第 7 节边界段同步；测试数口径 1258→1266、文件数 164→165 波及 README、preview、tech-report、works-intro、评语对照；技术报告体积句 227.77→229.89 kB、gzip 84.64→85.66 kB；轮次表、INDEX 与本存档补齐。
- 视频脚本是 v15 成片快照（旁白念 1,258 条测试），按快照声明保留，未动。

## 验证
- 8 条新测试全过：id 规整化、空章不生成、`validatePack` 零问题、一章一屏（no 递增 / id 唯一）、origin 与长标题截断、TODO 标记、`checkPoint` 同款五项体检（默认不红、反例红且有读数报警、滑块牵动画布）、App 与 hint 接线文案。
- `npm test` 1266 条全过（165 文件）；`npm run check:docs` 240 断言 0 不符；`npm run lint` 0 警告 0 错误；`npx tsc -b` 0；`npm run build` 通过（js 229.89 kB / gzip 85.66 kB / CSS 131,311 B）。构建清空 `dist/assets` 仍触发环境批量删除护栏，免沙箱重跑即过，非代码问题。
- 交付物按 R727 重出（两份 PDF + 作品包 zip），版本锚点一致，打包自检通过。

## 边界与未完成
- 草稿是**能拖的骨架**，不是教材内容：公式、曲线、结论、理论要点、反例都要作者或 `content:book` → `content:batch --write` 流水线补；扫描件没有章级目录时仍按 R725 文案如实失败并给出 OCR 出路。
- `git push`（SSH/HTTPS 到 GitHub 连接重置、镜像无匿名写权限）仍未成功，线上站与 CI 部署需要网络恢复后手动推一次 `git push origin main R726 R727`，或由用户在可用代理/连接器下完成。

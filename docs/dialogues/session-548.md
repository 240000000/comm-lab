# R703 技术报告突出意图控制策略（30 页封顶）

## 需求
用户：「1和3都做吧」——1 = 推送 main 与 R691–R702 tag；3 = 项目侧可做项（技术报告再突出一次「意图控制策略」、两处内容 TODO 复核、清理 6 个临时目录）。

## 设计
- 第七章章首新增粗体策略段（7.1 五法 / 7.2 四窄通道的提纲），让评委在章标题处就看见「意图控制策略」。
- 为守住 30 页上限：压缩第七章若干冗句；「作者取舍」段里 34 屏 id 全清单改为 4 个示例 + 指向内容包 `tradeoffs` 字段。
- 两处 TODO 复核：`ingest.ts` 占位问句、`CoursePage.tsx` TodoScreen 均为有意设计（导入只给骨架 / 无 compute 章兜底），保留不动。
- 删除 6 个被 .gitignore 忽略的 `.tmp-runtime-edge-*` 临时目录。

## 测试
- 门禁：tsc 0 / lint 0 警告 / **1217 测试**（162 文件）/ check:docs 238 断言 / build ✓（gzip 83.57 kB，CSS 131,311 B）。
- 试建 PDF 31 页→压字后 30 页（末页 1226 字，总字数 38959，原 39189）。
- `node scripts/gen-number-audit.ts` 重生成 `docs/criteria/R244-数字覆盖.md`（行号随文档漂移）。
- commit + tag R703，PDF/zip 重出、R702 归档、交付清单同步。

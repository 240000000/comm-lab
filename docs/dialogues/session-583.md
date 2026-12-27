# 对话 583：章节正文错配——章号漏传、正文切页按错键（R738）

## 起因

R737 让无书签但有文字层的 PDF 也能整本认章标题。外部测试书《高等数学（第七版）上册》在 UI 一键生成后产出 47 屏、全部过五项体检；但核对出处时发现 47 个点的 `origin.chapter` 全是「第七章 微分方程」——而 `bookSectionsForModel` 这次只送了前 60,000 字（2/7 章，第一、二章）。一开始怀疑模型凭预训练知识幻觉，进一步抓章节正文才确认不是。

## 根因

`bookSectionsForModel` 只取排在前面的两章；打印 `b.chapters` 与 `attachTextLayer` 后的正文，发现 7 章的 `body.text` 完全一样，开头都是「第七章微分方程」。原因有两处：

1. `src/course/pdfOutline.ts` 的 `chaptersFromTextPages` 在构造 `OutlineEntry` 时只放了 `rawTitle` 和 `page`，没带 `chapterNo`（`chapterFromBodyLine` 已解析出章号），也没带 `depth`；下游 `ShelfChapter.no` 因此是 `null`。
2. `src/course/chapterBody.ts` 的 `pageRanges` 用 `chapter.no ?? -1` 当 `Map` 键；7 章全部撞到 `-1`，后写的区间覆盖先写的，最后所有章都拿到第七章（p310–442）的页段。

所以不是模型幻觉：模型拿到的就是重复七次的第七章正文。另外 R737 已修的 `return await chaptersFromTextPages(doc)` 仍在，浏览器「Transport destroyed」未再出现。

## 复现

- 浏览器探针 `probe-body-heads.mjs`（Edge + Vite）：高数上 7 章、页码 [14,86,138,197,237,287,310]，每章 `bodyChars=30000`，`bodyHead` 全都是「第七章微分方程……」，`bookSectionsForModel` 的前两节也都以第七章开头。
- 单独看 `book.chapters`：`no: null`，`title` 缺失（标题字段下游不用于本问题，先未改）。

## 修复

- `src/course/pdfOutline.ts`：`chaptersFromTextPages` 产出 `{ rawTitle, page, depth: 0, chapterNo: no }`。
- `src/course/chapterBody.ts`：`pageRanges` 改为按 `book.chapters` 的下标返回 `Array<{from,to}|undefined>`（仍按起始页排序计算每章范围）；`attachTextLayer` 用同一下标取范围，不再用章号做键。
- 回归：`tests/pdfOutline.test.ts` 新增测试断言无书签章条目的 `chapterNo` 为 1/2/3、`depth` 为 0，且三章正文各含自己的页文本、不重复；`tests/coverage-body.test.ts` 新增「每章 `no` 都是 null 时，各章仍按页顺序拿到自己的正文，不互串」。

## 验证

- 浏览器导入高数上：7 章、`no` 1..7、标题「第一章函数与极限」…「第七章微分方程」，`bodyHead` 各不相同；前两章合计 60,000 字（30,000 + 29,978）。
- `npx tsc -b` 0；`node --test tests/pdfOutline.test.ts tests/coverage-body.test.ts` 21/21；全量 `npm test` 1318/1318；`npm run lint` 0；build `index-CtIuQ3Rg.js` 234.63 kB / gzip 87.49 kB、css 131,464 B。
- 高数上 UI E2E（`probe-r739-ui.mjs`，独立 profile，约 6 分钟）：18 批 + 补修，48 屏过体检、12 点未过、3 批没答成；书架「7 章 · 可玩 48（模型 48 屏待复核） · 未覆盖 7」；48 个点 `origin.chapter` 分布为第一章 20、第二章 28，`bad=0`（没有第七章）。
- 新书高数下册 UI 首测（`probe-r740-ui.mjs`）：导入 5 章、18 批；39 屏过体检、29 点没过、1 批没答成；书架「5 章 · 可玩 39（模型 39 屏待复核） · 未覆盖 5」；生成内容围绕向量代数与空间解析几何、多元函数微分，只送前 60,000 字（2/5 章）。

## 未完成

- 书长超过 60,000 字时只生成前 2 章（高数上 2/7，高数下 2/5）；其余章不进入模型。
- 高数上 12 点 / 高数下 29 点最终没过体检；高数上 3 批、高数下 1 批没答成。模型仍需每批补修。
- `origin` 的节/页由模型推断，部分点没有页码；是否要求 `origin.chapter` 必须属于本批送出的章待定。
- 高数下册的章节出处尚未单独核对；本轮继续换书测试到 13:30。

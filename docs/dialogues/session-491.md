# R646 数字图像处理 90→100（767）

## 需求

把数字图像处理从 90 点扩到 100 点，全站到 767，并同步判据、文档与总站点数。

## 过程

- 盘点 image 已有 90 点主题，避开重复，选定小波软阈值去噪、Huffman、算术编码、PSF/MTF、Hessian 斑点尺度、Hadamard、Radon、全变分去噪、KLT、JPEG 去块十点。
- gen-image-r646.mjs 首轮 9/10：img-huffman 的 p 滑块只进读数没进图；补当前 p 码长/压缩比水平线，并把 ln 参数加 max 防 NaN 后 10/10。
- content-batch --write：image 100、全站 767、R298 0 不合格。
- 同步 README、works-intro、App、LimitsPage、home-copy、R267 行与附录、rounds、INDEX、本会话。

## 结果

- image/course.json 100 点，全站 767；red 760 / curveOnly 7 / noReadout 0。
- R298 0 不合格。

## 改动

- public/content/image/course.json、public/content/index.json、docs/criteria/R298-反例体检.md
- README.md、docs/works-intro.md、src/App.tsx、src/labs/LimitsPage.tsx、tests/home-copy.test.ts
- docs/criteria/R267-内容包规范.md、docs/rounds.md、docs/dialogues/INDEX.md、docs/dialogues/session-491.md

## 验证

- tsc、lint、test、build、check:docs 全部通过（详见本轮门禁结果）。

## 遗留

- 无；各包均达到 100 点目标后核对总表。

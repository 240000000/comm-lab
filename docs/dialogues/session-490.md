# R645 MIT 6.003 90→100（757）

## 需求

grow MIT 6.003 pack from 90 to 100 points while keeping total counts, criteria and docs consistent.

## 过程

- 读取 MIT 6.003 90 个现有 id，避开已覆盖主题，选定傅里叶级数奇对称、圆周卷积、矩形窗主瓣、升余弦滚降、Bode 斜率、互相关、状态矩阵特征值、二阶系统谐振、白噪声输出功率、拉普拉斯与傅里叶关系 10 点。
- 写 gen-mit-r645.mjs，首轮 7/10：w0、alpha 只进读数没进图，state-eigen 的 a 默认值不在档位；修复后 10/10。
- content-batch --write：MIT 6.003 100、全站 757、R298 0 不合格。
- 同步 README、works-intro、App、LimitsPage、home-copy、R267 行与附录、rounds、INDEX、本会话。

## 结果

- mit6003/course.json 100 点，总 757，red 750 / curveOnly 7 / noReadout 0。
- R298 0 不合格。

## 改动

- public/content/mit6003/course.json、public/content/index.json、docs/criteria/R298-反例体检.md
- README.md、docs/works-intro.md、src/App.tsx、src/labs/LimitsPage.tsx、tests/home-copy.test.ts
- docs/criteria/R267-内容包规范.md、docs/rounds.md、docs/dialogues/INDEX.md、docs/dialogues/session-490.md

## 验证

- tsc、lint、test、build、check:docs 全部通过（详见本轮门禁结果）。

## 遗留

- 无；后续继续推进数字图像处理 90→100。

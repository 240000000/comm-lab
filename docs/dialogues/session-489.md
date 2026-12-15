# R644 电路分析 90→100（747）

## 需求

grow circuit pack from 90 to 100 points while keeping total counts, criteria and docs consistent.

## 过程

- 读取 circuit 90 个现有 id，避开已覆盖主题，选定 Colpitts/Hartley/π 衰减/BJT Early/RC 相移/整流纹波/四分之一波长/RLC 阻尼/二极管温漂/运放偏置补偿 10 点。
- 写 gen-circuit-r644.mjs，10 份草稿首轮五检全过（10/10 可写）；content-batch --write 后 circuit 100、全站 747、R298 不合格 0。
- 同步 README、works-intro、App、LimitsPage、home-copy、R267 行与附录、rounds、INDEX、本会话。

## 结果

- circuit/course.json 100 点，总 747，red 740 / curveOnly 7 / noReadout 0。
- R298 0 不合格。

## 改动

- public/content/circuit/course.json、public/content/index.json、docs/criteria/R298-反例体检.md
- README.md、docs/works-intro.md、src/App.tsx、src/labs/LimitsPage.tsx、tests/home-copy.test.ts
- docs/criteria/R267-内容包规范.md、docs/rounds.md、docs/dialogues/INDEX.md、docs/dialogues/session-489.md

## 验证

- tsc、lint、test、build、check:docs 全部通过（详见本轮门禁结果）。

## 遗留

- 无；后续继续推进 MIT 6.003 与数字图像处理到 100。

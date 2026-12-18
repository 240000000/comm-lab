# session-513：R668 第 12 章 m 序列扩到七档级数

用户：继续项目（提交放到最后一天，先改项目）。

## 本轮做了什么

- 背景：LimitsPage 的 chapters next 写着「第 12 章 m 序列的抽头表只给了四档短周期，长周期抽头正在补」；`course.ts` 的 `MSEO_LEVELS = [4,5,6,7]`（周期 15/31/63/127）。
- `src/core/course.ts`：
  - `MSEO_LEVELS` → `[4,5,6,7,8,9,10]`（周期 15 到 1023）。
  - `MSEO_TAPS` 加：n=8 `[8,4,3,2]`（x^8+x^4+x^3+x^2+1）、n=9 `[9,4]`（x^9+x^4+1）、n=10 `[10,3]`（x^10+x^3+1）——三档都实测周期 = 2^n−1。
  - `MSEO_BAD_TAPS` 加：n=8 `[4,8]`（周期 12）、n=9 `[3,9]`（周期 21）、n=10 `[5,10]`（周期 15），自相关取值多于两个。
  - `MSEO_INITS` 每行补到 10 位；`mseqLevelParam.max` 与 `computeMseq` 里写死的 `Math.min(3, …)` 改为 `MSEO_LEVELS.length - 1`。
- `tests/course.test.ts`：周期测试改七档；新增 1 条（高阶非本原周期 12/21/15 且 distinct>2）；τ 上限表补 `'4-0':508 '4-1':22 '5-0':1020 '5-1':40 '6-0':2044 '6-1':28`；τ 取上限遍历扩到 level 0–6。
- `src/labs/LimitsPage.tsx`：chapters now 加七档说明；next 改写为「到 n=10 为止，n≥11 的抽头与绘制开销还在评估」。

## 验证

- 实测 14 种组合：本原周期 15/31/63/127/255/511/1023，非本原 6/21/9/35/12/21/15，单次 compute 都在 2 ms 内。
- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1067 条全过；`npm run build` 通过；`npm run check:docs` 238 条断言全过。
- 文档：5 份现行文档测试数 → 1067；tech-report 体积句不变（215.22 kB / gzip 80.53 kB / CSS 91,247 B，course 为独立 chunk）。

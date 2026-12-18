# session-506：R661 内容包新增 hardware 硬件落点字段

用户：都做吧（承接「接下来呢」给出的 A–F 候选清单）。

## 本轮做了什么

- `src/content/schema.ts`：新增 `PackHardware { constraint, figures? }`、`PackPoint.hardware?`；validatePack 校验对象类型、只认 constraint/figures、constraint 必填且 ≤120 字、figures 1–4 条且每条 ≤120 字。
- `src/core/course.ts`：`CourseView.hardware?`；`src/content/engine.ts` viewOfPoint 透传。
- `src/labs/PackPage.tsx`：理论要点块之后新增「硬件落点」块（约束 + 量级），缺省不渲染。
- `src/content/packs.ts`：searchText 纳入 constraint 与 figures。
- 内容：7 个包共 12 屏补 hardware（comm-shannon / comm-isi / comm-sync / comm-eq / comm-ofdm / dsp-quant / dsp-fft / td-signal / circuit-rc / mit-fs / img-level / sig-sampling），约束与量级按引擎读数与器件常规量级写。
- `tests/content-pack.test.ts`：新增 2 条（校验拒收与合法用例；视图透传 + 搜索命中）。
- 文档：5 份现行文档测试数 → 1058；tech-report 9.2 hardware 改写为已落地并说明 12 屏打样；交换格式.md 字段表加 hardware 行；build 体积句 → 212.27 kB / gzip 79.43 kB。

## 验证

- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1058 条全过；`npm run build` 通过；`npm run check:docs` 238 条断言全过。

## 备注

- hardware 的「约束 / 量级」是设计上的落点，写的是器件约束与常见量级（如 12 bit ADC ≈ 74 dB、L=7 抽头 7 MMAC/s），没有引入新的计算字段，仍是文字块。
- 首批 12 屏是打样，其余屏按需再补；和 theory 不同，不为全站强制要求。

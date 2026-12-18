# session-509：R664 卷积码实验台支持四档约束长度

用户：都做吧（A–F 候选清单全部推进）。

## 本轮做了什么

- 背景：`src/core/conv.ts` 写死 (2,1,3)（7,5 多项式、4 状态），LimitsPage 的 labs next 写着「更多约束长度的译码正在加」。
- `src/core/conv.ts`：新增 `ConvSpec { K, polys, dfree }`、`CONV_SPECS`（K=3: 7/5 dfree5；K=5: 23/35 dfree7；K=7: 133/171 dfree10；K=9: 561/753 dfree12，八进制写法）、`DEFAULT_CONV_SPEC`（保留旧常量 CONSTRAINT_LENGTH/MEMORY/STATES/POLYS 指向默认档）；`buildTrellis/encodeConvolutional/decodeHard/decodeSoft/freeDistance/traceback` 全部加可选 `spec` 参数，默认 K=3，老调用方零改动。
- `src/core/convCurve.ts`：`ConvSweepOptions` 加 `spec?`，sweepConv 里传给编解码。
- `src/labs/ConvPage.tsx`：新增「约束长度 K」分段控件（K=3/5/7/9）与 `codeIndex` 状态；四行比特、曲线、读数、导出、params、说明文字都按当前 spec 重算；K≥7 时曲线每点比特减到 10000 / 6000，避免切档卡顿（实测 K=9 20k 比特 2.1s、6k 约 0.6s）。
- `src/labs/LimitsPage.tsx`：labs now 加卷积码四档说明；next 改为「已支持 3/5/7/9，K≥11 与列表译码在补」。
- `tests/conv.test.ts`：新增 describe 4 条（每档网格边数 = 2^(K-1)*2、freeDistance 与文献值一致、tailBits=K−1、无噪硬/软判决逐位还原）。

## 验证

- 四档实测：K=3/5/7/9 → dfree 5/7/10/12（全部与文献值一致）、边数 8/32/128/512、无噪编解码还原、K=9 freeDistance 约 0.4 s。
- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1064 条全过；`npm run build` 通过（ConvPage 为独立 chunk，主包体积不变）；`npm run check:docs` 238 条断言全过。
- 文档：5 份现行文档测试数 → 1064；tech-report 体积句不变（213.02 kB / gzip 79.76 kB / CSS 91,068 B）。

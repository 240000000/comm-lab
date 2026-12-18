# session-517：R672 助教同义词表扩到 49 组

用户：继续项目（任务都是优化项目，按你的做、不用停）。

## 本轮做了什么

- 背景：`src/course/synonyms.ts` 原有 26 组同义词；助教检索只有词面二元组匹配，换个工程别称（Shannon / Viterbi / hamming / gray）容易漏。
- `src/course/synonyms.ts`：新增 23 组，共 49 组——信道容量·香农容量、香农公式·香农·shannon·香农定理、OFDM、MSK、Viterbi·维特比、格雷码、汉明码、循环码、线性分组码、自由距离、PCM、增量调制·DM、m序列·PN序列、巴克码、沃尔什、正交编码、星座图、包络检波、相干解调、非相干解调、载波同步、位同步；英文短语补单语别名（gray / hamming / cyclic / linear block / orthogonal），让「hamming 码」这类半中半英的问法也能整词命中。
- `tests/knowledgeSearch.test.ts`：新增 1 条（Shannon→香农、Viterbi→维特比、hamming→汉明、gray→格雷、OFDM→正交）。
- `src/labs/LimitsPage.tsx`：助教 now 文案写明 49 组与几个代表例子。

## 验证

- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1071 条全过；`npm run build` 通过；`npm run check:docs` 238 条断言全过。
- 文档：5 份现行文档测试数 → 1071；tech-report 体积句 → JS 219.15 kB / gzip 82.02 kB / CSS 91,955 B。

## 备忘

- 现有 136 条知识点里没有 OFDM / Viterbi / 汉明码等条目（knowledge.ts 未覆盖这些词），所以这些新组目前只对「以后扩知识点」有前瞻价值；本轮真正的回归保障是 5 条扩展断言与既有 3 条同义词检索测试。

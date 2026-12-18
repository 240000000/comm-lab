# R660 助教同义词检索

## 需求

LimitsPage 的助教小节原写着「检索现在是关键词（中文二元组加停用表），换个说法就可能漏；同义与语义检索排在下一步」。本轮补同义词表：同一概念的不同叫法（中文全称、英文缩写、口语别名）也能命中。

## 过程

- 新增 `src/course/synonyms.ts`：26 组同义词，如 误码率↔误比特率↔BER、误符号率↔符号错误率↔SER、信噪比↔SNR、循环前缀↔CP、码间串扰↔码间干扰↔ISI、抽样↔采样↔取样、匹配滤波器↔matched filter、功率谱密度↔功率谱↔PSD、卷积码↔卷积、均衡器↔均衡、调频↔FM、调幅↔AM、升余弦↔raised cosine、奈奎斯特↔Nyquist、自相关↔autocorrelation、部分响应↔partial response、相移键控↔PSK、QAM/QPSK/FSK、比特率↔数据速率、码元速率↔波特率↔符号率 等。
- `src/course/knowledgeSearch.ts`：新增 `expandQueryGrams(query)`（导出，供测试）——问句里出现组内任一词时把同组其它词的二元组补进查询词表；英文/缩写按整词匹配（`rawQuery` 按非字母数字切词后 `includes`，避免 `am` 命中 `same`）；`searchKnowledge` 改用扩展后的词表。
- `src/labs/LimitsPage.tsx` 助教小节：now 增加一句同义词说明，next 改为「同义词表只覆盖这些常见叫法，表外的换说法仍可能漏；语义检索排在下一步」。
- `tests/knowledgeSearch.test.ts` 新增 3 条：缩写命中（CP→8-cp、ISI→6-isi）、中英别称命中（FM→5-fmband、采样混叠→10-alias、波特率→1-baud）、整词边界（AM 触发调幅、same 不触发）。
- 文档：5 份现行文档测试数 1053→1056；build 体积句更新（JS 211.44 kB / gzip 79.2 kB / CSS 90,609 B）。

## 结果

- `npm test`：1056 条全过（新增 3 条）。
- `npm run check:docs`：238 条断言全过。
- `tsc/lint/build` 全过（build 211.44 kB / gzip 79.2 kB / CSS 90,609 B）。

## 改动

- 新增 `src/course/synonyms.ts`
- `src/course/knowledgeSearch.ts`、`src/labs/LimitsPage.tsx`、`tests/knowledgeSearch.test.ts`
- `README.md`、`docs/tech-report.md`、`docs/works-intro.md`、`docs/preview.md`、`docs/评语对照.md`
- `docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-505.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。

## 遗留

- 同义词表只覆盖 26 组常见叫法，表外换说法仍可能漏；真正的语义检索仍排在下一步。

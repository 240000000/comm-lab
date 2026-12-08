# R549 助教链路门禁加固与文档计数修正

- 线上 `smoke:dock` 三次里有一次报「收起再展开后对话记录变了：5 行 → 6 行」。复现后确认是回答晚于收起动作落地，不是记录丢失。
- `scripts/smoke-dock.mjs` 增加 `waitIdle()` 与 `settledCount()`，收起前等形象 idle、展开后等行数稳定；失败信息带最后一行文本。
- `package.json` 的 lint 改为 `oxlint --deny-warnings`，`scripts/spot-mobile-points.mjs` 删未使用 import。
- `docs/评语对照.md` 两处九百九十二改为九百九十四，与 `npm test` 实测一致。
- 线上连跑三次全绿；lint 0；测试 994。

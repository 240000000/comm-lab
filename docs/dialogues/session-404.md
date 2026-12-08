# session-404 · R556 第三方 v1 样例包

2026-12-08。目的：把「换一门课」的证据从「作者自己加包」推进到「仓库外手写 JSON 也能被导入器接受」。

## 做了什么

- 手写 `examples/third-party/probability.commlab.json`（`commlab-pack` v1，5 屏）。
- 写 `tests/example-pack.test.ts`：校验 format/version/包 id/课程名/点数，并跑 `validatePack` 必须零问题。
- `docs/交换格式.md` 新增「第三方样例」节（dry-run 与 --write 两条命令）。
- `docs/tech-report.md` 9.2 改成「有外部样例、仍无第三方团队接入」。

## 踩的坑

- 读数与曲线在「全参数=1」探测下必须有限：`1/(b-a)` 与 `sens/(1-sens)` 会变 Infinity，改成 `1/max(0.001, b-a)` 这类写法。
- 反例字段是 `note` 不是 `text`；`fail.params` 必须落在滑块档位上（b 的 min 从 1 改到 0.5 才够窄）。

## 读数

1001 测试 / 130 文件 / 224 断言；文档计数同步。

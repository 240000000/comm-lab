# 对话 449 · R604

## 需求
除通信原理外的课本知识点太少（各 25–30 个），继续扩充；沿用站内内容包框架。

## 过程
- 读 `docs/criteria/R267-内容包规范.md` 与 `scripts/content-batch.ts`，确认草稿格式（PackPoint + 顶层 pack）、五项体检与写盘流程。
- 给信号与系统写 10 个新点并逐条体检：时域卷积=频域相乘、微分器 2πf 增益、极点与阻尼、极点稳定性、LTI 特征函数、全通群时延、负反馈灵敏度、离散极点、谐波包络、吉布斯过冲。
- `content-batch --write` 写盘后自动重生 R298 与数字覆盖表；补 R267 表、改首页/README/介绍/Limits 数字与 home-copy 断言；重录 R516 交换包演示。
- 排错：`sig-poles-response` 的 h(t) 在 zeta=1 时出现 NaN（`checkExpr` 用 1 试算），改 `sqrt(max(1 - zeta*zeta, 0.01))`。

## 结果
signals 25→35 点，总知识点 342→352；反例体检 352 条全合格；1028 测试、225 条断言、lint 0 警告、build 通过。

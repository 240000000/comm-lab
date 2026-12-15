# 对话 483 · R638 数字信号处理扩充 10 点

## 需求

Goal 第 29 轮，本轮目标 dsp（程佩青）90→100：补 10 个数字信号处理知识点并继续发版。

## 过程

读现有 dsp 包 90 点与 gen-dsp-r636.mjs 模板；选 10 个未讲主题（二阶锁相环、自动增益控制、预加重/去加重、定点溢出回绕与饱和、FIR 格型零点、CMA 恒模、Chirp-Z、量化截断/舍入偏置、状态变量缩放、数字混频）；写 gen-dsp-r638.mjs；首轮 content-batch 7/10 可写，3 份在参数探针拨到 1 时出现 0 分母/Infinity（B/(M-1)、log10((1+mu)/(1-mu))、s/(1-r)），加 max 保护后 10/10 五项检查通过；content-batch --write 写入 dsp 100、全站 687；随后同步文档与 R267，重生 R298。

## 结果

dsp 100 点、全站 687 点；R298 0 不合格；content-batch 首轮 3 份 Infinity 加 max 保护后 10/10 通过；tc 0、lint 0（317 文件）、测试 1037 条全过、build 207.4 kB（gzip 77.82 kB）/ CSS 84,951 B；check-docs 233 条断言、0 不符；commit d3121f2、tag R638。

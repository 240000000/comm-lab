# 对话 484 · R639 数字信号处理（换教材）扩充 10 点

## 需求

Goal 第 30 轮，本轮目标 dsp-downey（数字信号处理：换教材）80→90：补 10 个知识点并继续发版。

## 过程

读现有 dsp-downey 包 80 点与 gen-dsp-downey-r631.mjs 模板；选 10 个主题（二阶锁相环、自动增益控制、定点溢出回绕与饱和、FIR 格型零点、量化截断/舍入偏置、状态变量缩放、数字混频、Parseval 截断能量、ENOB、CIC 位宽增长）；写 gen-dsp-downey-r639.mjs；首轮 content-batch 9/10，state-scaling 的 s/(1-r)、1/(1-r) 读数在参数探针 r=1 出现 Infinity，加 max 保护后 10/10 五项检查通过；content-batch --write 写入 dsp-downey 90、全站 697；同步文档与 R267，重生 R298。

## 结果

dsp-downey 90 点、全站 697 点；R298 0 不合格；发版 R639 待门禁通过后提交。

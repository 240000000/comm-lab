# 对话 467 · R622 数字图像处理扩充 10 点

## 需求
- Goal「继续扩增，知道每门课程都有100个知识点为止」第 13 轮。
- 本轮目标：image（数字图像处理）50→60 点。

## 过程
- 读 image 现有 50 点，选 10 个不重复主题：Harris 角点、高斯差分 DoG、平移相位、自适应阈值、模板匹配 NCC、维纳反卷积、行程编码 RLE、暗角平场校正、FFT 卷积、距离变换。
- 写 `D:\harness\work\gen-image-r622.mjs` 生成 10 份草稿到 `tmp-image-r622`；首轮 3/10，7 份 question 未以「？」结尾、figure.count=7，修正后 10/10 通过五项检查并 --write。
- 写盘后 image 50→60，全站 527（red 520 / curveOnly 7 / noReadout 0）；index 与 R298 自动更新；联动文档同步并跑门禁与发布流程。

## 结果
R622 完成：`public/content/image/course.json` +10 个知识点（no 51–60），`R298-反例体检.md` 527 条全合格，主页/作品介绍/说明/测试数字统一为 527 与数字图像处理 60 个。

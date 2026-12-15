# 对话 478 · R633 数字图像处理扩充 10 点

## 需求
- Goal「继续扩增，知道每门课程都有100个知识点为止」第 24 轮。
- 本轮目标：image（数字图像处理）70→80 点。

## 过程
- 读 image 现有 70 点，选 10 个不重复主题：连通域标记、分水岭分割、Sobel 梯度、HOG、Lucas-Kanade 光流、相机标定、Bayer 去马赛克、非局部均值、导向滤波、LBP。
- 写 `D:\harness\work\gen-image-r633.mjs` 生成 10 份草稿到 `tmp-image-r633`；首轮 7/10，修 bayer 默认档标红、camera-calib 的 s 默认值、sobel 的 theta 不进图后 10/10 通过五项检查并 `--write`。
- 写盘后 image 70→80，全站 637（red 630 / curveOnly 7 / noReadout 0）；index 与 R298 自动更新；联动文档同步并跑门禁与发布流程。

## 结果
R633 完成：`public/content/image/course.json` +10 个图像处理知识点（no 71–80），`R298-反例体检.md` 637 条全合格，主页/作品介绍/说明/测试数字统一为 637 与数字图像处理 80 个。

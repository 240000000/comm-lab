# R643 数字信号处理（换教材）90→100（737）

## 需求
继续扩增知识点，目标每门课程达到 100 个；本轮把数字信号处理（换教材）从 90 扩到 100，并同步全站数字。

## 过程
1. 生成 91–100 共 10 个草稿：MVDR、ESPRIT、ICA、DTW、Viterbi 均衡、AR(2) 偏相关、相位噪声 EVM、Mel 滤波器组、谱减法、自适应陷波。
2. `content-batch` 首轮 6/10：修复 ESPRIT 反例参数 f2 的档位错误；给 DTW 的 w、MFCC 的 nfft、谱减法的 beta 补进图曲线的依赖后 10/10 可写。
3. `--write` 写入 dsp-downey：全站 727→737；同步 README/works-intro/App/LimitsPage/home-copy/R267/rounds/INDEX。
4. 跑 tsc、lint、测试 1037、build、check-docs 233；提交、tag、生成 30/9 页 PDF、打包并推送。

## 结果
数字信号处理（换教材）90→100，全站 737（red 730 / curveOnly 7 / noReadout 0）；R298 无不合格。

## 改动
- `public/content/dsp-downey/course.json` 新增 10 点（no 91–100）。
- 文档数字、R267 附录、rounds/INDEX 与 `docs/dialogues/session-488.md` 更新。

## 验证
`npm test` 1037/1037、lint 0、check-docs 233、build 207.4 kB / gzip 77.81 kB / css 84,951 B（以实测为准）；PDF 报告 30 页、作品介绍 9 页。

## 遗留
其余课程继续补到 100。

# 会话 406 · R559 常见错法扩到四道题

日期：2026-12-08。目标：把 R558 的「常见错法」从两道题扩到四道，覆盖 3 kHz 版与 2PSK。

## 改了什么

- `src/answer/bank.ts`：`capacity-3k` 补两条（30 dB 当 30 倍→14.9 kbit/s；忘了 3 kHz、套 5 kHz→49.8 kbit/s，带 `preset {no:4, bandIndex:5}`）；`psk-ebn0` 补两条（Q⁻¹ 记成 4.0→8.0 倍 / 9.03 dB；把 9.59 dB 当 9.59 倍）。
- `tests/answer-missteps.test.ts`：第一条从「至少两道」改成「每道题都要带」；新增一条断言 3 kHz 版的 14.9/49.8 与 2PSK 的 4.0/9.59。

## 读数

- 1004 测试 / 131 文件 / 224 断言，0 失败；lint 0；构建 `assets/index-OwMPQXMo.js` 193.28 kB（gzip 73.09 kB）、主 css 72,001 B。
- 文档同步：1003→1004（README 4 处、接入计时 2、works-intro 2、preview 1、技术报告 4）。

## 结论

四道题的常见错法都能复算到具体数字，且每条链到的实验台档位与题设一致。

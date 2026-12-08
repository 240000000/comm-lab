# 会话 408 · R561 全站搜屏

- 目标：学生找「眼图在哪一屏」不必翻七个包；这是评语「不通用」在产品面的直接回应。
- 实现：`src/content/search.ts`（`indexPack`/`searchPoints`，100/80/60/40 分档）、`src/labs/SearchPage.tsx`（索引现建、表单写 hash、结果链 `#/pack?id=…&kp=…`）、`src/App.css` 搜索页样式、路由与页脚入口。
- 坑：ESM 直跑 `node --test` 时相对 import 必须带 `.ts` 后缀；README 插行会移动数字覆盖表的行号，需重跑 `gen-number-audit.ts`。
- 读数：1013 测试 / 133 文件 / 224 断言 / lint 0；build `index-DbIECX_m.js` 193.64 kB（gzip 73.19 kB）、`index-lGQ1eLms.css` 73,593 B。

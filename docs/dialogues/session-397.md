# R547 · 首页 hero-note 计数修正

目标：首页是评委第一眼看到的地方，其中的数字不能与内容包脱节。

做法：`src/App.tsx` 的 hero-note 把 267 改成 167（通信原理实际 167 点，README 与内容包一致），「另外四本各二十个点」改成「三十个点」（dsp-downey、circuit、mit6003、image 各 30）。新增 `tests/home-copy.test.ts`：读 `public/content/*/course.json` 现算教材数/课程数/点数，断言 lede 的「七本教材、五门课、342 个知识点」与 hero-note 的 167/三十；同时断言不再出现 267。

验证：`node --test tests/home-copy.test.ts` 2 通过；`npm test` 994 通过 / 126 文件；lint 0；build 正常；check:docs 224 断言 0 不符。

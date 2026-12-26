# R721 助教音色口径纠偏 · 网关白名单补 5174 · 全项目扫描

## 背景
用户：「扫描整个项目看看还有没有问题」，并追问「刚才有个声音怎么用的不是 D2」。

## 扫描结果（全过）
- 门禁：tsc 0 / lint 0/0 / **1253 测试**（163 文件）/ build js 227.48 kB、gzip 84.55 kB、css 131,311 B / check:docs 240 断言 0 不符。
- 真页：smoke:pages 19/19；smoke:clicks 12/12；smoke:dock（8 页小窗、多轮、失能回正、关声、窄屏）通过；spot:runtime 25 站 0 问题；spot:mobile 50/50；spot:keyboard 25 站 0 问题。
- 扫描时 `smoke:clicks` 按惯例改写了 `docs/criteria/R250-真页点击.md` 一行（「翻一片 4 位」能看的图 变→没变），已 `git checkout` 还原；该行本身随前序状态抖动，非本轮改动。

## 抓到的真问题
1. **5174 端口不在 TTS 网关来源白名单 → 退回系统嗓**（用户听到的非 D2 声音）：扫描用 5174 的 dev server 跑 smoke-dock，`tts.js` 只认 5173/4173，返回 403，前端按设计回退 `speechSynthesis`。线上 origin `https://240000000.github.io` 一直在白名单，线上不受影响。修：`tts.js` / `answer.js` 的 `ALLOWED_ORIGINS` 补 `http://localhost:5174`、`http://127.0.0.1:5174`，用 `netlify-cli deploy` 重发函数；实测 5174 来源回 200 `audio/mpeg`。
2. **声音口径过时**（还写「浏览器自带、本机发声、不上传」）：`assistantTalk.ts` 的 VOICE 回话、`LimitsPage.tsx` 助教与语音四条（含课堂模式/下一步）、`README.md` 第 4 条、`LessonPage.tsx` 头注释。全部改成：默认云端 D2 音色（文本发给 TTS 中转端点合成、不落库），端点不通/断网回退浏览器自带合成，右上角可关；并写明首句约 4–5 秒、同句缓存秒播。
3. **交付物滞后**：deliverables 停在 R719，zip 里的 `assistantSpeech.ts` 是旧版（不含 D2 网关）、PDF/交付清单锚点 R719 → 本轮按 R721 重出两份 PDF、`comm-lab-参评作品-R721.zip`、更新交付清单，R719 zip 归档。
4. **小隐患**：`_netlify/deploy.mjs` 的 zip 部署段不带函数（曾挤掉 answer 函数），改用 `netlify-cli deploy --prod --dir public --functions netlify/functions`；`answer.js` 里明文 DeepSeek key 兜底是历史遗留，仍能跑，未动。
5. **边界**：最长助手台词（11-conv/detail，222 字）实测 5.92 秒合成，距前端 10 秒超时余量约 4 秒；可接受，未改超时。

## 改动
- 文案：`src/course/assistantTalk.ts`、`src/labs/LimitsPage.tsx`（4 条）、`README.md`、`src/labs/LessonPage.tsx` 注释；`docs/tech-report.md` 体积句 227.38→227.48 kB、gzip 84.49→84.55 kB；`docs/criteria/R244-数字覆盖.md` 按生成脚本重出。
- 服务端（`_netlify`，不入库）：`tts.js` / `answer.js` 白名单 +5174；重发 Netlify；`deploy.mjs` 改走 CLI。
- 交付：`deliverables/comm-lab-技术报告.pdf`、`comm-lab-作品介绍.pdf`、`comm-lab-参评作品-R721.zip`、`交付清单.md`（R721），R719 zip 移入 `archive/`。

## 验证
- 门禁：tsc 0 / lint 0/0 / 1253 测试 / check:docs 240 断言 0 不符 / build 227.48 kB（gzip 84.55 kB）/ css 131,311 B。
- 线上真页探针（改文案后）：助教试句与「眼图为什么会闭上」仍显示「声音：D2 · 书卷气学姐」；5174 来源网关 200。
- 交付包：`pack.mjs --tag R721` 自检通过（PDF 锚点 R721、1253 测试 / 240 断言 / 1337 条目）。

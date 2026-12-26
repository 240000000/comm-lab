# R720 助教音色换 D2：云函数 TTS、缓存与浏览器嗓子兜底

## 背景
用户嫌助教那副浏览器合成嗓「人机味太重」，用本机 IndexTTS / VoxCPM2 做了 13 个候选的 A/B 试听包（`F:\paint\tools\tts\_refs\audition\index.html`：3 个音色设计 + 10 个 AISHELL-3 真人女声），挑了 **D2 · 书卷气学姐**（VoxCPM2 音色设计，原创），并要求「全量替换」。

全量替换的硬约束：站内台词是运行时动态生成的——助手对话固定台词 544 条（约 3.1 小时音频），课堂模式另有 3,815 条（约 17 小时音频），全部预生成要 50 小时 GPU 与 150–200MB 音频；命中句还带用户原词无法预制。静态站要覆盖任意文本，只能走运行时 TTS。方案拍板：**Netlify 云函数 TTS 网关**（复用现有 comm-lab-answer 站点）+ 前端缓存 + 浏览器合成兜底。

## 实现
- **云函数 `_netlify/netlify/functions/tts.js`**：POST `{ text }`（≤500 字、来源白名单、限流 40 次/分/IP）→ 硅基流动 `/v1/audio/speech`（`FunAudioLLM/CosyVoice2-0.5B` + 上传的自定义音色 URI）→ base64 `audio/mpeg`。缺 `SILICONFLOW_API_KEY` / `SILICONFLOW_VOICE_URI` 回 503，上游失败回 502/504。
- **自定义音色**：`_netlify/voice/d2_bookish_ref.mp3`（D2 的 `d2_bookish_persona.wav` 转 mp3，5.6s，参考文本与录音逐字一致）经 `upload_voice.mjs` 上传，URI `speech:d2-bookish:…` 写进 `voice.json`；`deploy.mjs` 把 key / URI / model 设进站点环境变量。
- **前端 `src/course/assistantSpeech.ts`**：`speakText` 先读 `public/tts-config.json`（端点 + 标签「D2 · 书卷气学姐」）→ 命中 Cache Storage（`comm-lab-tts-v1`，按文本为键）直接放，否则 POST 网关（10 秒超时）→ `<audio>` 播放并按字数打拍子接口型；任何一步失败退回原 `speechSynthesis` 路径，`onEnd` 只交一次。超 500 字直接走浏览器嗓子。新增 `probeSpeechSupport()` 让「能不能出声」把云函数也算进去。
- **`AssistantDock.tsx` / `LessonPage.tsx`**：`voiceReady` / `canSpeak` 改走 `probeSpeechSupport()`；助教对话与课堂模式（含自动朗读、朗读这一步）全部走新 `speakText`，音色标签显示「声音：D2 · 书卷气学姐」。
- **`public/tts-config.json`**：`{ endpoint: https://comm-lab-answer.netlify.app/.netlify/functions/tts, label: D2 · 书卷气学姐 }`；读不到就退回浏览器合成。

## 验证
- 本地：`tts-mock-server` 回 D2 wav，Edge headless 真页探针确认：点语音开关试句 → 标签「声音：D2 · 书卷气学姐」、缓存 1 条；提问「眼图为什么会闭上」→ 再增 1 条；同一句再问网关请求数不变（走缓存）；停掉 mock 后提问 → 标签回到「声音：晓晓」（回退成功）。
- 真函数：`POST /netlify/functions/tts` 两句均 200 `audio/mpeg`（4.16s / 4.93s，32kbps mp3），ASR 逐字对得上（「同一段频谱到底能装下多少信息？答案是，看你怎么摆。」）。
- 部署：原 zip 上传方式不带函数，改用 `netlify-cli deploy --prod --dir public --functions netlify/functions`（2 函数均上线，answer 的 OPTIONS 也恢复 204）。
- 门禁：tsc 0 / lint 0/0 / 1253 测试（163 文件）/ check:docs 240 断言 0 不符 / build js 227.38 kB、gzip 84.49 kB、css 131,311 B。

## 备注
- 音色授权：VoxCPM2 为 Apache-2.0 生成原创音色，无真人克隆授权问题；硅基流动 CosyVoice2 仅作为合成通道。
- `_netlify/.env.local` 留着两把密钥（不入库、不进 zip）；`_netlify/voice.json` 只有音色 URI。

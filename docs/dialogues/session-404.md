# 对话存档 · R554

本轮把产品导览短片从「首页→包页→评语页」的跨路由录屏，换成单页实拍：直接打开 `#/pack?id=comm&kp=comm-shannon`，滚动到实验台，点「让它失效」看读数标红，回默认档，拖滑块，点「复制本屏链接」。录屏用 `D:\harness\work\video_commlab\rec-page.mjs`（puppeteer-core + CDP screencast），`assemble.py page` 合成，ffmpeg drawtext 烧六句中文字幕（字体 msyh.ttc），成片 14.4 s、442,068 B。

关键坑：① `#/pack?id=…&point=…` 不是正确的点参数，路由读的是 `kp`；② 实验台在课程页下方约 7,600 px 处，不先滚动，元素在视口外，点击全部落空；③ ffmpeg `-filter_script:v` 的文件不能带 BOM，否则报 `Filter not found`；④ PowerShell 5.1 的 `Get-Content -Raw` 默认按 ANSI 读，UTF-8 中文会被二次编码成乱码，读回过滤脚本必须显式 `-Encoding UTF8`。

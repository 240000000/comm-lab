# R717 地址栏与页面状态同步补漏 + README 文案纠偏

## 背景
用户：「继续扫其他交互路径，把剩下的错误也修掉」。这轮沿着「交互后状态变了、地址栏/刷新/回退跟不跟得上」继续扫，先做了三组自动巡检，再做交互路径核对。

## 自动巡检（临时探针，跑完已删）
- **逐按钮点击**：16 个主路由页，各自把可见的 `<main>` 按钮逐个点一遍（跳过删除/清空/上传/导出/复制等带副作用或会弹原生对话框的项，含弹窗自动关闭），共 52 次点击，**0 控制台异常**。
- **非法/越界 URL**：17 组坏参数（`#/pack?id=nope`、`#/lesson?id=nope&kp=nope`、`#/arcade?ch=ch99`、`#/qam?order=999&snr=abc`、`#/search?q=<script>` 等）逐页验证：全部优雅回落、无异常、无空白页。
- **资源与结构**：20 页扫破图、空/非路由链接、重复 id、缺 alt：全部为 0（`#/review` 的 `tour/product-tour.mp4` 是存在的 public 资源）。

## 发现的真问题（3 处地址栏与页面状态不同步）
1. **课程视图切章不写地址栏**（`CoursePage.tsx` `pick`）：左目录点章、书内跳章、换书都走 `pick(next)`，它只改 `no/params`，不调用 `writeTierToHash`；于是地址栏停在上一章的 `?no=…`，刷新、复制链接都会回到旧章。修：`pick` 末尾 `writeTierToHash(next, "a")`（保留 `embed=1`）；CDP 实测从 `#/course` 切到第 10 章后地址变为 `#/course?no=10&preset=a`。
2. **灯塔防线在章内换章后 `?ch=` 不更新**（`SiegePage.tsx` `enterChapter`）：只写 `localStorage`；若从 `#/siege?ch=ch03` 进来再经地图换到别的章，刷新会被旧的 `?ch=ch03` 拉回第 3 章。修：`enterChapter` 里 `history.replaceState` 把地址改成 `#/siege?ch=<当前章>`（replaceState 不触发 hashchange，页面不重挂）。
3. **闯关「回选关」不清 `?ch=`**（`ArcadePage.tsx` `leave`）：从 `#/arcade?ch=ch08` 进第 8 章后点「回选关」，地址仍是 `?ch=ch08`，刷新又直接跳回第 8 章。修：`leave` 时 `replaceState` 回 `#/arcade`。

## 文案纠偏（README / 作品介绍与实际界面对不上）
- README 入口表 `#/course` 写「第 1 章先拖一遍滑块」，实际默认停在第 2 章（`START_CHAPTER = 2`，有测试钉住）；改为「默认停在第 2 章，先拖两下滑块，再点第 6 章的对照档」。
- 限制页两栏实际叫「现在能做什么 / 还在完善」，README 两处、`docs/works-intro.md` 一处还写着「现在能做到 / 故意不做」；全部对齐实际栏名。
- README「页面右上角给一个「还原默认」」不实：该按钮只在从任务模式带参数进来时出现在页顶的来源提示条里；改为如实描述。

## 测试 / 验证
- 新增 2 条源码判据：`assistant-mount.test.ts` 钉住 `pick` 里调 `writeTierToHash(next, "a")`；`siege-scenes.test.ts` 钉住 `enterChapter` 更新 `#/siege?ch=` 与 `leave` 复位 `#/arcade`。
- 门禁：tsc 0 / lint 0 / **1243 测试** / check:docs 240 断言 0 不符 / 运行时 25 站 / 窄屏 50/50 / 键盘 25 站 0 问题（`docs/criteria/R717-*.json`）；构建 js 224.63 kB、gzip 83.59 kB、CSS 131,311 B（不变）。
- 5 份文档 1241→1243。commit + tag **R717**；PDF/zip 重出、R716 zip 归档、交付清单同步。

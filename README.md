# 通信原理交互实验室

8 本书、6 门课、780 个知识点，全部走同一套「内容包」引擎：加一门课只是往 `public/content/` 多放一个目录、在清单里登记一行，`src/` 一行不改。通信原理做得最全——13 章、每章两个档位、外加按知识点拆开的一排入口；信号与系统 100 个、数字信号处理（程佩青）100 个、数字信号处理（换教材）100 个、电路分析 100 个、MIT 6.003 100 个、数字图像处理 100 个知识点。每个公式都能拖，拖坏了它会告诉你为什么。780 个知识点各有一份交互规格：拖图上的标记线、并排对照、自动扫参、点比特、矩阵探针，不是同一个滑块页换文案。13 章主课程也按章分配：第 11/12 章拖标记线，第 1/2/3/10 章自动扫参，其余章并排对照；136 个知识点各有一条提示。

不需要 MATLAB，不需要装环境，打开浏览器就行。在线地址：https://240000000.github.io/comm-lab/

**作品介绍：** [docs/preview.md](docs/preview.md)　**演示视频脚本：** [docs/video-script.md](docs/video-script.md)　**教师视角：** [docs/教师视角.md](docs/教师视角.md)

---

## 评委先看三份

- `docs/评语对照.md`：评语三句各自对应什么、在页面哪一处能核对、哪些没做。
- `docs/接入计时.md`：从克隆到加一门新课要多久，含三处手工同步在 R542 之后被一条命令替代的记录。
- `docs/licenses.md`：依赖与许可证清单，零前端 CDN 依赖。

## 一、打开就能做的六件事

1. **进课程视图**（`#/course`）。左边 13 章目录，右边一屏五段：原理一句、公式一个、滑块让你自己拖、读数三个、再给一句「拖坏了会怎样」。每章下面挂两个档位：默认档是这一章的正常参数，对照档故意把让它成立的那条前提拆掉——第 8 章把 CP 压到 0，多径拖尾直接压进数据段；第 6 章把滚降系数压小、采样点再偏一点，眼图当场闭上。
2. **导入自己的教材**。选一个 PDF，它只读目录书签和正文取样，文件不出本机。13 章能对上就给覆盖面板，对不上就说「仅按标题」，不装作读懂了。
3. **拍一道题**（`#/solve`）。截图上传，接了模型就把原图直接交给模型；没接模型就在本机做 OCR、从内置四题里找。答案里的波形规格由模型给，波形由前端按规格现算，所以相位不会画反。
4. **问一句助教**。课程视图右下角有个 2D 助教，答案先在本地 136 条检索条目里检索：命中就直接给「第几章、为什么这档会失效」和一个跳转，点一下落到那一屏；随后把这一屏当上下文，请模型补一段讲解，标上出处。检索不到就直说没找到，不硬套。声音默认走云端 D2 音色（要念的文本发给 TTS 中转端点合成、不存；断网或失败回退浏览器自带的中文嗓），右上角能关。
5. **拖滑块看反例**。四个实验台（`#/qam`、`#/conv`、`#/ofdm`、`#/mission`）各自能拖，任务模式五道题的答案都要回实验台上亲手读出来。
6. **找不到一屏就直接搜**（`#/search`）。输「眼图」「量化」或章号，结果按标题、题干、章节排好序，点一条直接落到那一屏；索引是浏览器里拿内容包现建的，不请求后端。

## 二、入口路由表

| 地址 | 是什么 | 第一次进来先看什么 |
| --- | --- | --- |
| `#/` | 首页 | 四张卡与「三分钟路径」，右侧一栏写清边界 |
| `#/course` | 课程视图，13 章 × 2 档 + 167 个知识点 | 默认停在第 2 章，先拖两下滑块，再点第 6 章的对照档 |
| `#/solve` | 答题模式 | 内置一道示例题，看卡 2 的题面与卡 3 的答案 |
| `#/limits` | 限制页 | 「现在能做什么」与「还在完善」两栏 |
| `#/pack?id=signals` | 内容包页：另外六门课 | 先看 `#/pack?id=signals`，再对比 `#/pack?id=comm` 的 167 个知识点 |
| `#/path` | 学习路径：本机已看 / 总屏，按包给「接着学」，并显示每包的「反例体检」（几屏读数会红、几屏只推曲线、几屏没有读数） | 想看自己学到哪、这包有几屏真会失效 |
| `#/calendar` | 一学期怎么用：16 周排课表，每周配哪一屏、课后交什么 | 直接打开看排课，点任意一屏就进对应页面 |
| `#/counterexamples` | 反例索引：每屏拆掉哪个前提、哪条读数会红、对应哪周课后交什么 | 按包筛，点屏名直接进那一屏的反例档 |
| `#/review` | 评语与回应：预指导的三句评语各自对应什么、在哪能看到、哪些没做 | 先看「还没做到」一栏，再看上面的落点 |
| `#/search` | 全站搜屏：按屏名、题干里的说法、章节名找实验台，结果直接跳到那一屏 | 想找某一屏但不记得它在哪个包 |

四个实验台：`#/qam`（星座与误码率，四档可切）、`#/conv`（卷积码编码到译码，含 Viterbi）、`#/ofdm`（64 个子载波，CP 与多径）、`#/mission`（五道题 + 自己出题）。

实验台与课程视图共用一个入口组件，地址里带的参数会原样回填到滑块上；从任务模式带参数进来时，页顶会出现一条来源提示，点里面的「还原默认」即可回到默认参数。

## 三、教材是怎么读的

四关，一关不过就往后退一档，退到哪一档都会写在面板上：

1. **书签优先**。`getOutline()` 拿目录树，章节标题按「第 N 章」切；书签全丢的扫描件走第二关。
2. **本地 OCR**。没文字层的页用本机 tesseract 识别（资源在 `public/`，运行时不上传、不联网），识别结果按 `bookId` 缓存，下次开书不再重跑。
3. **正文取样打分**。每章取首页与中段两页，干净页至少命中 10 个词（`MIN_BODY_HITS = 10`）；章节归属先看正文分数（Top1 ≥ 3 且领先第二名 ≥ 2），分数不够才退回标题匹配。
4. **覆盖面板三色**。绿=正文与题目都对上、黄=只对上标题、灰=没读出来。读不到就明确写「仅按标题」，不编内容。

**上传入口只有一个**（首页「扩展模式」的书架面板，或课程视图右上角的「导入」）。同一个按钮收两种东西，回两份结果：

- **一本书**——PDF（含扫描件，走上面四关里的本地 OCR）或文字稿（Markdown / SRT / VTT / TXT，按标题行或字幕时间轴切章），变成一本能翻、能看覆盖的书；认出章后还会按章生成一份能拖的交互草稿，存在本机内容包里（公式与反例是 TODO，等作者填）。正文里的整行等式可以用 `npm run content:derive` 派生成带真实公式的草稿，只放行过五项体检的点（扫描区间与量纲仍是待人工确认的草稿）。作者侧还能用 `npm run content:llm` 把正文交给模型自动产 commlab-points，五项体检放行才出草稿与交换文件，每屏带「模型生成，待人工复核」；端点要自己配，没配就明说离线。书架上勾了「用模型把文字稿 / 课本正文一键做成可交互屏」且配了模型端点时，导入文字稿、带正文字层的课本或扫描版 PDF 会把正文交给模型（课本一次最多送 6 万字，超出如实标注只送前段）、过五项体检后直接生成本机可拖屏（待人工复核），未放行才退回目录草稿；其中扫描版 PDF 勾选后先在本机 OCR 各章开头几页，原 PDF 不上传；有文字层但没有书签的课本先整本逐页按行找「第N章 / Chapter N」章标题（跳过目录点线与页眉页码），仍认不出章才走 OCR。默认不勾，正文不外发；模型生成的屏也计入书架那本书的「可玩」（旁边有「看模型屏 →」直达），但仍是待复核草稿。模型请求默认关思考，课本正文按每批约 3,600 字、最多 4 个点分批送，进度实时回报；没过五项体检的点会带着具体原因让模型补修一次（仍不过才丢，已过的点和其它批不受影响）。PPTX 先用 `npm run content:ingest` 转。
- **一个课包**——别人用「导出课包」给你的 `.json`。逐条过 schema 校验，不过就在面板上指出第几条哪里错；过了存进这台机器的浏览器，打开 `#/pack` 就能拖。它不会变成一本可读的书，因为没有正文。

音视频不收：先转成 SRT / VTT，或者用 `npm run content:ingest` 读同名字幕。原件与文字稿都不上传，存在本机浏览器的库里。

导进来的原件与课程视图同屏：左边书、右边一屏五段，可以拖动分栏。换了教材能识别目录与覆盖；交互内容目前通信原理最全（13 章、167 个知识点），信号与系统 100 个、数字信号处理（程佩青）100 个、数字信号处理（换教材）100 个、电路分析 100 个、MIT 6.003 100 个、数字图像处理 100 个知识点，它们不依赖教材导入，直接以内容包的形式提供。

起一门新课不用写代码：`npm run content:scaffold -- <包id>` 会生成 `public/content/<包id>/course.json`，里面只有一屏（一个滑块、一条曲线、一条读数）和一个反例提示，并在内容索引里登记；同名包已存在会拒绝覆盖。生成的那一屏能直接打开、能导出成交换包、也能导进别的包。要一次多出十几个点，照 `docs/content-pipeline.md` 第八节的做法走批量通道。

## 四、命令表

| 命令 | 一句话 |
| --- | --- |
| `npm ci` | 按 `package-lock.json` 装 28 个包，4 秒（12-07 复测）；只需要 Node ≥ 24，没有别的依赖 |
| `npm test`（1318 条） | 用 Node 自带的 test runner 跑 `tests/*.test.ts`，约 13 秒；算法对不对靠它说话 |
| `npm run check:docs` | 用 `src/core` 现算一遍，把文档里的数字、tag 名、表格与截图逐个对一遍，不一致就打印行号并退出 1 |
| `npm run content:ingest` | 多模态导入：PDF 书 / PPTX 课件 / 视频字幕 / Markdown 讲义 → 章骨架与草稿；`--source <文件> --pack <id>`，加 `--preview` 只看不写，`--out` 指定草稿目录（默认 `docs/drafts`，不能指向 `public/`；视频读同目录同名 .srt/.vtt） |
| `npm run content:formulas` | 从讲义/教材文本里抽出 `\( ... \)` 行内公式，人工确认后填进内容包；`--source <文件>` |
| `npm run content:derive` | 教材正文里的整行等式 → 带真实公式的可交互草稿：变量成滑块、等式成曲线与读数、扫描区间成反例，只放行过五项体检的点，认不出的给原因不伪造；`--source <文件> --pack <id>`，`--outline` 接 `content:ingest` 的章骨架，`--out <目录>` 出 `content:batch` 能吃的草稿，`--exchange <文件>` 出首页能导入的 commlab-points |
| `npm run content:llm` | 作者侧全自动：教材正文 → 模型产 commlab-points → 五项体检过滤 → 草稿/交换文件；`--source <文件> --pack <id>`，端点走 `--endpoint` 或 `COMMLAB_LLM_ENDPOINT`（key 放 `COMMLAB_LLM_KEY`），没配端点明说离线并退回半自动流水线；`--fake <回复.json>` 只供演练，注入回复不是真模型；放行的每屏带「模型生成，待人工复核」，不写真包 |
| `npm run content:batch` | 一章的草稿放一个目录，一次全过五项体检；`--dir docs/drafts` 默认 dry-run，`--pick a,b` 按 id、编号（`3`）或宽通配（`3-*`）挑，也认标题子串；说不清（命中多份）时列出每份的 id、编号与标题，找不到直接报错；加 `-- --dir <目录> --write` 才整批写进真包（同一批 id 不许撞） |
| `npm run content:book` | 教材目录 → 草稿骨架（骨架已过五项体检，TODO 待填） |
| `npm run content:coverage` | 覆盖报告：七个包用了哪些画法、缺哪些 |
| `npm run content:alts` | 另讲选题清单：还没第二种讲法的屏按「滑块多、读数多」排先后；`-- 12` 控制条数 |
| `npm run content:export` | 导出一个包为 `commlab-pack` 交换文件，默认 `dist/exchange/<id>.commlab.json` |
| `npm run content:import` | 读交换文件：默认演练，`--write` 落盘并登记，`--force` 才覆盖同名包 |
| `npm run content:export -- <包> --points a,b` | 只导出几个知识点为 `commlab-points` 交换文件：参数值原样打包，导入端用 `importedFrom` 记来源。 |
| `npm run content:import -- <文件> [--into <包>] [--write] [--force]` | 知识点并进目标包：id 落位、撞号重排、坏点整包体检；`--force` 才原位覆盖；`--pack-file <course.json>` 可直接改任意一份包文件。 |
| `npm run content:new` | 把一份知识点草稿拼进真包做五项体检（schema、id 全站唯一、默认不红、反例有红字、参数真的动图）；默认 dry-run，加 `-- <草稿.json> --write` 才落盘并重生 R298/R244/R275 |
| `npm run content:scaffold` `-- <包id>` | 给一门新课起一屏：生成 `public/content/<包id>/course.json`（一滑块、一曲线、一读数、一反例），过 `validatePack` 才落盘并在内容索引里登记；同名包拒绝覆盖。 |
| `npm run build` | 产出 `dist/`，构建时 `base` 自动切成 `/comm-lab/`；先跑 `tsc` 再打包，两套检查都要过 |
| `npm run lint` | `oxlint` 扫全仓，116 条规则，不到 0.1 秒；提交前跑，警告也算失败 |
| `npm run smoke:pages` | 起无头浏览器逐页点「让它失效」，把十九个题型的真页走一遍；要先 `npm run preview` 才有页面可点 |
| `npm run smoke:clicks` | 起无头浏览器点几个按钮（噪声开关、翻位、换种子、让失效），看整页文字变没变；要先 `npm run build`，没服务时它自己起 preview |
| `npm run smoke:dock` | 无头浏览器走一遍助教链：八页都有小窗 → 问一句 → 点「打开这一屏 →」落到对的知识点 → 「让它失效」再「回到默认」读数原样回来 → 声音能关、375 宽打开面板不出界 |
| `npm run spot:mobile` | 起无头浏览器把 390 与 768 两个宽度各走七份教材 + 16 个路由（共 46 次），查横向溢出、换包横条多高、画布还在不在首屏、窄屏书目折没折起、白屏；要先起页面（默认看 http://localhost:5174/） |
| `npm run spot:keyboard` | 起无头浏览器只用键盘把七包 + 16 个路由各按 8 次 Tab 再 Shift+Tab 回退：查首焦点、焦点提示可不可见（同父同 class 克隆元素做常态基线）、看不见的焦点、卡住、主入口可达；再走一遍短片弹窗的 Enter 打开 → 焦点入 dialog → Escape 关闭并归还焦点；要先起页面 |
| `npm run spot:runtime` | 运行时巡检：全站 25 站走一遍，抓 console.error、未捕获异常、404 资源与全透明 canvas（重复 key、空白画布这类「DOM 齐全但页面在悄悄报错」的盲区）；要先起页面 |
| `npm run spot:points` | 375 宽把首页、课程视图、路径、排课、反例索引、五道题、边界页、七个包页与三百四十二屏全部走一遍，只查页面级横向溢出（R548 实测 0 页）；要先起页面 |
| `npm run dev` | 起 Vite 开发服务器，200 ms 内 ready；改页面时用这个，热更新 |
| `npm run preview` | 预览 `dist/` 里的构建产物，`base` 是 `/comm-lab/`，所以地址要带这一层 |

导入一条流水线：教材目录先 `npm run content:book` 出骨架，人工改完用 `npm run content:batch -- --pick 3,sig-nyq-*` 先演练、再加 `--write` 写进包，最后 `content:coverage` 看缺口、`content:export` 备份；完整示例与每步退出码见 `docs/content-pipeline.md` 的「一条流水线：从目录到包」。

交换文件（整包、单点、多点）的字段、id 规则与撞号口径见 `docs/交换格式.md`；可直接试手的样例在 `docs/exchange-samples/signals-two-points.commlab-points.json`。

**怎么排一学期**：`docs/works-intro.md` 第五节把通信原理 48 学时拆成 16 周（周次 / 讲什么 / 配哪一屏 / 课后交什么），并写了三条里程碑，可以直接抄进教学进度；学期之外，数字信号处理与电路两门课共用同一套「滑块—曲线—读数」手势。

四个实验台与课程视图的算法都在 `src/core` 与 `src/course` 里，1318 条单测覆盖的就是这些纯函数——页面只是把它们的输出画出来。因此改算法先看测试，改样式不必跑全量。

每屏还折叠着一块「作者取舍」：为什么这样画、换一种画法会丢掉什么——三十四个实验台各写一到三条，每条不超过 160 字，数据字段由课程包 schema 校验；技术报告 7.5 节把同一组问题写成了长例子，评委不必翻 PDF 才看到这些取舍。

预指导评语的逐条回应与范围边界写在 `docs/评语对照.md`：三句话各配「我们做了什么 / 在哪里能看到 / 还没做到哪里」，不靠话术盖过边界。

本地看页面：`npm run dev` 起 Vite（200 ms 内 ready），打开终端里那行地址。预览构建产物用 `npm run preview`。

从空目录到第一张图（Windows、Node v24.18.0，2026-12-07 复测）：`git clone` 5 s → `npm ci` 4 s → `npm run dev` 0.2 s；`npm run build` 2 s。**不要加 `--depth 1`**：仓库里几百个 tag 是「过程可复现」的凭据，浅克隆只拿到 1 个，`npm run check:docs` 会当场报「共几百处不符」（轮次表与 tag 数对不上），看着像代码坏了，其实是历史没拿全。

### 复现环境

| 项 | 要求 | 说明 |
| --- | --- | --- |
| Node | ≥ 24 | 低于 24 时 `node --test` 读不了测试文件的语法，`npm ci` 也装不上 |
| npm | 随 Node | 按 `package-lock.json` 装，不锁 npm 版本 |
| 浏览器 | 任一现代浏览器 | 全部计算在前端完成，不需要 MATLAB，不需要 GPU |
| 网络 | 只有首次装包需要 | 运行期只有「问一句助教」「拍一道题」与「助教朗读」会访问中转端点（模型讲解、识图与云端音色；断网自动退回本地），其余零请求 |

运行时依赖四个：`pdfjs-dist`（读 PDF 书签与正文取样）、`react` 与 `react-dom`（界面）、`tesseract.js`（本机 OCR）。开发依赖八个：`vite`、`typescript`、`oxlint`、`@vitejs/plugin-react`、`@tesseract.js-data/chi_sim` 与三个 `@types`。全部来自 npm 公开源，没有私有源、没有 git 依赖、没有 postinstall 下载。

### 环境变量模板

模板在 [`.env.example`](.env.example)。**当前一个都不用填**：`npm ci && npm run dev` 就能跑全部功能，不建 `.env` 也一样。答题链路的模型端点写在 [`public/answer-config.json`](public/answer-config.json)：仓库里填的是一个公开的转发地址（示例部署用），换自己的端点就在这个文件里改；本地调试也可以用 `.env.local` 里的 `VITE_ANSWER_ENDPOINT` 临时覆盖（`src/answer/provider.ts` 会读它）。密钥放在服务端转发层、不在仓库里；这个文件留空，答题模式退回内置四题。注意 Vite 只把 `VITE_` 开头的变量注入浏览器端，这类变量不能放密钥。

演示视频：[BV1RFsg6JEjT](https://www.bilibili.com/video/BV1RFsg6JEjT/)，除功能演示外含 2 分 05 秒的 AI 协同过程复现。另有一段半分钟的站内导览，首页一个小按钮点开就能看（带本机语音合成的旁白）：`tour/product-tour.mp4`。


页脚左下角常驻一个会走路的小人，点它就把助教叫出来。它只在页脚那一带走动，拖到哪儿就停在哪儿的浏览器里；系统开了「减少动态效果」时，它会安静站着不晃。

## 五、目录结构

```
comm-lab/
├── src/
│   ├── core/            纯计算：qam rng channel metrics ber curve conv convCurve dft ofdm missions customQuestion labQuestions commands
│   ├── course/          教材与课程视图（18 个文件）
│   │                    syllabus 章节表 · match 章节匹配 · sections 正文取样与覆盖
│   │                    chapterBody 正文抽取 · pdfText 文字层 · pdfOutline 书签
│   │                    ocr / outlineOcr / chapterOcr 本地识别 · concepts 概念锚点
│   │                    shelf / shelfDb / shelfStore 书架与 IndexedDB · presets 26 档参数
│   ├── answer/          答题模式（5 个文件）：provider 模型请求 · bank 内置题 · locate 题面定位
│   │                    presets 右栏跳转 · diagram 波形规格渲染
│   ├── content/         内容包引擎：engine 按 JSON 渲染 · packs 清单 · schema 校验 · audit 体检
│   ├── ui/              动效（2 个文件）：motion.ts 时长常量 · motion.css 过渡与焦点环
│   ├── labs/            页面与图表组件（课程视图、答题模式、四个实验台、各 Canvas 图）
│   └── App.tsx App.css index.css main.tsx compat.ts
├── tests/               Node test runner，当前 1318 条用例
├── docs/                技术报告、作品介绍、preview、视频脚本、图解、存档与对话索引
├── public/              七个内容包（`content/`，每包一个 course.json）、示例教材、OCR 资源、录音与短片
└── scripts/             check-docs.mjs · pack.mjs · 其他一次性脚本
```

### 加一门课要改什么

三步，都在数据层：①在 `public/content/` 下建一个目录，照着 `public/content/signals/course.json` 写一份（`params` 给滑块、`figure` 给曲线、`readouts` 给读数、`fail.when` 给「拖坏了」的条件）；②在 `public/content/index.json` 的 `packs` 里登记一行；③`npm test`——`tests/content-pack.test.ts` 会校验 schema、读数有限、反例必红、图能随参数移动。`src/` 一行不用改：页面上的滑块、曲线、读数全部由这份 JSON 驱动。

## 六、开发与提交约定

- 一个轮次一个 commit，说明写 `type(scope): 说明`；轮次不写在标题里（由 tag 标记）。纯文字校订单独成一轮，前缀用 `docs:`——`tests/commit-format.test.ts` 对 R192 之后的每条提交都校验前缀，写「不带前缀」会让回归立刻变红。
- 先写判据再写实现；判据被实测推翻就改判据并留下记录，不改数字迎合结论。
- 核心算法自写（QAM、信道、BER 统计、卷积码、Viterbi、64 点 DFT），不引通信库；界面与注释用中文。
- 测试只用 Node 内置的 `node --test` 与 `assert`，不引测试框架。

发布顺序固定：commit → `git tag -a R轮次` → `npm run check:docs`。`check:docs` 里有「轮次表行数 = `git tag -l` 行数」的断言，所以顺序反过来会假绿——R29 就因为先校验后打 tag 绿过一回。仓库公开在 GitHub（`240000000/comm-lab`），推送也有顺序：**先推 tag、后推 `main`**——Pages 工作流在 `main` 推送时才会 checkout 全部 tag，tag 还没到远端，`tests/commit-format.test.ts` 的「提交条数 = tag 数」会假红（有一轮踩过一次，代码本身没问题，重推 tag 后再跑就绿）；评审想看某一轮的代码与文档，`git show <tag>` 或按 `docs/rounds.md` 的对照表取即可。

## 七、已知限制

知识点交换有两端：命令行（`content:export --points` / `content:import --into`）和浏览器（包页「导出知识点包」下载 `commlab-points` 文件，首屏「导入」认同一种文件）。浏览器里没有 `--force`：同名包里同一点被本地改过时只提示、不写盘，要覆盖请回命令行。目标包在 `public/content/` 或浏览器本地存储里，现场没有网络也能演示，但换机器要先拷包。

- 纯扫描件没有书签也没有文字层时导不进来；有文字层的扫描件会走本地 OCR，慢一些但能用。
- 超过 250 MB 的 PDF 直接拒绝；加密或损坏的文件只提示，不会静默失败。
- 交互内容的深度不均：通信原理 13 章、167 个知识点，信号与系统 100 个、数字信号处理（程佩青）100 个、数字信号处理（换教材）100 个、电路分析 100 个、数字图像处理 100 个、MIT 6.003 100 个知识点。加一门课不用改 `src/`，缺的是内容不是框架。
- 代码按 MIT、内容按 CC BY 发布，第三方依赖的署名与隐私口径逐项写在 `docs/licenses.md`。

完整清单在 `#/limits`：分「现在能做什么」与「还在完善」两栏，每条都写明判据。

## 八、常见问题

| 现象 | 原因与处理 |
| --- | --- |
| 页面一片空白 | 多半是浏览器太旧（少了 `Map.prototype.getOrInsert` 这类新方法，`src/compat.ts` 已补丁）；仍有问题就开控制台看 `[pdf-pane]` 前缀的报错 |
| 线上直接打开 404 | 地址漏了 `/comm-lab/` 这一层；本地开发则是根路径，两者不一样 |
| `npm ci` 失败 | Node 低于 24 会装不上；`nvm use 24` 再试 |

## 九、验收证据

六份表，每一份都能用命令复跑出来，表里的数字由脚本从代码算，不手写：

| 表 | 回答什么问题 | 怎么复跑 |
| --- | --- | --- |
| `docs/criteria/R218-答案对齐表.md` | 每个题型的屏幕上，哪一行读数就是本题答案 | `npm test`（`tests/answer-audit.test.ts` 逐行对账） |
| `docs/criteria/R219-反例真页表.md` | 每个题型点「让它失效」之后，红在哪一行、结论怎么写 | `npm test`（`tests/fail-audit.test.ts`） |
| `docs/criteria/R220-真页冒烟.md` | 每个题型的真页能不能走完「默认不红 → 点失效变红 → 点回默认还原」 | `npm run smoke:pages`（先 `npm run build`） |
| `docs/criteria/R221-答案标注表.md` | 图上有没有把答案位置标出来；没标的写明为什么标不了 | `npm test`（`tests/marker-audit.test.ts`） |
| `docs/criteria/R227-覆盖总账.md` | 201 道题各自落在哪个模块，或者落在哪一类缺口 | `node scripts/gen-coverage-ledger.ts --check` |
| `docs/criteria/R298-反例体检.md` | 每个知识点默认档不红、反例档必红、反例档有读数标红 | `node scripts/gen-counter-audit.ts --check` |

覆盖表的逐题来源在 `docs/criteria/R185-习题覆盖.md`，缺口的分型判据在 `docs/criteria/R226-缺口分型.md`。

---

当前 1318 条用例，`npm run check:docs` 240 条断言 0 不符。许可与引用见仓库根目录 `LICENSE`。

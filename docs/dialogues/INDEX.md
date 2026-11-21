# 对话存档索引

一场对话一个文件，按轮次分节往后追加。每轮对应一个 commit 和一个 annotated tag，`git show R1` 可以直接看当轮的全部改动。

| 轮次 | 日期 | tag | 提交 | 这轮做了什么 |
| --- | --- | --- | --- | --- |
| R1 | 2026-10-26 | `R1` | `c2d04a0` | docs(process)：README 复现三段、无密钥模板、对话存档与 INDEX（5 文件 +284/−29） |
| R2 修正 | 2026-10-26 | —（不动 R1 tag） | `3be4d19` | fix(docs)：存档按对话原文更正 4 处措辞，不 amend、不重打 tag |
| R2 | 2026-10-26 | `R2` | `cab1754` | feat(route)：手写 hash 路由，首页四卡中 QAM 可点，QAM 页只有标题/说明/返回/占位 |
| R2 补录 | 2026-10-27 | — | `972ec1c` | fix(docs)：R2 节 AI 侧原文由用户落盘后逐字补入，替换「原文缺失」占位 |
| R3 | 2026-10-27 | `R3` | `bb24983` | feat(qam)：`src/core/qam.ts` 星座映射 + 21 条 node 自带测试 + 静态 16QAM 星座图（8 文件 +591/−14；此前两笔 `972ec1c`/`b5ac90a` 为存档与 hover 修正） |
| R4 | 2026-10-27 | `R4` | `c27b5c6` | feat(qam)：加噪链路（rng/channel/metrics/ber/curve 五个纯函数模块）、滑块与点云、BER/SER/EVM 读数、0–20 dB 误码率曲线，44 条测试（15 文件 +1427/−144） |
| R4 补漏 | 2026-10-27 | —（不打 tag） | `88bdacf` | fix：补上本表 R4 行、把收尾动作落成 `docs/round-checklist.md`、星座图 I/Q 标注压到云团之上 |
| R5 | 2026-10-27 | `R5` | `58eb41f` | feat(conv)：卷积码编码器（约束长度 3、7/5、补零）、硬判决与软判决两套 Viterbi、自由距离与纠错能力、12 比特四行短序列页、0–10 dB 三条线对照，68 条测试（12 文件 +1541/−13） |
| R6 | 2026-10-27 | `R6` | 见 `R6` tag | docs：首页「能调阶数」一句改口、`docs/preview.md`、`docs/video-script.md`、三张图入仓 `docs/images/`、README 补干净目录实测耗时（克隆 4.8 s、`npm ci` 2.6 s、`npm test` 0.6 s） |
| R7 | 2026-10-27 | `R7` | 见 `R7` tag | docs：preview 第六节「2 dB 差一个数量级」按实测重写为 4 dB 的 203 / 11，判据 ≥18→≥21、翻四位错位数 1→3、20 dB 补 EVM 9.99%，video-script 三处同类改口；并加「本文件对应 tag R7」一行 |
| R8 | 2026-10-27 | `R8` | 见 `R8` tag | docs：`preview.md` 去模板化改写（加粗 18→0、第五节六条并五段、第六节六条并三段），单次仿真 6 ms→5.1 ms；`video-script.md` 两处旧数字改为 R1–R8 与二十一条。本轮为文档校订，不新增对话存档 |
| R9 | 2026-10-27 | `R9` | 见 `R9` tag | feat：OFDM 实验台。`src/core/dft.ts`（按定义的 64 点 DFT/IDFT）、`src/core/ofdm.ts`（QPSK、IFFT、循环前缀、两径信道、频域判决与 EVM）、`OfdmPage` 与两个画布组件、`#/ofdm` 路由、14 条新测试（总计 82 条）。判据 5 的「有 CP 侧仍是 0」当场更正为「超 CP 后两侧都错」 |
| 文案校订 | 2026-10-27 | —（不打 tag） | `079e8bc` | 纯文字校订，不动功能：README 的「四个入口卡」「这一轮…」「十几秒」三处按实际改口、提交约定补纯文字例外条；首页 OFDM 与任务模式两张卡的 `desc` 加「待开始」。此前 `083f18c`（README 删掉还没做的 OFDM 说法）是用户自己改的 |

| R10 | 2026-10-27 | `R10` | 见 `R10` tag | feat：任务模式五道题与本地指令面板；新增 `src/core/missions.ts`（期望值由仿真函数现算、判分纯函数）、`src/core/commands.ts`（四条命令、噪声夹 0–20 dB）、`MissionPage`、`CommandPanel`，路由 `#/mission`；新增 23 条测试、总计 105 条；同轮把两份文档里写错的「还有 3 位没纠回来」改回实测的 1 位 |
| R11 | 2026-10-28 | `R11` | 见 `R11` tag | docs：技术文档 `docs/tech-report.md` 三章（意图控制五处坑、架构六条取舍、可复现含十行 tag 表与四步实测）；不动功能代码 |
| R12 | 2026-10-28 | `R12` | `820fecb` | docs(video)：`docs/shooting-list.md` 六段逐镜拍摄单（每镜写清时间、页面、参数、点哪、念什么），AI 协作段 125 秒按屏停 15/25/15/25/20/25；同轮把 `video-script.md` 里 R1–R11、105 条测试、5:30–6:30 三处旧说法同步（2 文件 +69/−4） |
| R13 | 2026-10-28 | `R13` | 见 `R13` tag | feat(qam)：阶数四档可切（BPSK / QPSK / 16QAM / 64QAM），换阶重算星座、三个读数与整条 0–20 dB 曲线、理论虚线；BPSK 理论改用精确式；64QAM 六位标签改点正上方居中、字号降一档；指令面板「换成 64QAM」真执行；新增 21 条测试、总计 126 条（21 文件 +481/−76，含 3 张截图） |
| R14 | 2026-10-28 | `R14` | 见 `R14` tag | feat(mission)：任务模式「你自己出题」——四档阶数、0–20 dB、按比特计的样本量，答案由本地仿真按比特截断现算，容差分「真值>0」与「真值=0」两种，判分后可存进 localStorage、刷新还在、可删除；新增 `src/core/customQuestion.ts` 与 20 条测试、总计 146 条（8 文件 +1502/−11） |
| R15 | 2026-10-28 | `R15` | `eec3785` | feat(mission)：三类出题（QAM 误码率 / 卷积错比特 / OFDM 错符号）与实验台参数回填，`src/core/labQuestions.ts` 现算真值，`#/qam?order=&snr=&bits=` 这类查询串把参数带到对应实验台并显示来源，「还原默认」静默清串；三页的数量参数改成控件、默认值不变；新增 18 条测试、总计 164 条（12 文件 +1342/−120） |
| R16 | 2026-10-28 | `R16` | `f405c69` | style(ui)：QAM 页读数与控件同屏，容器宽度统一到 1080，首页四卡改 2×2 并加序号与「进入 →」，状态词与版本徽章产品化（4 文件 +258/−55） |
| R16b | 2026-10-28 | `R16b` | `886041f` | style(ui)：OFDM 页两图一屏——时域波形与两张接收星座并排、CP 与延时压成一条横栏、读数在栏尾，说明折进「怎么读这两张图」（4 文件 +369/−96） |
| R16c | 2026-10-28 | `R16c` | `6beeb11` | style(ui)：卷积码页 12 位四行短序列与「翻位」「译码器」两组控件同屏，扫描曲线留在下方（3 文件 +100/−25） |
| R16d | 2026-10-28 | `R16d` | `202200c` | style(ui)：任务模式题卡层级拉开（题干 18px、指路 13px）、输入框与「判定」同行、结果落本题卡内，「你自己出题」区独立成块；单题判定不计入总分（3 文件 +288/−35） |
| R17 | 2026-10-28 | `R17` | `536dcd6` | feat(shorts)：QAM 页挂 42 秒原理短片，标题下按钮开全屏弹层放原生 video，`BASE_URL` 拼路径、Esc/遮罩/叉三种关闭、关后复位，文件缺失有兜底文案（7 文件 +382/−4，含 `public/shorts/qam-16qam.mp4`） |
| R18 | 2026-10-28 | `R18` | `e7e94b6` | feat(shorts)：短片入口通用化，`ShortFilm` 只收文件名与秒数，卷积码页接入 48 秒短片；秒数按文件实测写，不写设计值（9 文件 +42/−12） |
| R19 | 2026-10-28 | `R19` | `b1c6ca9` | feat(home)：首页动态星座背景，手写 canvas 2D 投影、1200 粒子（窄屏 600）、按帧率降级、`prefers-reduced-motion` 画静态、离开路由停 RAF（3 文件 +364/−6） |
| R20 | 2026-10-28 | `R20` | `bfe87a7` | feat(shorts)：OFDM 页接入 59 秒原理短片（4 文件 +13/−5） |
| R20b | 2026-10-28 | `R20b` | `4451107` | feat(shorts)：三条短片换带旁白版本，弹层里补一句「旁白由本机语音合成生成」（6 文件 +23） |
| R20c | 2026-10-28 | `R20c` | `6a0a974` | fix(shorts)：三条旁白换成同一音色的合成版，只换音频文件（3 文件，0 行代码改动） |
| R21 | 2026-10-28 | `R21` | `72d6b0a` | docs(images)：六张文档图按当前界面重截（同名同尺寸）、README/preview/video-script/shooting-list 四处指路校订，不动版式（11 文件 +69/−13） |
| R22 | 2026-10-29 | `R22` | `95f0d8b` | docs(trace)：补 R12 与 R15 的对话原文、INDEX 十三行、README 与 preview 改 171 条并补三条原理短片说明（5 文件） |
| R24 | 2026-10-31 | `R24` | 见 `R24` tag | ci(docs)：workflow 依次跑 `npm ci`/`npm test`/`npm run check:docs`/`npm run build`、node 22→24；新增 `scripts/check-docs.mjs`（68 条断言）与 `npm run check:docs`；preview/tech-report/README 数字按实测校正（8 文件） |
| R25 | 2026-10-31 | `R25` | 见 `R25` tag | docs(report)：3.5 轮次表补到 R24（29 行，五个补丁轮各写理由）、新增 3.4 三条原理短片（42/48/59 秒、1,697,865/435,941/1,004,666 字节）、加目录约 17 页；`check-docs` 增轮次表行数与 tag 名两条断言；checkout 设 `fetch-depth: 0` 以取到 tag（5 文件） |
| R26 | 2026-10-31 | `R26` | 见 `R26` tag | docs(report)：仓库补齐 7 条「表题：」、轮次表补 R26 与 31 个 tag/63 次提交；`check-docs` 增表题恰好 7 条、每张表紧贴表题、图片 3 条图题三条断言（4 文件） |
| R27 | 2026-11-07 | `R27` | `efb9cf1` | feat(course)：课程视图 `#/course`，左树 13 章、一屏五段，先落第 2/5/10 章；新增 `src/core/course.ts`、`CourseChart`、`CoursePage`，首页四卡不动（13 文件 +1,647/−35） |
| R28 | 2026-11-07 | `R28` | 见 `R28` tag | fix(course/docs)：第 9 章改名「数字信号的最佳接收」、一屏列改三态、课程视图 13×5 比对计入断言（68→133）；第 6 章眼图落地（α/信噪比/多径）；目录页码改从 PDF 的 Word 目录域读回（29 页） |
| R29 | 2026-11-07 | `R29` | 见 `R29` tag | fix(course/docs)：第 6 章加定时误差参数与 40 条淡迹线、ISI 补绝对值断言；1.6 手抄数字由 check-docs 复算（133→139）；交付 PDF 覆盖 E 盘（29 页、sha256 cd6bb9e2） |
| R30 | 2026-11-07 | `R30` | 见 `R30` tag | fix(course/docs)：第 6 章眼高改成按发送符号分簇（+1 簇 p2 − −1 簇 p98），20 dB 读 1.70、8 dB 0.90、反例 0.00；CI 动作升 v5，发布顺序写进 README |
| R31 | 2026-11-07 | `R31` | 见 `R31` tag | fix(course)：第 6 章判失败去掉 `snrDb <= 8` 硬阈值，结论按眼高 / 峰值 ISI / 误码率三条读数分支；8 dB（0.90）改判「还开着但收窄」，4 dB（0.30）才闭眼；BER hint 补「只计噪声、不含 ISI」 |
| R32 | 2026-11-07 | `R32` | 见 `R32` tag | feat(course)：课程视图第 7 章数字带通传输——四档调制误码率同画一张对数坐标，蒙特卡洛 20000 比特实测点；2PSK 相对 2FSK 少 3.01 dB，φ=45° 用 cos²φ 吃干净后增益 0.0 dB 标红 |
| R33 | 2026-11-07 | 会话 11 | 2ASK 改单极性 OOK：理论 Q(√γ)、幅度 2√γ、门限 √γ；8 dB 与 2FSK 同为 6.00e-3，增益 0.0 dB | docs/archive/2026-11-07-session-11.md |
| R34 | 2026-11-08 | 会话 12 | 课程视图第 8 章「新型数字带通调制」：方形 QAM 四档、谱效率 log₂M/(1+α)、M=4 退化成 2PSK、256QAM 失效档 | docs/archive/2026-11-08-session-12.md |
| R35 | 2026-11-08 | 会话 13 | 课程视图第 9 章「数字信号的最佳接收」：三种波形匹配滤波输出归一化同图、峰值信噪比恒为 10log10(2γ)、Δt=0.4 损失 4.44 dB；第 8 章疑问句「6 dB」改「几 dB」 | docs/archive/2026-11-08-session-13.md |
| R36 | 2026-11-08 | 会话 14 | 课程视图第 12 章「正交编码与伪随机序列」：m 序列自相关只有 1 与 −1/N，四档本原抽头现算周期 15/31/63/127；非本原抽头周期掉到 35、自相关 6 个值 | docs/archive/2026-11-08-session-14.md |
| R37 | 2026-11-08 | 会话 15 | 课程视图第 11 章「差错控制编码」：汉明码三档逐 e 全枚举，堆叠柱分正确纠回/误纠/静默；4 读数改 2×2 网格 | docs/archive/2026-11-08-session-15.md |
| R38 | 2026-11-08 | 会话 16 | 课程视图第 1 章「绪论」：信息量与熵同图（I 取稀罕一侧）、20 万样本实测平均信息量；第 11 章 e=0 柱补可见高度并加归属断言 | docs/archive/2026-11-08-session-16.md |
| R39 | 2026-11-08 | 会话 17 | 课程视图第 4 章「信道」：香农容量随带宽的对数曲线与 C∞ = 1.4427·S/N0 虚线，频谱效率 6.658→0.138 bit/s/Hz | docs/archive/2026-11-08-session-17.md |
| R40 | 2026-11-08 | 会话 18 | 课程视图第 3 章「随机过程」：白噪声/一阶低通/非平稳三档，时间平均挤在 ±4σ_T 带内即各态历经，非平稳带外 92% | docs/archive/2026-11-08-session-18.md |
| R41 | 2026-11-08 | 会话 19 | 课程视图第 13 章「同步原理」：一阶数字锁相环 θ(n+1)=θ(n)−K·sinθ(n)+σw，K=0.60 第 7 步进带、K=2.40 变号 60 次、K=0.05 60 步后还剩 0.1479；13 章闭环 | docs/archive/2026-11-08-session-19.md |
| R42 | 2026-11-08 | 会话 20 | 三处旧数按实测改正（变号 60 次、60 步后剩 0.1479、82 次提交里 35 次没打 tag）；技术报告新增第四章「意图控制五法」；PDF 重导 33→28 页 | docs/archive/2026-11-08-session-20.md |
| R43 | 2026-11-08 | 会话 21 | 定稿校对：第 439 行数字按 47 个 tag、82 次提交重算，第四章去掉没有出处的引语，第 13 行改成「目录域自动生成」，并补提交 R42 漏掉的存档旧数 | docs/archive/2026-11-08-session-21.md |
| R44 | 2026-11-08 | 会话 22 | 提交数改口径：正文那句「一共多少次提交」从 `git rev-list --count HEAD` 锚到 `git rev-list --count R43`，84 改 85，同句「36 次没打 tag」改 37、「R11 之后的 24 次」改 25；本轮未打 tag（只改文档里的提交数口径，改动由 R47 的 tag 一并覆盖）、轮次表不加行 | docs/archive/2026-11-08-session-22.md |
| R46 | 2026-11-08 | 会话 23 | 网盘作品包替换预检（不打包不上传）：旧包 89 文件 / 12 目录、无 dist 无 node_modules 无 .git 无 LICENSE，结构是「一个 `comm-lab/` 源码目录 + 两份 PDF + 提交说明」；逐文件比对 25 一致 / 61 变 / 21 新增；技术报告 27→28 页必换，作品介绍 8 页字节与本地同源、数字仍是 171 条必重做；`提交说明.txt` 里 31 tag / 171 测试 / 68 断言全为旧值（该轮只做只读预检、没有产码改动，未打 tag；结论留在存档里）| docs/archive/2026-11-08-session-23.md |
| R47 | 2026-11-08 | 会话 24 | 重建作品介绍：新建 `docs/works-intro.md`（旧八页骨架 + 新增「课程视图」一节，13 章、一屏五段、能调出一个反例才算仿真），九类数字全部由 check-docs 现算；check-docs 加 11 条规则 19 个比对值，断言 139→158；导出作品介绍 PDF 8 页 832,450 字节 | docs/archive/2026-11-08-session-24.md |
| R48 | 2026-11-08 | 会话 25 | 删掉技术报告里跟着 tag 走的自指数字（「这张表 N 行」「一共 N 个 tag」），check-docs 加 5 种写法扫描（断言 158→163），技术报告 PDF 整链重导 28→29 页 | docs/archive/2026-11-08-session-25.md |
| R49 | 2026-11-08 | 会话 26 | 作品介绍的版本锚点改成冻结快照：删掉会漂的 tag 总数、只锚 R48；check-docs 把「tag 数相等」换成「tag 名必须真实存在 + 不许写漂的总数」，断言 163→165；作品介绍 PDF 重导 8 页 833,170 字节 | docs/archive/2026-11-08-session-26.md |
| R50 | 2026-11-08 | 会话 27 | 打包变成一条命令：`docs/提交说明.md` 只写六个占位符、`scripts/pack.mjs` 用 `git archive` 打源码再把两份 PDF 与说明补到包根并当场解压自检，check-docs 加 7 条守门（断言 165→172）；试打包放临时目录，旧 R26 包未碰 | docs/archive/2026-11-08-session-27.md |
| R51 | 2026-11-08 | 会话 28 | 「不动历史」改成分档口径：已推送的一律不动、错了补一笔 fix；同一轮内还没 push 的 amend 不算改写历史，但存档要写明改了几次、为什么改（R50 就是这种）；段末落一句「打包实数记在下一轮存档」；技术报告 PDF 重导仍 29 页 | docs/archive/2026-11-08-session-28.md |
| R52 | 2026-11-08 | 会话 29 | 滑块与数值框：`useRafValue` 合帧、`ParamSlider` 一体组件（草稿/夹紧/step 对齐/回退）、六图 canvas 只在尺寸真变时重分配；与 R51 逐字对照 0 处不符 | docs/archive/2026-11-08-session-29.md |
| R53 | 2026-11-08 | 会话 30 | 课程视图：`CourseChart` 的 `clientWidth` 改由 `ResizeObserver` 缓存进 ref、不再每帧读布局；`Control`/`ChapterScreen`/`CourseTree` 包 `memo`、`onChange` 用 `useCallback` 收窄重渲染面；13 章逐档读数比对 mismatches 0（该轮提交了 `16722da` 未打 tag，属历史遗留；改动后来随 R55 的发布线进入 main）| docs/archive/2026-11-08-session-30.md |
| R54 | 2026-11-08 | 会话 31 | 课程视图图例从 canvas 里搬出来：删掉绘图区内部写死 112 像素的图例块，改由 `CourseLegend` 在画布下方画一行会换行的网页元素；13 章图例均在画布外、容器与文字零溢出、读数 0 处不符 | docs/archive/2026-11-08-session-31.md |
| R55 | 2026-11-08 | 会话 32 | 课程视图第 1 章单次信息量改回 −log2 p（原先是 −log2 min(p, 1−p)，p=0.99 与 0.01 都得到 6.64 bit）；失效判据改成 I < H，不再用 p ≥ 0.9 的硬阈值，结论三段重写；第 1 章改用显式刻度 0.01/0.25/0.5/0.75/0.99 与 0/2/4/6、轴顶锁到 7.2；测试 225→227 | docs/archive/2026-11-08-session-32.md |
| R56 | 2026-11-08 | 会话 33 | 图表一致性修复：第 10 章量化判据改相对差 2%、量化器留半个台阶余量（四位 25.31→25.77 dB，三档全过），A 律档改比同位数均匀实测；第 5 章 FM 制度增益 1.5β²(β+1)→3β²/(2π)（β=1、25 dB 输入输出 21.8 dB）、带宽 warn 双向、结论句按实测比值写、门限拐点按 β 移位；第 2 章功率档同报 R(0)=1.5 与 R(0)/T=0.1875；测试 227→234 | docs/archive/2026-11-08-session-33.md |
| R57 | 2026-11-08 | 会话 34 | 只改一个物理量：第 5 章 FM 制度增益由 3β²/(2π) 改回 3β²(β+1)（R56 那条是验收方目标数给错导致的回归）；β=0.5/1/2/3、25 dB 输入下输出 25.5 / 32.8 / 40.6 / 45.3 dB，β=2 低输入四档仍全判红；其余 12 章、AM/DSB/SSB 三条增益、带宽结论句与门限模型未动 |
| R58 | 2026-11-08 | 会话 35 | 课程视图滑块拖动不再跟 React 抢：`ParamSlider` 拖动期间改非受控（`defaultValue` + `ref`，`draggingRef` 挡住回写），`CoursePage` 拆出 `params` 与 `committed`，新增 `dragCommit.ts` 把拖动事件隔帧节流、松手用最后值全精度补算；有头 Edge + CDP 量第 6 章 90 步拖动：p95 20.8→7.2 ms、长任务 0→0 条、dpr 1.25；测试 234→237 | docs/archive/2026-11-08-session-35.md |
| R59 | 2026-11-08 | 会话 36 | 课程视图图例搬到画布上方，新增 `legendRows()` 纯函数（每行几条、共几行可断言，单条超宽不截字）；13 章几何实测不遮不重、画布高度仍 320，360 宽下第 6 章两行；测试 237→241 | docs/archive/2026-11-08-session-36.md |
| R60 | 2026-11-08 | 会话 37 | 两份 PDF 按 `prep_md.py` → `md2docx.py` → `post.py` → `topdf.ps1` 整链重导追上 Markdown，两份副本同 sha256；`check-docs` 加第 5 章 FM 两条断言（失效档 -0.3 dB 与四档 25.5 / 32.8 / 40.6 / 45.3 dB，容差 0.1，172→177 条）；更正 R52 存档「`canvas.width` 0 命中」为 2 处；新增 `docs/criteria/R52-visual-regression.md` | docs/archive/2026-11-08-session-37.md |
| R61 | 2026-11-08 | 会话 38 | 技术报告封面的「对应提交」与「日期」改为取 tag 所指的 commit（`describe --tags` → `rev-list -n 1` → `log -1 --format=%ad`），不再取 HEAD、不再写死 2026-10-31；整链重导后仍 30 页 | docs/archive/2026-11-08-session-38.md |
| R62 | 2026-11-09 | 会话 39 | 第 2 章功率档实线也除窗长 T、读数拆两行报「图上 R(0)/T = 0.1875」与「原始峰 R(0) = 1.5000」；反例换成第三档「错用幅度谱」（`|X|` 当功率谱反变换，对偶偏差 9.47e-1），`failPreset` 改指 `kind: 2`；另 12 章读数一处分不差 | docs/archive/2026-11-09-session-39.md |
| R63 | 2026-11-09 | `R63` | `308ceb2` | 第 2 章相关峰宽度改报半高全宽（0.22 / 0.75 / 0.97 → 0.50 / 1.50 / 2.00 ms），反例档首行读数不再冒充自相关 |
| R64 | 2026-11-09 | `R64` | `9d4eeb1` | 横轴刻度改走 nice step、0 必落刻度、贴边文字夹进画布；反例档第二行标签改「原始 曲线峰值」 |
| R66 | 2026-11-10 | `R66` | `b3bfb35` | 教材目录抽成 `syllabus.ts`、章名到主题抽成 `match.ts`（20 条外来章名 10 条命中、10 条诚实返回 null），测试 245→251 |
| R67 | 2026-11-10 | `R67` | `3d26a15` | PDF 书签解析层 `pdfOutline.ts` 加探针脚本，真书 484 页 / 296 条书签 / 13 章页码全对；pdf.js 落独立 chunk |
| R68 | 2026-11-10 | `R68` | `91cb627` | 课程视图支持导入 PDF 教材（预览 → 用这本书 → 恢复默认），文字层兜底与 worker 配置一并补齐 |
| R69 | 2026-11-10 | `R69` | `52139e9` | 第 5/6/7 章名改回教材全称、第 13 章补来源说明；首页左下角加一条 3D 曲线 |
| R70 | 2026-11-10 | `R70` | `cbdf4c7` | 首页曲线改成等半径竖螺旋、宽度按留白算、换紫色加外发光，四张卡逐像素不变 |
| R71 | 2026-11-10 | `R71` | `ffd1d49` | 第 5 章图上叠按输出信噪比标定的噪声（σ = 10^(−outSnr/20)），三个读数逐字未变 |
| R72 | 2026-11-10 | `R72` | `c40ea2f` | 第 5 章结论句按图上噪声分三档（σ 门槛 0.15 / 0.5），hint 同口径 |
| R73 | 2026-11-11 | `R73` | `432c304` | 第 12 章拖 τ 出竖参考线、新增「当前延迟 τ 的 R(τ)」与「序列前 8 位」；第 8 章名改全称 |
| R74 | 2026-11-11 | `R74` | `54c955d` | 第 10 章画真抽样-量化-零阶保持阶梯、第 9 章失配曲线标成虚线，13 章读数零改动 |
| R75 | 2026-11-11 | `R75` | `f714e54` | niceTicks 五条边界单测、INDEX 补 R63/R64/R66–R74 十一行、`.gitignore` 收「评语.txt」；测试 283→288 |
| R76 | 2026-11-11 | `R76` | `72f6f61` | INDEX 收口（末尾「下一轮」段换当前进度，R44/R46/R53 标「未打 tag」）；作品包空跑 175 条目 9.6 MB，与旧包逐项对照 |
| R77 | 2026-11-11 | `R77` | `a2df37f` | 首页左下曲线换成三维眼图瀑布（`eyePoints.ts` + `HomeParticles.tsx`），四张卡内芯逐字节不变；测试 288→290 |
| R78 | 2026-11-11 | `R78` | `ce4daae` | 首页粒子叠第二种形态（谱线），12 秒一轮在眼图与谱线间插值，`formAt` 纯函数；测试 290→300 |
| R79 | 2026-11-11 | `R79` | `213ea56` | 技术报告补四处、删 13 章逐章复述换一句桥接，正文净 −58 字；check-docs 用固定措辞钉住 5 个关键数 |
| R80 | 2026-11-11 | `R80` | `9726feb` | 技术报告 PDF 34→29 页：压描述列宽、表版式改 8.5pt/1.0/0pt，页数进 ≤30 的安全区 |
| R81 | 2026-11-11 | `R81` | `291e838` | 第 2 章能量/功率两档真正分开：功率档改周期脉冲串、自相关按周期重复，读数分「能量 / 平均功率」；测试 300→304 |
| R82 | 2026-11-11 | `R82` | `dc13a7f` | 教材导入改主入口：匹配器返回命中词、内存书架、导入先出账单、课程页加教材栏；真书 13/13、靶子书 2/9；测试 304→312 |
| R83 | 2026-11-11 | `R83` | 本条提交 | 第 7 章 2DPSK 判决量改复相关（4/6/8 dB 实测/理论 1.02/0.99/0.88）、2FSK 不再被相位误差判死；第 5 章 FM 消息归一化到导数峰值 1、相位乘 β·fm，β 就是调频指数；测试 312→315 |
| R84 | 2026-11-11 | `R84` | 本条提交 | 第 1 章「反例」重新设计：新增「计算口径」两档，失效只由口径触发、任何合法 p 都不判红；第 3 章非平稳档理论均值改报末时刻期望 0.200、±4σ_T 带心随它走，带外仍 92.0 %；第 9 章补「采样点信噪比」11.0 / 9.1 / 6.6 dB；测试 315→321 |
| R85 | 2026-11-11 | `R85` | 本条提交 | 课程视图放大：`.course` 放宽到 `min(1360px, 100% - 48px)`、只放宽它不动共用的 `.lab`；画布高度由宽度现算（`chartHeightFor`，1280 下 924×388、1920 下 1052×442）；左树 264px、问句与读数 21px；首页遮掉 hero 画布后逐字节相同；测试 321→325 |
| R86 | 2026-11-11 | `R86` | 本条提交 | 第 1 章错档那句「差 N 倍」改成分档说比值（`infoGapText`）：大于时「是平均的 X 倍」、小于时「只有平均的 Y%，反过来 Z 倍」、p=0.5 两数相等时说「恰好同一个数，错在这一档看不出来」；删掉把方向抹平的 `max(比值)` 断言，补四条方向断言与一条文案一致断言；测试 325→326 |
| R87 | 2026-11-11 | `R87` | 本条提交 | 首页拆「默认模式 / 扩展模式」两段：默认模式四张卡 JSX 与 `modules` 原样、只包条件渲染；扩展面板三样＝教材栏、课程视图入口卡、「只读目录不读正文、不上传不落盘」；粒子图只留左下角一团（60 条迹全画、3000 点不翻倍、右半区零像素）；`.textbook-bar` 宽度对齐 `min(1360px, 100% - 48px)`；13 章读数与 R86 逐字相同 |
| R88 | 2026-11-11 | `R88` | 本条提交 | 删掉 hero 里重复的「课程视图 →」入口（`#/course` 由扩展模式入口卡到达，`#/course` 链接仍在），源码仓库链接保留；README 补齐两种模式、`src/course/` 四个文件、教材导入四步与「已知边界」三条；课程视图画布加 `role="img"` 与动态 `aria-label`（`chartLabel` 纯函数 + 三条单测）；测试 326→329 |
| R89 | 2026-11-11 | `R89` | 本条提交 | 删掉 hero 里重复的「课程视图 →」入口（R88 已删，本轮核实为空）；书架提到 `src/course/shelfStore.ts`（`useSyncExternalStore`，`{ books, activeId }`，纯内存），首页与课程视图读同一份；扩展面板拆 `ShelfPanel` 与 `ModulePanel`（书架一行一本、模块四列：章 / 书上原字标题 / 命中词 / 状态，不可玩灰显「暂无仿真」）；导入走真 file input 与四条失败分支；测试 329→335 |
| R90 | 2026-11-12 | `R90` | 本条提交 | 匹配粒度从章名降到节名：`pdfOutline` 吐三级书签（`depth` 0/1/2，扁平书签按标题编号归章）、`sections.ts` 按节投票（≥2 票认章、平票章号小者得、不够 2 票退回章名）、`evidenceOf` 印出触发节名；通信原理 296 条书签命中 144 条、13 章 `topicId` 仍逐条 1–13；带节合成书可玩 0→3；测试 335→343 |
| R91 | 2026-11-12 | `R91` | 本条提交 | 技术报告补四块（周期脉冲串、教材导入升级、首页两模式、判据修复），新增三张截图并更新配图说明，CJK 净增 209 字 |
| R92 | 2026-11-12 | `R92` | 本条提交 | 理论曲线断笔不再夹平（BPSK 10.75 dB、QPSK 13.75 dB 起断，16QAM/64QAM 20 dB 内不到下沿）；横轴刻度改用 `niceTicks`（0.5 dB 步长也有 4 根以上）；第 13 章 σ>0 报理论稳态残余 σ/√(2K−K²)、判据分四档；测试 343→347 |
| R93 | 2026-11-12 | `R93` | 本条提交 | 书架搬进 IndexedDB（`src/course/shelfDb.ts` 三个 store，目录与原件分开；`shelfStore.ts` 先改内存再落盘、失败不回滚，刷新回上次那本）；原文件先问空间再要 persist，三类异常降级成只存目录并印错误原文；面板四种状态 + 「导入时同时保存原文件」开关；测试 347→352 |
| R94 | 2026-11-12 | `R94` | 本条提交 | 技术报告重导压页：2.2 补 R92 两件事（理论线被 `Math.max` 夹在下沿、横轴刻度靠取模筛点）与第 13 章 σ/√(2K−K²)，1.6 补 R93 三个取舍；两张首页截图用 ffmpeg 等高 hstack 拼成一张「图 5」（左默认、右扩展），卷积码短序列图按 6.5 cm 单排（14 cm 排出来 23.3 cm 比正文区还高，Word 整张推到下一页留下孤图页）；`post.py` 正文行距 1.35→1.30、段后 3→2 磅；33 页压到 30 页，正文事实一处未删 |
| R95 | 2026-11-12 | `R95` | 本条提交 | 五章死滑块一次结清：第 8 章 `shootQam` 加升余弦成型 + 固定 0.03T 采样偏差（复用 `raisedCosine`，α 才真的进链路）、第 9 章给选中波形叠接收噪声实现（σ=10^(−snrDb/20)）、第 10 章主图换成只在采样时刻取的量化误差（纵轴 ±0.05）、第 11 章加 `markerX` 竖虚线并高亮当前柱、第 12 章加 `xRange`/`yRange`、x 轴固定 [0,127]、`initOpt` 换 `taps`；新增 `tests/course-sliders.test.ts` 守卫死滑块，检查 39 个滑块、白名单只有第 1 章 `sample` 一条 |
| R96 | 2026-11-12 | `R96` | 本条提交 | 扩展面板改造：删「05 课程视图 · 13 章」入口卡与面板注脚（承诺句整段挪到书架底部），进课程视图唯一入口改成点书架上的书（行内「进入 →」、`aria-label` 写「进入《书名》的课程视图」、`onPick` 先 `setActive` 再改 hash，路由不动）；功能模块表四列改两列「功能 / 状态」，行轴固定 13 个功能名，`coverageOf(book)` 纯函数（`topicId` 对上且 `isPlayable` 才算覆盖）、命中词进 `title`、未涉及行淡但可点、表底现算覆盖数与未识别章数；第 10 章 series 名改「抽样时刻量化误差（N bit）」；README 四处改事实；测试 354→357 |
| R97 | 2026-11-12 | `R97` | 本条提交 | 图表轮六件事：第 8 章撤掉人造 ISI、横轴改 C/N（α=0.05→0.9 同一星座平移 2.58 dB，四档绝对值 2.80/5.81/7.57/8.82 → 0.22/3.23/4.99/6.24 dB），读数仍按 Eb/N0；第 10 章恢复「原信号 s(t)」与「抽样重建（n bit，零阶保持）」两条阶梯、只画前 8 个抽样间隔、位数范围改 3…12；第 12 章画两个周期、τ=0 与 τ=N 都顶到 1、柱顶加圆点；第 9 章改名「含噪匹配滤波输出」；第 3 章空序列不进图例（`legendItems` 一处判据两处用）；第 13/6/7 章补参数默认值；测试 357→359 |
| R98 | 2026-11-12 | `R98` | 本条提交 | 第 8 章读数补双口径：参数标签写「Eb/N0（按它取值，图上按 C/N 展开）」，三条读数说明末尾现算「按 Eb/N0 取值：Eb/N0 12.0 dB，图上折算 C/N 16.7 dB」，结论补滚降代价 log₂M/(1+α)；技术报告插入「三章的图怎么读」三段（第 8/10/12 章）；轮次表 98 行描述压到 ≤26 字，PDF 31→29 页 |
| R99 | 2026-11-13 | `R99` | 本条提交 | 深度实验台入口抽成 `CourseLabs` 组件、ChapterScreen 与 TodoScreen 共用——第 4/8/11 章三台终于点得到，点第 8 章入口真跳到 `#/qam`；教材栏文案改成与 IndexedDB 实现一致的实话（目录存本机浏览器、原文件按开关存不存、都不上传、刷新仍是上次那本）；新增 `tests/courseLabs.test.ts` 三条守卫（1.6 表映射 4/8/11 ↔ `#/ofdm`/`#/qam`/`#/conv`）；测试 359→362 |
| R100 | 2026-11-13 | `R100` | 本条提交 | 作品介绍与报告口径对齐：测试 241 条 / 16 文件改成 362 条 / 32 文件，四档 EVM 改写成实测区间 25.18–25.35%，截图图注改成读数条同源的 610 / 20,000；`check:docs` 补四条守卫（词序、文件数、EVM 区间、图注），177→182；两份 PDF 重导（8 页 / 29 页） |
| R101 | 2026-11-13 | `R101` | 本条提交 | 第 12 章：τ 加 `maxFor` 跟 N 走（28/60/124/252，非本原 68）、`yTicks` 改 `yRange`（非本原下探 −0.66 包住 −0.6）、参考线只留数值、x 刻度过滤到 `xRange`、周期读数改口径；当前柱改圆点+高亮圈，虚线仍在画布内；测试仍 362 |
| R102 | 2026-11-13 | `R102` | 本条提交 | 第 12 章平底线留白按数据跨度算：`yLow = dataMin − 0.08 × (1 − dataMin)`、上界 1.06，本原 n=7 / n=4 / 非本原三档留白肉眼可见；补三条守卫（8 组取 `maxFor` 上限不抛错、13 章全参数扫描无 NaN/Infinity、`maxFor` 恒等式 2×周期−2），测试 362→365，check:docs 10 处数字随之改 |
| R103 | 2026-11-13 | `R103` | 本条提交 | 两份 PDF 重导：报告 29 页 / 介绍 8 页，数字跟到 365 条测试；第 12 章纵轴口径按实现改准（τ 上限 2×实际周期−2、下界按数据跨度留白），轮次表 103 行 = 103 tag |
| R108 | 2026-11-14 | `R108` | 本条提交 | 扫描件逐章正文 OCR：稳定 bookId、目录页扩到 20 页、章首页节号定章、证据行可跳页；测试 383→396、文件 36→37 |
| R107 | 2026-11-13 | `R107` | 本条提交 | OCR 读目录建书：本地 tesseract 引擎、前 12 页找目录、确认表可改页码、失败退手动；资源 15.1 MB 进 public，主包 tesseract 0；测试 378→383、文件 35→36 |
| R106 | 2026-11-13 | `R106` | 本条提交 | 原件身份错配：pdfs 记录存 `pdfMeta`（numPages + 首页 80 字），`loadDoc` 页数不符返回 mismatch；默认书拒绝写原件；书架与侧栏都有「清除原件」；测试 374→378、文档 12 处数字跟随；五张验收截图（默认无原件 / 真 PDF 看书 / mismatch / 清除后 / 书架状态） |
| R105 | 2026-11-13 | `R105` | 本条提交 | 课程视图同屏看书：PDF 侧栏、章到页自动翻页、单次解析；测试 367→374，构建 +6.44 kB |
| R104 | 2026-11-13 | `R104` | 本条提交 | L1 全文抽取与切节：29 页 / 32,639 字符 / 22 节（无书签走正则）；13 个实验概念词打分全部命中；`tests/pdfText.test.ts` 夹具缺失时 skip；测试 365→367、文档 12 处数字跟随；存档落 session-77（用户写的 session-73 已被 R100 占用） |

## 约定

- 存档文件里的对话照录原话，不改写、不归纳、不润色；拿不到原文的段落标「原文缺失」，不补写。
- 文件清单从 `git diff --cached --stat` 的真实输出粘贴，与提交后 `git show --stat HEAD` 一致。
- 命令输出、验收结果留在对话记录里，不进存档。
- 每轮一个 commit、一个 annotated tag，提交信息带 `[Rn]`；tag 与 commit 一起推：`git push --tags`。
- 纯文字校订（只改文档措辞、不动功能）例外：单个提交、一句中文、不打 tag、不带 `[Rn]`。
- 每轮收尾照着 [`../round-checklist.md`](../round-checklist.md) 走一遍；其中「补这张表」是固定项，此前漏过两次。

## 上下文压缩记录

**日期** 2026-10-28　**压缩时 HEAD** `975aa0f`（annotated tag `R11`，工作区干净）。压缩只作用于对话上下文；`docs/dialogues/2026-10-26-session-02.md` 一字未动，逐字原文仍按轮次完整留在那里。

### 还记着的关键结论

- R1 `c2d04a0`（`R1`）：README 十分钟复现三段、`.env.example` 明写不需要密钥、`npm test` 走 `node --test`。判据改过一次：没有测试文件时 `npm test` 是空跑 exit 0，不是会红，于是改成「测试数 ≥21 且 fail=0」。
- R2 `cab1754`（`R2`）：手写 hash 路由，`#/` 与 `#/qam` 可用、刷新不丢；另有一次不打 tag 的存档更正 `3be4d19`。
- R3 `bb24983`（`R3`）：`src/core/qam.ts` 星座映射 + 21 条测试 + 静态 16QAM 图（按 devicePixelRatio 放大再缩回）。
- R4 `c27b5c6`（`R4`）：加噪链路五个纯函数模块（`rng`/`channel`/`metrics`/`ber`/`curve`）、点云与三个读数、0–20 dB 曲线，44 条测试。0 dB BER 2.86e-1（22,916/80,000）、12 dB 2.91e-2（2,331/80,000）、20 dB 0/80,000（画空心圈，不写 1e-5）；SER 0 dB 7.41e-1（14,811/20,000）、12 dB 1.13e-1（2,262/20,000）；EVM 99.62% / 25.18%。21 个点 × 20,000 符号扫一遍 60.3 ms。
- R5 `58eb41f`（`R5`）：卷积码（约束长度 3、生成多项式 7 与 5、末尾补零）、硬判决与软判决两套独立译码器、`dfree = 5` 由 `freeDistance()` 搜出、纠错能力 2，68 条测试。4 dB 硬判决错 203、软判决错 11。
- R6 `0170d70`（`R6`）：首页「能调阶数」改口、`docs/preview.md`、`docs/video-script.md`、三张图入仓；干净目录实测 clone 4.8 s、`npm ci` 2.6 s、`npm test` 0.6 s。
- R7 `34f973e`（`R7`）：「差一个数量级」改成按 4 dB 说（硬 203 / 软 11，18.45 倍）；同轮把「翻四位还剩 1 位」错改成「3 位」——错因是跟着旧结论改，不是算错。
- R8 `143dd36`（`R8`）：preview 去模板化（加粗 18→0），单次仿真 6 ms 改为 5.1 ms。
- R9 `d237dd0`（`R9`）：OFDM。`src/core/dft.ts`（按定义 O(N²) 的 64 点 DFT/IDFT，94 行，`dft` 在 `:39`、`idft` 在 `:68`）、`src/core/ofdm.ts`（`ECHO_AMPLITUDE = 0.5` 在 `:26`、`decideQpsk` `:41`、`channel` `:109`）、两径信道、CP 0–24、82 条测试。delay 21 时两侧都错：有 CP 111/12,800、无 CP 511/12,800。
- R10 `a6192fb`（`R10`）：任务模式五题（期望值由仿真现算 0.0291375 / 5 / 1，5/5 与 0/5 两个边界有测）与本地指令面板（四条命令、噪声夹 0–20 dB、阶数输入明确拒绝，见 `src/core/commands.ts:57`），105 条测试；同轮把文档里的「3 位」改回实测的 1 位。
- R11 `975aa0f`（`R11`）：`docs/tech-report.md` 三章，324 行、约 9000 汉字、3 图 5 表。两处与说法不符已标注：tag 实际 10 个、`docs/images` 只有 3 张图。

判据里被否掉或改掉的三条：

1. 「没有测试文件时 `npm test` 会红」——实测为空跑 exit 0，判据改为「测试数 ≥21 且 fail=0」。
2. 「延时取 8 或 16」——等幅两径在这些延时上会把部分子载波完全抵消、接收点落原点、QPSK 判决成平局；改成 5 / 9 / 21 / 33 这类跟 64 除不尽的延时，延时径幅度定 0.5（0.9 时出现有 CP 侧 1040 个符号错）。
3. 「超过 CP 之后有 CP 一侧仍然不出错」——CP 只挡住落在前缀里的那截拖尾，超过之后两侧都错，页面读数与说明都按此改。

### 决定不记的

来回确认的语气与重复解释；被否掉的实现细节（先用统一复增益归一 EVM、先把时域只传实部的那两版实现，只保留「为什么错、最后怎么改」）；命令的原始输出与中途报错（Actions 轮询、push 被 reset 两次、Edge headless 参数调试、`spawn EINVAL` 之类）；截图时临时改默认值的具体补丁。这些结果已经在提交、文档与三张图里。

### 下一轮接着做
R108 之后：轮次表 108 行 = 108 个 tag，`check:docs` 0 处不符，测试 396 条、37 个测试文件；两份 PDF 仍是 R103 版（365 条 / 32 个文件），按指示未重导。扫描件链路：`stableBookId`（文件名+字节数+前 4KB 的 sha256 前 16 位）、`findTocPage` 上限 20 页且前 4 页早退、`parseTocChapters` 按 N.1 节号跨页定章（第 N 章 / 任意 N.M 兜底、页码单调守卫）、`chapterOcr.ts` 逐章首页 OCR 用节号一票定章 + 词频兜底，界面「扫描版 · 正文已识别 n/13 章」，证据行「翻到第 N 页」。验收 A 13/13 章、B `?noOutline=1` 认出 13 章（第 4 章页码留空可手填）。

### R138 · 首页背景改浅底，面板去重复徽章

- `src/labs/HomeBackdrop.tsx` 五行：TEAL/AMBER/BG/fillStyle/lineAlpha 改浅底；`src/labs/ModulePanel.tsx`：body 不出徽章、档位按钮固定「默认 / 对照」。
- 判据：grep `0b0f14\|11, 15, 20` = 0；首页 h1 `rgb(26,26,26)` 56px 压在 `rgb(250,250,249)` 上；面板 13 绿点、0 个「正文命中」；453 pass、check:docs 0 不符、138 行 = 138 tag。

下一步：11/15 中午前定稿主视频（补课程视图 06 眼图 / 11 汉明码 / 13 锁相环三屏，B 站换视频 BV 不变）；11/16 用 `node scripts/pack.mjs` 出正式包替换网盘 R26 包；课程视图之后可做的两件：把 PDF 预览的「翻到第 N 页」在无原件时改为提示导入、把 OCR 证据写进作品介绍。

轮次表 109 行 = 109 个 tag，`check:docs` 182 条断言 0 处不符，测试 401 条、37 个测试文件；两份 PDF 仍是 R103 版（365 条 / 32 个文件），按指示未重导。第 12 章非本原抽头换成真正锁进短循环的四组（n=4 `[1,2,3,4]`、n=5 `[1,5]`、n=6 `[1,2,3,4,5,6]`、n=7 `[1,3,4,7]`），周期读数 5/21/7/35，参考线与 guides 标签改 `−1/p`；n=5/n=7 的自相关取值变成 4/6 个，n=4/n=6 的短循环仍只有 1 与 +1/p 两个值（周期 5 的循环只有一位 0，循环自相关与起点无关，穷举 n=4 全部抽头也只有这一组给周期 5），所以测试断言的是实测 `[2,4,2,6]`，教学点落在「旁瓣不再等于 −1/p」。课程视图把逐章识别结果写进 ocr store（`scan:<bookId>`），清掉原件后再进课程视图，证据行仍能说「书上这一节在第 32 页」，「翻到第 N 页」变禁用并跟一行黄字提示。下一步：11/15 中午前定稿主视频（补 06 眼图 / 11 汉明码 / 13 锁相环三屏，B 站换视频 BV 不变）；11/16 用 `node scripts/pack.mjs` 出正式包替换网盘 R26；R110 按新数字重导两份 PDF。

R110：轮次表 110 行 = 110 个 tag，`check:docs` 182 条断言 0 处不符，测试 401 条、37 个测试文件，构建 `428.99 kB / gzip 142.81 kB`。第 12 章非本原档的两条反例换成 1+x²+x⁴=(x²+x+1)² 与 1+x³+x⁶：四档周期 6 / 21 / 9 / 35，自相关取值个数 3 / 4 / 4 / 6，「非本原档 y 值多于 2」这条判据终于在本原性之外也站得住。criteria 写在归档 session-81。

R111：只动文档与 PDF。第二章末尾加 `### 2.7 教材原件：同屏、识别、降级`（去空白 504 字，四段：6:4 同屏与 pdf.js viewport、原件身份 numPages + 首页 80 字、数字版聚行切节与概念词打分、扫描版书签即目录 + 逐章首页 OCR 与「十二中一填」）；轮次表加 R111 行、八行超 26 字的描述列压到 ≤26；删 1.6 两段重复来历、压 3.6 四处句子；报告 30 页 / 19303 词，介绍 9 页 / 4449 词；两份 PDF 同落 `_report` 与 `E:\work\pdf\AI` 且字节相同。轮次表 111 行 = 111 个 tag，测试 401 条、37 个测试文件，构建 428.99 kB / gzip 142.81 kB，`check:docs` 182 条断言 0 处不符。

R112：书栏失败提示可读可选。真因两条——`keepPdf` 默认 false 时导入只存目录，`hasPdf` 为假，`.pdf-pane` 根本不渲染，右栏只剩一行灰字；真报错时 `.pdf-stage` 是横向 flex，提示与 canvas 并排被挤成竖排单行，再被 `nowrap` + `overflow: hidden` 裁掉。`LoadResult` 加 `status: 'missing'` 一档，`loadDoc` 不再为「没原件」抛异常；三态统一成自撑满的 `.pdf-fallback`（可换行、可选中、带完整 title 与「重试 / 清除原件」）；`.pdf-hint` 去 nowrap、加 `user-select: text`，`.pdf-stage` 改纵向；`paneError` 统一打 `[pdf-pane] <stage>` 与 name/message/stack。同脚本同坏 blob 对照：改前 7,483 B（无 title、不可选、提示 376×29、无按钮、无控制台），改后 15,025 B（title 全文、可选、提示 344×50、按钮「重试 / 清除原件」、控制台带错误名）。测试保持 401 条（两条新断言并进空 blob 原用例，docs 冻结），构建 430.21 kB / gzip 143.15 kB；提交 `48140d6` + tag R112，轮次表补行 `ac223a9`，CI 43562656514 success。

R113：没有原件时书栏一开始就收起。`showBook` 初值改 `Boolean(pdfBytes[book.id])`，加 `userToggled` ref，原件异步到位且用户没手动开合过时自动展开一次；没原件时开关文案改「导入后可同屏看书」，点击直接打开导入入口，旁边一行黄字；`aside` 改成 `showBook && hasPdf`，`.course-book-missing` 分支整段删。三张真截图（1440×1500）：内置书刚进收起 + 新文案，导入真书后自动展开并翻到第 130 页（canvas 372×531、darkPct 3.1），清原件后再进回到收起态。补 `docs/archive/2026-11-14-session-83.md`（含 R112）、轮次表 R113 行；测试 401 条、构建 430.47 kB / gzip 143.25 kB。

R114：书栏可拖宽（只动布局）。`.course-layout` 用行内网格 `264px minmax(0, 1fr) 8px Npx`，默认 45%、最小 300 px、最大 60%；8 px 分隔条 `cursor: col-resize`、hover/focus 变蓝、双击或 Home 复位、左右键 ±16 px，`role="separator"` + `aria-valuenow` 实时百分比；宽度只在组件 state（`localStorage` 键列表为空），收起或无原件时不渲染分隔条。实测 1440×1500：默认 490 px / canvas 444×633，最小 300 px / 254×362，最大 653 px / 607×866，150% 缩放时 canvas CSS 631 < 653 不被裁。测试 401 条、构建 432.23 kB / gzip 143.93 kB；提交 `0c7d172` + tag R114，CI 43564549830 success。

R115：补 `Map.prototype.getOrInsert` 与 `getOrInsertComputed`。Chrome 141.0.7390.77 两个方法都是 undefined（Edge 157 都有），pdf.js 6.5.438 每页 render 都调用它们，于是 484 页全白并报 `TypeError: this.#n.getOrInsertComputed is not a function`。新建 `src/compat.ts`，仅在 `typeof` 为 undefined 时用 `Object.defineProperty`（writable/configurable 为 true、enumerable 为 false）补上两个方法，原生存在时不动；`src/main.tsx` 首行 import，早于 pdf.js 的动态 import；`tests/compat.test.ts` 四条。CDP 注入删除两个方法模拟 Chrome 141：线上 R114 报错、canvas 未绘制（截图 175,995 B）；换新构建同样注入后第 22 页 canvas 444×633、dark 6.5%、零错误（318,369 B）；不注入的 Edge 157 同样是 6.5%（323,533 B）。测试 405 条（新增 4 条，`check:docs` 口径同步 401→405、37→38 个文件）、构建 432.65 kB / gzip 144.02 kB。


R116：文档冻结轮，只动 docs 与 PDF。技术报告 2.7 节末加一段讲 R115 的白屏：pdf.js 6.5.438 依赖 Map 的 `getOrInsert` / `getOrInsertComputed`，Chrome 141.0.7390.77 里两者 undefined、Edge 157.0.4341.46 里都是 function，缺了每页 render 都抛 TypeError、整本书全白；修法是入口最早处补 `compat.ts`（原生存在不动），并用 CDP 在页面脚本执行前删掉两个方法复现旧浏览器——修前第 32 页报 `this[#n].getOrInsertComputed is not a function` 且画布全透明，修后同页非背景像素 6.5%、与 Edge 157 一致。全文数字对齐 405 条 / 38 个文件 / 116 个 tag / 构建 432.65 kB（gzip 144.02 kB），轮次表补 R116 行；加完新段首次导出报告 31 页（轮次表末行溢出到 p30，该页只剩 137 字）；a 档（描述列 ≤26 字）已满足跳过，b 档把 2.2 那段图表画错举例 279→211 字仍 31 页，c 档把轮次表字号 8.5→8.0 后 30 页。作品介绍对齐 405 / 38 / R116，教材原件一节末加「前端自带兼容垫片…」一句（CJK 27 字）。
R117：答题模式骨架，不接真模型。新路由 `#/solve`，入口长在扩展模式里（首页四卡与 hero 一字未动）；两栏布局，左栏四卡依次是上传、识别出的题面、答案、关键步骤，右栏 iframe 直接嵌 `${origin}${pathname}#/course?no=N`——`CoursePage` 的 `initialChapter()` 本来就认 `?no=`，所以这一轮不用改它。识别复用 `createOcrWorker`（`src/course/ocrImage.ts` 里动态 import，避免把懒加载的 pdf.js 链路拉进主包），定位复用 `scoreSection`（`MIN_SCORE=3`、`MIN_MARGIN=2`，不够就标模糊并给 Top3）。模型层只有接口与被禁用的默认实现：`defaultProvider` 没有 `VITE_ANSWER_ENDPOINT` 就返回 `{ status: 'offline' }`，UI 徽标明写「演示模式：未接模型，下面是从内置题库取的答案」。内置三题信道容量（ch04，25.16 kbit/s）、2PSK 的 Eb/N0（ch07，9.59 dB）、m 序列周期（ch12，n=4 → 15），样本图在 `public/answer-samples/`，数值在 `tests/answer.test.ts` 里用 `channelCapacity`、`qFunction`、`chapterByNo(12).compute` 复算。质量门：tsc 无输出、oxlint 0/0（112 files）、411 条测试（+6）、构建 447.55 kB / gzip 150.19 kB（R116 是 432.65 / 144.02）。

R118：模型改成图片直传，课程视图能嵌进 iframe。`src/answer/provider.ts` 重写成三档回复（`ok` 带 `meta`、`offline`、`error`）：请求体走 OpenAI 兼容多模态，`image_url` 是 `data:image/png;base64,...`，系统提示列明 transcript / headline / answer / steps / params / chapter / confidence / caveat 八个字段并要求 `response_format: { type: 'json_object' }`；解析三路容错（裸 JSON、```json 包裹、首尾杂字），失败一律 `{ status: 'error' }`，页面明写「没有回退成演示答案」。端点来自 `public/answer-config.json`（`document.baseURI` 解析、`no-store`、模块级缓存），仓库里只有空端点模板，key 待在代理层。tesseract 退到「离线模式」与「识别出的题面」两处。示例题按用户口径改 `S/N = 30 dB`，答案 29.9 kbit/s（`channelCapacity` 吃的是 1 kHz 参考带宽的 S/N₀，测试里先换算再复算），答案卡新增 `formula` 一行「按香农公式 C = B log₂(1 + S/N)」。新 `src/course/normalize.ts`：汉字间空白删、中英间补一个空格、连续空白压一，`3 kHz`、`Eb/N0`、`S/N`、`Q(·)` 都不粘。`CoursePage` 加 `isEmbed()`，`#/course?no=N&embed=1` 时跳过返回首页、标题区、教材栏、书栏与左侧章列表，只留当前章正文；答题页 iframe 改用它并加高。质量门：tsc 无输出、oxlint 0/0（116 files）、422 条测试 / 42 个文件、构建 453.44 kB / gzip 152.65 kB、css 47.16 kB（R117 是 447.55 / 150.19 / 46.58）。证据：真实模型作答「29.9 kbit/s · 116.5 s · token 1755 → 568 · 置信度 98%」，嵌入形态 `docScrollW === docClientW`，OCR 前后对照「车 恒 参 信道 的 市 宽 为 3 KHz」→「车恒参信道的市宽为 3 KHz」。

R119：右栏跟着题设走。`src/answer/presets.ts` 新增纯函数（`channelPreset` 不取整、`bandMissNote`、`encodePreset`/`decodePreset`/`applyPreset`），第 4 章 `snr0Db` 上限 30→40（用户裁定唯一例外），`bank.ts` 第 4 章题改 5 kHz / 49.8 并加 3 kHz 对照题；`CoursePage` 读 `preset=` 覆盖默认档，`SolvePage` iframe 带 preset、进度态（发送中 / 等模型 / 解析中 + 已用时）、OCR 原文折叠、模型备注前缀、档位对不上时明说。判据：左 49.8 / 右 49.84（结论行 49.8）、3 kHz 提示「不在本屏档位」、进度态截图、427 条 43 文件、oxlint 118 files、build 457.27 / 154.08、`check:docs` 182 断言 0 不符。

### R120（2026-11-14 · 会话 89）
只动文档：报告新增 2.8「答题模式：一张截图进，一屏算式出」（241 字，传图 → 模型看图 → 只回一段 JSON → 解析失败不回退 → 定位第 N 章带题设参数 → `snr0Db = 10log10(S/N × B_kHz)` → 档位对不上明说 → key 只在服务端、无端点标「演示模式」），目录补 2.7/2.8，轮次表补 R120、tag 数改 120；作品介绍第五节补 180 字「答题模式：截图进，定位出」、tag 引用改 R120。
全链重导：报告 30 页 / 1,395,760 B / sha256 前 16 位 `c3543bb6085b83be`，介绍 9 页 / 847,239 B / `45996d8e86090f8b`，`_report` 与 `E:\work\pdf\AI` 逐字节相同；`check:docs` 182 条断言 0 处不符；提交 `d153c99` + tag R120 + CI 43597007794 success。
### R121 · 没答案就说清楚

- `pickProblem` 去掉「抓不到带宽就退该章第一道」，同章多题必须带宽与 S/N 都对上；`SolvePage` 删两处 `?? problemByChapter`。
- 答案卡三态：没定位到章节 / 第 N 章没有示例（带「用该章示例题试试」「怎么配置」）/ 模型失败；卡片 1 常驻离线说明，有端点自动消失。
- 测试 431 条（+4），构建 458.72 kB / gzip 154.59；两张截图 `D:/harness/tmp/r121shots/`。

### R122 · 右栏标一句「默认档示例」

- `src/answer/bank.ts` 新增 `DEFAULT_FRAME_HINT`；`SolvePage` 在 `chapter > 0 && !preset` 时于 iframe 上方渲染一行 `.solve-note.solve-default-frame`（用 preset 判断，不按章节）。
- 测试拆出独立用例「右栏默认档提示只描述默认档，不冒充答案」，并断言文案不含 `kbit` 类数字；432 pass / 43 文件。
- 数字一次改齐：432 条、118 files、122 tag、构建 458.90 kB / gzip 154.67；`check:docs` 182 断言 0 不符。
- 技术报告 2.8 末句按实现改写（只认内置三题、对不上就直说、右栏没题设另标「默认档示例」）；两份 PDF 重导：报告 30 页 / 1,398,072 B / `d5af35e3c5265ec1`，介绍 9 页 / 847,238 B / `afb3b3bdb27f8d7a`。

### R123 · 模型模式直接看图，不再等本机 OCR

- `src/labs/SolvePage.tsx` 新增 `askModelFirst(blob,label)`：`wired === true` 时 blob 直发 `defaultProvider`，`ok` 用 `meta.transcript` 填卡 2、`meta.chapter` 定位、徽标「模型作答」；`error` 只报错不回退；`offline` 才退回原 OCR 链路。读时钟提到模块级 `nowMs`，绕开 `react(purity)`。
- 真端点（`deepseek-flash`）实测：题库里没有的 2 kHz/20 dB 一题，点上传到卡 3 出答案 **6.1 秒**，token 513 → 764、置信度 99%；离线样本 49.8 kbit/s 带 `preset=4:bandIndex=5,snr0Db=36.9897`；端点挂掉时卡 3 一个数字都没有。截图 `D:/harness/tmp/r123shots/{a-model-answer,b-offline-sample,c-endpoint-error}.png`。
- 门禁：`npm test` 432 pass / 43 文件、oxlint 0/0（118 files）、build `index-BLHuz06P.js` 459.58 kB / gzip 154.88 kB、`check:docs` 182 断言 0 不符、123 tag = 轮次表 123 行。
- 2.8 改写为「默认离线；接端点后模型直接看图，不再等本机 OCR」，技术报告重导后仍 30 页。

### R126 · 覆盖判定改读正文，标题只兜底并自曝

- `src/course/chapterBody.ts` 把正文取到每章手上（文字层按书签切片、扫描版用首页 OCR 不足 300 字补后两页），`scoreBody`/`scoreTopic` 在 `src/course/concepts.ts` 打分，`coverageOf` 三段判定：扫描版直认 → 正文领先 → 标题兜底（必须自曝「仅按标题，未读正文」）。
- 界面三态徽标 + 依据行（词频与页码）+ 未覆盖行的「直接看第 N 章的仿真」按钮；`plainChapter` 补落 `body`，刷新不再退化。
- 两个真 bug：`parsePdfOutline` 会转移 ArrayBuffer 导致 `new Uint8Array` 抛错（改 `slice(0)`）；扫描 effect 的「扫过了」标记从 `hasPdf` 之前挪到之后。
- 实测：樊昌信 13/13 body；`Chapter N` 章名的书 13/13 body；无关教材覆盖 0、13 行「本书未涉及」。`npm test` 435 pass、build 463.38 kB / gzip 155.67、`check:docs` 182 断言 0 不符、126 tag = 轮次表 126 行。

### R127 · 取样加深，判定加词频下限

- 扫描版每章认「首页 + 章长 40%/70% 两页」，目录页与习题页跳过，三段不足 300 字才顺首页补两页；数字版每章上限 3000 → 30000 字。
- `BodyScore` 加 `total`、新增 `MIN_BODY_HITS = 10`：Top1 ≥ 3 分、领先 ≥ 2、命中总次数 ≥ 10 三条同时满足才判 body，否则降级标题并写「正文取样不足，仅按标题」。
- 实测默认书 13 行证据词频到两位数（首行「引言」21 次、「绪论」18 次、「通信系统」11 次），每章抽到 1890–3275 字；反例书仍 13 行全 0；`Chapter N` 书仍 13/13 body。
- 门禁：`npm test` 436 pass、oxlint 0/0、build 465.94 kB / gzip 156.77 kB；截图 `D:/harness/tmp/r127shots/{a-default-body,b-unrelated-zero,c-odd-titles,d-go-button}.png`。

### R128 · 答题模式按课本版式画图，白名单只认一种

- 新增 `src/answer/diagram.ts`：只认 `kind: 'psk-time'` 一种规格（`bits` 4–16 位、`bitRate` 100–10000、`carrierHz` 100–20000、`showBlock` 布尔），任一项不合规整体返 `null`，不猜不补；底注按 `carrierHz / bitRate` 是否整数现算「相位翻转落在峰点 / 不在峰点」。
- 新增 `src/labs/AnswerDiagram.tsx`：canvas 竖排三段——原理框图、双极性基带、带通波形，共用时间轴，码元边界竖虚线贯到底，位上标 0/1，第三段标相位，横轴 `t / ms`；物理复用 `basebandLevel` / `carrierSample` / `differentialBits`（补在 `src/core/course.ts`），组件里不另写波形。
- 答题模式：模型 JSON 增 `diagram`，有图就画，没有就写「这道题的文字答案里没有配图」；不做 SVG、不接外部生图。
- 门禁：`npm test` 439 pass / 0 fail（44 文件）、oxlint 0/0、build `473.55 kB / gzip 159.93 kB`；截图 `D:/harness/tmp/r128shots/{a-2ask,a-2psk,a-2dpsk,b}.png`。

### R129 · 图形排版收口：框图独立、短箭头、补纵轴刻度

- `src/labs/AnswerDiagram.tsx`：`BLOCK_HEIGHT` 208→176，框图独占顶部；码元边界竖虚线起点恒为 `baseTop - 26`，不再从 `blockTop + 8` 起（原来会穿进框图区）；载波源到乘法器由贯穿长横箭头改为 36 px 短竖箭头（新增 `vArrow`）；图内那句相位映射文字挪到 `figcaption`，与 `f_c·T_b` 并排；乘法器的「×」由 12 px 副标题改为 600 15 px；两段左侧新增 1 / 0 / −1 纵轴刻度（`12px Consolas`）。
- 几何校验（逐像素扫描）：带框图那张 980×554，框图区（y 20–184）在边界列只命中 2 个孤立像素、波形区命中 131 个（虚线不穿框图）；载波列命中 33 px、两盒之间横向 0 px（短竖箭头，无长横线）；六个纵轴刻度位置全部命中。
- 门禁：439 pass / 0 fail、oxlint 0/0（123 files）、build `index-DGBGIyzx.js` 473,756 B、css 48,111 B。截图 `D:/harness/tmp/r129shots/{b-2psk-010110-block,a-2psk-1011001}.png`。

### R130 · 框图高度按内容算，波形段让开载波盒

- `src/labs/AnswerDiagram.tsx`：`BLOCK_HEIGHT` 不再写死 176，改为 `BLOCK_PAD*2 + BOX_HEIGHT + CARRIER_GAP + BOX_HEIGHT`（180）；波形段起点 `baseTop = labelTop + LABEL_ROW_HEIGHT + 12`，`labelTop = blockBottom + 12 + 4`，位标签与码元边界虚线都从 `labelTop` 起算。
- `figcaption` 拆成三行：`f_c·T_b` 底注、相位映射、码元数与波特率；两句话各 ≤34 字。
- 判据：`report.json` 里 `blockLowestY = 178`、`labelTopY = 197.5`，178 < 185.5 → `gapOk true`；439 pass、oxlint 0/0、build 473.69 kB / gzip 159.84 kB；图 `D:/harness/tmp/r130shots/{b-2psk-010110-block,a-2psk-1011001}.png`。

### R131 · 2FSK 波形、三分支图形文案、超时分类重试

- 改动：`src/answer/diagram.ts`（`fsk-time` 第二白名单）、`src/labs/AnswerDiagram.tsx`（`drawFsk`）、`src/answer/provider.ts`（30 s、`thinking.disabled`、`errorKind` 三分类）、`src/labs/SolvePage.tsx`（本机优先定位、图形区三分支、错误重试按钮）、`src/App.css`、`tests/answerRequest.test.ts`（5 条）。
- 判据：444 条测试全过、`index-CdTNbQud.js` 479.52 kB / gzip 161.75 kB；7-2 定位第 7 章 + 2FSK 波形 3/2 周期 + 底注 6 kHz、6.3 s；7-4(2) 打印「画不了」、6.1 s；netlify 函数 deploy `6af981c134cca872195b68bd`、直连 200 / 2.3 s；`check:docs` 182 断言 0 不符、131 tag = 轮次表 131 行。

### R134 · 第 6 章对照档偏 0.2T，两 PDF 与作品包重出

- 改动：`src/course/presets.ts` 第 6 章 b 档 `timing: 0 → 0.2`、label「大滚降 + 偏 0.2T」；`tests/presets.test.ts` 第 6 章期望值跟改并新增「b 档一律不等于 failPreset（13 章全查）」，测试 450 → 451；`docs/tech-report.md` §1.6 加一句 26 个入口、轮次表补 R134 行；`README.md`/`preview.md`/`works-intro.md` 数字同步，介绍锚点 R133 → R134。
- 证据：默认档眼高 1.70、峰值 ISI 0.000；b 档眼高 1.24、峰值 ISI 0.193（采样偏 0.20Ts），两档 `failed=false`，failPreset 仍 `failed=true`（ISI 1.695、误码率 1.74e-1）。
- 门禁：`npm test` 451 pass / 0 fail；`oxlint` 0/0（126 files）；`build` `index-Dj0Qkyb6.js` 482.33 kB / gzip 162.54 kB；`check:docs` 182/0；134 tag = 轮次表 134 行。
- 产物：报告 30 页 / 1,307,270 B / `8a352cfb7a685340`；介绍 9 页 / 849,544 B / `2ee3e29b07a3e2d3`；包 313 条目 / 17,837,624 B / `62b240eb1effca62`。
- 提交 `4a5d2c3`（amend 2 次）+ annotated tag R134，先推 tag 再推 main。

### R133 · 每章两个命名档位，功能面板 13 行变 26 档

- 改动：新增 `src/course/presets.ts`（13 章 × a/b 两档，a 档等于 defaults）；`CoursePage` 支持 `#/course?no=N&preset=a|b`、参数条上方两颗档位按钮、切章回 a 档；`MODULE_FUNCTIONS` 13→26，行标题「章名 · 档名」直达该档。
- 证据：13 章实测 a 档 == defaults、b 档 != failPreset、两档 series 全不同；第 8 章 b 档 `4.44 bit/s/Hz / 9.72e-3 / 1.37e-2`，默认档 `2.96 / 1.39e-4 / 1.50e-4`；不带 preset 时活动档仍为 `A默认档`。
- 门禁：`npm test` 450 pass / 0 fail；`oxlint` 0/0（126 files）；`build` `index-Bsp903qQ.js` 482,318 B；`check:docs` 182/0；133 tag = 轮次表 133 行。
- 提交 `ff525b3`（amend 1 次）+ annotated tag R133，先推 tag 再推 main。

### R132 · WeakMap 版 getOrInsert 补齐，报告压回 30 页

- 改动：`src/compat.ts` 的 `defineMethod` + `patch` 同时补 `Map.prototype` 与 `WeakMap.prototype`；`tests/compat.test.ts` 加两条（WeakMap 上是函数 / 回调只调一次），测试 444 → 446。
- 证据：headless Edge 运行期删方法 → 第 14 页 `TypeError：this[#methodPromises].getOrInsertComputed is not a function`、canvas 全白 227,031 px；加载前删、compat 补回 → 第 13 页 24,515 px（10.8%）无报错。
- 压页：只动排版（行距 1.25、图 11cm / 8.5cm、标题与题注间距、表 9pt），33 → 30 页，未删字。
- 提交 `88ae945`（amend 0）+ annotated tag R132；132 tag = 轮次表 132 行；`check:docs` 182/0。

### R136 · 首屏三分钟路径、面板每章一行双档、示例教材、已知限制页

- 改动：首页 badge 换成事实并前插课程视图/答题模式两卡 + 三分钟路径三步；`ModulePanel` 改 13 行每章一行双档（26 个入口）；新增 `public/sample-textbook.pdf`（15 页自写示例教材）与书架「载入示例教材」；新增 `#/limits` 五节两栏 + 四处灰字入口；介绍加用户问题开头与「能做什么、不能做什么」，报告加 2.9；录屏脚本改产品定位开场与导入第二本书一镜。
- 证据：示例教材导入后面板「对上 26 个（正文 26 个、仅标题 0 个）」，13 行全绿；`#/limits` 否定词 grep 无匹配。
- 门禁：`npm test` 453 pass / 0 fail；`build` `index-BikQYv1q.js` 494,098 B、`index-CQLnJGsU.css` 57,189 B；`check:docs` 182/0；136 tag = 轮次表 136 行。
- 产物：报告 30 页 / 1,297,858 B / `361d904438d3ee96`；介绍 9 页 / 493,151 B / `e23550fdaf5f7008`；包 319 条目（文件 296 个）/ 17,793,970 B / `7bd960f4f2127d9d`。
- 提交 `cce43c4`（amend 0）+ annotated tag R136，先推 tag 再推 main。

### R137 · 全站换肤：浅底深绿、首屏重排、深色图表卡

- 改动：`src/index.css` 重写 token 并留旧名别名；`App.css`/`book-pane.css`/`motion.css` 538 处硬编码色收回 `var()`；hero 改两栏（大标题 + 一句副标 + 一枚主 CTA + 边界说明框）；三分钟路径去框、六卡等高 208px、编号改灰标签；图表与 PDF 舞台套 `--scope` 深色卡；动效去发光。
- 证据：CSS 侧七个旧色值 grep 0 命中（TS 的 canvas 绘制按禁区保留）；副标 5 行 → 2 行；第 6 章「眼高 1.70 / 峰值 ISI 0.000」与第 4 章 1000 kHz「137.50 kbit/s」逐字不变；对比度全部达 AA。
- 门禁：`npm test` 453 pass / 0 fail；`build` `index-CgDupTkc.js` 494.75 kB / gzip 166.74 kB、`index-GlVH0A0P.css` 58,779 B；`check:docs` 182/0；137 tag = 轮次表 137 行。
- 提交 `dbeae25`（amend 0）+ annotated tag R137，先推 tag 再推 main。

### R139 · 答题模式改浅底，全站对比度扫描归零

- 改动：`src/index.css` 别名补 `--ink` / `--ink-dim`，新 token `--scope-text: #8f9d97`（只给深色图表卡用）；`src/labs/solve-page.css` 24 处深色卡与浅灰字收敛到 `var(--surface)` / `var(--dim)` / `var(--warn)` / `var(--brand)`，只有截图预览底与右栏 iframe 框保留 `var(--scope)`；`src/App.css` 六处（`.course-legend`→`--scope-text`，`.order-btn.active` / `.score-button` / 两处 `.custom-kinds button[aria-pressed='true']`→`--brand-deep`，`.lab-mission .custom-section` 背景→`--surface`）。
- 证据：8 个路由共 513 个文本节点，正文低于 4.5 的从 **42** 条（`#/solve` 22、`#/mission` 17、`#/course` 2、`#/qam` 1）降到 **0**；6 条 10px 小字标注比值 5.13 单列（`#/ofdm` 的 `ofdm-ro-count` / `ofdm-ro-evm`）；`#/solve` 四卡背景 `rgb(255,255,255)`、标题 `rgb(26,26,26)`。
- 门禁：`npm test` 453 pass / 0 fail；`build` `index-BdXZIAaS.js` 494,792 B、`index-kTpGL6A7.css` 58,864 B；`npx oxlint` 0 warnings / 0 errors（134 files / 116 rules）；`check:docs` 182/0，139 tag = 轮次表 139 行。
- 产物：报告 30 页 / 1,302,538 B / `34ee31cfbf86acdb`；介绍 10 页 / 857,542 B / `faa98a7b8f41477b`；包 321 条目（文件 298 个）/ 17,790,052 B / `39b9a6fb1c23c2e7`。两份 PDF 拷 `E:\work\pdf\AI\` 逐字节相同，包内两份与之一致。
- 提交 `ebb8066`（amend 0）+ annotated tag R139，先推 tag 再推 main。
- 截图：`D:/harness/tmp/r139shots/` 八页，`1-home` 344,594 B、`2-course` 84,054、`3-solve` 57,167、`4-limits` 128,461、`5-qam` 333,021、`6-conv` 91,258、`7-ofdm` 128,776、`8-mission` 99,757。

### R140 · 文档重排：README 重写、轮次表搬 rounds.md、技术报告九节

- 改动：`README.md` 整篇重写为八节（删「功能到这里冻结」）；`docs/rounds.md` 新建（表头 + 139 行旧数据原样 + 本轮一行）；`docs/tech-report.md` 重排九节并换成 12 条里程碑清单，新增 26 档设计 / 答题链路 / 对比度 42→0 三块；`docs/preview.md` 换 tag R140 口径并加「六件事」一节；`scripts/check-docs.mjs` 轮次表断言改读 `docs/rounds.md`（断言 182 → 183 条）；三张图重截。
- 证据：`npm test` 453 pass / 0 fail；`check:docs` 183 条 0 不符；oxlint 0/0；`rounds.md` 140 行 = 140 tag；报告九节标题在目录里连续。
- 两个坑：换成 `## 一、…` 标题后 `tests/pdfText.test.ts` 的只读夹具用例只切出 1 节（`isHeading` 只认「第N章」与「N.M」）→ 标题改回 `## 第一章 …`、子标题 `一.1`→`1.1`，没改 `src/`；章标题强制分页把报告撑到 33 页 → 改 `_report/post.py` 不再强制分页，回到 29 页，正文一字未删。
- 产物：报告 29 页 / 1,218,969 B / `8953853dcd3fdf67`；介绍 10 页 / 857,542 B / `2c56ffd0fc028ee3`；包 322 条目（文件 299 个）/ 17,733,267 B / `d9e15b2319e31a1d`，包内含 `public/sample-textbook.pdf` 与 `src/course/` 19 个条目。
- 提交 `d71d643`（amend 1 次）+ annotated tag R140，先推 tag 再推 main。


下一步：主视频重录（新脚本、旧 `BV1Xrxq6FEhp` 作废）；网盘上传 R140 包替换旧包（等用户给平台 / 链接 / 旧包名）；11/18 省赛提交截止。

### R150 · 知识点骨架：把 26 个档位改成按知识点出行

- 改动：新增 `src/course/knowledge.ts`（知识点模型 + 第 6 章 5 条登记，2 条 `ready`、3 条 `model`）；`CoursePage.tsx` 认 `?no=6&kp=6-isi`，疑问句/参数/失效/复位全按知识点走；`ModulePanel.tsx` 章行下补知识点药丸；`App.css` 两处样式；新增 `tests/knowledge.test.ts` 八条。
- 证据：`npm test` 461 pass / 0 fail（原 453）；`check:docs` 185 条 0 不符；真页三态（`kp=6-eye` 读数 1.70/0.000、`preset=b` 读数 1.24/0.193 一字未变、`kp=6-isi` 点失效后眼高 0.00 / ISI 0.824 / 结论变红）。
- 两个坑：`knowledge.ts` 的 import 少了 `.ts` 后缀，`node --test` 报 `ERR_MODULE_NOT_FOUND`；测试条数 453→461 让 `check:docs` 一次报 13 处不符，改文档不改脚本。
- 产物：提交 `486125f`（本轮未 push 的 amend 1 次）+ annotated tag `R150`；详细记录见 `2026-11-19-session-07.md`。
- 边界：线上冻结在 R149，本轮只到本地。

### R152 · 第 6 章最后三条知识点从「只登记」变成「能点开」

- 改动：`src/core/course.ts` 新增 `symbolRate/echo/taps/response` 四个参数与 `computeSpectrum` / `computeEqualizer` / `computePartialResponse`，导出 `computeKnowledgePoint`；`src/course/knowledge.ts` 三条目补 `model`/`controls`、`status` 转 `ready`；`src/labs/CoursePage.tsx` 参数条按 `point.controls` 出、`view` 分流到知识点模型；`tests/knowledge.test.ts` 判据跟着 `model` 走。
- 证据：`npm test` 461 pass / 0 fail；`check:docs` 185 条 0 不符；152 tag = 轮次表行数；真页六档读数见 `2026-11-19-session-08.md`，老入口 `?no=6&preset=b` 仍 1.24 / 0.193 / BER 0。
- 坑：新参数塞进章参数表会撞「每屏参数 2 到 4 个」；`createRng()` 要 `rng.next()`；主瓣实测要按 −40 dB 边沿量；hash-only 导航不重载 SPA，vite dev 只听 `[::1]`。
- 提交 `b69f3d3`（amend 1 次）+ annotated tag R152；截图 `D:/harness/tmp/r152shots/`（spec/eq/pr × 默认/反例 + old-b 共 7 张）。
- 归档：`docs/dialogues/2026-11-19-session-08.md`。

下一步：等用户按读数表验收 R152；**不 push**（用户明确要求）。

### R153 · 验收 R152：三条知识点逐条复算

- 改动：只动文档——新增 `2026-11-19-session-09.md`、本段、`docs/rounds.md` 一行；`src/` 一行未动。
- 证据：`npm test` 461 pass / 0 fail；`check:docs` 185 条 0 不符；152 tag（验收前）；六档读数用 `computeKnowledgePoint` 独立复算与交回的表逐条一致；真页 `kp=6-spec` / `kp=6-eq` 点失效后 `course-conclusion failed`，老入口 `?no=6&preset=b` 仍 1.24 / 0.193 / 0。
- 记下不改：`6-pr` 反例读数标签「理论峰值」实为直流增益（结论已解释）；6-eq 抽头数说明只讲到 3 个抽头；面板脚注「章行下面那行」偏口语。
- 提交 tag `R153`（仅文档）；**未 push**，线上冻结在 R149。

### R154 · 第 7 章知识点登记：一条直接立住

- 改动：`src/course/knowledge.ts` 增 `CH7` 五条（`7-band` / `7-ask` / `7-gain` / `7-phase` / `7-dpsk`），`KNOWLEDGE_POINTS` 合并；`7-phase` 用现成 `computeBandpass` 立住并转 `ready`，其余四条 `model`。面板脚注变「10 条登记、6 条能点开」。
- 证据：`npx tsc --noEmit` 无输出；`npm test` 461 pass / 0 fail；`check:docs` 185 条 0 不符；真页 `kp=7-phase` 默认 1.91e-4 / 1.00e-4 / 3.0 dB 不红，失效后 6.00e-3 / 5.85e-3 / 0.0 dB 且 `course-conclusion failed`；`?no=6&preset=b` 仍 1.24 / 0.193 / 0。
- 两个坑：`check:docs` 的 QAM 耗时是时间断言，机器被 dev 服务器抢 CPU 时会从 52 ms 飘到 691 ms，重跑即回；过夜后 vite 与 CDP 都断，重起即可，脚本不用改。
- 提交 tag `R154`；**未 push**，线上冻结在 R149。

### R155 · 第 7 章四条知识点补模型：带宽 / 门限 / 增益 / 差分

- 改动：`src/core/course.ts` 增「带宽量宽（`edgeIndex`/`measureOccupiedBw`/`computeBandWidth`）、单极性门限代价（`computeAskGain`）、相对 2FSK 增益（`computeBandGain`）、2DPSK 误码曲线（`shootDpsk`/`computeDpsk`）」与两个滑块参数；`KnowledgeModelKind` 扩到 7 类，`KNOWLEDGE_CONTROLS`/派发链同步；`src/course/knowledge.ts` 的 `7-band`/`7-ask`/`7-gain`/`7-dpsk` 补 `model`/`controls`/反例参数并转 `ready`。
- 证据：`npx tsc --noEmit` 无输出；`npm test` 461 pass / 0 fail；`check:docs` 185 条 0 不符；真页四条默认档无红点、反例档标红（`7-band` 0.25 bit/s/Hz、`7-ask` 5.6 倍、`7-gain` 0.00 dB、`7-dpsk` 1.3 倍）；老入口 `?no=7` 仍 1.91e-4 / 1.00e-4 / 3.0 dB，三个章参数未动。
- 坑：带宽量宽三次迭代（`firstNullIndex` 在 2FSK 中心是谷 → 「先过峰再找谷」被 1% 纹波骗过 → 最终按峰值 1% 边沿量，且中心是峰时初始即算过峰）；`7-dpsk` 的 3 倍偏离物理上到不了，阈值取 1.25 倍（默认 0.88 绿、反例 1.33 红）；`KNOWLEDGE_CONTROLS` 前向引用参数触发 TDZ，整块移到文件末尾。
- 提交 `ee5dcc3`（amend 0 次）+ annotated tag `R155`；截图 `D:/harness/tmp/r155shots/`（9 张）。
- 归档：`docs/dialogues/2026-11-20-session-11.md`。

下一步：等用户按读数表验收 R155；**不 push**（用户明确要求，线上冻结在 R149）。

### R156 · 验收 R155，第 8 章登记五个知识点

- 改动：`src/course/knowledge.ts` 增 `CH8` 五条（`8-fragile` / `8-headroom` / `8-rolloff` / `8-penalty` / `8-mc`），`KNOWLEDGE_POINTS` 合并 `CH6 + CH7 + CH8`；`8-fragile` 与 `8-headroom` 借现成 `computeQam` 立住并转 `ready`，另三条 `model`。代码只动了这一处注册表。
- 证据：`npx tsc --noEmit` 无输出；`npm test` 461 pass / 0 fail；`check:docs` 185 条 0 不符；真页第 8 章两颗药丸，默认不红、失效后 `course-conclusion failed` 且结论换成「同样这 12 dB，256QAM 每传 20 个符号就错一个」；`?no=6&preset=b` 仍 1.24 / 0.193 / 0。注册表 15 条登记 / 12 条能点开。
- 两个坑：探针把 `undefined` 当 `model` 会落进别的分支，读出别章的数（产品分派是对的）；第 8 章 `failed` 写死 `mod === 3`，语义是「星座撑不住」不是「误码率高」，补 `8-mc` 时不能复用。
- 提交 tag `R156`；**未 push**，线上冻结在 R149。

### R157 · 第 8 章三条知识点补模型：带宽 / 代价 / 实测点

- 改动：`src/core/course.ts` 增 `rolloffBandwidth`／`computeRolloffBw`（占用带宽理论值与 −60 dB 实测值，超 1.15 倍模板判红）、`computeQamPenalty`（同 BER=1e-5 下 16 vs QPSK 3.85 dB、64 vs 16 4.35 dB，超 4 dB 预算判红）、`computeQamMonteCarlo`（20000 符号实测点、偏离倍数、3σ 抽样带）；`KnowledgeModelKind` 扩到 10 类；`src/course/knowledge.ts` 的 `8-rolloff`／`8-penalty`／`8-mc` 补 `model`/`controls`/反例参数并转 `ready`。
- 证据：`npx tsc --noEmit` 无输出；`npm test` 461 pass / 0 fail；`check:docs` 185 条 0 不符；真页三条默认档无红点、反例档标红（13.5/13.4→10.5/14.1 kHz、3.85→4.35 dB、1.08→1.52 倍）；`?no=8&preset=b` 仍 64QAM / 12 dB（4.44 bit/s/Hz、9.72e-3、1.37e-2）。
- 坑：20 档 α 各跑一次 O(N²) 的 4096 点 DFT，`npm test` 四个 worker `VirtualAlloc failed` 崩掉 → 按 α 缓存截断谱并只扫七档；8-mc 在 12 dB 的 3σ 抽样带确实宽到 ±86.6%，判红改用 1.4 倍；任务书写的 `preset=b` 是 16QAM，实际是 64QAM。
- 提交 `df3cc59`（amend 0 次）+ annotated tag `R157`；截图 `D:/harness/tmp/r157shots/`。
- 归档：`docs/dialogues/2026-11-20-session-13.md`。

下一步：等用户按读数表验收 R158；**不 push**（线上冻结在 R149）。

### R160 · 验收 R159：驳回收尾那处人造抖动

- 改动：删 `src/core/course.ts` 的 `MATCH_JITTER_C` 与 `jitterRho`（`9-ber` 反例原来靠它压低相关凑出 4.92 倍）；`computeMatchBer` 的实测改回 2 万比特真蒙特卡洛，判据改成「理论误码率 > 1e-2」；`9-mf` 判红阈值 0.9 → 0.95。
- 证据：`9-ber` 默认 1.91e-4 / 1.00e-4 / 0.52 倍不红，4 dB 1.25e-2 / 1.37e-2 / 1.09 倍判红；`9-mf` 默认 1.000 绿、矩形 0.866 红；`9-sample` 与 `?no=9&preset=b` 未变；`npm test` 461 pass / 0 fail，`check:docs` 185 条 0 不符。
- 教训：为了让反例「必须红」而给物理模型加一个人造项，是本项目明令禁止的编数据；正确做法是把判据换成物理上本来就成立的量（这里就是理论误码率本身）。
- 提交：见 `git log`（本条提交）；截图 `D:/harness/work/_rec/r160-ber-{def,fail}.png`。
- 归档：`docs/dialogues/2026-11-20-session-16.md`。

下一步：第 10 章开始按同一形态登记知识点；**不 push**（线上冻结在 R149）。

### R159 · 第 9 章四条知识点补模型：波形 / 相关 / 滤波器 / 误码

- 改动：`src/core/course.ts` 新增 `matchFilterParam` 与 `computeMatchWave`／`computeMatchRho`／`computeMatchFilter`／`computeMatchBer`，`KnowledgeModelKind` 扩到十四类；`src/course/knowledge.ts` 把 `9-wave`／`9-rho`／`9-mf`／`9-ber` 转 `ready`。
- 证据：默认档 11.0/11.0 dB、ρ 0.900、峰高 1.000、1.30 倍；反例档 8.0 dB 红、5.19 dB 红、0.866 红、4.92 倍红；`9-sample` 与 `?no=9&preset=b` 读数未变；`npm test` 461 pass / 0 fail，`check:docs` 185 条 0 不符。
- 两处口径：矩形滤波对三角波只掉 13%（阈值定 0.9）；`9-ber` 的定时抖动是 γ⁻³ 经验模型。
- 提交：见 `git log`（本条提交）；截图 `D:/harness/tmp/r159shots/`。
- 归档：`docs/dialogues/2026-11-20-session-15.md`。

下一步：等用户按读数表验收 R159；**不 push**（线上冻结在 R149）。

### R158 · 验收 R157，登记第 9 章五个知识点

- 改动：`src/course/knowledge.ts` 新增 `CH9` 五条并接进 `KNOWLEDGE_POINTS`——`9-sample`（采样时刻的代价）为 `ready`，`9-wave`／`9-rho`／`9-mf`／`9-ber` 四条登记 `model` 待补模型。
- 证据：R157 六档读数用 node 逐条复算一致（13.5/13.4 kHz、3.85→4.35 dB、1.08→1.52 倍）；`computeQam` 的 `failed = mod === 3 && theoryBer > 0.01` 一字未改；`npm test` 461 pass / 0 fail；`check:docs` 185 条 0 不符；真页 `#/course?no=9&kp=9-sample` 默认 1.94 dB 不红、反例 4.44 dB 判红。
- 两个坑：`model` 条目在 `knowledgeForChapter` 就被滤掉，面板必须同时报「登记几条 / 能点几条」；第 9 章的 `failed` 是「采样偏了」，与第 8 章「星座撑不住」不是同一判据，补 `9-wave`/`9-ber` 不能沿用 `loss > 3`。
- 提交 tag `R158`；**未 push**，线上冻结在 R149。

### R166 · 验收 R165：第 12 章四条，三条立住

- 改动：只动文档（R165 的代码沿用），`src/core/course.ts` 未被改。
- 证据：`12-auto` 127 / −0.0079 / 平衡性 1 不红 → 6 / 0.3333 / 2 判红；`12-period` 127 → 35 / 0.2000 判红；`12-balance` 63 → 9 / 0.5556 / 平衡性 3 判红；老入口 `?no=12&preset=b` 仍是 35 / 0.2000 + 红；注册表 33 登记 / 25 可点；三屏真页截图 `D:/harness/work/_rec/r165-12-{auto,period,balance}.png`；`npm test` 461 pass / 0 fail，`check:docs` 185 条 0 不符。
- 关键判断：`12-auto` 反例必须同时 `level 3→0` 与 `taps 0→1`——不降级数只会落到 `12-period` 的 n=7 周期 35，两条反例就重复了。
- 坑：`level` 是 `MSEO_LEVELS=[4,5,6,7]` 的下标，写 6 会被夹到 3。
- 提交：见 `git log`（本条提交）。
- 归档：`docs/dialogues/2026-11-20-session-22.md`。

下一步：第 13 章同步原理的知识点批次；**不 push**（线上冻结在 R149）。

### R165 · 第 12 章正交编码与伪随机：自相关/周期/平衡性转正，Walsh 留模型

- 改动：`src/course/knowledge.ts` 新增 `CH12` 四条——`12-auto`／`12-period`／`12-balance` 转 `ready`，`12-walsh` 登记 `model`；`computeMseq` 与 level/tau/taps 三个章参数一字未改。
- 证据：本原四档旁瓣 −1/N（−0.0667／−0.0323／−0.0159／−0.0079）、平衡性恒 1；n=7 非本原周期 35、取值 6 个；n=6 非本原周期 9、平衡性 3；`?no=12&preset=b` 仍是 35/0.2000/1 且判红；注册表 33 条、ready 25 条；`npm test` 461 pass / 0 fail、`check:docs` 185 条 0 不符。
- 关键坑：`level` 是 `MSEO_LEVELS` 下标不是级数，n=6 要写 2（写 6 会被夹到 7，读数看不出差别）。
- 反例全部是真抽头错（`taps: 1`）。
- 提交：见 `git log`。
- 归档：`docs/dialogues/2026-11-20-session-20.md`。

下一步：第 13 章同步原理先摸章层 compute 与读数；**不 push**（线上冻结在 R149）。

### R164 · 验收 R163：第 11 章四条只立住一条

- 改动：只动文档（R163 的代码沿用），`src/core/course.ts` 未被改。
- 证据：`11-single` 默认 `3 / 1 / 100.0%` 不红，反例 e=2 `0.0%` 判红；`{level:0|1|2, errors:2}` 三档全红（`d=3, t=1` 与 level 无关）；e=0 是 `100.0%` 不红（没拿来充反例）；老入口 `?no=11&preset=b` 未变；注册表 29 登记 / 22 可点；`npm test` 461 pass / 0 fail，`check:docs` 185 条 0 不符。
- 关键判断：桶大小立不住（章层无桶占用直方图，三档 `d/t` 恒等）；误纠的计数已在失败档读数注里（纠回 0 / 误纠 21 / 静默 0），但与 `11-single` 同参数同屏，故仍留 model。
- 提交：见 `git log`（本条提交）；截图 `D:/harness/work/_rec/r163-single-{def,fail}.png`。
- 归档：`docs/dialogues/2026-11-20-session-20.md`。

下一步：第 12 章先读 `computeMseq` 的读数与判据；**不 push**（线上冻结在 R149）。

### R163 · 第 11 章差错控制：纠一位转正，桶/误纠/静默留模型

- 改动：`src/course/knowledge.ts` 新增 `CH11` 四条并接进注册表——`11-single` 转 `ready`，`11-bucket`／`11-miscorrect`／`11-silent` 登记 `model`；`computeHamming` 与两个章参数一字未改。
- 证据：`11-single` 默认 e=1 时 100.0% 不红，反例 e=2 时 0.0% 判红；`?no=11&preset=b` 仍是 `3 | 1 | 0.0%`；注册表 29 条、`ready` 22 条、第 11 章 4 条；`npm test` 461 pass / 0 fail，`check:docs` 185 条 0 不符。
- 关键判断：判据只按误纠数算，静默放行不进判红；读数只有 `d`/`t`/正确率，拿不到桶分布与误纠/静默计数——三条 model 各自缺的物理量已在 failNote 写明。
- 反例全部避开 e=0。
- 提交：见 `git log`。
- 归档：`docs/dialogues/2026-11-20-session-19.md`。

下一步：第 12 章先摸章层 compute 与读数；**不 push**（线上冻结在 R149）。

### R162 · 验收 R161：第 10 章五条只立住一条

- 改动：只动文档（R161 的代码沿用），`src/core/course.ts` 未被改。
- 证据：`10-alias` 默认 0.00e+0 / 49.99 dB / 32.0 kb/s 不红，反例 `fs=1.2` 混叠 142.1% 判红；老入口 `?no=10&preset=b` 62.38 dB / 48.0 kb/s 未变；注册表 25 条登记 / 21 条能点开；`npm test` 461 pass / 0 fail，`check:docs` 185 条 0 不符。
- 关键判断：量化偏差最大 1.36%（章判据 2% 永不触发）、A 律满量程恒为净损失（−11.73 dB）、`fs` 取 2.0/2.2/2.4 混叠都是 0 —— 三条都是复算出来的事实，不是「做不出来」的托词；要红只能改判据，不做。
- 提交：见 `git log`（本条提交）；截图 `D:/harness/work/_rec/r161-alias-{def,fail}.png`。
- 归档：`docs/dialogues/2026-11-20-session-18.md`。

下一步：第 11 章先摸 `computeHamming` 的读数与判据；**不 push**（线上冻结在 R149）。

### R161 · 第 10 章五条知识点登记：混叠转正，四条留模型

- 改动：`src/course/knowledge.ts` 新增 `CH10` 五条并接进 `KNOWLEDGE_POINTS`——`10-alias`（抽样率与混叠）为 `ready`，`10-quant`／`10-compand`／`10-pcm`／`10-dpcm` 登记 `model` 待补模型；`computeSource` 与三个章参数一字未改。
- 证据：`10-alias` 默认 0.00e+0 混叠 / 49.99 dB / 32.0 kb/s 不红，反例 `fs=1.2` 混叠 142.1% 判红；`?no=10&preset=b` 仍是 62.38 dB（A 律）/ 48.0 kb/s；`npm test` 461 pass / 0 fail，`check:docs` 185 条 0 不符；知识点 25 条、`ready` 21 条。
- 证伪：量化档 `bits` 3–12 的信噪比偏差最大 1.4%（章判据 2%，永不触发）；压扩档满量程恒为净损失，`compandDelta >= 0` 物理上不可能；码率有读数无判据；差分/预测无现成模型。
- 归档：`docs/dialogues/2026-11-20-session-17.md`。

下一步：等用户按读数表验收 R161；**不 push**（线上冻结在 R149）。

### R167 · 第 13 章知识点登记，顺手修两处挤压

- 改动：`src/course/knowledge.ts` 新增 `CH13` 五条——`13-gain`（增益 > 2 发散）与 `13-speed`（增益 0.05 追不上）转 `ready`，`13-noise`／`13-detect`／`13-costas` 登记 `model`；`docs/works-intro.md:51` 把失效档读数改成页面真值「1.027 / 发散，无稳态」、锁定「发散」、「每步放大 1.4 倍」；`scripts/check-docs.mjs` 同步该断言；`src/App.css` 修「知识点」药丸溢出与 `.course-params` 列间距 10→28 px。
- 证据：`13-gain` 默认 0.000/0.000、7 步、锁住，反例 1.027 / 发散，无稳态；`13-speed` 默认 24 步锁住，反例 0.188 未收敛；`?no=13&preset=b` 仍是 1.027 / 发散，无稳态；`npm test` 461 pass / 0 fail，`check:docs` 185 条 0 不符；知识点 38 条、`ready` 27 条。
- 证伪：噪声档判定带随理论值放大（σ=0.3 时带 0.98，残余 0.178 进不去）；捕获带与科斯塔斯环相位模糊在现成模型里没有对应物理量。
- 归档：`docs/dialogues/2026-11-20-session-23.md`。

下一步：数字人检索层；**不 push**（线上冻结在 R149）。

### R168 · 数字人第一层：本地知识点检索

- 改动：新增 `src/course/knowledgeSearch.ts`（`searchKnowledge` / `hitReason`，字段权重 `title 3 / question 2 / failNote 1`，`MIN_SCORE = 3`、`AMBIGUOUS_RATIO = 1.25`）与 `tests/knowledgeSearch.test.ts` 十条。
- 证据：九个问句逐条实测（`6-eye` 3、`9-mf` 12、`11-single` 12、`10-alias` 9、`13-gain` 6、`12-auto` 24、`8-rolloff` 3、`增益` → null、`今天中午吃什么` → null）；`npm test` 471 pass / 0 fail，`check:docs` 185 条 0 不符。
- 证伪：第一版被虚词二元组带偏（`11-miscorrect` 6 分压过 `6-eye` 3 分）；`AMBIGUOUS_RATIO = 1.6` 会把 `9-mf`（12 对 9）误判成没命中，改 1.25 才两全。
- 归档：`docs/dialogues/2026-11-21-session-24.md`。

下一步：R169 形象与小窗（SVG 自绘、五状态机）；**不 push**（线上冻结在 R149）。

### R169 · 数字人第二层：小窗与形象

- 改动：`src/course/assistant.ts`（`answerFor` / `ASSISTANT_MISS`）、`src/labs/AssistantAvatar.tsx`（SVG 176×200、五状态）、`src/labs/AssistantDock.tsx`（64 px 圆钮 / 320×420 展开、thinking 380 ms）、`tests/assistant.test.ts` 五条。
- 证据：真页问答命中「匹配滤波器的形状（第 9 章）」并给出 `#/course?no=9&kp=9-mf`；`npm test` 476 pass / 0 fail，`check:docs` 185 条 0 不符。
- 证伪：第一版跳屏只改地址不换画面——`App.tsx` 的 route 只认路径段，同路由换查询串不重挂；改成 `CoursePage` 监听 `hashchange` 重读 `no/kp/preset` 才一致。
- 归档：`docs/dialogues/2026-11-21-session-25.md`。

下一步：R170 语音层；**不 push**（线上冻结在 R149）。

### R170 · 数字人第三层：声音

- 改动：`src/course/assistantSpeech.ts`（`pickVoice` / `speechSupported` / `speakText`，boundary 驱动口型、无嗓退节拍器、700 ms 看门狗）、`AssistantDock` 声音开关、`AssistantAvatar` 嘴巴改成按幅度张开的椭圆、`tests/assistantSpeech.test.ts` 四条。
- 证据：无头 Edge `getVoices()` 为 0，正好压到降级路线——点「问」后进 `is-speaking`、`ry` 1.6，700 ms 回 `is-idle`；点「声音 关」立刻回 idle。`npm test` 480 pass / 0 fail，`check:docs` 185 条 0 不符。
- 已知边界：真浏览器里中文嗓的 `boundary` 事件在无头环境听不到，只能验状态机与口型，不能验音色。
- 归档：`docs/dialogues/2026-11-21-session-26.md`。

下一步：R171 收口；**不 push**（线上冻结在 R149）。

### R171 · 收口：限制页写清助教的边界

- 改动：`src/labs/LimitsPage.tsx` 加「助教与语音」节（本地知识点检索 / 端点兜底 / 浏览器中文嗓 / 只是快捷入口；三条「还在完善」）；`README.md` 摘要句、四件事、路由表口径同步。
- 证据：`npm test` 480 pass / 0 fail，`check:docs` 185 条 0 不符；限制页为纯数据节，`?part=assistant` 可锚定。
- 坑：README 与限制页的数字措辞受 `check:docs` 固定正则约束，改文先跑断言。
- 归档：`docs/dialogues/2026-11-21-session-27.md`。

下一步：R172 报告与演示脚本补数字人；**不 push**（线上冻结在 R149）。

### R172 · 第 10 章四条知识点转正

- 改动：`src/core/course.ts` 新增 `computeQuantStep` / `computeCompandGain` / `computePcmRate` / `computeDpcmGain` 与各自 controls（`bits`、`compand`、`fs`、`spc`）；`src/course/knowledge.ts` 四条改 `ready`。
- 判据：半个台阶 > 满量程 1%（6 bit 红）；压扩关掉或增益 < 6 dB 红；码率压过 64 kb/s 红；DPCM 噪声改善 < 6 dB 红。
- 坑：DPCM 用「预测系数 a」做滑块时，a≠1 会让重建成为泄漏积分器（a=0.9 → −14.6 dB、a=1.2 → −1601.7 dB），那不是物理反例而是坏实现，改用「每周期采样点数」。
- 证据：四条真页各截默认/反例两张；`npm test` 480 pass、`check:docs` 185 条 0 不符；注册表 ready 27 → 31。
- 归档：`docs/dialogues/2026-11-21-session-28.md`。

下一步：R173 第 11 章三条（分桶大小、误纠、静默放行）；**不 push**（线上冻结在 R149）。

### R173 · 第 11 章三条知识点转正

- 改动：`src/core/course.ts` 新增 `hammingScan` / `hammingBucketCounts` 与 `computeHamBucket` / `computeHamMiscorrect` / `computeHamSilent`，三个 kind 走章参数 `level`、`errors`；`src/course/knowledge.ts` 三条改 `ready`。
- 读数：`11-bucket` 8 个校正子 / 每桶 16 个模式（`2^k` 不是 `2^(n−k)`）/ 重量 ≤1 时最满桶 1、≤2 时 4；`11-miscorrect` e=1 零误纠、e=2 是 21/21 全被推到离原码字 3 位；`11-silent` e=3 有 7/35 个模式本身就是合法码字，收端一声不吭。
- 顺手：`tests/knowledge.test.ts` 加一条把「桶容量 2^k」与三个物理计数钉死；`computeHamBucket` 删掉无意义的 `markerX: 0`。
- 证据：三条真页各截默认/反例两张（`_rec/r173-*.png`）；`npm test` 481 pass、`check:docs` 185 条 0 不符。
- 归档：`docs/dialogues/2026-11-21-session-29.md`。

下一步：R174 第 12 章 `12-walsh`（沃尔什码正交性）；**不 push**（线上冻结在 R149）。

### R174 · 第 12 章 Walsh 码正交

- 改动：`src/core/course.ts` 新增 `hadamardRows` / `computeWalshOrth` 与两个知识点参数 `worder`（码长 4/8/16/32）、`wcode`（用户 2 的码字序号），`kind` 为 `walsh-orth`；`src/course/knowledge.ts` 的 `12-walsh` 改 `ready`，参数与反例都换成本条自己的。
- 读数：默认 N=8、用户 2 用 1 号码字 → 内积 `0`、`+1 有 4 个 · −1 有 4 个`；反例同码（`wcode:0`）→ 内积 `8`、`+1 有 8 个 · −1 有 0 个`，结论改口成「两路信号长得一模一样」。N=16/32 分别是 8/8、16/16。
- 顺手推翻一句旧说法：结论里原本写「错一位对齐这个 0 就立不住」，实测用户 1 是 0 号（全 +1）时任何其他码字在任意循环移位下内积都是 0，该句已删，`failNote` 改成如实记录「失步不能当反例」。
- 证据：真页截默认/反例两张（`r174-12-walsh-ok.png` / `-fail.png`）；`npm test` 482 pass、`check:docs` 185 条 0 不符。
- 归档：`docs/dialogues/2026-11-21-session-30.md`。

下一步：R175 第 13 章三条（`13-noise`/`13-detect`/`13-costas`）；**不 push**（线上冻结在 R149）。

### R175

- 存档：`docs/dialogues/2026-11-21-session-31.md`
- 第 13 章 `13-noise` / `13-detect` / `13-costas` 三条转正，新增 `pll-noise` / `pll-detect` / `costas-ambiguity` 三个模型；38 条知识点全部可点开。
- 坑：60 步带着暂态（改 600 步）；比值 0.81 是 `√(2/π)` 的均值—标准差之比而非公式错；固定带与自适应带在噪声下会打架。
- 下一步：38 条齐了，进入上线前收口（双浏览器 + 测试 + 断言 + 逐章点一遍），推后重导 PDF 与重打作品包。

### R176

- 存档：`docs/dialogues/2026-11-21-session-32.md`
- 第 1 章 `1-sample` / `1-entropy` / `1-mutual` / `1-nyquist` / `1-snr` / `1-quant` / `1-capacity` / `1-rate` 八条从 0 到 8，新增 `info-sample` / `entropy-peak` / `bsc-mutual` / `nyquist-band` / `snr-unit` / `quant-ceiling` / `shannon-limit` / `rate-ber` 八个模型；知识点总数 38 → 46。
- 坑：反例不能靠「差一点点」（改成按 `σ/√n ÷ H` 判，反例换 p=1%）；`failParams` 漏键会静默落回默认；截图脚本路径写 `/d/...` 在 Node 里变成 `D:\d\...`。
- 下一步：R177 第 2 章八条。

### R177

- 存档：`docs/dialogues/2026-11-21-session-33.md`
- 第 2 章 `2-energy` / `2-power` / `2-psd` / `2-auto` / `2-narrow` / `2-sidelobe` / `2-line` / `2-conv` 八条从 0 到 8，新增 `sig-energy` / `sig-power` / `sig-psd` / `sig-auto` / `sig-narrow` / `sig-sidelobe` / `sig-line` / `sig-conv` 八个模型；知识点总数 46 → 54。
- 坑：错值读数不能跟着口径变（绿档也要显示「错在哪」）；主瓣宽度漏掉直流频点只数到 2 个 bin；`npx tsc --noEmit` 覆盖不到这些文件，真门禁是 `tsc -b`/`npm run build`——本轮顺手修掉 85 个既有类型错误。
- 下一步：R178 第 3 章八条。

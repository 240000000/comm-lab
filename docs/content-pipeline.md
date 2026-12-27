# 把一本书变成可交互知识点

这是 comm-lab 的「出题流水线」手册：一本书 → 一屏可拖、可看、可判的知识点。
规范契约在 `docs/criteria/R267-内容包规范.md`；本文讲**怎么做**，按顺序照做即可。

## 一、框架的边界

内容包是数据，引擎是固定的四件事：

| 引擎只做四件事 | 对应字段 |
| --- | --- |
| 用参数算表达式 | `params[].expr`、`readouts[].expr`、`curves[].expr` |
| 把表达式画成图 | `figure`（曲线、散点、序列、表格、标注） |
| 把表达式算成读数 | `readouts[]`（单位、小数位、标红条件） |
| 判断这一屏何时「失效」 | `fail`（反例参数 + 判据表达式 + 一句话说明） |

所以新增一本教材**不改引擎**：只加一个 `public/content/<pack>/course.json`，在
`public/content/index.json` 登记一行，再把规范、体检与三件套补齐。

## 二、选点：五个筛子

一个知识点要能做成「可交互」，必须同时满足：

1. **有可调的量**——参数是物理量（带宽、电容、信噪比、窗长），不是「模式 A/B/C」。
2. **调了能看见**——参数拨动后，图上至少一条曲线或一个标记真的动；只改读数的点会被
   `tests/content-figure-moves.test.ts` 判成死滑块。
3. **有可写的规律**——存在一行公式（或一个极限式）能解释「为什么动」。
4. **有会坏的边界**——参数越界时有一个明确的物理失效（混叠、自激、饱和、分辨率不够）。
5. **能一句话问出来**——题干是学生看到的第一句，必须以「？」结尾。

过不了第 2 条的，先别写；过不了第 4 条的，先去书上找边界。

## 三、一个点的四段结构

```jsonc
{
  "id": "sig-corr",            // 全站唯一，课id-短名，小写字母/数字/连字符
  "no": 20,                    // 章内序号，只用于显示
  "title": "互相关能测多准",
  "question": "两段信号差 2 ms、信噪比 10 dB，互相关峰在哪？", // 必须「？」
  "params": [
    { "key": "tau", "label": "延迟", "min": 0, "max": 5, "step": 0.1, "default": 2, "unit": "ms" }
  ],
  "figure": {
    "xLabel": "时间", "yLabel": "归一化相关", "from": "-5", "to": "5", "count": 300,
    "curves": [{ "label": "相关峰", "expr": "max(0,1-abs(x-tau)*bw)*snr/(snr+1)" }],
    "markerX": "tau"
  },
  "readouts": [
    { "label": "峰位", "expr": "tau", "unit": "ms", "digits": 2, "answer": true },
    { "label": "延迟分辨率", "expr": "1/(2*bw)", "unit": "ms", "digits": 2, "warnWhen": "snr<=2" }
  ],
  "conclusion": "峰位就是延迟；带宽决定能分辨多近的两个峰。",
  "fail": { "params": { "snr": 0 }, "when": "snr<=2", "note": "噪声盖过峰，互相关失效" }
}
```

四段的写作要点：

- **题干**：一句话说清「调什么、看什么、回答什么」；不要写「本知识点介绍……」。
- **参数**：2–3 个，物理意义明确；默认值要让默认视图**不红**。
- **图**：横轴是「你能拖的那个量」或「随参数变化的物理量」；`from`/`to` 是**表达式字符串**
  （`"1"`、`"0.5"`），不是数字；`count` 有 8..2001 下限（点太少画不出规律）。
- **读数**：2–4 条，至少一条是「题目问的量」（`answer: true`）；每条都写单位和精度。
- **结论**：拖对了应该看到什么，一句话；不要把读数复述一遍。
- **反例**：`fail.params` 只改一两个参数，`when` 写「坏了」的条件，`note` 说清坏在哪；
  反例视图里**必须至少一条读数 `warn === true`**（见下一节）。

## 四、接线：参数必须进图

参数拨动 → 画布必须变。三种接线方式，按题目挑一种：

| 想表达 | 接线 | 例子 |
| --- | --- | --- |
| 曲线形状随参数变 | 把参数写进 `curves[].expr` | `k*x`、`1/sqrt(1+pow(x/fc,2))` |
| 参数是「位置」 | `"markerX": "tau"`（竖线标在参数处） | 延迟、截止频率、窗长 |
| 参数是「另一个量」 | `yLabel2` + `curves2`（第二纵轴） | 带宽（MHz）随 FFT 点数变 |
| 参数是「点位/标签」 | `labels[]`、`bits` | QPSK 星座的格雷码 |
| 参数是「离散序列」 | `sequences`（bits/lfsr/walsh/barker/linecode/codewords/gold/conv） | 扩频码、卷积码 |

**死滑块的判定**：`content-figure-moves` 对每个参数取 5 档，比较画布签名（曲线 + markerX），
签名不变就是死。只做 `readouts` 的参数一定会被抓——把参数接进曲线或 markerX。

**markerX 要落在有意义的位置**：`markerX: "m"` 只对「m 就是横轴量」成立；
如果横轴是频率，应写 `markerX: "fs/(2*m)"` 之类（R389 的教训：`td-decimate` 曾标在 4 Hz）。

## 五、读数：数字与红字

- `digits` 是**有效数字**，不是小数位；`12345` 写 `digits: 3` 会渲染成 `1.23e+4`。
  大数先缩单位再取 2–3 位：`expr: "n*n/1e6", unit: "M 次"`。
- 单位**不带前导空格**（引擎会补一格）；`unit: " ms"` 会渲染成两格。
- `warnWhen`：表达式非零时这条读数标红；反例视图靠它给出「红字」。
- `answer: true`：这条是「回答题目问的量」，页面上会加粗/高亮；它**不替代** `warnWhen`。
- `nonFinite`：表达式算出 ∞/NaN 时显示的替代文本（如「∞（自激）」）。
- 反例参数必须落在滑块档位上（`min + k*step`），否则页面拨不到那个值。
- 结论里的 `{{…}}` 必须**对得上读数标签**（主结论对主读数，另讲结论对另讲读数）；对不上
  引擎会原样把 `{{…}}` 印到页面上，体检会点名「引用了没有的读数」。参数名不能当占位符——
  想把它写进结论，先做成一条读数。

## 六、另讲：同一张图的第二种讲法

「另讲」是给同一屏写的第二种读法：**图不动**（series、坐标轴、标记全用主视图），只换一组读数与结论。
数据结构上就是 `alternates`：每个点最多 4 条，每条 `{ title, readouts[], conclusion }`；
引擎 `viewOfPoint(point, overrides, alternateIndex)` 在 `alternateIndex > 0` 时只替换读数与结论，其余照旧。

**什么时候值得写**

- 同一张图上能读出与主视图**不同的二阶量**：失配拆成幅度/相位两路、频带效率、台阶层数、滚降白占的比例。
- 反例：把主读数换个说法再说一遍、只把数字改小一点——那是重复，不是另讲。

**三条硬规则**

1. 读数只引用**本屏已有的参数**。另讲没有自己的滑块，引入新参数会让读数恒为默认值。
2. 结论用 `{{读数标签}}` 模板，不写死数字；数字由引擎按参数算，写死就与滑块脱节。
3. 读数与主读数同量纲、同单位前缀（dB / % / kBd / 级），别混着换单位。

示例（`public/content/comm/course.json` 的 `comm-iq`）：

```json
"alternates": [
  {
    "title": "换个角度：两路失配谁在拖后腿",
    "readouts": [
      { "label": "幅度单独压掉", "expr": "20*log10((2+g/100)/(g/100+1e-9))", "unit": "dB", "digits": 4 },
      { "label": "相位单独压掉", "expr": "20*log10(1/(tan(th*pi/360)+1e-9))", "unit": "dB", "digits": 4 },
      { "label": "两路一起压掉", "expr": "…主 IRR 的表达式…", "unit": "dB", "digits": 4 }
    ],
    "conclusion": "幅度失配 g={{幅度}} 单独就压到 {{幅度单独压掉}}，相位失配单独 {{相位单独压掉}}；两路一起才是 {{两路一起压掉}}。"
  }
]
```

（示例里 `{{幅度}}` 这类占位是写给人看的；实际 JSON 里结论只写 `{{读数标签}}`，参数值不在结论里插值。）

**怎么验**

- `tests/content-pack.test.ts` 有一条：带另讲的屏，`viewOfPoint(point)` 与 `viewOfPoint(point, {}, 1)` 的 `series` 必须完全相等——图换了就是失败。
- 另讲读数要在默认参数下有确定值、在参数加大时按预期转向；`readoutOf` 与主读数共用，`warnWhen` / `answer` / `nonFinite` 一样适用。

**同一条另讲里别重标签**：结论里的 `{{标签}}` 只替换到第一个同名读数，同一条讲法里出现两个同名标签，后一个就读不到。`content:alts` 会把这类重复单独列出来，`findAlternateIssues` 只报不改。

**与复习队列的关系**

界面换讲法会写进 `ReviewRecord.alt`（0 主视图，n 第 n 种），并记 `altCount` 供跨包排队；
`altStale` 把「有别的讲法却一直只看主视图」的屏在到点时先推出来。

## 七、反例：让它坏得有道理

- `fail.when` **只能是一个表达式**：没有 `and`/`or`/三元，写 `k<=1`、`snr<=2`、
  `a*b<=1`；多个条件用比较与算术组合。
- `validatePack` 会用「所有参数 = 1」试算一遍：表达式在参数 = 1 时不能除零；
  分母加 `+1e-9` 或换线性式（R392 的 `1-a+1e-9`）。
- `log2(n)` 在 n=1 时是 0，任何除以它的式子都会得到 Infinity；同样加余量。
- 反例视图必须 `failed === true` **且**至少一条读数 `warn === true`；
  只在 `fail.note` 里写「坏了」不算。

## 八、体检与命令

```bash
# 1) 草稿先过脚手架（默认 dry-run，不落盘）
node scripts/new-point.ts D:/harness/work/tmp/draft.json

# 2) 通过后落盘：写进包与清单，并重生 R298 / R244 / R275
node scripts/new-point.ts D:/harness/work/tmp/draft.json --write

# 3) 全套体检
node scripts/gen-counter-audit.ts      # R298 反例体检（每条都要有红字）
node scripts/gen-number-audit.ts       # R244 数字覆盖（文档里的数字都要判据）
node scripts/gen-migration-ledger.ts   # R275 迁移进度账本
npx tsc -b && npm run lint && npm test && npm run build
node scripts/check-docs.mjs            # 238 条文档断言（打 tag 之后跑）
```

脚手架检查五件事：schema、id 全站唯一、默认不红、反例红且有 warn、每个参数拨到
min/max 画布必须变。任何一条不过就 exit 1，不落盘。

### 批量通道：一章一起过

一章通常不是「一个点」，是六到十个。`content:new` 一次只吃一份草稿，于是有第二条通道：

```bash
# 草稿放一个目录，文件名随意（*.json）
npm run content:batch -- --dir docs/drafts            # 只体检，逐份打印五项检查
npm run content:batch -- --dir docs/drafts --pick 3,sig-nyq-* # 人工筛：按编号或宽通配挑，只体检、只写挑中的
npm run content:batch -- --dir docs/drafts --write    # 全过了才整批写进真包
```

- 判据和 `content:new` 是同一份（`src/content/checkpoint.ts`），批量只多两条：同一批里 id 不许撞；写盘时按包合并、每个包只写一次。
- 只要有一份没过，整批不写（`--write` 会 exit 1），避免「半章进了包、半章还在草稿」。
- 体检时草稿的 `no` 是临时排的；真正写盘时从包里现有的最大编号往后接。
- 退出码：全过 0、有要改的 1。CI 或脚本里可以直接拿来当门。

`docs/drafts/` 只是默认目录名，仓库不要求存在；用一个临时目录、验完删掉也可以。

### 覆盖报告：先看短板，再选点

```bash
npm run content:coverage
```

打印「包 × 十一种画法」的矩阵，外加全站没用过的画法与每个包缺的画法。用它选下一批点：缺口最窄的包优先，别让八个包都长成同一种曲线。

### 教材导入：目录 → 草稿骨架

```bash
npm run content:book -- --outline docs/books/example.json --out D:/tmp/drafts
npm run content:batch -- --dir D:/tmp/drafts
```

`outline` 的结构见 `docs/books/example.json`：`pack` / `book` / `chapters[].points[]`（每个点可给 `id`、`title`、`question`）。导入器会：

- 跳过包里已存在的 id（不会覆盖已有内容）；
- 按 `pack-chapter-point` 生成缺省 id；
- 生成**已经过五项体检**的骨架：一条随参数变的主曲线、两条读数（其中一条带 `warnWhen`）、一个反例；
- 但骨架里的 `question`、`conclusion`、反例 note 全是 `TODO`，必须按书改写，读数与公式也要换成这本书的真式子。
- 每份草稿带 `origin`：书、章、节、页自动填（`outline.book` + `chapters[].title`，节取自 Markdown 的 `##` 小节，页取自 PDF 抽取时的页码；目录 JSON 里也可手写 `section`/`page`），知识点页在题目下方显示「出自《书》 · 第 X 章 · 第 Y 节 · 第 Z 页」。

骨架只保证「结构合法、滑块会动」，不保证「这道题值得做」——后者只能靠人。

### 一条流水线：从目录到包

前面几节是零件，这里把它们串成一条能照着跑的线。以「第 8 本教材」为例，目录 JSON：

```json
{
  "pack": "signals",
  "book": "某教材",
  "title": "第 8 本",
  "chapters": [
    { "title": "第一章 采样", "points": [{ "id": "sig-nyq-1", "title": "奈奎斯特", "question": "至少采多快才不混叠？" }] }
  ]
}
```

```bash
# 1) 目录 → 草稿骨架（每点一份，已过五项体检，题干/结论是 TODO）
npm run content:book -- --outline docs/books/example.json --out D:/tmp/drafts

# 2) 人工改草稿：填题干、读数、反例；id 撞车不用手改，体检会点名

# 3) 先演练：挑几份，只看体检结果，不写盘
npm run content:batch -- --dir D:/tmp/drafts --pick 3,sig-nyq-*

# 4) 体检都过了才写进真包；整批有一份不过就整批不写
npm run content:batch -- --dir D:/tmp/drafts --pick 3,sig-nyq-* --write

# 5) 看包的点数与画法缺口，再决定补哪几屏
npm run content:coverage

# 6) 需要单独备份/搬走时
npm run content:export -- signals
```

每一步的退出码都可当闸门：`content:book` 有章节点缺 `title` 直接失败；`content:batch` 演练不过退出 1、`--write` 不过整批不写；`content:export` 体检不过不导出。

### 多模态导入：书、课件、视频都行

草稿默认落在 `docs/drafts/`，那个目录可以直接交给 `content:batch --dir`；`--out` 若指进 `public/` 会被直接拒绝（草稿不能跟着站点一起发布）。

```bash
npm run content:ingest -- --source docs/books/example-lesson.md --pack dsp   # 讲义
npm run content:ingest -- --source D:/课件/第3章.pptx --pack circuit --preview # 课件，只看骨架
npm run content:ingest -- --source D:/视频/第4讲.mp4 --pack signals            # 视频：读同名 .srt/.vtt
npm run content:ingest -- --source D:/书/数字信号处理.pdf --pack dsp           # PDF：本机 pypdf 抽文字
npm run content:ingest -- --pages D:/书/第3章.pages.json --book "信号与系统" --pack dsp # 逐页文本 JSON（没有 pypdf 时）
```

- `--pages` 吃 `{ "pages": [ { "text": "…" } | { "lines": ["…", "…"] } ] }`：一页一项，页码按数组顺序记；空页自动跳过，格式不对会直接报出应有的结构。没有本机 pypdf 时，先用 PyMuPDF / `pdftotext -layout` 把书按页转成这个 JSON，再交给导入器，出处里的「页」就不会丢。

- 解析层在 `src/content/ingest.ts`（纯函数）：Markdown 按标题切章、项目符号切点；PPTX 一张幻灯片一个点；PDF 按「第X章/节」切章、章内挑问句与带数字的句子；SRT/VTT 一条字幕一个点（标题带时间戳，方便回看原片）。
- 视频本身不产文字：先准备同目录同名的 `.srt`/`.vtt`（转写工具或 `ffmpeg` 抽字幕），没有字幕时 CLI 会明确报错而不是瞎猜。
- 一整本是一个文件夹时不用一份份喂：`npm run content:ingest -- --dir docs/books/lesson --pack dsp` 会递归找可导入的文件（跳过 `--out` 自身与隐藏目录），每份落到 `<out>/<相对路径去扩展名>/`；id 前缀自动取相对路径（`ch1/a.md` → `ch1-a-c1p1`），多章不会撞号，显式 `--prefix` 仍然优先。`--preview` 照样只看骨架。
- 草稿散在子目录里时，用 `npm run content:batch -- --dir <目录> --recursive` 递归体检；不带 `--recursive` 只看第一层，子目录里的草稿会被漏掉。
- 导入只生成「骨架草稿」（`k 1–10` 的抛物线、两句默认读数、一条反例），所有 `question` 都是 `TODO：…？`；真正要人补的是公式、参数、图、读数与反例。
- 生成的草稿用 `npm run content:batch -- --dir <目录> [--recursive]` 再体检一遍，全过才 `--write`；只想先写其中几份，用 `--pick a,b` 筛一轮：先按 id 精确匹配，纯数字按草稿编号认（`3`），带 `*` 按宽通配认 id 或标题（`3-*`、`*采样*`），最后按标题子串匹配；命中多份会逐份列出 id、编号与标题，让你挑 id 或收窄通配，一个都没命中直接报错，不会静默跳过。

### 公式抽取：先列出来，再人工确认

- 命令：`npm run content:formulas -- --source docs/books/xxx.txt`，只认行内写法 `\( ... \)`（课件导出、OCR 之后最常见），按出现顺序去重，最多 50 条。
- 只做「列清单」，不自动改内容：抽出来的表达式要人工挑、人工填进 `question` 或 `conclusion`；填完跑 `npm run content:new`（或 `content:batch`）过体检。
- 没配对的 `\(` 直接停（不猜后半截）；`$...$` 与 `\[...\]` 不认，要先转成行内写法——宁可漏，不许猜错。
- 结论里要引用读数时用 `{{读数标签}}` 模板（R428 起 `fillConclusion` 负责替换），别把数写死。

### 等式派生：从正文到带真实公式的草稿（R728）

`content:formulas` 只列清单、`content:book` 只给 TODO 骨架，两者之间还差一层「把等式变成能拖的一屏」，`npm run content:derive` 补的正是这一层：

```bash
# 1) 目录 → 章骨架（可省，给了 --outline 就能把书名与章数接上）
npm run content:ingest -- --source docs/books/example-equations.md --pack digital-electronics --out docs/drafts

# 2) 正文里的整行等式 → 派生草稿 + 首页能导入的交换文件
npm run content:derive -- --source docs/books/example-equations.md --pack digital-electronics \
  --outline docs/drafts/example-equations.outline.json \
  --out docs/drafts-derived --exchange docs/books/example-equations.commlab-points.json

# 3) 体检（默认 dry-run），确认后 --write 才落盘
npm run content:batch -- --dir docs/drafts-derived
```

- 认「每行一个等式、左边符号名、右边只含 ASCII 数学字符」；`N = m^n`、`P = c*v*v*f/1000`、`V = vref/(2^n - 1)` 这类都行，LaTeX 环境、行内夹中文的公式不认。
- 映射规则：自由变量 → 滑块（扫描区间 1..8）；等式 → 曲线（首个变量换成横轴 `x`）与主读数；扫描区间 → 反例判据。认不出的（含 `x`、变量超 3 个、非白名单语法）或五项体检不过的逐条给原因，不伪造公式。
- 公式是真的，扫描区间、反例阈值与量纲是「派生草稿」默认值，字段里明写待人工确认；**这一步不写真包**，放行结果交给 `content:batch --write` 或把 `--exchange` 的 commlab-points JSON 拖进首页导入（导入即玩，且不改仓库 8 个包的 780 点口径）。
- 演示：`docs/books/example-equations.md` 八条等式 → 8 份派生、8 份体检全过、`content:batch` 报「8 份可写 0 份要改」；交换文件 `parsePointsExchange` 0 warnings、`importPointsBundle` 8 新增、`validatePack` 0 问题。设计取舍见 `docs/plan-content-derive.md`。

### 4) 作者侧全自动：正文 → 模型 → 体检 → 草稿/交换文件

`npm run content:llm` 把上面「人写整行等式」换成「模型读正文直接产整屏」：

```bash
export COMMLAB_LLM_ENDPOINT=https://你的转发层/v1/chat/completions
export COMMLAB_LLM_KEY=...
npm run content:llm -- --source docs/books/example-equations.md --pack digital-electronics \
  --out docs/drafts-llm --exchange docs/books/example-equations.llm-points.json
```

- 系统提示逐字段讲清 `PackPoint` 与五项体检口径，限定 `expr.ts` 的白名单语法；回复必须是 commlab-points 交换文件，`parsePointsExchange` 校外壳、`checkPoint` 逐点体检，不放行的逐条给原因，不硬塞。
- 端点与 key 走 `--endpoint` 或 `COMMLAB_LLM_ENDPOINT` / `COMMLAB_LLM_KEY`，仓库里绝不出现；**没配端点就明说离线并退出**，绝不拿内置内容冒充模型作答。`--fake <回复.json>` 只供演练，输出标注「注入回复，非真模型」。
- 放行的每屏都写 `tradeoffs: ["模型生成，待人工复核", …]`。五项体检判的是形式（能拖 / 会红 / 滑块不死），**判不了公式是否等于教材、量纲与阈值是否合物理**；模型幻觉出的荒谬点照样能过体检，所以「全自动」止于可玩草稿，不等于作者审定。
- 与 `content:derive` 一样不写真包，放行结果交给 `content:batch --write` 或首页导入。`docs/books/example-equations.llm-points.json` 是 `--fake` 注入回复生成的演练产物，不是真模型输出。设计取舍见 `docs/plan-content-llm.md`。

### 5) 玩家侧一键：书架勾选后导入文字稿 / 带正文的课本 / 扫描版课本

`src/content/llm-browser.ts` 把同一条链搬进浏览器，由 `App.tsx` 在勾选后动态 import（不进首屏包）。端点复用 `answer/provider.ts` 的 `resolveEndpoint()`（`public/answer-config.json` 或 `VITE_ANSWER_ENDPOINT`，key 在同源转发层），`browserLlmTransport` 处理 30 s 超时、403 不允许的来源、非 2xx 与无 JSON；`parseLlmBundle` 校外壳，`filterLlmPoints` 拿全站 8 个包跑五项体检（查 id 全站唯一），放行的点组成 `llm-<bookId>` 本机内容包存进 `saveLocalPack`，在「换一门课」里直接可拖。R732 起，带正文字层的课本 PDF 也走这条路，不再只做文字稿；R734 起按每批不超过 3,600 字、最多 4 个点分批送，模型请求默认关思考（服务端拒绝该字段时自动去掉重试一次），逐批回报进度，单批失败不拖垮整本，收下的点合计 0 屏才报错。R735 起，勾选后导入没有文字层的扫描版课本时，先在浏览器里用同一套 tesseract 流程 OCR 每章开头几页（`chapterOcr.recognizeChapterHeads`，最多 13 章、每章抽头/中/尾三页，结果进 `scanCache`），认出的章节文字经 `bookSectionsForModel` 分批交模型，OCR 更新的书用 `importBook` 写回书架；原 PDF 不上传。没过体检的点带着体检给的原因补修一次（同样发到模型端点），仍不过才丢。

- 默认不勾，项目照旧离线可用；勾了才把文字稿正文、带正文字层的课本正文或扫描版 OCR 出的章节文字发到配置的端点，书架面板写明「正文会发到 public/answer-config.json 配的端点」，不偷偷上传。
- 没配端点返回 offline 并说人话，不拿内置内容冒充；0 放行不生成空包；每屏带「模型生成，待人工复核」，生成物只进本机内容包，不碰仓库 8 个真包。
- 与作者侧共用 `llm-provider.ts` / `llm-derive.ts`，判定口径一处管，没有第二套体检。这也是「全自动」在玩家侧与作者侧表现一致的原因。
- 课本分支：`bookSectionsForModel(currentBook)` 按章切出带【标题】的 section（总上限 `LLM_BOOK_TEXT_LIMIT = 60_000` 字，截断如实标注），`generateFromText` 用 `buildLlmBatches` 分批（每批 ≤3,600 字、最多 4 个点，短章合批、长章切块、跳过空章）送模型，`onProgress` 写回书架提示行；`llmBusy` 期间导入入口禁用；分多批成功后统一 `validatePack` + `saveLocalPack`，未放行（0 屏或没配/没连上端点）退回 R727 的目录草稿。模型给出的每个点会过五项体检；没过体检的点带原因补修一次，补修仍不过则丢弃，其它点正常入库。
- **扫描版分支（R735）**：勾选模型一键的扫描版课本先在本机 OCR 每章开头几页（原 PDF 不上传），再送模型。《离散数学》270 页、10 章、44,766 字、20 批；R735 真浏览器 UI 端到端 31 屏过体检、49 点没过、总约 321 s（早期探针为 26 屏 / 50 点 / 1 批失败 / 约 203 s）；R736 提示词护栏加带因补修后为 53 屏过、23 点最终未过、1 批没答成、20 批 + 17 轮补修约 254 s。
- 书架「可玩」口径（R735）：`ShelfPanel` 读 `listLocalPacks()`，把该书 `llm-<bookId>` 包的屏数加进「可玩 N」，旁边给 `#/pack?id=…` 的「看模型屏 →」直达链接；内置课程的章节映射数 `bill.playable` 不再被误读成「什么都不能玩」。

- **无书签文字层分支（R737）**：有文字层但没有可用章节书签的 PDF，不再只靠书签或直接 OCR；先整本逐页按行（`hasEOL`）找「第N章 / Chapter N」章标题，跳过目录点线与页眉页码前缀，按章号去重取首次出现页。浏览器实测外部教材：概率论与数理统计 427 页 / 14 章 / 9.9 s，高等数学上册 442 页 / 7 章 / 8.5 s；高数上经 UI 一键生成（18 批 + 补修）总 353 s，47 屏过体检、21 点没过、1 批没答成，书架显示 7 章 · 可玩 47。
- **R738 更正**：R737 那轮高数上 UI 的 47 屏是正文错配产物，不能再当验证数据：新解析的章条目漏带章号，正文切页按 `chapter.no ?? -1` 分桶，7 章都落到第七章的页（p310–442），模型生成的内容其实全来自第七章。现在条目带 `depth: 0, chapterNo`，`pageRanges` 改按章列表下标取页；高数上重跑 UI（18 批 + 补修）：48 屏过体检、12 点没过、3 批没答成，只送前 60,000 字（2/7 章），48 个点的出处全在前两章（第一章 20、第二章 28）。

## 九、常见坑（都是真实踩过的）

| 坑 | 现象 | 修法 |
| --- | --- | --- |
| 参数只进读数 | `content-figure-moves` 报死滑块 | 把参数接进曲线 / markerX / curves2 |
| 除零 | `validatePack` 报「算不了：不是有限数」 | 分母加 `1e-9`，或把反例参数挪开奇点 |
| `log2(1)=0` | 读数 −Infinity | 同样加余量，或改用 `log(x+2)` |
| 读数写死大数 | 渲染成 `3.5e+5` | `/1e6` 缩单位，`unit` 写「M 次」 |
| 单位带空格 | 页面出现双空格 | 单位不加前导空格 |
| `curves2` 没配 `yLabel2` | 校验报「第二纵轴缺标签」 | 两条一起写 |
| `from`/`to` 写成数字 | 报「横轴起点算不了」 | 写成字符串 `"0"`、`"10"` |
| `count` 太小 | 报「count 要在 8..2001」 | 至少 8 点，通常 200–400 |
| 反例参数不在档位 | 页面拨不到反例值 | 用 `min + k*step` 算一个合法值 |
| R267 名称串对不上 | python replace 抛 AssertionError | 回读 R267 原行，按实际串替换 |
| Windows 路径 | `ERR_MODULE_NOT_FOUND` / 找不到文件 | 用 `D:/…`、`file:///D:/…`，不要 `/d/…` |
| 中文输出 | `UnicodeEncodeError` / GBK 乱码 | 写 UTF-8 文件再读，或 `PYTHONIOENCODING=utf-8` |

## 十、一轮的发布流程

1. **内容**：读一本书的一节 → 选点 → 写草稿 → `new-point.ts` dry-run → `--write`。
2. **规范**：`docs/criteria/R267-内容包规范.md` 汇总表改点数、文末加一行判据表（点名每个 id）。
3. **三件套**：`docs/rounds.md` 追加一行（整行显示宽 **349**，CJK 记 2）；
   `docs/dialogues/INDEX.md` 末尾四行；`docs/dialogues/YYYY-MM-DD-session-NNN.md` 六个 h2。
4. **闸门**：`npx tsc -b` → `npm run lint` → `npm test` → `npm run build`。
5. **提交**：一个 commit；`git tag -a RNNN -m "..."`。
6. **文档闸门**：`node scripts/check-docs.mjs`（轮次行数 = tag 数）。
7. **推送**：`git push origin --tags`，再 `git push origin main`；线上轮询
   `content/index.json` 的 `points` 是否等于新总数。

## 十一、这本书的「框架程度」怎么量

- 加一本书要改几个文件：`course.json` + `index.json` + R267 + 三件套 = **5 类文件，0 行引擎代码**。
- 加一个点要跑几条命令：写草稿 → `new-point.ts --write` → 体检三件套 → 四道闸门 = **7 条命令**。
- 一条内容如果过不了脚手架的五项检查，就不该进包。

下一步（还没做的）：无障碍与键盘走查、窄屏竖屏；第 8 本教材仍缺可合法引用的中文书。

## 十二、交换格式：把包原样搬走

一个包可以单独导出成一个文件，搬到另一台机器、另一个仓库，或者发给别人改。

**文件长什么样**

```json
{
  "format": "commlab-pack",
  "version": 1,
  "exportedAt": "2026-12-06T00:00:00.000Z",
  "pack": { "schema": 1, "id": "comm", "title": "…", "points": [ … ] }
}
```

外层三样是信封，`pack` 里就是原来的包，一个字段都不裁。**保真是第一要求**：导出再导入，`JSON.stringify(pack)` 必须逐字一样；未知字段也原样留着，旧工具不能偷偷丢新版本写的东西。

**两条命令**

```text
npm run content:export  -- comm out.json
npm run content:import  -- out.json            # 演练：体检 + 摘要，不落盘
npm run content:import  -- out.json --write    # 落盘到 public/content/<id>/course.json 并登记
```

`content:export` 先跑 `validatePack`，体检不过不导出——交换的前提是两边认同一份体检。`content:import` 默认只演练；`--write` 时目标已存在会拒绝，`--force` 才覆盖，并更新 `public/content/index.json` 的条目（点数、标题、路径）。

**单点也能单独搬**

包是交换的最小单元，但改一屏不必搬整包：

```text
npm run content:export  -- comm --point comm-iq out.commlab-point.json
npm run content:import  -- out.commlab-point.json --write
```

单点文件是 `format: "commlab-point"`，除了信封多一个 `packId`，其余就是那一屏本身。导入时并进包里已有的 `course.json`：同一个 `id` 就替换（要 `--force`），新 `id` 就追加到末尾；并完仍然跑一遍 `validatePack`，包名对不上直接拒绝。这样「一屏一屏地改、一屏一屏地收」不用来回整包，适合教材里只挑了几节的场景。

**版本怎么走**

`version` 是整数且只增不改。读到比当前新的版本直接拒绝，并提示先升级工具；读到旧版本则照读，返回 `warnings`，导入脚本会把提醒原样打印。没有信封的老文件（裸包）也能读，同样给一条提醒。

**导入之后**

交换格式只管「搬」，不管「审」：导入后照常跑 `npm test`/`check-docs`，扫一遍新屏的默认档与反例；图与读数的关系、结论占位符这些，体检脚本会拦。

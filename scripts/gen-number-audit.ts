// 数字覆盖体检：把「看起来是实测值、但 check:docs 没有断言管」的行列出来，
// 每一行必须在下面 JUDGED 里有判定（为什么这行不核），否则脚本报错。
//
// 为什么不是「未核行数 = 0」：正文里大量数字是章节号、轮次号、历史叙述、口径说明，
// 本来就该由人来写；把它们逼成断言，只会得到一堆编出来的规则。这里的判据是
// 「每个像实测值的数，要么有断言，要么有一句人写的理由」。
//
// 用法：node scripts/gen-number-audit.ts [--check]
//   --check：不写盘，只比对 docs/criteria/R244-数字覆盖.md 是否最新（一致退出 0）。
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);
const OUT = join(fileURLToPath(ROOT), "docs", "criteria", "R244-数字覆盖.md");
const DOCS = ["README.md", "docs/preview.md", "docs/tech-report.md", "docs/works-intro.md", "docs/提交说明.md"];

// 「像实测值」的形态：带单位的结果、科学计数法、千分位计数。
const STRONG = /[\d.]\s*(kB|MB|ms)\b|\d\.\d+e[+-]\d/;

type Verdict = { near: string; why: string };

// 已经上了断言的（这一轮新增），列出来是为了让人知道「这几行不用再看」。
const ASSERTED = [
  {
    file: "docs/tech-report.md",
    what: "短片截图 0 dB 那屏的 BER、错误比特、总比特（2.86e-01、22,916 / 80,000）",
    how: "`check-docs.mjs` 用 `qam0`（16QAM 0 dB、20,000 符号）三值比对",
  },
  {
    file: "docs/tech-report.md",
    what: "64QAM 向上取整后的符号数与比特数（3,334 个符号、20,004 个比特）",
    how: "`p12(64).symbolCount / bitCount` 由 `PAGE_BITS` 与每符号比特数算出",
  },
  {
    file: "docs/works-intro.md",
    what: "12 dB 的 2,331 / 80,000 与 20 dB 的零错 0 / 80,000",
    how: "`berPoint(12)` / `berPoint(20)` 四个字段逐值比对",
  },
];

// 明写不核的：near 是这行里唯一的一段原文（用来在文档里定位），why 是一句话理由。
const JUDGED: Verdict[] = [
  { near: "200 ms 内 ready", why: "开发服务器的启动耗时随机器负载变，不是仓库产物；写的是量级。" },
  { near: "超过 250 MB 的 PDF", why: "界面上的拒绝阈值，是设定值不是实测值。" },
  { near: "146 MB 的《通信原理》", why: "外部 PDF：仓库里没有这本书，脚本算不出这三行里的页码与毫秒数。" },
  { near: "R81 把功率", why: "历史复盘：R81 修掉的那处矛盾，读数按 tag 冻结在当轮。" },
  { near: "延时超过 CP 时", why: "判据讨论：转述用户对第五条判据的批注，不是读数。" },
  { near: "最大偏差 5.551e-16", why: "浮点残差随编译器变；量级已由 1.7 节的断言管住，这里是复述。" },
  { near: "差一个数量级左右", why: "历史复盘：R7 之前写错的那句话，留作教训。" },
  { near: "认成 13 章", why: "13 是课本自身的章数，不是程序算出来的。" },
  { near: "146 MB 那本教材", why: "同一条外部教材的实测记录，仓库里没有原件，无法复算。" },
  { near: "理论值 9.0e-9 与 3.4e-5", why: "闭式理论值不随实现变，且低于样本分辨率，用来说明「零不是真没有错」。" },
  { near: "种子随机的话", why: "讲种子的意义，句中数字是界面读数举例，不是断言对象。" },
  { near: "第 8 章方形 QAM 四档；1.39e-4", why: "轮次记录里的历史读数，按 tag 冻结。" },
  { near: "R20 是短片返工", why: "三条短片的历史版本与体积对比，字节数以 R243 的短片表为准。" },
  { near: "第 2 章对偶偏差 8.75e-1", why: "逐章举例，取的是某一轮读数；章节表另有断言，这里只挑几处说明。" },
  { near: "动效统一 90/160/220 ms 三档", why: "设计 token：动效时长三档与 2 px 位移写在 CSS 里，属设定值，改了要连着改样式。" },
  {
    near: "首屏只下载主包",
    why: "pdfjs 与 tesseract 各 chunk 的体积随依赖版本变，是构建产物量级说明，不设断言。",
  },
];

/**
 * 从 `node --test` 里再起一个 `node --test`（check-docs 数用例数要跑一次）时，
 * 子进程会继承 NODE_TEST_CONTEXT，输出格式变成内部协议，读不到「ℹ pass N」。
 * 取数用不到上下文，剔掉它即可。
 */
/**
 * 整份不核的文档：录完的片子、拍完的稿子，数字跟着那一刻的屏幕走。
 * 这类文档不进上面的逐行判定——它不是「忘了核」，是「不该拿今天的代码去改昨天的成片」。
 * 加一条必须写清理由；tests/number-audit.test.ts 会按住这张白名单，防它变成藏污纳垢的地方。
 */
const EXEMPT_DOCS: { path: string; why: string }[] = [
  {
    path: "docs/video-script.md",
    why: "成片对照稿：对着已经录好的片子逐段写的时间轴与旁白转写，时间码、平台读数、上传日期都属于那一刻的成片；改稿不改片，拿今天的代码去核它只会逼着人把历史改掉。与仓库现状绑定的那几个读数（0 dB 误符号率、信道容量、章数）已在 tech-report 与 works-intro 上断言。",
  },
];

for (const doc of EXEMPT_DOCS) {
  if (!doc.why.trim()) throw new Error(`整份不核的文档没写理由：${doc.path}`);
  if (DOCS.includes(doc.path)) throw new Error(`整份不核的文档不能同时在逐行判定里：${doc.path}`);
  if (!existsSync(join(fileURLToPath(ROOT), doc.path))) {
    throw new Error(`整份不核的文档已经不存在了：${doc.path}`);
  }
}

function cleanEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

function coverageLines(): Map<string, { line: number; text: string }[]> {
  // 并行跑测试时这一层子进程偶尔起不来（R351 的 CI 上见过一次，本地与次日都复现不了），
  // 隔一拍重试；两次都失败才算真失败，并把两次的输出都带进错误里。
  let reason = "";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const run = spawnSync(process.execPath, ["scripts/check-docs.mjs", "--coverage"], {
      cwd: fileURLToPath(ROOT),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      env: cleanEnv(),
    });
    if (run.status === 0) return parseCoverage(run.stdout);
    reason += `\n第 ${attempt + 1} 次：status=${run.status}\n${run.stderr ?? ""}${run.stdout ?? ""}`;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
  }
  throw new Error(`check-docs --coverage 两次都失败：${reason}`);
}

function parseCoverage(stdout: string): Map<string, { line: number; text: string }[]> {
  const out = stdout.split(/\r?\n/);
  const rows = new Map<string, { line: number; text: string }[]>();
  let file = "";
  for (const line of out) {
    const head = line.match(/^(README\.md|docs\/[^\s：]+\.md)：/);
    if (head) {
      file = head[1];
      if (!rows.has(file)) rows.set(file, []);
      continue;
    }
    const row = line.match(/^\s+(\d+)\t(.*)$/);
    if (row && file) rows.get(file)!.push({ line: Number(row[1]), text: row[2] });
  }
  return rows;
}

type Scan = { hits: { file: string; line: number; text: string; why: string }[]; missing: string[] };

function scan(rows: Map<string, { line: number; text: string }[]>): Scan {
  const hits: { file: string; line: number; text: string; why: string }[] = [];
  const used = new Set<string>();

  // --coverage 的输出把每行截到 90 字，判定词可能落在截断之外，所以按行号回原文取整行。
  const fullText = (file: string, line: number): string => {
    const all = readFileSync(join(fileURLToPath(ROOT), file), "utf8").split(/\r?\n/);
    return all[line - 1] ?? "";
  };

  for (const file of DOCS) {
    for (const row of rows.get(file) ?? []) {
      row.text = fullText(file, row.line).replace(/#[0-9a-fA-F]{3,8}\b/g, "");
      if (!STRONG.test(row.text)) continue;
      const hit = JUDGED.find((j) => row.text.includes(j.near));
      if (!hit) {
        throw new Error(
          `这一行像实测值，但既没有断言也没有判定：${file}:${row.line}\n  ${row.text.trim()}\n` +
            `  要么在 check-docs 里加断言，要么在 scripts/gen-number-audit.ts 的 JUDGED 里写一句「为什么这行不核」。`,
        );
      }
      used.add(hit.near);
      hits.push({ file, line: row.line, text: row.text.trim(), why: hit.why });
    }
  }
  return { hits, missing: JUDGED.filter((j) => !used.has(j.near)).map((j) => j.near) };
}

// R358 的 CI 上出现过同一份检出连跑两次、一次 exit 1 一次 exit 0：coverage 输出偶尔少一行。
// 判定不变：最多取三次，按 文件:行号 把命中并起来；还缺的判定词，直接回原文找那句话补回来
// （顺序仍按 DOCS 顺序与行号），只有文档里真的找不到这句话才算判定失效。
type Hit = { file: string; line: number; text: string; why: string };
const byLine = new Map<string, Hit>();
let missing: string[] = [];
for (let attempt = 0; attempt < 3; attempt += 1) {
  const round = scan(coverageLines());
  for (const hit of round.hits) byLine.set(`${hit.file}:${hit.line}`, hit);
  missing = round.missing;
  if (missing.length === 0) break;
}
const unresolved: string[] = [];
for (const near of missing) {
  const why = JUDGED.find((judged) => judged.near === near)?.why ?? "";
  let found = false;
  search: for (const file of DOCS) {
    const all = readFileSync(join(fileURLToPath(ROOT), file), "utf8").split(/\r?\n/);
    for (let index = 0; index < all.length; index += 1) {
      if (!all[index].includes(near)) continue;
      const clean = all[index].replace(/#[0-9a-fA-F]{3,8}\b/g, "").trim();
      if (!STRONG.test(clean)) continue;
      const line = index + 1;
      if (!byLine.has(`${file}:${line}`)) {
        byLine.set(`${file}:${line}`, { file, line, text: clean, why });
      }
      console.error(`提示：这次 coverage 少了一行（${near}），已按文档原文补回 ${file}:${line}`);
      found = true;
      break search;
    }
  }
  if (!found) unresolved.push(near);
}
for (const near of unresolved) {
  throw new Error(
    `这条判定已经对不上任何一行：${near}\n` +
      `  多半是那句话被改了、被删了，或者它已经被断言管住了。删掉这条判定，或改 near 让它重新指到一行。`,
  );
}
const docOrder = new Map(DOCS.map((file, index) => [file, index]));
const hits = [...byLine.values()].sort(
  (a, b) => (docOrder.get(a.file) ?? 0) - (docOrder.get(b.file) ?? 0) || a.line - b.line,
);

const lines: string[] = [];
lines.push("# R244 · 数字覆盖：每个像实测值的数，要么有断言，要么有理由");
lines.push("");
lines.push("`docs/` 里能重算的数字都进了 `npm run check:docs`；剩下的两类必须有个交代：");
lines.push("一类是这一轮补上的断言，一类是明写不核的。半句「看起来像读数」的散文，不许再没人管。");
lines.push("");
lines.push("## 一、这一轮补上断言的三行");
lines.push("");
lines.push("| 文件 | 这一行写的什么 | 拿什么核 |");
lines.push("| --- | --- | --- |");
for (const a of ASSERTED) lines.push(`| \`${a.file}\` | ${a.what} | ${a.how} |`);
lines.push("");
lines.push("## 二、明写不核的（每行一句理由）");
lines.push("");
lines.push("| 文件:行 | 这行写的什么 | 为什么不核 |");
lines.push("| --- | --- | --- |");
for (const h of hits) {
  const text = h.text.replace(/\|/g, "\\|").slice(0, 46);
  lines.push(`| \`${h.file}:${h.line}\` | ${text} | ${h.why} |`);
}
lines.push("");
lines.push("## 三、整份不核的文档");
lines.push("");
lines.push("| 文档 | 为什么不核 |");
lines.push("| --- | --- |");
for (const doc of EXEMPT_DOCS) lines.push(`| \`${doc.path}\` | ${doc.why} |`);
lines.push("");
lines.push("## 四、怎么复查");
lines.push("");
lines.push("```bash");
lines.push("node scripts/check-docs.mjs --coverage   # 列出「带数字但没断言管」的行");
lines.push("node scripts/gen-number-audit.ts --check # 这张表是否还跟文档对得上");
lines.push("```");
lines.push("");
lines.push("判定变了就改 `scripts/gen-number-audit.ts` 里的 `JUDGED`，再重跑一次生成命令；");
lines.push("`tests/number-audit.test.ts` 会按住这张表，文档改了而表没跟上时会红。");
lines.push("");
const text = lines.join("\n");

if (process.argv.includes("--check")) {
  const onDisk = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
  if (onDisk.split("\r\n").join("\n") !== text) {
    const a = onDisk.split(/\r?\n/);
    const b = text.split("\n");
    const i = a.findIndex((line, k) => line !== b[k]);
    console.error(`数字覆盖表与现在的文档对不上：第 ${i < 0 ? a.length : i + 1} 行`);
    console.error(`  文档：${a[i] ?? "（缺这一行）"}`);
    console.error(`  实算：${b[i] ?? "（这一行该消失）"}`);
    console.error("  重跑 node scripts/gen-number-audit.ts 生成，或改 JUDGED。");
    process.exit(1);
  }
  console.log(`数字覆盖表已是最新：${hits.length} 行不核、${ASSERTED.length} 行已上断言`);
  process.exit(0);
}

writeFileSync(OUT, text, "utf8");
console.log(`数字覆盖表已写：${hits.length} 行不核、${ASSERTED.length} 行已上断言`);

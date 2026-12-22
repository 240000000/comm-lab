#!/usr/bin/env node
/**
 * 文档数字复算。`npm run check:docs`
 *
 * 文档里那些"手抄"的数字（测试条数、BER、EVM、自由距离、子载波数、耗时）
 * 一律在这里用 `src/core` 的同一套函数重算，再回读 README 与 docs/ 下的正文比对。
 * 对不上就退出码 1，并打印文件、行号、文档写的值和实际值。
 *
 * 只查"当前状态"的三份文件：README.md、docs/preview.md、docs/tech-report.md。
 * docs/dialogues/ 是逐字存档，里面的旧数字是历史，不参与复算。
 *
 * 耗时类断言用 10 倍宽带比对（band），因为墙钟随机器与负载变；其余数字按
 * 印刷精度卡（整数严格相等，BER/理论 1%，EVM 0.01 个百分点）。
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

import { simulateAwgn } from '../src/core/metrics.ts';
import { bitsPerSymbol, QAM_ORDERS } from '../src/core/qam.ts';
import { theoryBer } from '../src/core/ber.ts';
import { sweepBer } from '../src/core/curve.ts';
import { sweepConv } from '../src/core/convCurve.ts';
import { freeDistance, correctionCapability } from '../src/core/conv.ts';
import { runOfdm, SUBCARRIERS } from '../src/core/ofdm.ts';
import { chapterByNo, COURSE_CHAPTERS } from '../src/core/course.ts';
import { KNOWLEDGE_TOTAL } from '../src/course/knowledge.ts';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const FILES = ['README.md', 'docs/preview.md', 'docs/tech-report.md', 'docs/works-intro.md', 'docs/提交说明.md', 'docs/评语对照.md'];

const SEED = 20261027; // 三个实验台的默认种子
const PAGE_BITS = 20000; // QAM 页默认统计样本（按比特取整）

const EXACT = { abs: 0 };
const PRINTED = { rel: 0.01 }; // 三位有效数字
const EVM = { abs: 0.01 };
const TIMING = { band: 10 };

// tag 列表：文档里写的 tag 个数与轮次表行数都跟它比
const tagRun = spawnSync('git', ['tag', '-l'], { cwd: ROOT, encoding: 'utf8' });
const tagList = tagRun.status === 0 ? tagRun.stdout.split('\n').map((s) => s.trim()).filter(Boolean) : [];

const now = () => Number(process.hrtime.bigint()) / 1e6;
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

function timed(fn, runs) {
  let value;
  const samples = [];
  for (let i = 0; i < runs; i += 1) {
    const t0 = now();
    value = fn();
    samples.push(now() - t0);
  }
  return { ms: median(samples), value };
}

// ── 1. 测试条数：直接跑一遍 node --test，从输出里读 ─────────────────────────
const testFileCount = readdirSync(join(ROOT, 'tests')).filter((f) => f.endsWith('.test.ts')).length;
// --coverage 只问「哪些行被断言命中」，期望值一概用不到，所以不跑用例：
// 从用例里再跑一遍 node --test 会递归，既慢又会撞资源。
const coverageOnly = process.argv.includes('--coverage');
let testCount = 0;
if (!coverageOnly) {
  const testRun = spawnSync(process.execPath, ['--test'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 128 * 1024 * 1024,
  });
  const testOutput = `${testRun.stdout ?? ''}\n${testRun.stderr ?? ''}`;
  const testCountMatch = testOutput.match(/^(?:ℹ|#) tests (\d+)$/m);
  if (testRun.status !== 0 || !testCountMatch) {
    // 用例红了的时候，真正要看的是「哪条红了、为什么」，不是流水账。
    // 以前这里只打含 fail/tests 的行，结果只剩「ℹ fail 1」，看不出红在哪。
    console.error('check-docs: `node --test` 没跑通，读不到用例数');
    const lines = testOutput.split('\n');
    const marked = lines
      .filter((l) => /^\s*(✖|not ok)\b/.test(l) || /^\s*(AssertionError|Error|TypeError|ReferenceError)\b/.test(l) || /test at tests[\\/]/.test(l))
      .map((l) => l.trimEnd())
      .slice(0, 14);
    console.error(marked.length > 0 ? marked.join('\n') : lines.slice(-14).join('\n'));
    process.exit(1);
  }
  testCount = Number(testCountMatch[1]);
}

// ── 2. QAM：页面默认四档（12 dB，按 20,000 比特截断） ──────────────────────
const pageStats = new Map();
for (const order of QAM_ORDERS) {
  const symbolCount = Math.ceil(PAGE_BITS / bitsPerSymbol(order));
  pageStats.set(order, simulateAwgn({ order, snrDb: 12, symbolCount, seed: SEED }));
}

// 16QAM 0 dB / 20,000 符号，preview 第三节
const qam0 = simulateAwgn({ order: 16, snrDb: 0, symbolCount: 20000, seed: SEED });

// 16QAM 0–20 dB 扫描（preview 第六节与曲线截图）
const berSweep = timed(
  () => sweepBer({ order: 16, fromDb: 0, toDb: 20, stepDb: 1, symbolCount: 20000, seed: SEED }),
  1,
);
const berPoint = (snrDb) => berSweep.value.find((p) => p.snrDb === snrDb);

// 卷积码 0–10 dB 三条线（4 dB 的 203 / 11）
const convSweep = timed(
  () => sweepConv({ fromDb: 0, toDb: 10, stepDb: 1, bits: 20000, seed: SEED }),
  1,
);
const conv4 = convSweep.value.find((p) => p.ebN0 === 4);

// 自由距离与纠错能力
const dFree = freeDistance();
const capability = correctionCapability(dFree.distance);

// 单次 20,000 符号仿真（预热一次再取中位数）
simulateAwgn({ order: 16, snrDb: 12, symbolCount: 20000, seed: SEED });
const singleSim = timed(() => simulateAwgn({ order: 16, snrDb: 12, symbolCount: 20000, seed: SEED }), 5);

// OFDM 200 符号、CP 16、延时 9（§2.6 的 0.0% / 22.9% 与 §2.4 的耗时）
const ofdm = timed(() => runOfdm({ cpLen: 16, delay: 9, symbolCount: 200, seed: SEED }), 3);

// ── 3. 断言清单 ────────────────────────────────────────────────────────────
const rules = [];
const add = (file, label, pattern, expected, tol, parse = undefined) => {
  rules.push({ file, label, pattern, expected, tol, parse });
};

const p12 = (order) => pageStats.get(order);

// 产物体积：文档里那句「本轮 dist/assets/index-*.js 755.58 kB、gzip 259.63 kB，
// index-*.css 63,809 B」只有 build 那一刻才算得出来，所以由 scripts/build.mjs 落一份
// dist/sizes.json，这里读它比对。缺文件（没跑 build）时明确说一声，不静默跳过。
const sizesPath = join(ROOT, 'dist', 'sizes.json');
if (existsSync(sizesPath)) {
  const sizes = JSON.parse(readFileSync(sizesPath, 'utf8'));
  add(
    'docs/tech-report.md',
    '产物体积',
    /本轮 `dist\/assets\/index-\*\.js` ([\d.]+) kB、gzip ([\d.]+) kB，`index-\*\.css` ([\d,]+) B/,
    [sizes.js.kb, sizes.gzip.kb, sizes.css.bytes],
    [EXACT, EXACT, EXACT],
  );
} else {
  console.log('  提示：没有 dist/sizes.json，产物体积那句这轮没核（先 npm run build）');
}

// 覆盖总账的题数：README 第九节那张表里写着「201 道题各自落在哪个模块」。
// 这个数不是手填的，是 scripts/gen-coverage-ledger.ts 从 R185 逐题表算出来的；
// 而那份总账本身由 `node scripts/gen-coverage-ledger.ts --check` 对着代码核过。
// 这里读总账第一张汇总表的「题目总数」，跟 README 那句比。
const ledgerPath = join(ROOT, 'docs', 'criteria', 'R227-覆盖总账.md');
if (!existsSync(ledgerPath)) {
  throw new Error('找不到 ' + ledgerPath + '：覆盖总账没生成，README 里的题数无从核起');
}
const ledgerTotal = Number(
  (readFileSync(ledgerPath, 'utf8').match(/\|\s*题目总数\s*\|\s*(\d+)\s*\|/) ?? [])[1],
);
if (!Number.isFinite(ledgerTotal)) {
  throw new Error('覆盖总账里没读到「题目总数」那一行：' + ledgerPath);
}
add('README.md', '覆盖总账的题数', /(\d+) 道题各自落在哪个模块/, [ledgerTotal], [EXACT]);

// 测试条数
add('README.md', '单测条数', /(\d+) 条单测/, [testCount], [EXACT]);
add('README.md', 'npm test 条数', /`npm test`（(\d+) 条）/, [testCount], [EXACT]);
add('README.md', '当前用例数', /当前 (\d+) 条用例/, [testCount], [EXACT]);
add('docs/preview.md', '测试条数', /测试 (\d+) 条，全部用 Node/, [testCount], [EXACT]);
add('docs/tech-report.md', '测试文件数与条数', /(\d+) 个文件、`npm test` 报 (\d+) 条/, [testFileCount, testCount], [EXACT, EXACT]);
add('docs/tech-report.md', '可复现表的用例数', /\| `npm test` \| [\d.]+ s \| (\d+) 条用例 \|/, [testCount], [EXACT]);
add('docs/tech-report.md', 'npm test 条数（3.3）', /`npm test` 会告诉你 (\d+) 条过没过/, [testCount], [EXACT]);
add('docs/tech-report.md', 'lint 段里的用例数', /真正的逻辑靠 (\d+) 条测试/, [testCount], [EXACT]);

// 知识点条数：两处都从注册表现读（KNOWLEDGE_TOTAL），不手抄

// 内容包：几本书、几门课、多少知识点，一律从清单现读，不手抄
const packIndex = JSON.parse(readFileSync(join(ROOT, 'public/content/index.json'), 'utf8'));
const packList = Array.isArray(packIndex.packs) ? packIndex.packs : [];
const packBooks = packList.length;
const packCourses = new Set(packList.map((p) => p.course)).size;
const packPoints = packList.reduce((sum, p) => sum + (Number(p.points) || 0), 0);
const commPoints = packList.find((p) => p.id === 'comm')?.points ?? 0;
const signalsPoints = packList.find((p) => p.id === 'signals')?.points ?? 0;
const downeyPoints = packList.find((p) => p.id === 'dsp-downey')?.points ?? 0;
const dspPoints = packList.find((p) => p.id === 'dsp')?.points ?? 0;
const imagePoints = packList.find((p) => p.id === 'image')?.points ?? 0;
add('README.md', '内容包本书数', /(\d+) 本书、\d+ 门课、\d+ 个知识点/, [packBooks], [EXACT]);
add('README.md', '内容包课程门数', /\d+ 本书、(\d+) 门课、\d+ 个知识点/, [packCourses], [EXACT]);
add('README.md', '内容包知识点总数', /\d+ 本书、\d+ 门课、(\d+) 个知识点/, [packPoints], [EXACT]);
add('README.md', '通信原理知识点数', /（13 章、(\d+) 个知识点）/, [commPoints], [EXACT]);
add('README.md', '信号与系统知识点数', /信号与系统 (\d+) 个/, [signalsPoints], [EXACT]);
add('README.md', '数字图像处理知识点数', /数字图像处理 (\d+) 个知识点/, [imagePoints], [EXACT]);
add('README.md', '程佩青数字信号处理点数', /数字信号处理（程佩青）(\d+) 个/, [dspPoints], [EXACT]);
add('README.md', '换教材的数字信号处理点数', /数字信号处理（换教材）(\d+) 个/, [downeyPoints], [EXACT]);
  const circuitPoints = packList.find((p) => p.id === 'circuit')?.points ?? 0;
  add('README.md', '电路分析知识点数', /电路分析 (\d+) 个/, [circuitPoints], [EXACT]);
  const mitPoints = packList.find((p) => p.id === 'mit6003')?.points ?? 0;
  add('README.md', 'MIT 6.003 知识点数', /MIT 6\.003 (\d+) 个/, [mitPoints], [EXACT]);

// 16QAM 0 dB / 12 dB 的实测点（preview 第三、四节）
add(
  'docs/preview.md',
  '16QAM 0 dB 误码率',
  /0 dB 时误码率 ([\d.e+-]+)，旁注写着错 ([\d,]+) 个比特，共 ([\d,]+) 个比特/,
  [qam0.ber, qam0.bitErrors, qam0.bitCount],
  [PRINTED, EXACT, EXACT],
);
add(
  'docs/preview.md',
  '16QAM 12 dB 的读数',
  /不是孤零零一个 ([\d.e+-]+)，而是 ([\d,]+) \/ ([\d,]+)/,
  [berPoint(12).ber, berPoint(12).bitErrors, berPoint(12).bitCount],
  [PRINTED, EXACT, EXACT],
);
add('docs/preview.md', '20 dB 零错', /「这次没出错，(\d+) \/ ([\d,]+)」/, [berPoint(20).bitErrors, berPoint(20).bitCount], [EXACT, EXACT]);
add('docs/preview.md', '样本分辨率', /最小误码率就是 (\d+)\/([\d,]+)/, [1, berPoint(12).bitCount], [EXACT, EXACT]);

// 短片截图与 64QAM 位数：同一个 qam0 / p12 真源，正文里抄的三处也纳入核对。
add(
  'docs/tech-report.md',
  '短片截图 0 dB 那屏的 BER 与比特数',
  /0 dB 那一屏写的是 BER `([\d.e+-]+)`、`([\d,]+) \/ ([\d,]+) 比特`/,
  [qam0.ber, qam0.bitErrors, qam0.bitCount],
  [PRINTED, EXACT, EXACT],
);
add(
  'docs/tech-report.md',
  '64QAM 向上取整后的符号数与比特数',
  /（64QAM 每符号 6 比特，向上取整成 ([\d,]+) 个符号、([\d,]+) 个比特）/,
  [p12(64).symbolCount, p12(64).bitCount],
  [EXACT, EXACT],
);
add(
  'docs/works-intro.md',
  '作品介绍里的 12 dB 分母与 20 dB 零错',
  /写「([\d,]+) \/ ([\d,]+)」，20 dB 那种一个比特都没错的情况写「这次没出错 (\d+) \/ ([\d,]+)」/,
  [berPoint(12).bitErrors, berPoint(12).bitCount, berPoint(20).bitErrors, berPoint(20).bitCount],
  [EXACT, EXACT, EXACT, EXACT],
);

// 四档的实测 / 理论 / EVM（tech-report 2.3 的表）
for (const order of QAM_ORDERS) {
  const label = { 2: 'BPSK', 4: 'QPSK', 16: '16QAM', 64: '64QAM' }[order];
  const stat = p12(order);
  const row = new RegExp(
    `^\\| ${label} \\| ([\\d,]+) \\| ([\\d,]+) \\| ([\\d,]+) \\| ([\\d.e+-]+) \\| ([\\d.e+-]+) \\| ([\\d.]+)% \\|$`,
  );
  add(`docs/tech-report.md`, `${label} 12 dB 的一行`, row, [
    stat.symbolCount,
    stat.bitCount,
    stat.bitErrors,
    stat.ber,
    theoryBer(order, 12),
    stat.evmPercent,
  ], [EXACT, EXACT, EXACT, PRINTED, PRINTED, EVM]);
}

// preview 第七节的 64QAM 读数
add(
  'docs/preview.md',
  '64QAM 12 dB 的读数',
  /三个读数来自 ([\d,]+) 个符号 \/ ([\d,]+) 个比特，EVM 仍是 ([\d.]+)%/,
  [p12(64).symbolCount, p12(64).bitCount, p12(64).evmPercent],
  [EXACT, EXACT, EVM],
);

// 卷积码
add(
  'docs/preview.md',
  '卷积码 11 点与 4 dB',
  /(\d+) 个信噪比点、每点 ([\d,]+) 个比特、同一种子，4 dB 时硬判决错 (\d+) 个比特、软判决错 (\d+) 个/,
  [convSweep.value.length, conv4.bits, conv4.hardErrors, conv4.softErrors],
  [EXACT, EXACT, EXACT, EXACT],
);
add('docs/preview.md', '自由距离', /dfree = (\d+) 是程序/, [dFree.distance], [EXACT]);
add('docs/preview.md', '纠错能力', /⌊\((\d+)−1\)\/2⌋ = (\d+)/, [dFree.distance, capability], [EXACT, EXACT]);

// 子载波数
add('README.md', 'OFDM 子载波数', /(\d+) 个子载波/, [SUBCARRIERS], [EXACT]);
add('docs/preview.md', 'OFDM 子载波数', /(\d+) 个子载波/, [SUBCARRIERS], [EXACT]);
add('docs/tech-report.md', 'OFDM 子载波数', /(\d+) 点子载波/, [SUBCARRIERS], [EXACT]);

// 耗时（宽带：墙钟随机器变，只卡量级）
add('docs/preview.md', 'QAM 21 点扫描耗时', /21 点 × ([\d,]+) 符号的曲线本机约 (\d+) ms/, [20000, berSweep.ms], [EXACT, TIMING]);
add('docs/preview.md', '卷积 11 点耗时', /卷积码 (\d+) 点 × ([\d,]+) 比特的三条线约 (\d+) ms/, [convSweep.value.length, 20000, convSweep.ms], [EXACT, EXACT, TIMING]);
add('docs/preview.md', '单次仿真耗时', /单次 ([\d,]+) 个符号的仿真约 ([\d.]+) ms/, [20000, singleSim.ms], [EXACT, TIMING]);
add('docs/tech-report.md', 'OFDM 整链耗时', /实测 ([\d.]+)–([\d.]+) ms/, [ofdm.ms, ofdm.ms], [TIMING, TIMING]);

// OFDM EVM
add(
  'docs/tech-report.md',
  'delay 9 的 EVM',
  /有 CP 侧立刻变成 ([\d.]+)%，无 CP 侧 ([\d.]+)%/,
  [ofdm.value.withCp.evmPercent, ofdm.value.noCp.evmPercent],
  [EVM, EVM],
);

// 作品介绍（docs/works-intro.md）：测试条数、课程视图章数，以及正文引用的实测数字。
// 版本锚点不在这里比数——这个文件是一次性快照，冻结在某个 tag，见文件末尾那段扫描。
// 全部与上面同一套函数算出来的值比对——介绍里的数一个都不许手抄。
const ch13 = chapterByNo(13);
const ch13Fail = ch13.compute({ ...ch13.defaults, ...ch13.failPreset });
const pllResidual = Number(String(ch13Fail.readouts[0].value).split('/')[0].trim());

const evmMin = Math.min(...QAM_ORDERS.map((order) => p12(order).evmPercent));
const evmMax = Math.max(...QAM_ORDERS.map((order) => p12(order).evmPercent));

add('docs/works-intro.md', '测试条数', /([\d,]+) 条测试/, [testCount], [EXACT]);
add('docs/works-intro.md', '测试条数（正文第二处）', /测试 ([\d,]+) 条/, [testCount], [EXACT]);
add('docs/works-intro.md', '测试文件数', /分布在 ([\d,]+) 个文件里/, [testFileCount], [EXACT]);
add('docs/works-intro.md', '课程视图章数', /课程视图 (\d+) 章/, [COURSE_CHAPTERS.length], [EXACT]);
add(
  'docs/works-intro.md',
  '16QAM 12 dB 的误码率与分母',
  /16QAM 的误码率 ([\d.e+-]+)，旁注 ([\d,]+) \/ ([\d,]+)/,
  [p12(16).ber, p12(16).bitErrors, p12(16).bitCount],
  [PRINTED, EXACT, EXACT],
);
add('docs/works-intro.md', '64QAM 12 dB 的误码率', /64QAM 是 ([\d.e+-]+)/, [p12(64).ber], [PRINTED]);
add('docs/works-intro.md', '四档 EVM 的实测区间', /四档的 EVM 实测在 ([\d.]+)% 到 ([\d.]+)% 之间/, [evmMin, evmMax], [EVM, EVM]);
add('docs/works-intro.md', '截图图注的读数分母', /读数条带分母 ([\d,]+) \/ ([\d,]+)/, [p12(16).bitErrors, p12(16).bitCount], [EXACT, EXACT]);
add('docs/works-intro.md', '自由距离与纠错能力', /自由距离 (\d+)，能纠 (\d+) 位/, [dFree.distance, capability], [EXACT, EXACT]);
add(
  'docs/works-intro.md',
  '4 dB 的三条线（硬 / 软 / 不编码）',
  /硬判决错 ([\d,]+) 个、软判决错 ([\d,]+) 个，不编码要错 ([\d,]+) 个/,
  [conv4.hardErrors, conv4.softErrors, conv4.uncodedErrors],
  [EXACT, EXACT, EXACT],
);
add('docs/works-intro.md', 'OFDM 子载波数', /([\d,]+) 个子载波/, [SUBCARRIERS], [EXACT]);
add(
  'docs/works-intro.md',
  '锁相环反例读数',
  // 第 13 章 K = 2.4 是发散，理论那一栏写的是「发散，无稳态」而不是 0.000：
  // 断言跟着页面口径走，顺带把「发散」这个词也钉住。
  /读数变成「([\d.]+) \/ 发散，无稳态」，收敛步数「—」，锁定一栏改口写「发散」/,
  [pllResidual],
  [PRINTED],
);
add(
  'docs/works-intro.md',
  '四条耗时',
  /单次 20,000 符号 ([\d.]+) ms，16QAM 一条 21 点曲线 ([\d.]+) ms，卷积 11 点 ([\d.]+) ms，OFDM 200 符号 ([\d.]+) ms/,
  [singleSim.ms, berSweep.ms, convSweep.ms, ofdm.ms],
  [TIMING, TIMING, TIMING, TIMING],
);

// ── 3.9 三条原理短片：字节与时长从文件里读 ───────────────────────────────
// 表里的数以前是打完短片手改的。mp4 的时长写在 mvhd 里（timescale 与 duration 相除），
// 字节数 statSync 就有；海报是 jpg，字节也是 statSync。改了短片忘了改表，这里会报行号。
const SHORTS = [
  { mp4: 'qam-16qam.mp4', poster: 'qam-poster.jpg' },
  { mp4: 'conv-viterbi.mp4', poster: 'conv-poster.jpg' },
  { mp4: 'ofdm-cp.mp4', poster: 'ofdm-poster.jpg' },
];

function shortStats(short) {
  const mp4Path = join(ROOT, 'public', 'shorts', short.mp4);
  const posterPath = join(ROOT, 'public', 'shorts', short.poster);
  if (!existsSync(mp4Path)) throw new Error('找不到短片：' + mp4Path);
  if (!existsSync(posterPath)) throw new Error('找不到海报：' + posterPath);
  const buf = readFileSync(mp4Path);
  const at = buf.indexOf(Buffer.from('mvhd'));
  if (at < 0) throw new Error(mp4Path + ' 里没有 mvhd，读不到时长');
  const version = buf[at + 4];
  const timescale = version === 0 ? buf.readUInt32BE(at + 16) : buf.readUInt32BE(at + 24);
  const duration = version === 0 ? buf.readUInt32BE(at + 20) : Number(buf.readBigUInt64BE(at + 28));
  return { seconds: duration / timescale, bytes: statSync(mp4Path).size, poster: statSync(posterPath).size };
}

let shortsTotal = 0;
for (const short of SHORTS) {
  const st = shortStats(short);
  shortsTotal += st.bytes;
  const esc = short.mp4.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  add(
    'docs/tech-report.md',
    '短片 ' + short.mp4 + ' 的时长与字节',
    new RegExp('\\| `public/shorts/' + esc + '` \\| ([\\d.]+) 秒 \\| ([\\d,]+) \\| ([\\d,]+) \\|'),
    [st.seconds, st.bytes, st.poster],
    [EXACT, EXACT, EXACT],
  );
}
add('docs/tech-report.md', '三条短片的字节合计', /三条合计 ([\d,]+) 字节/, [shortsTotal], [EXACT]);

const imageProblems = [];

// ── 3.10 docs/images 的图数：一页里写「十张：QAM 四张…」，多一张少一张整段就假了 ──
const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'];
const cnNum = (n) => (n === 2 ? '两' : n >= 0 && n <= 11 ? CN_NUM[n] : String(n));
const imageDir = join(ROOT, 'docs/images');
const imageFiles = readdirSync(imageDir).filter((f) => f.endsWith('.png')).sort();
const countBy = (prefix) => imageFiles.filter((f) => f.startsWith(prefix)).length;
const inventory = { total: imageFiles.length, qam: countBy('qam-'), conv: countBy('conv-'), home: countBy('home-'), course: countBy('course-'), runtime: countBy('runtime-') };
const inventoryPhrase =
  '（那里现在有' + cnNum(inventory.total) + '张：QAM ' + cnNum(inventory.qam) + '张、' +
  '卷积码' + cnNum(inventory.conv) + '张、首页' + cnNum(inventory.home) + '张、课程视图' + cnNum(inventory.course) + '张、运行时' + cnNum(inventory.runtime) + '张）';
const techLines = readFileSync(join(ROOT, 'docs/tech-report.md'), 'utf8').split(/\r?\n/);
const inventoryAt = techLines.findIndex((line) => line.includes('那里现在有'));
if (inventoryAt < 0) {
  imageProblems.push({
    file: 'docs/tech-report.md',
    line: 0,
    label: 'docs/images 的图数',
    missing: true,
    hint: '这一句被改写了：补回那句括注，或改 scripts/check-docs.mjs',
  });
} else if (!techLines[inventoryAt].includes(inventoryPhrase)) {
  const m = techLines[inventoryAt].match(/（那里现在有[^）]*）/);
  imageProblems.push({
    file: 'docs/tech-report.md',
    line: inventoryAt + 1,
    label: 'docs/images 的图数',
    written: m ? m[0] : '（这一行里没有那句括注）',
    actual: inventoryPhrase,
  });
}

// 文档里引用的每一张图都得真在磁盘上——图删了、名字改了，排版时就变成空位。
const imageRefDocs = ['README.md', 'docs/preview.md', 'docs/tech-report.md', 'docs/works-intro.md'];
const missingImages = [];
for (const doc of imageRefDocs) {
  const lines = readFileSync(join(ROOT, doc), 'utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const ref of line.matchAll(/images\/([A-Za-z0-9_-]+\.png)/g)) {
      if (!existsSync(join(imageDir, ref[1]))) missingImages.push({ doc: doc, line: i + 1, name: ref[1] });
    }
  });
}
for (const miss of missingImages) {
  imageProblems.push({
    file: miss.doc,
    line: miss.line,
    label: '引用的图片不存在',
    written: 'images/' + miss.name,
    actual: 'docs/images/ 里没有这个文件',
  });
}
const imageLine = '  docs/images 里 ' + inventory.total + ' 张（QAM ' + inventory.qam + ' / 卷积码 ' + inventory.conv + ' / 首页 ' + inventory.home + ' / 课程视图 ' + inventory.course + ' / 运行时 ' + inventory.runtime + '），文档引用的都真在磁盘上。';

// ── 4. 逐行比对 ────────────────────────────────────────────────────────────
const failures = [];
failures.push(...imageProblems);
let checked = 0;
const perFile = new Map(FILES.map((f) => [f, 0]));
// --coverage 用：每条规则命中过哪些行；没命中的数字行就是「没人核」。
// —— 评语对照与中文数字校验 ——
const CN_DIGIT = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const CN_UNIT = { 十: 10, 百: 100, 千: 1000 };
function cnToInt(text) {
  let total = 0; let section = 0; let number = 0;
  for (const ch of text) {
    if (ch in CN_DIGIT) number = CN_DIGIT[ch];
    else if (ch === '万') { total += (section + number) * 10000; section = 0; number = 0; }
    else if (ch in CN_UNIT) { section += (number || 1) * CN_UNIT[ch]; number = 0; }
    else throw new Error(`无法识别中文数字: ${text}`);
  }
  return total + section + number;
}
add('README.md', '检索条目总数（助教检索）', /答案先在本地 (\d+) 条检索条目里检索/, [KNOWLEDGE_TOTAL], [EXACT]);
add('README.md', '知识点总数（路由表）', /13 章 × 2 档 \+ (\d+) 个知识点/, [commPoints], [EXACT]);
add('docs/评语对照.md', '全站知识点总数（评语对照）', /五门课、七个课程包、([零一二两三四五六七八九十百千万]+)个知识点/, [packPoints], [EXACT], cnToInt);
add('docs/评语对照.md', '反例屏数（评语对照）', /反例索引把([零一二两三四五六七八九十百千万]+)屏按「拆掉的前提」排列：其中([零一二两三四五六七八九十百千万]+)屏真的会让读数变红，另外([零一二两三四五六七八九十百千万]+)屏只让曲线变形/, [packPoints, packPoints - 7, 7], [EXACT, EXACT, EXACT], cnToInt);
add('docs/评语对照.md', '单测条数（现场核对）', /`npm test`（(\d+) 条）/, [testCount], [EXACT]);

const covered = new Map(FILES.map((f) => [f, new Set()]));

for (const rule of rules) {
  const file = join(ROOT, rule.file);
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  let matches = 0;

  lines.forEach((line, index) => {
    const m = line.match(rule.pattern);
    if (!m) return;
    covered.get(rule.file)?.add(index);
    matches += 1;
    for (let i = 0; i < rule.expected.length; i += 1) {
      const raw = m[i + 1];
      const written = rule.parse ? rule.parse(raw) : Number(String(raw).replace(/,/g, ''));
      const actual = rule.expected[i];
      const tol = Array.isArray(rule.tol) ? rule.tol[i] : rule.tol;
      checked += 1;
      const pass = tol.band
        ? written >= actual / tol.band && written <= actual * tol.band
        : Math.abs(written - actual) <= Math.max(tol.abs ?? 0, (tol.rel ?? 0) * Math.abs(actual));
      if (!pass) {
        failures.push({
          file: rule.file,
          line: index + 1,
          label: rule.label,
          written: raw,
          actual,
          hint: tol.band ? `（耗时按 ${tol.band} 倍宽带比对）` : '',
        });
      }
    }
  });

  if (matches === 0) {
    failures.push({
      file: rule.file,
      line: 0,
      label: rule.label,
      missing: true,
      hint: '这句断言在文档里找不到，文档句子被改写过——补回断言或改 scripts/check-docs.mjs',
    });
  }
  perFile.set(rule.file, perFile.get(rule.file) + matches);
}

// 结构性断言：轮次表与 tag 列表一一对应；正文提到的 tag 必须真实存在。
// 这两条不涉及数字，但同样会过期（表只写到 R10、正文写了一个不存在的 tag）。
let structuralLine = '';

if (tagRun.status !== 0) {
  failures.push({
    file: '(git)',
    line: 0,
    label: 'git tag -l',
    missing: true,
    hint: '读不到 tag 列表：check-docs 要在 git 仓库里跑（CI 里 checkout 之后就满足）',
  });
} else {
  const reportLines = readFileSync(join(ROOT, 'docs/rounds.md'), 'utf8').split('\n');
  const headAt = reportLines.findIndex((line) => /^# .*轮次与 tag 对照/.test(line));
  const tableAt = reportLines.findIndex((line, i) => i > headAt && /^\|\s*轮次\s*\|/.test(line));
  const tableLine = tableAt >= 0 ? tableAt + 1 : headAt + 1;
  const rows = [];
  if (headAt >= 0) {
    for (let i = headAt + 1; i < reportLines.length && !/^### /.test(reportLines[i]); i += 1) {
      const m = reportLines[i].match(/^\|\s*(R\d+[a-z]?)\s*\|/);
      if (m) rows.push({ line: i + 1, round: m[1], tag: m[1], text: reportLines[i] });
    }
  }

  const tagSet = new Set(tagList);
  const rowTags = new Set(rows.map((row) => row.tag));

  if (headAt < 0) {
    failures.push({
      file: 'docs/rounds.md',
      line: 0,
      label: '轮次与 tag 对照',
      missing: true,
      hint: '找不到「### … 轮次与 tag 对照」小节，表被改名或删掉了',
    });
  } else {
    if (rows.length !== tagList.length) {
      failures.push({
        file: 'docs/rounds.md',
        line: tableLine,
        label: '轮次表行数与 git tag -l 不一致',
        written: `表里 ${rows.length} 行`,
        actual: `git tag -l 有 ${tagList.length} 个`,
      });
    }
    for (const tag of tagList) {
      if (!rowTags.has(tag)) {
        failures.push({
          file: 'docs/rounds.md',
          line: tableLine,
          label: `轮次表缺 ${tag} 这一行`,
          written: '缺',
          actual: `git tag -l 有 ${tag}`,
        });
      }
    }
    // 轮次表每行的显示宽必须正好 349：CJK 记 2 列，其余记 1 列。
    const displayWidth = (text) => [...text].reduce((sum, ch) => sum + (ch.codePointAt(0) > 0x2e80 ? 2 : 1), 0);
    for (const row of rows) {
      const width = displayWidth(row.text);
      if (width !== 349) {
        failures.push({
          file: 'docs/rounds.md',
          line: row.line,
          label: `轮次表 ${row.round} 这一行显示宽 ${width} 列，不是 349`,
          written: `${width} 列`,
          actual: '349 列',
          hint: '按显示宽补空格：整行 = head + 空格 + 结尾竖线，head 宽 + 空格数 = 348；CJK/全角记 2 列',
        });
      }
    }
    checked += 1; // 每行显示宽 349：整张表算一条断言
    for (const row of rows) {
      if (!tagSet.has(row.tag)) {
        failures.push({
          file: 'docs/rounds.md',
          line: row.line,
          label: `轮次表写了 ${row.tag}，但它不是仓库里的 tag`,
          written: row.tag,
          actual: 'git tag -l 里没有',
        });
      }
    }
  }

  for (const file of FILES) {
    readFileSync(join(ROOT, file), 'utf8').split('\n').forEach((line, i) => {
      const seen = new Set();
      for (const m of line.matchAll(/(?<![\w])R\d+[a-z]?(?![\w])/g)) {
        if (tagSet.has(m[0]) || seen.has(m[0])) continue;
        seen.add(m[0]);
        failures.push({
          file,
          line: i + 1,
          label: `正文提到 ${m[0]}，但 git tag -l 里没有这个 tag`,
          written: m[0],
          actual: 'git tag -l 里没有',
        });
      }
    });
  }

  structuralLine = `  轮次表 ${rows.length} 行，git tag -l ${tagList.length} 个；正文里的 tag 名已逐个核对。`;
}

// 表题与图题：题注写成「表N  内容」（编号 + 两个空格 + 标题，独占一行）。
// 规则：表题恰好 9 条且编号 1–9 连续；每张表（连续 | 开头的行）上一行必须紧贴表题（可隔一个空行）；图至少 3 张且 alt 就是图题。
let captionLine = '';
{
  const reportLines = readFileSync(join(ROOT, 'docs/tech-report.md'), 'utf8').split(/\r?\n/);
  const captions = [];
  const tables = [];
  const figures = [];
  reportLines.forEach((line, i) => {
    const cap = line.match(/^表(\d+)  (.*)$/);
    if (cap) captions.push({ line: i + 1, num: Number(cap[1]) });
    if (line.startsWith('|') && (i === 0 || !reportLines[i - 1].startsWith('|'))) tables.push(i);
    const m = line.match(/^!\[(.*?)\]\((.*?)\)\s*$/);
    if (m) figures.push({ line: i + 1, alt: m[1] });
  });

  if (captions.length !== 9) {
    failures.push({
      file: 'docs/tech-report.md',
      line: captions[0]?.line ?? 0,
      label: '「表N  内容」题注行数不是 9',
      written: `${captions.length} 条`,
      actual: '8 条',
    });
  }
  const nums = captions.map((c) => c.num).join(',');
  if (nums !== '1,2,3,4,5,6,7,8,9') {
    failures.push({
      file: 'docs/tech-report.md',
      line: captions[0]?.line ?? 0,
      label: '表题编号不是从 1 到 9 连续编号',
      written: nums || '空',
      actual: '1,2,3,4,5,6,7,8,9',
    });
  }
  const isCap = (s) => /^表\d+  \S/.test(s);
  for (const at of tables) {
    const prev = at > 0 ? reportLines[at - 1] : '';
    // pandoc 的 gfm 表格必须与上一段之间隔一个空行，否则整块会被当成一段文字；
    // 所以题注与表格之间允许（并要求）恰好一个空行，直贴的旧写法也照旧放行。
    const prev2 = at > 1 ? reportLines[at - 2] : '';
    if (isCap(prev) || (prev === '' && isCap(prev2))) continue;
    failures.push({
      file: 'docs/tech-report.md',
      line: at + 1,
      label: '表格上一行不是「表N  内容」题注',
      written: prev === '' ? '空行' : `「${prev.length > 30 ? `${prev.slice(0, 30)}…` : prev}」`,
      actual: '紧贴一行「表N  内容」',
    });
  }
  if (figures.length < 3) {
    failures.push({
      file: 'docs/tech-report.md',
      line: figures[0]?.line ?? 0,
      label: '插图少于 3 张',
      written: `${figures.length} 张`,
      actual: '至少 3 张',
    });
  }
  for (const fig of figures) {
    if (fig.alt.trim()) continue;
    failures.push({
      file: 'docs/tech-report.md',
      line: fig.line,
      label: '图片缺少图题（alt 文字）',
      written: '空的',
      actual: '一段图题文字',
    });
  }
  captionLine = `  表题 ${captions.length} 条（表格 ${tables.length} 张）、图题 ${figures.length} 条。`;
}


// 课程视图：13 章表逐行与 src/core/course.ts 对齐。参数个数、有没有深度实验台都由代码算，
// 文档里写错一个数字，这里就报哪一行、哪一列。

// 1.6 正文里手写的数字（第 2/6/10 章的反例读数）也从 course.ts 的失败预设重算，
// 免得「数字必须现算」那一节自己手抄。
{
  const reportLines = readFileSync(join(ROOT, 'docs/tech-report.md'), 'utf8').split('\n')
  const ch2 = chapterByNo(2)
  const ch6 = chapterByNo(6)
  const ch10 = chapterByNo(10)
  const ch5 = chapterByNo(5)
  const eyeAt = (alpha, timing) =>
    Number(ch6.compute({ ...ch6.defaults, alpha, timing }).readouts[1].value)
  // 第 5 章 FM 的输出信噪比也现算：制度增益是 3β²(β+1)，一个 β 一个数，
  // 正文里写「翻成 -0.3 dB」和轮次表里那串「25.5 / 32.8 / 40.6 / 45.3」都得跟它对齐。
  const fmOut = (beta, snrIn) =>
    Number.parseFloat(
      ch5
        .compute({ ...ch5.defaults, mode: 3, beta, snrIn })
        .readouts.find((r) => r.label === '输出信噪比').value,
    )
  const cases = [
    {
      label: '第 2 章对偶偏差',
      re: /对偶偏差从机器精度跳到 ([\d.]+)/,
      values: [
        Number(ch2.compute(ch2.failPreset).readouts.find((r) => r.label === '对偶偏差').value),
      ],
    },
    {
      label: '第 6 章反例峰值 ISI',
      re: /峰值 ISI ([\d.]+)/,
      values: [Number(ch6.compute(ch6.failPreset).readouts[1].value)],
    },
    {
      label: '第 6 章三档滚降 ISI',
      re: /ISI 是 ([\d.]+) \/ ([\d.]+) \/ ([\d.]+)/,
      values: [eyeAt(0.05, 0.2), eyeAt(0.35, 0.2), eyeAt(0.99, 0.2)],
    },
    {
      label: '第 10 章混叠误差',
      re: /混叠误差 ([\d.]+)%/,
      values: [Number.parseFloat(ch10.compute(ch10.failPreset).readouts[0].value)],
    },
    {
      label: '第 5 章 FM 失效档输出信噪比',
      re: /输出信噪比翻成 (-?[\d.]+) dB/,
      values: [fmOut(2, 6)],
      tol: 0.1,
      hint: 'FM 制度增益是 3β²(β+1)，β=2、输入 6 dB 的输出按 course.ts 现算',
    },
    {
      label: '第 5 章 FM 四档输出信噪比',
      re: /输出 (-?[\d.]+) \/ (-?[\d.]+) \/ (-?[\d.]+) \/ (-?[\d.]+) dB/,
      values: [fmOut(0.5, 25), fmOut(1, 25), fmOut(2, 25), fmOut(3, 25)],
      tol: 0.1,
      hint: 'β=0.5/1/2/3、25 dB 输入下输出信噪比，按 course.ts 现算',
    },
  ]
  for (const item of cases) {
    checked += item.values.length
    perFile.set('docs/tech-report.md', perFile.get('docs/tech-report.md') + item.values.length)
    const idx = reportLines.findIndex((line) => item.re.test(line))
    if (idx < 0) {
      failures.push({
        file: 'docs/tech-report.md',
        line: 0,
        label: item.label,
        written: '（正文里这一条找不到）',
        actual: item.values.join(' / '),
        hint: '改正文或改这里',
      })
      continue
    }
    const m = reportLines[idx].match(item.re)
    for (let i = 0; i < item.values.length; i += 1) {
      const written = Number(m[i + 1])
      const actual = item.values[i]
      if (Math.abs(written - actual) > (item.tol ?? 0.0015)) {
        failures.push({
          file: 'docs/tech-report.md',
          line: idx + 1,
          label: `${item.label}（第 ${i + 1} 个值）`,
          written: String(written),
          actual: String(actual),
          hint: item.hint,
        })
      }
    }
  }
}

let courseLine = '';
{
  const { COURSE_CHAPTERS } = await import(pathToFileURL(join(ROOT, 'src/core/course.ts')).href);
  const reportLines = readFileSync(join(ROOT, 'docs/tech-report.md'), 'utf8').split(/\r?\n/);
  const headAt = reportLines.findIndex((line) => line.startsWith('| 章 | 标题 | 形态 |'));
  const rows = [];
  if (headAt >= 0) {
    for (let i = headAt + 1; i < reportLines.length; i++) {
      const line = reportLines[i];
      if (!line.startsWith('|')) break;
      if (/^\|\s*-/.test(line)) continue;
      rows.push({
        line: i + 1,
        cells: line.split('|').slice(1, -1).map((cell) => cell.trim()),
      });
    }
  }
  if (headAt < 0) {
    failures.push({
      file: 'docs/tech-report.md',
      line: 0,
      label: '找不到课程视图的 13 章表',
      written: '没有这张表',
      actual: '| 章 | 标题 | 形态 | 参数 | 实验台入口 |',
    });
  } else if (rows.length !== COURSE_CHAPTERS.length) {
    failures.push({
      file: 'docs/tech-report.md',
      line: headAt + 1,
      label: '课程视图表行数与 course.ts 不一致',
      written: `${rows.length} 行`,
      actual: `${COURSE_CHAPTERS.length} 行`,
    });
  } else {
    for (const chapter of COURSE_CHAPTERS) {
      const row = rows[chapter.no - 1];
      const want = [
        String(chapter.no),
        chapter.title,
        chapter.implemented ? '一屏' : chapter.labs?.length ? '深度实验台' : '未实现',
        String(chapter.params.length),
        chapter.labs?.length
          ? chapter.labs.map((lab) => lab.label.replace(/\s*实验台$/, '')).join(' / ')
          : '—',
      ];
      // 13 行 × 5 列逐个比对，全部计入断言总数——「跑了不计数」等于没跑。
      checked += want.length
      perFile.set('docs/tech-report.md', (perFile.get('docs/tech-report.md') ?? 0) + want.length)
      want.forEach((value, col) => {
        const got = row.cells[col] ?? '';
        if (got === value) return;
        failures.push({
          file: 'docs/tech-report.md',
          line: row.line,
          label: `课程视图表第 ${chapter.no} 章第 ${col + 1} 列`,
          written: got === '' ? '空' : got,
          actual: value,
        });
      });
    }
    courseLine = `  课程视图 ${rows.length} 章 × 5 列逐个对上（共 ${rows.length * 5} 条，参数个数与实验台入口由 course.ts 复算）。`;
  }
}

// 自指硬数：技术报告正文里不许再出现「这张表 N 行」「一共 N 个 tag」这类跟着 tag 走的写法。
// 每打一个 tag 就复发一次的错，靠人记是记不住的，所以让脚本每次数一遍。
let selfRefLine = '';
{
  const SELF_REF = [
    { re: /这张表\s*\d+\s*行/, label: '「这张表 N 行」' },
    { re: /一共\s*\d+\s*个\s*tag/, label: '「一共 N 个 tag」' },
    { re: /\d+\s*个\s*tag\s*一一对应/, label: '「N 个 tag 一一对应」' },
    { re: /\d+\s*行\s*[，,]\s*与\s*\d+\s*个\s*tag/, label: '「N 行，与 N 个 tag」' },
    { re: /rev-list\s+--count\s+HEAD[^。\n]*?\d+\s*次提交/, label: '「数 HEAD 得 N 次提交」' },
    { re: /全量\s*\d+\s*(?:行|个\s*tag)/, label: '「全量 N 行」' },
    { re: /记录[^。\n]{0,40}?到\s*R\d+\s*的过程/, label: '「记到 R N 的过程」' },
  ];
  const reportFile = 'docs/tech-report.md';
  const lines = readFileSync(join(ROOT, reportFile), 'utf8').split(/\r?\n/);
  let hits = 0;
  for (const { re, label } of SELF_REF) {
    // 五种写法各算一条断言：扫过就算跑过，命中才算不符。
    checked += 1;
    perFile.set(reportFile, (perFile.get(reportFile) ?? 0) + 1);
    lines.forEach((line, i) => {
      if (line.startsWith('|')) return; // 轮次表的数据行由上面那条「表行数 = tag 数」管着
      const m = line.match(re);
      if (!m) return;
      hits += 1;
      failures.push({
        file: reportFile,
        line: i + 1,
        label: `自指硬数：${label}`,
        written: m[0],
        actual: '不写数字：改成「这张表里」或「表有几行，git tag -l 就有几行」',
      });
    });
  }
  selfRefLine = `  正文里没有跟着 tag 走的自指硬数（${SELF_REF.length} 种写法逐个扫，命中 ${hits} 处）。`;
}

// 作品介绍是一次性快照：版本锚点要么写死一个真实存在的 tag，要么指向 PDF 首页右下角
// 印着的提交号与 tag（每发一版 PDF 都会换，写死就会像 R489 那样过期）。
// 所以这里不校「tag 数相等」——那个数一发新版就该变，冻不住；
// 只校两件事：锚点句式恰好一种且写得对；不写「一共 N 个 tag」这种会漂的数。
let introLine = '';
{
  const introFile = 'docs/works-intro.md';
  const tagSet = new Set(tagList);
  const lines = readFileSync(join(ROOT, introFile), 'utf8').split(/\r?\n/);
  let anchors = 0;
  let anchorTag = '';
  let drift = 0;

  // 一、锚点句式：恰好一处，且指向真实存在的 tag。
  checked += 1;
  perFile.set(introFile, (perFile.get(introFile) ?? 0) + 1);
  lines.forEach((line) => {
    const m = line.match(/本文件对应仓库 tag `(R\d+[a-z]?)`/);
    if (!m) return;
    anchors += 1;
    anchorTag = m[1];
  });
  const dynamicAnchor = lines.filter((line) => line.includes('首页右下角印着提交号与 tag')).length;
  if (anchors === 1) {
    if (!tagSet.has(anchorTag)) {
      failures.push({
        file: introFile,
        line: 3,
        label: `版本锚点写了 ${anchorTag}，但 git tag -l 里没有这个 tag`,
        written: anchorTag,
        actual: 'git tag -l 里没有',
      });
    }
  } else if (anchors === 0 && dynamicAnchor === 1) {
    // 用「首页右下角印着提交号与 tag」代替写死的 tag：每版 PDF 都跟着换，不会过期。
  } else {
    failures.push({
      file: introFile,
      line: 3,
      label: '版本锚点句式',
      written: `${anchors} 处写死的 tag、${dynamicAnchor} 处指向首页右下角`,
      actual: '二选一，恰好一处',
    });
  }

  // 二、正文里出现的每一个 tag 名都必须真实存在（不要求最新，也不要求数量对齐）。
  checked += 1;
  perFile.set(introFile, (perFile.get(introFile) ?? 0) + 1);
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/(?<![\w])R\d+[a-z]?(?![\w])/g)) {
      if (tagSet.has(m[0])) continue;
      failures.push({
        file: introFile,
        line: i + 1,
        label: `介绍里写了 ${m[0]}，但 git tag -l 里没有这个 tag`,
        written: m[0],
        actual: 'git tag -l 里没有',
      });
    }
  });

  // 三、不许写「一共 N 个 tag」这种一发新版就过期的总数。
  checked += 1;
  perFile.set(introFile, (perFile.get(introFile) ?? 0) + 1);
  lines.forEach((line, i) => {
    const m = line.match(/(?:一共|截至这一版，仓库一共)\s*\d+\s*个\s*tag/);
    if (!m) return;
    drift += 1;
    failures.push({
      file: introFile,
      line: i + 1,
      label: '介绍里写了会漂的 tag 总数',
      written: m[0],
      actual: '不写总数：只锚一个 tag，数由轮次表那边跟 git tag -l 对齐',
    });
  });

  introLine = `  作品介绍锚定 tag ${anchorTag || '（缺）'}（tag 名逐个对照 git tag -l），不写会漂的 tag 总数。`;
}

// 提交说明（docs/提交说明.md）：正文一个具体数字都不许写，只许占位符。
// 这份文件打包时由 scripts/pack.mjs 替换成包根的 提交说明.txt；写死数字就会随轮次过期，
// 又会变出第二个没人知道怎么来的 提交说明.txt。
let noteLine = '';
{
  const noteFile = 'docs/提交说明.md';
  const PLACEHOLDERS = [
    '{{TAG}}',
    '{{TESTS}}',
    '{{ASSERTIONS}}',
    '{{PAGES_REPORT}}',
    '{{PAGES_INTRO}}',
    '{{FILES}}',
    '{{CORE_FILES}}',
  ];
  const lines = readFileSync(join(ROOT, noteFile), 'utf8').split(/\r?\n/);
  for (const holder of PLACEHOLDERS) {
    // 七个占位符各算一条：缺哪个就报哪个，打包时会当场替换成实数。
    checked += 1;
    perFile.set(noteFile, (perFile.get(noteFile) ?? 0) + 1);
    if (!lines.some((line) => line.includes(holder))) {
      failures.push({
        file: noteFile,
        line: 1,
        label: `缺占位符 ${holder}`,
        written: '（正文里没有）',
        actual: `正文里要有 ${holder}，打包时替换成当场算出来的值`,
      });
    }
  }
  // 正文不许出现阿拉伯数字：「Node 20 以上」是运行环境要求，不是包里的数，放行。
  checked += 1;
  perFile.set(noteFile, (perFile.get(noteFile) ?? 0) + 1);
  lines.forEach((line, i) => {
    const rest = line.replace(/Node 20/g, '');
    if (!/\d/.test(rest)) return;
    failures.push({
      file: noteFile,
      line: i + 1,
      label: '具体数字（只许占位符）',
      written: line.trim(),
      actual: '数字改成 {{...}} 占位符，由 scripts/pack.mjs 打包时替换',
    });
  });
  noteLine = `  提交说明只写占位符（${PLACEHOLDERS.length} 个占位符齐全，正文没有具体数字）。`;
}

console.log(`check-docs：用 src/core 重算文档数字（种子 ${SEED}）`);
console.log(
  `  测试 ${testCount} 条 / ${testFileCount} 个文件；页面默认 ${PAGE_BITS} 比特，16QAM 12 dB 为 ${p12(16).symbolCount} 个符号、${p12(16).bitCount} 个比特`,
);
// --coverage：列出「含数字但没断言管」的行。不改退出码，只当体检用。
if (process.argv.includes('--coverage')) {
  const skip = /^\s*(\||```|#{1,6}\s|!\[)/;
  for (const file of FILES) {
    const lines = readFileSync(join(ROOT, file), 'utf8').split(/\r?\n/);
    const hit = covered.get(file) ?? new Set();
    // 行号要用 filter 前的下标算；早先退成 lines.indexOf(text)，两行字一样时会指回第一行。
    const withDigits = lines
      .map((text, index) => ({ text, index }))
      .filter((row) => /\d/.test(row.text) && !skip.test(row.text));
    const rows = withDigits.filter((row) => !hit.has(row.index));
    console.log(`\n${file}：${withDigits.length} 行带数字，${withDigits.length - rows.length} 行被断言管，剩 ${rows.length} 行`);
    for (const row of rows) console.log(`  ${row.index + 1}\t${row.text.trim().slice(0, 90)}`);
  }
  process.exit(0);
}
console.log(structuralLine);
console.log(captionLine);
console.log(courseLine);
console.log(introLine);
console.log(selfRefLine);
console.log(noteLine);
console.log(imageLine);
console.log(
  `  本机耗时：单次 20,000 符号 ${singleSim.ms.toFixed(1)} ms；16QAM 21 点 ${berSweep.ms.toFixed(1)} ms；卷积 11 点 ${convSweep.ms.toFixed(1)} ms；OFDM 200 符号 ${ofdm.ms.toFixed(1)} ms`,
);

if (failures.length > 0) {
  for (const f of failures.sort((a, b) => (a.file === b.file ? a.line - b.line : a.file.localeCompare(b.file)))) {
    if (f.missing) {
      console.error(`\n${f.file}  ${f.label}`);
      console.error('  文档：这一条断言找不到。');
      console.error(`  ${f.hint}`);
      continue;
    }
    console.error(`\n${f.file}:${f.line}  ${f.label}`);
    console.error(`  文档：${f.written}`);
    console.error(`  实际：${formatValue(f.actual)}${f.hint ?? ''}`);
  }
  console.error(`\n共 ${failures.length} 处不符，check:docs 未通过。`);
  process.exit(1);
}

const summary = [...perFile.entries()].map(([f, n]) => `${f} ${n}`).join('、');
console.log(`  通过 ${checked} 条断言（${summary}），0 处不符。`);

function formatValue(value) {
  if (typeof value === 'string') return value;
  if (Number.isInteger(value)) return value.toLocaleString('en-US');
  if (Math.abs(value) >= 1e-3 && Math.abs(value) < 1e5) return String(Number(value.toPrecision(6)));
  return value.toExponential(3);
}

/**
 * 给一门新课起骨架：`npm run content:scaffold -- <包id> --title "标题" --course "课程" --textbook "教材"`
 *
 * 只写数据、不碰代码：生成 public/content/<包id>/course.json（一屏可拖的点），
 * 并在 index.json 里登记。之后用 `npm run dev` 打开 `#/pack?id=<包id>` 就能拖；
 * 想加第二屏就照这一屏复制，或导出这一屏改完走 `content:import --into`。
 *
 * 验收（写进 docs/换一本书.md）：
 *   1. 命令跑完 `npm test` 仍全绿——数据变化不该弄红任何用例；
 *   2. `git diff -- src/` 为空——只改数据，不改引擎；
 *   3. `#/pack?id=<包id>` 里拖滑块，曲线跟着动；
 *   4. 重复跑同一个 id 会被拦下，不会覆盖已有内容。
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { CoursePack, PackManifest } from "../src/content/schema.ts";
import { validatePack } from "../src/content/schema.ts";

const defaultRoot = fileURLToPath(new URL("../public/content/", import.meta.url));

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function option(name: string, fallback: string): string {
  const at = process.argv.indexOf(name);
  const value = at > 0 ? process.argv[at + 1] : undefined;
  return value && !value.startsWith("--") ? value : fallback;
}

const id = process.argv[2]?.trim() ?? "";
if (!id || id.startsWith("--")) {
  fail(`用法：npm run content:scaffold -- <包id> [--title 标题] [--course 课程] [--textbook 教材]

包 id 用小写字母开头，只含小写字母、数字与连字符，例如 my-optics`);
}
if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id)) {
  fail(`包 id「${id}」不合规：要小写字母开头，只含小写字母、数字与连字符（例如 my-optics）`);
}

const title = option("--title", `${id} · 我的第一屏`);
const course = option("--course", "自编课程");
const major = option("--major", "通信工程");
const textbook = option("--textbook", "自编讲义");
const root = option("--root", defaultRoot).replace(/[\\/]+$/, "") + "/";

const indexFile = `${root}index.json`;
const packDir = `${root}${id}`;
const packFile = `${packDir}/course.json`;
if (existsSync(packFile)) {
  fail(`已经存在 ${packFile}。换一个包 id，或直接改那份 JSON（本命令不覆盖已有内容）。`);
}
if (!existsSync(indexFile)) fail(`找不到 ${indexFile}，这个仓库不完整。`);

const first = `${id}-first`;
const pack: CoursePack = {
  schema: 1,
  id,
  title,
  subtitle: "换一门课，只要换一份 JSON",
  major: course,
  course,
  textbook,
  points: [
    {
      id: first,
      no: 1,
      title: "第一屏：拖动参数，看曲线怎么动",
      question: "把参数拖到 0，这条曲线会变成什么样？",
      theory: {
        definition: "曲线画的是 y = 参数 × x：参数是这条线的斜率，参数越大线越陡，拖到 0 整条线就贴在横轴上。",
        formula: "y = k·x",
        magnitude: "k=1 时 x=1 处 y=1",
      },
      params: [{ key: "gain", label: "参数（斜率）", min: 0, max: 2, step: 0.05, default: 1 }],
      figure: {
        xLabel: "x",
        yLabel: "y",
        from: "0",
        to: "1",
        curves: [{ label: "y = 参数 × x", expr: "gain*x" }],
      },
      readouts: [{ label: "x = 1 时的 y", expr: "gain", warnWhen: "gain <= 0" }],
      conclusion: "这条线就是一个乘法的样子：参数是几，x = 1 处的高度就是几。",
      handsOn: ["把参数拖到 2，看读数是不是变成 2", "把参数拖回 0，看曲线贴在横轴上"],
      fail: {
        params: { gain: 0 },
        when: "gain <= 0",
        note: "参数为 0 时整条线贴在横轴上，读数也是 0——这不是坏了，是这条线本身的样子。",
      },
    },
  ],
};

const problems = validatePack(pack);
if (problems.length > 0) fail(`生成的包没通过校验：\n${problems.map((one) => `  - ${one}`).join("\n")}`);

mkdirSync(packDir, { recursive: true });
writeFileSync(packFile, `${JSON.stringify(pack, null, 2)}\n`);

const manifest = JSON.parse(readFileSync(indexFile, "utf8")) as PackManifest;
if (manifest.packs.some((one) => one.id === id)) {
  fail(`index.json 里已经有 id 为「${id}」的包，但目录里没有 course.json；先手工清理这一条再重跑。`);
}
manifest.packs.push({
  id,
  title,
  subtitle: pack.subtitle,
  major,
  course,
  textbook,
  path: `${id}/course.json`,
  points: 1,
});
writeFileSync(indexFile, `${JSON.stringify(manifest, null, 2)}\n`);

if (process.argv.includes("--sync-docs")) {
  const repoRoot = fileURLToPath(new URL("../", import.meta.url));
  const packsCount = manifest.packs.length;
  const courses = new Set(manifest.packs.map((one) => one.course));
  const points = manifest.packs.reduce((sum, one) => sum + one.points, 0);

  // R267 的「专业 | 课程 | 教材 | 知识点」表：在表体最后一行后补一行
  const r267 = `${repoRoot}docs/criteria/R267-内容包规范.md`;
  const doc = readFileSync(r267, "utf8");
  const lines = doc.split("\n");
  const header = lines.findIndex((line) => line.includes("| 专业 | 课程 | 教材 | 知识点 |"));
  if (header < 0) fail("R267 里找不到「专业 | 课程 | 教材 | 知识点」表头");
  let last = header;
  while (last + 1 < lines.length && lines[last + 1].startsWith("|")) last += 1;
  const rows = lines.slice(header, last + 1);
  if (!rows.some((line) => line.includes(`| ${course} | ${textbook} |`))) {
    lines.splice(last + 1, 0, `| ${major} | ${course} | ${textbook} | 1（${first}：${pack.points[0].label}） |`);
    writeFileSync(r267, lines.join("\n"));
    console.log(`已补 R267 课程分布表：${course} / ${textbook}`);
  }

  // README 第一句的三个数
  const readmeFile = `${repoRoot}README.md`;
  const readme = readFileSync(readmeFile, "utf8");
  const updated = readme.replace(
    /(\d+) 本书、(\d+) 门课、(\d+) 个知识点/,
    `${packsCount} 本书、${courses.size} 门课、${points} 个知识点`,
  );
  if (updated === readme) fail("README 第一段没找到「N 本书、M 门课、K 个知识点」");
  writeFileSync(readmeFile, updated);

  // 两份派生的体检报告，不重生成就会被 number-audit 判红
  for (const script of ["scripts/gen-counter-audit.ts", "scripts/gen-number-audit.ts"]) {
    console.log(`重生成：${script}`);
    execFileSync(process.execPath, [script], { cwd: repoRoot, stdio: "inherit" });
  }
  console.log(`已同步：${packsCount} 本书、${courses.size} 门课、${points} 个知识点。`);
}

console.log(`已生成 ${packFile}（1 屏），index.json 现在有 ${manifest.packs.length} 个包。`);
console.log(`下一步：npm run dev，打开 #/pack?id=${id} 拖一下；再加一屏就照这份 JSON 的 points[0] 复制。`);
console.log(
  `加 --sync-docs 可自动做完上面三步；不加就要手工：① 在 docs/criteria/R267-内容包规范.md 的课程分布表里补「${course}」与「${first}」；` +
    `② README.md 的「${manifest.packs.reduce((sum, one) => sum + one.points, 0)} 个知识点」要跟着点数改；` +
    `③ 跑 node scripts/gen-counter-audit.ts 重生成 docs/criteria/R298-反例体检.md。`,
);

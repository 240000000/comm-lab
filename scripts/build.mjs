// npm run build 的入口：跑一遍 vite build，把它的输出原样打出来，再从输出里
// 摘出产物体积写进 dist/sizes.json。
//
// 为什么不让 check:docs 自己算：文档里写的是「本轮 dist/assets/index-*.js 755.58 kB、
// gzip 259.63 kB，index-*.css 63,809 B」，这几个数只有 build 那一刻才算得出来。
// 以前每轮改了代码就人工去 dist/ 里看一眼再手抄进文档——抄漏过，也抄错过一位小数。
// 现在 build 末尾落一份机器可读的清单，check:docs 读它比对，文档写错就报行号。
//
// 注意：gzip 取的是 vite 自己打出来的那个数（它用自己的压缩实现），不是我们
// 再压一遍——两边压缩级别不同，数会差一两 kB，文档跟着 vite 走才不会再漂。
import { spawnSync } from "node:child_process";
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const VITE = join(ROOT, "node_modules", "vite", "bin", "vite.js");

const run = spawnSync(process.execPath, [VITE, "build"], {
  cwd: ROOT,
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
process.stdout.write(run.stdout ?? "");
process.stderr.write(run.stderr ?? "");
if (run.status !== 0) {
  console.error(`build: vite build 失败（exit ${run.status ?? "null"}）`);
  process.exit(run.status ?? 1);
}

const output = `${run.stdout ?? ""}\n${run.stderr ?? ""}`;
// 形如：dist/assets/index-dxK7Hymf.js   755.58 kB │ gzip: 259.63 kB
const assetLine = /dist\/assets\/(index-[\w-]+\.(js|css))\s+([\d.]+) kB(?:[^\n]*?gzip:\s*([\d.]+) kB)?/g;
const seen = new Map();
for (const m of output.matchAll(assetLine)) seen.set(m[2], { file: m[1], kb: Number(m[3]), gzipKb: m[4] ? Number(m[4]) : null });

const js = seen.get("js");
const css = seen.get("css");
if (!js || !css || js.gzipKb === null) {
  console.error("build: vite 的输出里没读到 index-*.js / index-*.css 的字节行，dist/sizes.json 没写");
  console.error(output.split("\n").filter((l) => l.includes("dist/assets")).join("\n"));
  process.exit(1);
}

const sizes = {
  js: { file: `assets/${js.file}`, bytes: statSync(join(ROOT, "dist", "assets", js.file)).size, kb: js.kb },
  gzip: { kb: js.gzipKb, bytes: Math.round(js.gzipKb * 1000) },
  css: { file: `assets/${css.file}`, bytes: statSync(join(ROOT, "dist", "assets", css.file)).size },
};

const names = readdirSync(join(ROOT, "dist", "assets")).filter((n) => /^index-.*\.(js|css)$/.test(n));
if (names.length !== 2) console.error(`build: dist/assets 里 index-* 有 ${names.length} 个，文档只描述一个 js 一个 css`);

writeFileSync(join(ROOT, "dist", "sizes.json"), `${JSON.stringify(sizes, null, 2)}\n`, "utf8");
console.log(
  `build: 体积清单已写 dist/sizes.json —— ${sizes.js.file} ${sizes.js.kb} kB（gzip ${sizes.gzip.kb} kB），${sizes.css.file} ${sizes.css.bytes} B`,
);

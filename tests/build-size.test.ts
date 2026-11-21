// 产物体积那句：`docs/tech-report.md` 里写着「本轮 dist/assets/index-*.js 755.58 kB、
// gzip 259.63 kB，index-*.css 63,809 B」。这三个数每轮 build 都可能变，以前靠人
// 去 dist/ 里看一眼再手抄——抄漏过，也抄错过一位小数。
//
// 现在链条是：`npm run build` → `scripts/build.mjs` 跑 vite、从它的输出里摘出体积、
// 落 `dist/sizes.json` → `scripts/check-docs.mjs` 读这份清单比对文档。这一组断言
// 把链条的每一环钉住，任何一环被拆掉（build 不写清单、check-docs 不读清单）都会红。
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../", import.meta.url);
const cwd = root.pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p: string) => readFileSync(join(cwd, p), "utf8");

test("build 走 scripts/build.mjs，而不是裸 vite build", () => {
  const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
  assert.equal(pkg.scripts.build, "tsc -b && node scripts/build.mjs");
  assert.ok(existsSync(join(cwd, "scripts/build.mjs")), "scripts/build.mjs 不存在");
});

test("scripts/build.mjs 从 vite 输出里摘体积，摘不到就报错退出", () => {
  const src = read("scripts/build.mjs");
  assert.match(src, /dist\\\/assets\\\//, "没在解析 dist/assets/ 的产物行");
  assert.match(src, /gzip:/, "没读 vite 打的 gzip 数");
  assert.match(src, /sizes\.json/, "没写 dist/sizes.json");
  assert.match(src, /process\.exit\(1\)/, "摘不到体积时没有失败退出，会静默写空清单");
});

test("check-docs 读 dist/sizes.json 比对 tech-report 的体积句", () => {
  const src = read("scripts/check-docs.mjs");
  assert.match(src, /dist['"],?\s*['"]sizes\.json|sizes\.json/, "没读体积清单");
  assert.match(src, /产物体积/, "没有这条断言");
  assert.match(src, /产物体积那句这轮没核/, "缺清单时没有提示，会静默跳过");
});

test("仓库里已有的体积句与 dist/sizes.json 一致（跑过 build 时）", () => {
  const path = join(cwd, "dist/sizes.json");
  if (!existsSync(path)) return; // 没跑过 build 的环境跳过；check:docs 那边会给提示
  const sizes = JSON.parse(readFileSync(path, "utf8")) as {
    js: { kb: number };
    gzip: { kb: number };
    css: { bytes: number };
  };
  const line = read("docs/tech-report.md")
    .split(/\r?\n/)
    .find((l) => l.includes("本轮 `dist/assets/index-*.js`"));
  assert.ok(line, "tech-report 里那句体积句不见了");
  const m = line.match(/本轮 `dist\/assets\/index-\*\.js` ([\d.]+) kB、gzip ([\d.]+) kB，`index-\*\.css` ([\d,]+) B/);
  assert.ok(m, "体积句的写法变了，check-docs 的正则会失配");
  assert.equal(Number(m[1]), sizes.js.kb, "文档里的 js 体积与 build 清单不一致");
  assert.equal(Number(m[2]), sizes.gzip.kb, "文档里的 gzip 体积与 build 清单不一致");
  assert.equal(Number(m[3].replace(/,/g, "")), sizes.css.bytes, "文档里的 css 体积与 build 清单不一致");
});

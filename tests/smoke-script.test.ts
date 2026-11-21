import { strict as assert } from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import test from "node:test";

const root = new URL("../", import.meta.url);
const read = (rel: string) => readFileSync(new URL(rel, root), "utf8");

const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
const smoke = read("scripts/smoke-pages.mjs");
const readme = read("README.md");

test("冒烟脚本：README 那一格写的命令，就是 package.json 里真跑的那条", () => {
  const script = pkg.scripts["smoke:pages"];
  assert.equal(typeof script, "string", "package.json 里没有 smoke:pages");
  const file = script.replace(/^node\s+/, "").trim();
  assert.equal(script, `node ${file}`, `smoke:pages 不是直接跑一个脚本：${script}`);
  assert.ok(existsSync(new URL(file, root)), `smoke:pages 指向的 ${file} 不存在`);

  // README「九、验收证据」里冒烟那一行的命令格子，必须是 `npm run smoke:pages`
  const section = readme.slice(readme.indexOf("## 九、验收证据"));
  const row = section.split(/\r?\n/).find((line) => line.includes("R220-真页冒烟.md"));
  assert.ok(row, "验收证据表里没有冒烟那一行");
  assert.ok(
    row!.includes("`npm run smoke:pages`"),
    `冒烟那一行的命令写的不是 npm run smoke:pages：${row}`,
  );
});

test("冒烟脚本：缺 dist 时明说「先跑 npm run build」，不假装是页面的错", () => {
  assert.match(smoke, /dist\/index\.html/, "脚本没有检查 dist/index.html");
  assert.match(smoke, /先跑 npm run build/, "缺 dist 时的报错没让人去 build");
});

test("冒烟脚本：base 上没有服务时自己起 preview，并在收尾杀掉", () => {
  assert.match(smoke, /node_modules\/vite\/bin\/vite\.js/, "脚本没有自己起 vite");
  assert.match(smoke, /"preview"/, "起的不是 vite preview");
  assert.match(smoke, /preview\?\.kill\(\)/, "收尾没有杀掉自己起的 preview");
  assert.match(smoke, /probe\(/, "没有探测 base 是否可达");
});

test("冒烟脚本：默认 base 指向仓库的 /comm-lab/，README 那行写清了要先 build", () => {
  assert.ok(smoke.includes("http://localhost:4175/comm-lab/"), "默认 base 不是 localhost:4175/comm-lab/");
  const section = readme.slice(readme.indexOf("## 九、验收证据"));
  const row = section.split(/\r?\n/).find((line) => line.includes("R220-真页冒烟.md"));
  assert.ok(row!.includes("npm run build"), "README 没写要先 npm run build");
});

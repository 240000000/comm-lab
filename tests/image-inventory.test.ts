import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const read = (rel) => readFileSync(new URL(rel, root), "utf8");

const imgs = readdirSync(new URL("docs/images/", root)).filter((f) => f.endsWith(".png")).sort();
const countBy = (prefix) => imgs.filter((f) => f.startsWith(prefix)).length;

test("技术报告里那句「十一张：QAM 四张…」与 docs/images 的实际文件一致", () => {
  const cn = (n) => ({ 0: "零", 1: "一", 2: "两", 3: "三", 4: "四", 5: "五", 6: "六", 7: "七", 8: "八", 9: "九", 10: "十", 11: "十一" }[n] ?? String(n));
  const phrase =
    `（那里现在有${cn(imgs.length)}张：QAM ${cn(countBy("qam-"))}张、` +
    `卷积码${cn(countBy("conv-"))}张、首页${cn(countBy("home-"))}张、` +
    `课程视图${cn(countBy("course-"))}张、运行时${cn(countBy("runtime-"))}张）`;

  assert.ok(
    read("docs/tech-report.md").includes(phrase),
    `技术报告第 163 行那句括注与磁盘对不上，按现在的文件应该写：${phrase}`,
  );
  assert.equal(imgs.length, countBy("qam-") + countBy("conv-") + countBy("home-") + countBy("course-") + countBy("runtime-"), "有图不属于这五个前缀，分组数加起来对不上总数");
});

test("文档里引用的每一张图都真在 docs/images 里", () => {
  const missing = [];
  for (const doc of ["README.md", "docs/preview.md", "docs/tech-report.md", "docs/works-intro.md"]) {
    const lines = read(doc).split(/\r?\n/);
    lines.forEach((line, i) => {
      for (const m of line.matchAll(/images\/([A-Za-z0-9_-]+\.png)/g)) {
        if (!existsSync(new URL(`docs/images/${m[1]}`, root))) missing.push(`${doc}:${i + 1} → images/${m[1]}`);
      }
    });
  }
  assert.deepEqual(missing, [], `这些引用指向不存在的图：\n${missing.join("\n")}`);
});

test("check-docs 里确实在数图，而不是只有这张测试在数", () => {
  const src = read("scripts/check-docs.mjs");
  assert.match(src, /那里现在有/, "缺「那句括注」的定位串");
  assert.match(src, /const imageProblems = \[\]/, "缺收集图片问题的数组");
  assert.match(src, /failures\.push\(\.\.\.imageProblems\)/, "图片问题没并入失败列表（数了但不算数）");
  assert.match(src, /const imageLine = '  docs\/images 里/, "缺收尾那行统计输出");
  assert.match(src, /引用的图片不存在/, "缺「引用不存在的图」这条失败文案");
});

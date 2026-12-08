import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const doc = readFileSync(new URL("docs/round-checklist.md", root), "utf8");

test("收尾清单：五条门禁一条不少", () => {
  const gates = [
    "npx tsc -b",
    "npm run lint",
    "npm test",
    "npm run build",
    "npm run check:docs",
  ];
  const missing = gates.filter((g) => !doc.includes("`" + g + "`"));
  assert.deepEqual(missing, [], `清单里缺这些门禁：${missing.join("、")}`);
});

test("收尾清单：存档三件套都写了路径", () => {
  const parts = ["docs/dialogues/", "docs/rounds.md", "docs/dialogues/INDEX.md"];
  const missing = parts.filter((p) => !doc.includes(p));
  assert.deepEqual(missing, [], `清单里缺这些存档路径：${missing.join("、")}`);
});

test("收尾清单：README 验收表里每条复跑命令都进了清单", () => {
  const readme = readFileSync(new URL("README.md", root), "utf8");
  const start = readme.indexOf("## 九、验收证据");
  assert.ok(start >= 0, "README 里找不到第九节「验收证据」");
  const section = readme.slice(start, readme.indexOf("\n---", start));
  const commands = new Set(
    [...section.matchAll(/^\|[^|]*\|[^|]*\|\s*`([^`]+)`/gm)].map((m) => m[1]),
  );
  assert.ok(commands.size >= 3, `验收表只抽出 ${commands.size} 条复跑命令`);
  const missing = [...commands].filter((c) => !doc.includes("`" + c + "`"));
  assert.deepEqual(missing, [], `清单里没写这些复跑命令：${missing.join("、")}`);
});

test("收尾清单：第十条要求按字面跑，而不是只看文档", () => {
  assert.ok(/按字面跑一遍/.test(doc), "清单里没写「按字面跑一遍」");
  assert.ok(/不能把文档当运行记录/.test(doc), "清单里没说明为什么不能只信文档里的命令");
});

test("收尾清单：真页检查把「脚本能管的」与「人眼要看的」分开", () => {
  const item3 = doc.split(/\r?\n/).find((line) => line.startsWith("3. ")) ?? "";
  assert.ok(/npm run smoke:pages/.test(item3), "第 3 条没提 smoke:pages，机器能管的部分又落回人肉");
  const scripted = ["标红读数", "回到默认"];
  const noScript = scripted.filter((k) => !item3.includes(k));
  assert.deepEqual(noScript, [], `第 3 条没写清脚本断言了什么：${noScript.join("、")}`);
  assert.ok(/脚本管不到/.test(item3), "第 3 条没说明哪些事脚本管不到");
  const eyes = ["标红读数的具体数值", "结论那句话", "标注线"];
  const missing = eyes.filter((k) => !item3.includes(k));
  assert.deepEqual(missing, [], `第 3 条没写清人眼要看什么：${missing.join("、")}`);
});

test("收尾清单：打完 tag 再验，推送范围写清", () => {
  assert.ok(/打完 tag 再跑/.test(doc), "清单里没写「打完 tag 再跑」的顺序");
  assert.ok(/推送到公开仓库/.test(doc), "清单里没写推送什么（main 与 tag）");
  assert.ok(/zip、PDF 与 node_modules 不入库/.test(doc), "清单里没写什么不进仓库");
});

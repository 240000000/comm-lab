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

test("收尾清单：打完 tag 再验，且不教人推送", () => {
  assert.ok(/打完 tag 再跑/.test(doc), "清单里没写「打完 tag 再跑」的顺序");
  assert.ok(!/git push/.test(doc), "清单里还有 git push，和「不推送」的约定冲突");
  assert.ok(/不 push/.test(doc), "清单里没写「不 push」这一条");
});

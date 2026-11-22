import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/**
 * CI 是这条收尾清单的最后一道闸：本地五条门禁跑得再勤，推上去之后只跑 test 和 check:docs，
 * lint 挂了也没人知道。这里把「CI 跑什么」钉住——少一步就红。
 */
const workflow = readFileSync(new URL("../.github/workflows/deploy.yml", import.meta.url), "utf8");

test("CI 必须跑 lint：本地查得出的问题，推上去也要查", () => {
  assert.match(workflow, /name:\s*Lint\s*\n\s*run:\s*npm run lint/, "deploy.yml 里没有 lint 这一步");
});

test("CI 的五步顺序：装依赖 → lint → test → check:docs → build", () => {
  const order = ["npm ci", "npm run lint", "npm test", "npm run check:docs", "npm run build"];
  let previous = -1;
  for (const command of order) {
    const at = workflow.indexOf(command);
    assert.ok(at >= 0, `CI 里没有这一步：${command}`);
    assert.ok(at > previous, `${command} 排得太靠前（或重复出现）`);
    previous = at;
  }
});

test("CI 的两个前提没被删：完整 tag 与 Node 24", () => {
  assert.match(workflow, /fetch-depth:\s*0/, "check:docs 要数 git tag -l，浅克隆会假红");
  assert.match(workflow, /node-version:\s*24/, "Node 24 才默认开类型擦除，node --test 才能直接跑 .ts");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const cwd = new URL("../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

function git(args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

let available = true;
try {
  git(["rev-parse", "--verify", "R192"]);
} catch {
  available = false;
}

const TYPE = /^(feat|fix|test|docs|chore|refactor|perf|build|ci|style)(\([a-z0-9-]+\))?: \S/;

test("提交说明：R192 之后每条都是 type(scope): 说明", (t) => {
  if (!available) return t.skip("本机没有 R192 之前的 git 历史");
  const subjects = git(["log", `R192..HEAD`, "--pretty=%s"]).split("\n").filter(Boolean);
  assert.ok(subjects.length > 0, "R192 之后没有任何提交");
  const bad = subjects.filter((s) => !TYPE.test(s));
  assert.deepEqual(bad, [], `这些提交说明不合格式：${bad.join(" / ")}`);
});

test("提交说明：轮次号写在 tag 里，不写在标题里", (t) => {
  if (!available) return t.skip("本机没有 R192 之前的 git 历史");
  const subjects = git(["log", `R192..HEAD`, "--pretty=%s"]).split("\n").filter(Boolean);
  const bad = subjects.filter((s) => /\[R\d+\]/.test(s));
  assert.deepEqual(bad, [], `这些标题还带着轮次号：${bad.join(" / ")}`);
});

test("一轮一提交：R192 之后的提交条数等于新增的 tag 数", (t) => {
  if (!available) return t.skip("本机没有 R192 之前的 git 历史");
  const commits = Number(git(["rev-list", "--count", "R192..HEAD"]));
  const tags = git(["tag", "--list", "R*", "--merged", "HEAD"])
    .split("\n")
    .filter((n) => /^R\d+$/.test(n) && Number(n.slice(1)) > 192).length;
  assert.equal(commits, tags, `R192 之后有 ${commits} 个提交，却打了 ${tags} 个 tag`);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/**
 * 覆盖总账（R227）是「201 道题各自落在哪」的唯一一张总表，
 * 但它由脚本生成——只要脚本与文档任何一边被改而另一边没跟上，表就在骗人。
 * 这三条把这个一致性变成可机器核的：README 上写的复跑命令必须带 --check，
 * 脚本必须真有不写盘的核对分支，且此刻跑一遍必须通过。
 */
const root = new URL("../", import.meta.url);
const cwd = root.pathname.replace(/^\/([A-Za-z]:)/, "$1");

function runCheck(): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, ["scripts/gen-coverage-ledger.ts", "--check"], {
      cwd,
      encoding: "utf8",
      stdio: "pipe",
    });
    return { status: 0, stdout, stderr: "" };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { status: e.status ?? 1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" };
  }
}

test("README 上覆盖总账那格写的是 --check，而不是会重写文档的生成命令", () => {
  const readme = readFileSync(new URL("README.md", root), "utf8");
  const row = readme.split(/\r?\n/).find((line) => line.startsWith("| `docs/criteria/R227-覆盖总账.md` |"));
  assert.ok(row, "README 里找不到覆盖总账那一行");
  assert.match(row!, /`node scripts\/gen-coverage-ledger\.ts --check`/);
});

test("生成脚本里真有不写盘的核对分支", () => {
  const src = readFileSync(new URL("scripts/gen-coverage-ledger.ts", root), "utf8");
  assert.match(src, /process\.argv\.includes\("--check"\)/);
  assert.match(src, /process\.exit\(1\)/);
  // 核对分支必须出现在 writeFileSync 之前，否则 --check 也会先写盘再报错。
  assert.ok(src.indexOf('"--check"') < src.indexOf("writeFileSync(OUT"));
});

test("此刻跑 --check 通过：文档与代码算的逐行一致", () => {
  const { status, stdout, stderr } = runCheck();
  assert.equal(status, 0, `--check 退出码 ${status}\n${stdout}${stderr}`);
  assert.match(stdout, /覆盖总账已是最新/);
});

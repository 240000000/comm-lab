import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { validatePack } from "../src/content/schema.ts";
import type { CoursePack } from "../src/content/schema.ts";

const script = join(process.cwd(), "scripts", "content-scaffold.ts");

function sandbox(): string {
  const dir = mkdtempSync(join(tmpdir(), "commlab-scaffold-"));
  writeFileSync(join(dir, "index.json"), `${JSON.stringify({ schema: 1, packs: [] }, null, 2)}\n`);
  return dir;
}

function scaffold(dir: string, ...args: string[]) {
  return spawnSync(process.execPath, [script, ...args, "--root", dir], { encoding: "utf8" });
}

test("起一门新课：写入一屏、登记 index.json、能通过 validatePack", () => {
  const dir = sandbox();
  const run = scaffold(dir, "my-optics", "--title", "光学 · 一条线", "--course", "光学");
  assert.equal(run.status, 0, run.stderr || run.stdout);
  const pack = JSON.parse(readFileSync(join(dir, "my-optics", "course.json"), "utf8")) as CoursePack;
  assert.equal(pack.id, "my-optics");
  assert.equal(pack.points.length, 1);
  assert.deepEqual(validatePack(pack), []);
  const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")) as {
    packs: { id: string; path: string; points: number }[];
  };
  assert.deepEqual(
    index.packs.map((one) => [one.id, one.path, one.points]),
    [["my-optics", "my-optics/course.json", 1]],
  );
});

test("同一个包 id 再跑一次会被拦下，不覆盖已有内容", () => {
  const dir = sandbox();
  assert.equal(scaffold(dir, "my-optics").status, 0);
  const second = scaffold(dir, "my-optics");
  assert.notEqual(second.status, 0);
  assert.match(second.stderr, /已经存在/);
});

test("包 id 不合规直接拒绝，不写任何文件", () => {
  const dir = sandbox();
  const run = scaffold(dir, "../evil");
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /不合规/);
  assert.equal(existsSync(join(dir, "..", "evil")), false);
});

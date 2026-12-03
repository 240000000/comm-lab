import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const scriptsDir = join(root, "scripts");
const CRLF = String.fromCharCode(13, 10);

function generators(): { name: string; text: string }[] {
  return readdirSync(scriptsDir)
    .filter((name) => name.startsWith("gen-") && name.endsWith(".ts"))
    .map((name) => ({ name, text: readFileSync(join(scriptsDir, name), "utf8") }));
}

test("生成器只写 LF：Windows 上跑出来的文档，Linux 上也得对得上", () => {
  const bad = generators()
    .filter((one) => one.text.includes('join("' + "\\r\\n" + '")'))
    .map((one) => one.name);
  assert.deepEqual(bad, [], "这些生成器还用 CRLF 拼文档，Linux 上 --check 会红");
});

test("生成器核对前先把换行归一：仓库存的是 LF，Windows 工作树是 CRLF", () => {
  const bad = generators()
    .filter((one) => one.text.includes("onDisk") || one.text.includes("current = readFileSync"))
    .filter((one) => !one.text.includes('split("' + "\\r\\n" + '").join("' + "\\n" + '")'))
    .map((one) => one.name);
  assert.deepEqual(bad, [], "这些生成器直接拿磁盘内容和 LF 文本比，Windows 上会假红");
});

test("生成的报告里不该有 CRLF 字节", () => {
  const docs = [
    "docs/criteria/R218-答案对齐表.md",
    "docs/criteria/R219-反例真页表.md",
    "docs/criteria/R226-缺口分型.md",
    "docs/criteria/R227-覆盖总账.md",
    "docs/criteria/R244-数字覆盖.md",
    "docs/criteria/R247-滑块体检.md",
    "docs/criteria/R275-迁移进度.md",
    "docs/criteria/R298-反例体检.md",
  ];
  const bad = docs.filter((rel) => readFileSync(join(root, rel), "utf8").includes(CRLF));
  assert.deepEqual(bad, [], "这些报告在 Windows 上是 CRLF，推到 CI 会因为比对失败变红");
});

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

// 「加一门课要动几处」这句话本身也要能验：技术报告 8.6 列出的字段名、文件路径、
// 命令，都在这里回读源码与清单核对。改名或挪路径，这条会先红，再去改文档。
const ROOT = new URL("../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, ROOT), "utf8");

const PACK_FIELDS = ["schema", "id", "title", "points"];
const POINT_FIELDS = ["id", "no", "title", "question", "params", "figure", "readouts", "conclusion"];

test("加课成本：8.6 列的必填字段在 schema 里真有，清单里的包文件真能打开", () => {
  assert.equal(PACK_FIELDS.length + POINT_FIELDS.length, 12, "必填字段总数应是十二个");

  const schema = read("src/content/schema.ts");
  const report = read("docs/tech-report.md");
  const section = report.split("### 8.6 加一门课要动几处")[1] ?? "";
  assert.ok(section.length > 200, "技术报告里找不到 8.6 小节");

  for (const name of [...PACK_FIELDS, ...POINT_FIELDS]) {
    assert.ok(section.includes("`" + name + "`"), `8.6 没写必填字段 ${name}`);
    assert.ok(
      new RegExp(`\\n\\s{2}${name}(\\?)?:\\s`).test(schema),
      `src/content/schema.ts 里没有字段 ${name}，文档里的字段名过时了`,
    );
  }

  assert.ok(section.includes("public/content/<课>/course.json"), "8.6 没写包文件路径");
  assert.ok(section.includes("public/content/index.json"), "8.6 没写清单路径");
  assert.ok(section.includes("npm test"), "8.6 没写校验命令");
  assert.ok(section.includes("#/pack/<id>"), "8.6 没写页面入口");

  const manifest = JSON.parse(read("public/content/index.json")) as {
    schema: number;
    packs: Array<{ id: string; path: string; points: number }>;
  };
  assert.equal(manifest.schema, 1);
  assert.ok(manifest.packs.length > 0, "清单里一份包都没有");
  for (const entry of manifest.packs) {
    const file = new URL("public/content/" + entry.path, ROOT);
    assert.ok(existsSync(file), `清单登记的 ${entry.path} 在磁盘上不存在`);
  }
});

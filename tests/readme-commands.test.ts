import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * README 的命令表必须把 package.json 里的每个脚本都交代一遍。
 *
 * 之前这一节叫「四条命令」，`lint` 与 `smoke:pages` 都是后来加的，加完没人回头补 README，
 * 于是「照 README 做」的人永远跑不到这两条。这条测试把「脚本存在」与「README 提过」绑在一起：
 * 以后谁再往 package.json 加脚本，忘了写进 README 就会红在这里。
 */

const root = new URL("../", import.meta.url);
const readme = readFileSync(new URL("README.md", root), "utf8");
const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8")) as {
  scripts: Record<string, string>;
};

const COMMAND_TABLE_HEADING = "## 四、命令表";
const TABLE_START = readme.indexOf(COMMAND_TABLE_HEADING);
const NEXT_SECTION = readme.indexOf("## 五、", TABLE_START);
const table = readme.slice(TABLE_START, NEXT_SECTION);

/** 脚本在 README 里的写法：npm 内置的 test 可以直接 `npm test`，其余都是 `npm run <name>`。 */
function mentionOf(name: string): string {
  return name === "test" ? "`npm test`" : `\`npm run ${name}\``;
}

test("命令表：package.json 的每个脚本都在 README 里有一行", () => {
  assert.ok(TABLE_START >= 0, "README 里没找到「## 四、命令表」");
  assert.ok(NEXT_SECTION > TABLE_START, "命令表后面没有紧跟下一节");

  const missing = Object.keys(pkg.scripts).filter((name) => !table.includes(mentionOf(name)));
  assert.deepEqual(missing, [], `命令表缺这些脚本：${missing.join("、")}`);

  const rows = table.split(/\r?\n/).filter((line) => line.startsWith("| `"));
  assert.ok(rows.length >= Object.keys(pkg.scripts).length, `命令表只有 ${rows.length} 行`);
});

test("命令表：每个 npm run 的脚本名都真在 package.json 里", () => {
  const named = [...table.matchAll(/`npm run ([a-z:]+)`/g)].map((m) => m[1]);
  assert.ok(named.length > 0, "命令表里没有任何 npm run 命令");

  const unknown = named.filter((name) => !(name in pkg.scripts));
  assert.deepEqual(unknown, [], `命令表写了不存在的脚本：${unknown.join("、")}`);
});

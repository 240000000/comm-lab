import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const cwd = root.pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (rel: string) => readFileSync(new URL(rel, root), "utf8");

type CheckRun = { status: number; stdout: string; stderr: string };

// 只跑一次的话，CI 上偶发的红只剩下「退出码 1」这一条信息，读不到差在哪一行。
// 失败时再跑一次，把两次的 stdout/stderr 一起放进断言消息——CI 的注解只有这段。
function runCheck(): CheckRun {
  try {
    const stdout = execFileSync(process.execPath, ["scripts/gen-number-audit.ts", "--check"], {
      cwd,
      encoding: "utf8",
      stdio: "pipe",
      // 默认 1 MB：万一生成脚本把整张表打出来，子进程会以 ENOBUFS 被杀，看起来像「退出 1」。
      maxBuffer: 16 * 1024 * 1024,
    });
    return { status: 0, stdout, stderr: "" };
  } catch (err) {
    const e = err as { status?: number | null; signal?: string | null; stdout?: string; stderr?: string };
    const signal = e.signal ? `（被信号 ${e.signal} 终止）` : "";
    return { status: e.status ?? 1, stdout: e.stdout ?? signal, stderr: e.stderr ?? "" };
  }
}

test("数字覆盖表跟文档对得上：生成脚本 --check 退出 0", () => {
  const first = runCheck();
  if (first.status !== 0) {
    const second = runCheck();
    assert.fail(
      [
        `生成脚本 --check 退出 ${first.status}（紧接着再跑一次退出 ${second.status}）`,
        "--- 第一次 stdout ---",
        first.stdout,
        "--- 第一次 stderr ---",
        first.stderr,
        "--- 第二次 stdout ---",
        second.stdout,
        "--- 第二次 stderr ---",
        second.stderr,
      ].join("\n"),
    );
  }
  assert.match(first.stdout, /数字覆盖表已是最新/, `实际输出：${first.stdout}`);
});

test("表里两块都在：已上断言的、明写不核的", () => {
  const doc = read("docs/criteria/R244-数字覆盖.md");
  assert.match(doc, /## 一、这一轮补上断言的三行/, "缺「已上断言」那节");
  assert.match(doc, /## 二、明写不核的/, "缺「不核」那节");

  const judged = doc.split("## 二、明写不核的")[1].split("## 三、")[0];
  const rows = judged.split(/\r?\n/).filter((line) => /^\| `docs\/|^\| `README\.md:/.test(line));
  assert.ok(rows.length >= 10, `不核的行只有 ${rows.length} 条，太少，像是生成断了`);

  const asserted = doc.split("## 一、")[1].split("## 二、")[0];
  const aRows = asserted.split(/\r?\n/).filter((line) => /^\| `/.test(line));
  assert.equal(aRows.length, 3, `该轮补断言的三行，表里只有 ${aRows.length} 条`);

  for (const row of rows) {
    assert.match(row, /\| [^|]+ \| [^|]+ \|\s*$/, `这行少了「为什么」那一列：${row}`);
  }
});

test("没人判定的行会让生成脚本炸，而不是默默放过", () => {
  const src = read("scripts/gen-number-audit.ts");
  assert.match(src, /既没有断言也没有判定/, "缺「这行没人管」的报错文案");
  assert.match(src, /const JUDGED: Verdict\[\] = \[/, "缺 JUDGED 判定表");
  assert.match(src, /--check/, "缺 --check 模式");
  assert.match(src, /process\.exit\(1\)/, "对不上时没退出非零");
});

test("整份不核的文档只有认得出的一份，而且理由写清了", () => {
  const doc = read("docs/criteria/R244-数字覆盖.md");
  const section = doc.split("## 三、整份不核的文档")[1].split("## 四、")[0];
  const rows = section.split(/\r?\n/).filter((line) => /^\| `/.test(line));

  // 白名单只该有「已经录完的成片稿」这一类。多一条就得在这里说清楚它为什么不算漏网。
  assert.deepEqual(
    rows.map((row) => row.match(/^\| `([^`]+)`/)![1]),
    ["docs/video-script.md"],
    "整份不核的文档清单变了：新增的要么上断言，要么在这里给出理由",
  );
  for (const row of rows) {
    const why = row.split("|")[2] ?? "";
    assert.ok(why.trim().length >= 20, `这条整份不核的理由太短，等于没写：${row}`);
  }

  const src = read("scripts/gen-number-audit.ts");
  assert.match(src, /const EXEMPT_DOCS/, "生成脚本里没有整份不核的白名单");
  assert.match(src, /整份不核的文档没写理由/, "白名单允许空理由");
  assert.match(src, /整份不核的文档不能同时在逐行判定里/, "白名单可能与逐行判定重叠");
  assert.match(src, /整份不核的文档已经不存在了/, "白名单里的文件删了也不报错");
});

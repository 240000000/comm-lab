/**
 * 交换包四场景演示：外部作者只交 JSON 时，导入与往返这条线会怎么接。
 *
 *   node --experimental-strip-types scripts/demo-exchange.ts
 *
 * 四个场景都是真的跑 CLI，不是模拟：
 *   1. 坏点：少一个必填字段 → 整包拦下，目标文件一个字节不动；
 *   2. 覆盖：本地点被别人改过 → 不带 --force 拒绝，带 --force 才替换并留痕；
 *   3. 撞号：同一份点导进已有同名点的包 → 另立来源标签；标签也撞 → 报错让人改名。
 *   4. 往返：导出两点，改其中一点再导回 → 不带 --force 另立一点（不碰原文件），带了替换 1、未变 1，再导一次未变 2。
 *
 * 输出是确定性的（临时目录、时间戳都换成占位），
 * tests/exchange-demo.test.ts 会重新生成并和 docs/archive 里那份逐字比对。
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../", import.meta.url));
const node = process.execPath;

const sha = (path: string): string => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 16);

const run = (args: string[]): { code: number; text: string } => {
  const result = spawnSync(node, ["--experimental-strip-types", ...args], { cwd: repo, encoding: "utf8" });
  return { code: result.status ?? -1, text: `${result.stdout ?? ""}${result.stderr ?? ""}`.trim() };
};

export function runDemo(): { text: string; ok: boolean } {
  const tmp = mkdtempSync(join(tmpdir(), "commlab-demo-"));
  const lines: string[] = [];
  const verdicts: boolean[] = [];
  const clean = (text: string): string =>
    text.replaceAll(tmp, "<临时目录>").replace(/20\d\d-\d\d-\d\dT[\d:.]+Z/g, "<时间>");
  const say = (text: string): void => {
    lines.push(clean(text));
  };

  // 先从真实仓库导出一份单点，保证走的是真实交换格式。
  const bundle = join(tmp, "sig-rms.json");
  const exported = run(["scripts/content-export.ts", "signals", "--points", "sig-rms", "--out", bundle]);
  if (exported.code !== 0) {
    return { text: `导出失败：${clean(exported.text)}`, ok: false };
  }
  const original = readFileSync(bundle, "utf8");

  say("交换包四场景演示（R513）");
  say("命令都在仓库根执行，路径里的临时目录已换成正名。");
  say("");

  // 一、坏点
  {
    say("一、坏点：少一个必填字段");
    const bad = JSON.parse(original) as { points: Record<string, unknown>[] };
    delete bad.points[0].question;
    const badFile = join(tmp, "bad.json");
    writeFileSync(badFile, `${JSON.stringify(bad, null, 2)}\n`);
    const packFile = join(tmp, "pack-dsp.json");
    copyFileSync(join(repo, "public/content/dsp/course.json"), packFile);
    const before = sha(packFile);
    const out = run(["scripts/content-import.ts", badFile, "--pack-file", packFile, "--write"]);
    const after = sha(packFile);
    say(`$ node scripts/content-import.ts <临时目录>/bad.json --pack-file <临时目录>/pack-dsp.json --write`);
    say(clean(out.text.split("\n").slice(0, 3).join("\n")));
    const passed = out.code !== 0 && before === after;
    say(`退出码 ${out.code}；目标文件 ${before === after ? "一个字节没动" : "被改动了"}。`);
    verdicts.push(passed);
    say("");
  }

  // 二、覆盖：改动导回原包；不带 --force 只另立，带了才替换
  {
    say("二、覆盖：改过的点导回原包，不带 --force 不覆盖");
    const packFile = join(tmp, "pack-signals-own.json");
    copyFileSync(join(repo, "public/content/signals/course.json"), packFile);
    const touched = JSON.parse(original) as { points: { title: string }[] };
    touched.points[0].title = `${touched.points[0].title}（改过）`;
    const changed = join(tmp, "sig-rms-changed.json");
    writeFileSync(changed, `${JSON.stringify(touched, null, 2)}\n`);
    const noForce = run(["scripts/content-import.ts", changed, "--pack-file", packFile, "--write"]);
    const withForce = run(["scripts/content-import.ts", changed, "--pack-file", packFile, "--write", "--force"]);
    say(`不带 --force：退出码 ${noForce.code}`);
    say(clean(noForce.text.split("\n")[0]));
    const forked = (JSON.parse(readFileSync(packFile, "utf8")) as { points: { id: string; title: string }[] }).points;
    say(
      `包里的 id：${forked
        .filter((point) => point.id.startsWith("sig-rms"))
        .map((point) => `${point.id}${point.id === "sig-rms" ? "（旧的点还在）" : "（另立的）"}`)
        .join("、")}。`,
    );
    say(`带 --force：退出码 ${withForce.code}（${withForce.text.split("\n")[0]}）`);
    const saved = JSON.parse(readFileSync(packFile, "utf8")) as {
      points: { id: string; title: string; importedFrom?: { packId: string; at: string } }[];
    };
    const moved = saved.points.find((point) => point.id === "sig-rms");
    const stamped = moved?.importedFrom?.packId === "signals" && /^\d{4}-\d\d-\d\dT/.test(moved?.importedFrom?.at ?? "");
    say(`替换后：${moved?.title ?? "找不到"}；来源 ${moved?.importedFrom?.packId ?? "无"}；时间戳${stamped ? "是 ISO 串" : "缺失"}。`);
    const forkedKept = forked.some((point) => point.id === "sig-rms-signals") && forked.some((point) => point.id === "sig-rms");
    verdicts.push(noForce.code === 0 && forkedKept && withForce.code === 0 && stamped);
    say("");
  }

  // 三、撞号
  {
    say("三、撞号：同一个点第二次改完再进，来源标签也撞");
    const packFile = join(tmp, "pack-dsp.json");
    copyFileSync(join(repo, "public/content/dsp/course.json"), packFile);
    const variants = ["甲", "乙", "丙"].map((tag, index) => {
      const copy = JSON.parse(original) as { points: { title: string }[] };
      copy.points[0].title = `${copy.points[0].title}（${tag}）`;
      const path = join(tmp, `sig-rms-${index}.json`);
      writeFileSync(path, `${JSON.stringify(copy, null, 2)}\n`);
      return path;
    });
    const first = run(["scripts/content-import.ts", variants[0], "--pack-file", packFile, "--write"]);
    const second = run(["scripts/content-import.ts", variants[1], "--pack-file", packFile, "--write"]);
    const third = run(["scripts/content-import.ts", variants[2], "--pack-file", packFile, "--write"]);
    say(`第一次：退出码 ${first.code}；${first.text.split("\n")[0]}`);
    const saved = JSON.parse(readFileSync(packFile, "utf8")) as { points: { id: string }[] };
    const added = saved.points.filter((point) => point.id.startsWith("dsp-sig-rms")).map((point) => point.id);
    say(`两次导入后包里的 id：${added.join("、") || "没有"}。`);
    say(`第二次（另立来源标签）：退出码 ${second.code}；${second.text.split("\n")[0]}`);
    say(`第三次（标签也撞）：退出码 ${third.code}`);
    say(clean(third.text.split("\n")[0]));
    verdicts.push(
      first.code === 0 &&
        second.code === 0 &&
        third.code !== 0 &&
        added.some((id) => id === "dsp-sig-rms-signals"),
    );
    say("");
  }

  // 四、往返
  {
    say("四、往返：导出两点、改一点、再导回");
    const pair = join(tmp, "two-points.json");
    const exportedPair = run(["scripts/content-export.ts", "signals", "--points", "sig-zoh,sig-parseval", "--out", pair]);
    if (exportedPair.code !== 0) {
      return { text: `导出失败：${clean(exportedPair.text)}`, ok: false };
    }
    const two = JSON.parse(readFileSync(pair, "utf8")) as { points: { id: string; conclusion: string }[] };
    two.points[0].conclusion = `${two.points[0].conclusion}（外部作者补的一句）`;
    const editedFile = join(tmp, "edited.json");
    writeFileSync(editedFile, `${JSON.stringify(two, null, 2)}\n`);
    const packFile = join(tmp, "pack-signals.json");
    copyFileSync(join(repo, "public/content/signals/course.json"), packFile);
    const noForce = run(["scripts/content-import.ts", editedFile, "--pack-file", packFile]);
    say(`不带 --force：退出码 ${noForce.code}；${noForce.text.split("\n")[0]}`);
    const beforeForce = sha(packFile);
    const forced = run(["scripts/content-import.ts", editedFile, "--pack-file", packFile, "--force", "--write"]);
    say(`带 --force：退出码 ${forced.code}；${forced.text.split("\n")[0]}`);
    const again = run(["scripts/content-import.ts", editedFile, "--pack-file", packFile]);
    say(`再导一次：退出码 ${again.code}；${again.text.split("\n")[0]}`);
    verdicts.push(
      noForce.code === 0 &&
        noForce.text.includes("新增 1、替换 0、未变 1") &&
        beforeForce === sha(join(repo, "public/content/signals/course.json")) &&
        forced.code === 0 &&
        forced.text.includes("替换 1、未变 1") &&
        again.code === 0 &&
        again.text.includes("未变 2"),
    );
    say("");
  }

  const ok = verdicts.every(Boolean);
  say(ok ? "四件事都按预期拦下或放行。" : "有场景没按预期走，见上面的退出码。");
  return { text: `${lines.join("\n")}\n`, ok };
}

if (process.argv[1] && relative(repo, process.argv[1]).replaceAll("\\", "/") === "scripts/demo-exchange.ts") {
  const { text, ok } = runDemo();
  process.stdout.write(text);
  const at = process.argv.indexOf("--write");
  if (at >= 0) {
    const out = process.argv[at + 1];
    if (!out) {
      console.error("--write 后面要跟文件路径");
      process.exit(2);
    }
    writeFileSync(join(repo, out), text);
    console.error(`记录已写入 ${out}`);
  }
  process.exit(ok ? 0 : 1);
}

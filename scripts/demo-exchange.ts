/**
 * 交换包四场景演示：外部作者只交 JSON 时，导入与往返这条线会怎么接。
 *
 *   node --experimental-strip-types scripts/demo-exchange.ts
 *
 * 四个场景都是真的跑 CLI，不是模拟：
 *   1. 坏点：少一个必填字段 → 整包拦下，目标文件一个字节不动；
 *   2. 同一点：导回原包的那一份被改过 → 不带 --force 拒绝，带 --force 原位替换并留痕，编号不漂；
 *   3. 两位作者：不同来源写了同名点 → 各自另立来源标签；同一份再导一次算未变，
 *      改过之后没 --force 也拒绝，带了就在原来那一位上替换；
 *   4. 往返：导出两点、改一点、导回 → 不带 --force 一个字节不动，带了替换 1、未变 1，再导一次未变 2。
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

type Saved = {
  points: { id: string; no: number; title: string; conclusion: string; importedFrom?: { packId: string; pointId: string; at: string } }[];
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

  say("交换包四场景演示（R516）");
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

  // 二、同一点：改过的点导回原包；不带 --force 拒绝，带了原位替换
  {
    say("二、同一点：改过的点导回原包，不带 --force 不覆盖");
    const packFile = join(tmp, "pack-signals-own.json");
    copyFileSync(join(repo, "public/content/signals/course.json"), packFile);
    const before = sha(packFile);
    const source = JSON.parse(original) as { points: { title: string }[] };
    source.points[0].title = `${source.points[0].title}（改过）`;
    const changed = join(tmp, "sig-rms-changed.json");
    writeFileSync(changed, `${JSON.stringify(source, null, 2)}\n`);
    const noForce = run(["scripts/content-import.ts", changed, "--pack-file", packFile, "--write"]);
    say(`不带 --force：退出码 ${noForce.code}`);
    say(clean(noForce.text.split("\n")[0]));
    const untouched = before === sha(packFile);
    say(`目标文件 ${untouched ? "一个字节没动" : "被改动了"}。`);
    const withForce = run(["scripts/content-import.ts", changed, "--pack-file", packFile, "--write", "--force"]);
    say(`带 --force：退出码 ${withForce.code}（${withForce.text.split("\n")[0]}）`);
    const saved = JSON.parse(readFileSync(packFile, "utf8")) as Saved;
    const at = saved.points.findIndex((point) => point.id === "sig-rms");
    const moved = saved.points[at];
    const originalPoint = (JSON.parse(readFileSync(join(repo, "public/content/signals/course.json"), "utf8")) as Saved).points.find(
      (point) => point.id === "sig-rms",
    );
    const stamped = moved?.importedFrom?.packId === "signals" && /^\d{4}-\d\d-\d\dT/.test(moved?.importedFrom?.at ?? "");
    const inPlace = at >= 0 && moved?.no === originalPoint?.no;
    say(`替换后：第 ${at + 1} 位仍是 ${moved?.id ?? "找不到"}（编号 ${moved?.no ?? "?"}）；来源 ${moved?.importedFrom?.packId ?? "无"}；时间戳${stamped ? "是 ISO 串" : "缺失"}。`);
    const again = run(["scripts/content-import.ts", changed, "--pack-file", packFile]);
    say(`再导一次：退出码 ${again.code}（${again.text.split("\n")[0]}）`);
    verdicts.push(
      noForce.code !== 0 && untouched && withForce.code === 0 && stamped && inPlace && again.code === 0 && again.text.includes("未变 1"),
    );
    say("");
  }

  // 三、两位作者：不同来源写了同名点，各立标签；同一份再导算未变，改过要 --force
  {
    say("三、两位作者：不同来源写了同名点，各立标签");
    const packFile = join(tmp, "pack-dsp.json");
    copyFileSync(join(repo, "public/content/dsp/course.json"), packFile);
    const writeVariant = (packId: string, title: string): string => {
      const copy = JSON.parse(original) as { source: { packId: string }; points: { title: string }[] };
      copy.source.packId = packId;
      copy.points[0].title = title;
      const path = join(tmp, `sig-rms-${packId}.json`);
      writeFileSync(path, `${JSON.stringify(copy, null, 2)}\n`);
      return path;
    };
    const alpha = writeVariant("alpha", "甲外部作者的点");
    const beta = writeVariant("beta", "乙外部作者的点");
    const first = run(["scripts/content-import.ts", alpha, "--pack-file", packFile, "--write"]);
    const second = run(["scripts/content-import.ts", beta, "--pack-file", packFile, "--write"]);
    const saved = JSON.parse(readFileSync(packFile, "utf8")) as Saved;
    const alphaPoint = saved.points.find((point) => point.importedFrom?.packId === "alpha");
    const betaPoint = saved.points.find((point) => point.importedFrom?.packId === "beta");
    const ids = [alphaPoint?.id, betaPoint?.id].filter((id): id is string => Boolean(id));
    say(`第一位（alpha）：退出码 ${first.code}（${first.text.split("\n")[0]}）`);
    say(`第二位（beta）：退出码 ${second.code}（${second.text.split("\n")[0]}）`);
    say(`包里的 id：${ids.join("、") || "没有"}（来源不同，别立标签）。`);
    const repeat = run(["scripts/content-import.ts", beta, "--pack-file", packFile, "--write"]);
    say(`beta 再导一次：退出码 ${repeat.code}（${repeat.text.split("\n")[0]}）`);
    const editedPath = writeVariant("beta", "乙外部作者的点（改过）");
    const noForce = run(["scripts/content-import.ts", editedPath, "--pack-file", packFile, "--write"]);
    say(`beta 改过再进（不带 --force）：退出码 ${noForce.code}（${noForce.text.split("\n")[0]}）`);
    const forced = run(["scripts/content-import.ts", editedPath, "--pack-file", packFile, "--write", "--force"]);
    const afterForce = JSON.parse(readFileSync(packFile, "utf8")) as Saved;
    const movedBeta = afterForce.points.find((point) => point.importedFrom?.packId === "beta");
    say(
      `带 --force：退出码 ${forced.code}（${forced.text.split("\n")[0]}）；${betaPoint?.id ?? "?"} 编号 ${betaPoint?.no ?? "?"} → ${movedBeta?.no ?? "?"}，标题「${movedBeta?.title ?? "?"}」`,
    );
    verdicts.push(
      first.code === 0 &&
        second.code === 0 &&
        ids.length === 2 &&
        alphaPoint?.id !== betaPoint?.id &&
        repeat.code === 0 &&
        repeat.text.includes("未变 1") &&
        noForce.code !== 0 &&
        forced.code === 0 &&
        movedBeta?.id === betaPoint?.id &&
        movedBeta?.no === betaPoint?.no,
    );
    say("");
  }

  // 四、往返：导出两点、改一点、再导回
  {
    say("四、往返：导出两点、改一点、再导回");
    const pair = join(tmp, "two-points.json");
    const exportedPair = run(["scripts/content-export.ts", "signals", "--points", "sig-zoh,sig-parseval", "--out", pair]);
    if (exportedPair.code !== 0) {
      return { text: `导出失败：${clean(exportedPair.text)}`, ok: false };
    }
    const two = JSON.parse(readFileSync(pair, "utf8")) as { points: { conclusion: string }[] };
    two.points[0].conclusion = `${two.points[0].conclusion}（外部作者补的一句）`;
    const editedFile = join(tmp, "edited.json");
    writeFileSync(editedFile, `${JSON.stringify(two, null, 2)}\n`);
    const packFile = join(tmp, "pack-signals.json");
    copyFileSync(join(repo, "public/content/signals/course.json"), packFile);
    const before = sha(packFile);
    const noForce = run(["scripts/content-import.ts", editedFile, "--pack-file", packFile, "--write"]);
    say(`不带 --force：退出码 ${noForce.code}；${noForce.text.split("\n")[0]}`);
    const untouched = before === sha(packFile);
    say(`目标文件 ${untouched ? "一个字节没动" : "被改动了"}。`);
    const forced = run(["scripts/content-import.ts", editedFile, "--pack-file", packFile, "--write", "--force"]);
    say(`带 --force：退出码 ${forced.code}；${forced.text.split("\n")[0]}`);
    const again = run(["scripts/content-import.ts", editedFile, "--pack-file", packFile]);
    say(`再导一次：退出码 ${again.code}；${again.text.split("\n")[0]}`);
    verdicts.push(
      noForce.code !== 0 &&
        untouched &&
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

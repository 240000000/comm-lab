import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const doc = readFileSync(fileURLToPath(new URL("docs/tech-report.md", root)), "utf8");
const checker = readFileSync(fileURLToPath(new URL("scripts/check-docs.mjs", root)), "utf8");
const shortsDir = fileURLToPath(new URL("public/shorts/", root));

// 时长从 mp4 的 mvhd 里读：timescale 与 duration 相除。
function seconds(file) {
  const buf = readFileSync(shortsDir + file);
  const at = buf.indexOf(Buffer.from("mvhd"));
  assert.ok(at > 0, file + " 里没有 mvhd");
  const version = buf[at + 4];
  const timescale = version === 0 ? buf.readUInt32BE(at + 16) : buf.readUInt32BE(at + 24);
  const duration = version === 0 ? buf.readUInt32BE(at + 20) : Number(buf.readBigUInt64BE(at + 28));
  return duration / timescale;
}

const SHORTS = [
  { mp4: "qam-16qam.mp4", poster: "qam-poster.jpg" },
  { mp4: "conv-viterbi.mp4", poster: "conv-poster.jpg" },
  { mp4: "ofdm-cp.mp4", poster: "ofdm-poster.jpg" },
];

test("短片表：三行的时长、视频字节、海报字节都与文件一致", () => {
  for (const short of SHORTS) {
    const row = doc.match(
      new RegExp("\\| `public/shorts/" + short.mp4 + "` \\| ([\\d.]+) 秒 \\| ([\\d,]+) \\| ([\\d,]+) \\|"),
    );
    assert.ok(row, "tech-report 里没有 " + short.mp4 + " 那一行");
    assert.equal(Number(row[1]), seconds(short.mp4), short.mp4 + " 的时长");
    assert.equal(Number(row[2].replace(/,/g, "")), statSync(shortsDir + short.mp4).size, short.mp4 + " 的字节");
    assert.equal(Number(row[3].replace(/,/g, "")), statSync(shortsDir + short.poster).size, short.poster + " 的字节");
  }
});

test("短片表：`public/shorts` 里没有表外的 mp4", () => {
  const files = readdirSync(shortsDir).filter((f) => f.endsWith(".mp4")).sort();
  const listed = doc
    .match(/`public\/shorts\/[\w.-]+\.mp4`/g)
    .map((s) => s.slice("`public/shorts/".length, -1))
    .sort();
  assert.deepEqual(files, listed, "短片表没覆盖目录里的全部 mp4");
});

test("短片表：合计字节就是三条之和", () => {
  const total = doc.match(/三条合计 ([\d,]+) 字节/);
  assert.ok(total, "tech-report 里没有「三条合计」那句");
  const sum = SHORTS.reduce((n, s) => n + statSync(shortsDir + s.mp4).size, 0);
  assert.equal(Number(total[1].replace(/,/g, "")), sum);
});

test("check:docs 里真有这条断言：读 mvhd、对三行、对合计", () => {
  assert.match(checker, /const SHORTS = \[/);
  assert.match(checker, /Buffer\.from\('mvhd'\)/);
  assert.match(checker, /短片 ' \+ short\.mp4 \+ ' 的时长与字节/);
  assert.match(checker, /三条短片的字节合计/);
});

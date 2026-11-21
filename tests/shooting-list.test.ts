import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/**
 * 拍摄单是「向前看」的脚本：照着念，页面上的数就得对。
 * 这些数从代码里读出来比，别让下一次改页面之后拍摄单还在念旧数。
 */

const root = new URL("../", import.meta.url);
const read = (rel: string) => readFileSync(new URL(rel, root), "utf8");

const script = read("docs/shooting-list.md");
const qamPage = read("src/labs/QamPage.tsx");
const course = read("src/core/course.ts");

/** 页面首屏的默认档位：QamPage 里那几个常量就是拍摄单念的东西。 */
function pageDefault(name: string): number {
  const m = qamPage.match(new RegExp(`const ${name} = (\\d+);?`));
  assert.ok(m, `QamPage.tsx 里找不到 ${name}`);
  return Number(m[1]);
}

test("拍摄单念的 QAM 参数就是页面首屏的默认档位", () => {
  const seed = qamPage.match(/const \[seed, setSeed\] = useState\((\d+)\)/);
  assert.ok(seed, "QamPage.tsx 里找不到默认种子");
  assert.ok(
    script.includes(`种子 ${seed[1]}`),
    `拍摄单写的种子和页面默认（${seed[1]}）对不上`,
  );

  const snr = pageDefault("DEFAULT_SNR_DB");
  assert.ok(
    script.includes(`信噪比 ${snr}.0 dB`),
    `拍摄单写的信噪比和页面默认（${snr}.0 dB）对不上`,
  );

  const bits = pageDefault("DEFAULT_BITS");
  assert.ok(bits > 0, "默认样本量应当是正数");
});

test("拍摄单念的自由距离与纠错能力和卷积码表对得上", () => {
  const first = course.match(/const CONV_CODES: ConvCode\[\] = \[\s*\{ n: 2, k: 1, bigN: (\d+), g1: 0b\d+, g2: 0b\d+, dfree: (\d+) \}/);
  assert.ok(first, "course.ts 里找不到 CONV_CODES 的第一档");
  const dfree = Number(first[2]);
  const t = Math.floor((dfree - 1) / 2);

  const cn = ["零", "一", "两", "三", "四", "五", "六", "七", "八", "九", "十"];
  assert.ok(dfree <= 10 && t <= 10, "数字超过了个位数，这张表的念法要扩");
  assert.ok(
    script.includes(`自由距离是${cn[dfree]}、纠错能力${cn[t]}位`),
    `拍摄单写的自由距离/纠错能力和 code 表（${dfree} / ${t}）对不上`,
  );
});

test("会涨的数不许写死进旁白，抄了就会过期", () => {
  for (const stale of ["四条命令", "十一轮"]) {
    assert.ok(
      !script.includes(stale),
      `拍摄单里还写着「${stale}」：这个数会涨，念出来拍完就过期`,
    );
  }
  assert.match(
    script,
    /会涨的数不念具体值/,
    "拍摄单没有写明「会涨的数不念具体值」这条规矩",
  );
});

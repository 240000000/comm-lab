import { readFileSync, writeFileSync } from "node:fs";

/**
 * R226：把 R185 里剩下的「缺口」按「能不能做成模块」分型。
 * 分类理由全部由本文件给出，条数由 R185 的行算出来，不手抄。
 */

const R185 = new URL("../docs/criteria/R185-习题覆盖.md", import.meta.url);
const OUT = new URL("../docs/criteria/R226-缺口分型.md", import.meta.url);

type Kind = "concept" | "draw" | "compare" | "no-input" | "ocr";

const KIND_META: Record<Kind, { title: string; why: string }> = {
  concept: {
    title: "概念题",
    why: "题面没有可拨的数字，答案是一段定义/分类/特点；做成滑块只能是假交互",
  },
  draw: {
    title: "画图题",
    why: "答案是一张曲线/框图，页面给不了「抄」的形态",
  },
  compare: {
    title: "比较题",
    why: "问两套方案的优劣，有主观成分，判不出对错",
  },
  "no-input": {
    title: "缺输入口",
    why: "有公式可算，但现有模块的滑块喂不进题目给的条件",
  },
  ocr: {
    title: "OCR 残缺",
    why: "题面不可复原，要回原书核对，先不判",
  },
};

const KINDS: Record<string, Kind> = {
  "1-1": "concept", "1-2": "concept", "1-3": "concept", "1-4": "concept",
  "1-5": "concept", "1-6": "concept", "1-7": "concept", "1-8": "concept",
  "1-9": "concept", "1-10": "concept", "1-11": "concept", "1-12": "no-input",
  "1-13": "concept",
  "2-1": "concept", "2-2": "concept", "2-3": "concept", "2-4": "draw",
  "2-7": "concept", "2-8": "concept", "2-10": "ocr",
  "3-14": "concept",
  "4-1": "concept", "4-2": "concept", "4-3": "concept", "4-5": "concept",
  "4-8": "concept", "4-10": "concept", "4-11": "concept", "4-12": "concept",
  "4-13": "concept", "4-14": "concept", "4-15": "concept", "4-16": "concept",
  "4-17": "concept", "4-18": "no-input",
  "5-9": "ocr", "5-10": "concept", "5-11": "concept", "5-13": "compare",
  "5-14": "concept", "5-16": "concept", "5-18": "concept",
  "6-6": "compare", "6-10": "draw",
  "8-1": "concept", "8-2": "concept", "8-3": "concept", "8-4": "concept",
  "8-18": "draw",
  "10-15": "concept", "10-16": "concept", "10-20": "concept", "10-21": "concept",
  "10-22": "concept", "10-24": "concept", "10-25": "concept",
  "11-15": "no-input", "11-17": "concept", "11-18": "concept", "11-19": "concept",
  "11-22": "draw", "11-25": "ocr",
  "12-15": "concept", "12-22": "concept", "12-23": "concept",
  "13-16": "compare", "13-17": "concept",
};

const ROW = /^\|\s*(\d+)\s*\|\s*(\d+-\d+)\s*\|\s*([^|]+?)\s*\|[^|]*\|\s*([^|]*?)\s*\|\s*$/;

const text = readFileSync(R185, "utf8");
const gaps: { no: string; chapter: number; kind: string }[] = [];
for (const line of text.split(/\r?\n/)) {
  const m = ROW.exec(line);
  if (!m) continue;
  if (m[4].trim() !== "缺口") continue;
  gaps.push({ chapter: Number(m[1]), no: m[2], kind: m[3].trim() });
}

const missing = gaps.filter((g) => !KINDS[g.no]);
if (missing.length > 0) {
  throw new Error(`这些缺口还没分型：${missing.map((g) => g.no).join("、")}`);
}
const unused = Object.keys(KINDS).filter((no) => !gaps.some((g) => g.no === no));
if (unused.length > 0) {
  throw new Error(`这些题号已经不是缺口了，分类表要删：${unused.join("、")}`);
}

const order: Kind[] = ["concept", "draw", "compare", "no-input", "ocr"];
const count: Record<Kind, number> = { concept: 0, draw: 0, compare: 0, "no-input": 0, ocr: 0 };
for (const g of gaps) count[KINDS[g.no]] += 1;
const total = gaps.length;
const sum = order.reduce((a, k) => a + count[k], 0);
if (sum !== total) throw new Error(`分类合计 ${sum} 与缺口 ${total} 对不上`);

const lines: string[] = [];
lines.push("# R226 · 缺口分型（67 条逐条归一类）");
lines.push("");
lines.push(
  `一句话：${total} 道缺口里，${count.concept} 道是纯概念问答、${count.draw} 道要画图、${count.compare} 道是两方案比较、${count["no-input"]} 道有公式但没有输入口、${count.ocr} 道 OCR 残缺——**没有一道是「有数字、能拨滑块、但还没做」的**，所以 19 个题型模块暂时不用再长。`,
);
lines.push("");
lines.push("## 分类合计");
lines.push("");
lines.push("| 分类 | 条数 | 判据 |");
lines.push("| --- | --- | --- |");
for (const k of order) {
  lines.push(`| ${KIND_META[k].title} | ${count[k]} | ${KIND_META[k].why} |`);
}
lines.push(`| 合计 | ${total} | 与 R185 的「缺口」条数一致 |`);
lines.push("");
lines.push("## 逐题");
lines.push("");
lines.push("| 题号 | 章 | 题型 | 分类 | 理由 |");
lines.push("| --- | --- | --- | --- | --- |");
for (const g of gaps) {
  const k = KINDS[g.no];
  lines.push(`| ${g.no} | ${g.chapter} | ${g.kind} | ${KIND_META[k].title} | ${KIND_META[k].why} |`);
}
lines.push("");
lines.push(
  `合计 ${total} 道：概念 ${count.concept}、画图 ${count.draw}、比较 ${count.compare}、缺输入口 ${count["no-input"]}、OCR ${count.ocr}。`,
);
lines.push("");

writeFileSync(OUT, lines.join("\r\n"), "utf8");
console.log(JSON.stringify({ total, ...count }));

// R728：课本正文的等式派生成可交互草稿——变量识别、真实公式映射、不派生的原因、
// 同款五项体检，以及 commlab-points 交换格式能被浏览器首页导入链路接受。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  DERIVE_MARK,
  FAIL_AT,
  FAIL_THRESHOLD,
  MAX_VARS,
  SCAN_DEFAULT,
  SCAN_MAX,
  SCAN_MIN,
  deriveDraftPoints,
  derivePoint,
  equationSections,
  replaceIdentifier,
  variablesOf,
} from "../src/content/derive.ts";
import { checkPassed, checkPoint } from "../src/content/checkpoint.ts";
import { parsePointsExchange } from "../src/content/exchange-points.ts";
import { importPointsBundle, pointsBundleOf } from "../src/content/pack-import.ts";
import { validatePack } from "../src/content/schema.ts";
import type { CoursePack, PackManifest } from "../src/content/schema.ts";
import type { EquationDraft } from "../src/content/formulas.ts";

const contentRoot = fileURLToPath(new URL("../public/content/", import.meta.url));
const docsRoot = fileURLToPath(new URL("../docs/", import.meta.url));
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;
const readText = (path: string): string => readFileSync(path, "utf8");

const manifest = readJson<PackManifest>(contentRoot + "index.json");
const packs: CoursePack[] = manifest.packs.map((entry) => readJson<CoursePack>(contentRoot + entry.path));
const target = packs.find((pack) => pack.id === "digital-electronics")!;
const allIds = new Set(packs.flatMap((pack) => pack.points.map((point) => point.id)));
const eq = (raw: string): EquationDraft => {
  const at = raw.indexOf("=");
  return { raw, name: raw.slice(0, at).trim(), expr: raw.slice(at + 1).trim() };
};

test("变量识别：排除白名单函数与常量，按出现顺序去重", () => {
  assert.deepEqual(variablesOf("m^n"), ["m", "n"]);
  assert.deepEqual(variablesOf("c*v*v*f/1000"), ["c", "v", "f"]);
  assert.deepEqual(variablesOf("ceil(log2(n)) + pi"), ["n"]);
  assert.deepEqual(variablesOf("2^n"), ["n"]);
});

test("只替换完整标识符：不动 sin 里的 in，也不动函数名", () => {
  assert.equal(replaceIdentifier("m^n + min(m,n)", "m", "x"), "x^n + min(x,n)");
  assert.equal(replaceIdentifier("sin(x) + x", "x", "p"), "sin(p) + p");
  assert.equal(replaceIdentifier("n + nn + n", "n", "1"), "1 + nn + 1");
});

test("按标题切段：整行等式归到对应章，中文编号标题也认", () => {
  const sections = equationSections(
    "# 第一章 数制\nN = m^n\n\n第二章 门电路\nP = c*v*v*f/1000\nq = 6.02*n + 1.76\n",
  );
  assert.equal(sections.length, 2);
  assert.equal(sections[0].chapter, "第一章 数制");
  assert.deepEqual(sections[0].equations.map((one) => one.name), ["N"]);
  assert.deepEqual(sections[1].equations.map((one) => one.name), ["P", "q"]);
});

test("不能派生时给原因，不伪造公式", () => {
  const opts = { id: "digital-electronics-eq-x", no: 1 };
  assert.match(derivePoint(eq("y = 2^n + x", ), opts).reason ?? "", /横轴重名/);
  assert.match(derivePoint(eq("y = 2"), opts).reason ?? "", /没有可调参数/);
  assert.match(derivePoint(eq("y = a+b+c+d"), opts).reason ?? "", new RegExp(`超过 ${MAX_VARS}`));
  assert.match(derivePoint(eq("y = n@2"), opts).reason ?? "", /不是白名单表达式/);
});

test("派生的一屏带真实公式：曲线用 x、读数用原等式、反例是扫描上界", () => {
  const derived = derivePoint(eq("N = m^n"), { id: "digital-electronics-eq-1", no: 14, book: "某教材", chapter: "第一章" });
  const point = derived.point!;
  assert.ok(point);
  assert.equal(point.figure.curves[0].expr, "x^n");
  assert.equal(point.figure.markerX, "m");
  assert.equal(point.readouts[0].expr, "m^n");
  assert.equal(point.readouts[0].answer, true);
  assert.equal(point.fail?.when, `m > ${FAIL_THRESHOLD}`);
  assert.deepEqual(point.fail?.params, { m: FAIL_AT });
  assert.equal(point.params[0].default, SCAN_DEFAULT);
  assert.equal(point.params[0].min, SCAN_MIN);
  assert.equal(point.params[0].max, SCAN_MAX);
  assert.equal(point.origin?.chapter, "第一章");
  assert.match(point.conclusion, new RegExp(DERIVE_MARK));
  assert.match(point.theory?.definition ?? "", new RegExp(DERIVE_MARK));
  assert.match(point.fail?.note ?? "", new RegExp(DERIVE_MARK));
  assert.match(point.question, /？$/);
});

test("整篇派生：一等式一屏，id 合法唯一、no 递增、章名进 origin", () => {
  const text = readText(docsRoot + "books/example-equations.md");
  const derived = deriveDraftPoints(text, { packId: "digital-electronics", book: "某教材", existingIds: allIds });
  const points = derived.flatMap((one) => (one.point ? [one.point] : []));
  assert.equal(derived.length, 8);
  assert.equal(points.length, 8);
  const ids = new Set(points.map((point) => point.id));
  assert.equal(ids.size, 8);
  for (const point of points) {
    assert.match(point.id, /^[a-z0-9-]+$/);
    assert.equal(point.no, points.indexOf(point) + 1);
    assert.ok(point.origin?.chapter);
  }
  assert.ok(points.some((point) => point.title === "N = m^n"));
  assert.ok(points.some((point) => point.figure.curves[0].expr === "x^n"));
});

test("派生点过同一份 checkPoint 五项体检（结构/唯一/默认/反例/接线）", () => {
  const text = readText(docsRoot + "books/example-equations.md");
  const startNo = Math.max(0, ...target.points.map((point) => point.no)) + 1;
  const derived = deriveDraftPoints(text, { packId: "digital-electronics", startNo, existingIds: allIds });
  for (const one of derived) {
    if (!one.point) continue;
    const check = checkPoint(one.point, "digital-electronics", packs);
    assert.ok(checkPassed(check), `${one.point.id}：${check.issues.map((issue) => issue.text).join("；")}`);
    assert.equal(check.defaultFailed, false);
    assert.equal(check.failFailed, true);
    assert.ok(check.failRedReadouts > 0);
    assert.ok(check.params.every((param) => param.movedAtMin || param.movedAtMax));
  }
});

test("commlab-points 交换文件能被首页导入链路接受，且并入后整包校验零问题", () => {
  const text = readText(docsRoot + "books/example-equations.commlab-points.json");
  const bundle = pointsBundleOf(text);
  assert.ok(bundle);
  assert.equal(bundle.points.length, 8);
  assert.equal(parsePointsExchange(text).warnings.length, 0);
  const outcome = importPointsBundle(bundle, target);
  assert.equal(outcome.plan?.added, 8);
  assert.equal(outcome.plan?.replaced, 0);
  assert.equal(outcome.pack.points.length, target.points.length + 8);
  assert.deepEqual(validatePack(outcome.pack), []);
});

test("CLI 接线：package.json 有 content:derive，且输出草稿是 content:batch 认的格式", () => {
  const pkg = readJson<{ scripts: Record<string, string> }>(fileURLToPath(new URL("../package.json", import.meta.url)));
  assert.equal(pkg.scripts["content:derive"], "node scripts/content-derive.ts");
  const derived = deriveDraftPoints(readText(docsRoot + "books/example-equations.md"), {
    packId: "digital-electronics",
    existingIds: allIds,
  });
  const draft = { pack: "digital-electronics", ...derived[0].point };
  assert.equal(draft.pack, "digital-electronics");
  assert.ok(Array.isArray(draft.params));
  assert.ok(Array.isArray(draft.readouts));
  assert.equal(typeof draft.figure, "object");
});

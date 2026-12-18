import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkPoint, findAlternateIssues } from "../src/content/checkpoint.ts";
import { defaultsOf, failPresetOf, fillConclusion, viewOfPoint } from "../src/content/engine.ts";
import { alternateCandidates, readoutsMove, staticReadoutScreens } from "../src/content/alternate-candidates.ts";
import { coverageOf, coverageTable } from "../src/content/coverage.ts";
import { groupPacks, matchPoints, totalPoints } from "../src/content/packs.ts";
import { validateManifest, validatePack } from "../src/content/schema.ts";
import type { CoursePack, PackManifest, PackPoint } from "../src/content/schema.ts";

const root = fileURLToPath(new URL("../public/content/", import.meta.url));

function readJson<T>(rel: string): T {
  return JSON.parse(readFileSync(root + rel, "utf8")) as T;
}

const manifest = readJson<PackManifest>("index.json");

test("内容包：清单与包文件都过校验，一个错都不许有", () => {
  assert.deepEqual(validateManifest(manifest), []);
  assert.ok(manifest.packs.length >= 2, "至少要两份包，才看得出「同专业多门课」");
  for (const entry of manifest.packs) {
    const pack = readJson<CoursePack>(entry.path);
    assert.deepEqual(validatePack(pack), [], `${entry.path} 有问题`);
    assert.equal(pack.schema, 1);
    assert.equal(pack.id, entry.id, `${entry.path} 的 id 与清单不一致`);
    assert.equal(pack.course, entry.course, `${entry.path} 的课程与清单不一致`);
    assert.ok(pack.points.length > 0, `${entry.path} 里没有知识点`);
    assert.equal(
      entry.points,
      pack.points.length,
      `${entry.path} 里真有 ${pack.points.length} 个知识点，清单却登记了 ${entry.points}`,
    );
  }
});

test("内容包：总数从清单算，不写死在页面里", () => {
  const fromManifest = totalPoints(manifest.packs);
  const fromFiles = manifest.packs.reduce(
    (sum, entry) => sum + readJson<CoursePack>(entry.path).points.length,
    0,
  );
  assert.equal(fromManifest, fromFiles, "totalPoints 算出来的数与逐个文件数出来的不一致");
  assert.ok(fromManifest > 0);
});

test("内容包：反例至少要改动一条读数文本，不能只靠标红", () => {
  for (const entry of manifest.packs) {
    const pack = readJson<CoursePack>(entry.path);
    for (const point of pack.points) {
      const normal = viewOfPoint(point);
      const failed = viewOfPoint(point, failPresetOf(point));
      const before = normal.readouts.map((row) => `${row.label}=${row.value}${row.unit ?? ""}`).join(" | ");
      const after = failed.readouts.map((row) => `${row.label}=${row.value}${row.unit ?? ""}`).join(" | ");
      assert.notEqual(after, before, `${pack.id}/${point.id} 的反例没有改动任何一条读数`);
    }
  }
});

test("内容包：同一专业下挂多门课，分组是「专业 → 课程 → 包」", () => {
  const groups = groupPacks(manifest.packs);
  const comm = groups.find((g) => g.major === "通信工程");
  assert.ok(comm, "样例包应该都挂在通信工程这个专业下");
  assert.ok(comm.courses.length >= 2, "同一专业下至少两门课");
  const courses = comm.courses.map((c) => c.course);
  assert.deepEqual(courses, [...new Set(courses)], "课程不该重复出现");
  for (const course of comm.courses) {
    assert.ok(course.packs.length > 0, `${course.course} 下没有包`);
  }
});

test("内容包：每条知识点默认不红、反例必红，读数都算得出数字", () => {
  const points: Array<{ pack: CoursePack; point: PackPoint }> = [];
  for (const entry of manifest.packs) {
    const pack = readJson<CoursePack>(entry.path);
    for (const point of pack.points) points.push({ pack, point });
  }
  assert.ok(points.length >= 5, "样例包至少 5 条知识点");
  for (const { pack, point } of points) {
    const where = `${pack.id}/${point.id}`;
    const normal = viewOfPoint(point, defaultsOf(point));
    assert.equal(normal.failed, false, `${where} 默认就红了`);
    assert.ok(normal.readouts.length > 0, `${where} 没有读数`);
    // 表格图（figure.matrix）不画曲线，cells 另算；其余必须至少有一条 series。
    if (!point.figure.matrix) {
      assert.ok(normal.series.length >= 1, `${where} 没有曲线`);
    } else {
      assert.ok(normal.matrix, `${where} 有 matrix 却没算出表格`);
      assert.equal(
        normal.matrix!.cells.length,
        normal.matrix!.xLabels.length * normal.matrix!.yLabels.length,
        `${where} 的表格格数对不上`,
      );
    }
    // 序列（figure.sequences）画成台阶，不要斜线连；图表层靠 stepped 认出来。
    if ((point.figure.sequences ?? []).length > 0) {
      assert.ok(
        normal.series.some(series => series.stepped === true),
        `${where} 有序列却没有台阶画法`,
      );
    }
    // 显式横坐标（figure.x）是谱线/散点，本来就只有几根；均匀采样的曲线才要求密。
    const least = point.figure.x && point.figure.x.length > 0 ? 2 : 8;
    for (const series of normal.series) {
      assert.ok(series.points.length >= least, `${where}「${series.name}」点数太少`);
    }
    for (const readout of normal.readouts) {
      assert.notEqual(readout.value, "—", `${where} 的「${readout.label}」算不出数字`);
    }
    const broken = viewOfPoint(point, failPresetOf(point));
    assert.equal(broken.failed, true, `${where} 给了反例却没红`);
    assert.ok(
      broken.readouts.some((r) => r.warn),
      `${where} 判红了却没有标红的读数`,
    );
  }
});

test("内容包：显式横坐标落在谱线上，marker 只画点", () => {
  const pack = readJson<CoursePack>("comm/course.json");
  const sine = pack.points.find((one) => one.id === "2-sine");
  assert.ok(sine, "comm 包里应该有 2-sine");
  const view = viewOfPoint(sine, defaultsOf(sine));
  assert.equal(view.bars, true, "谱线要画成柱");
  assert.deepEqual(
    view.series[0].points.map(([x]) => x),
    [-2, 2],
    "两根谱线要正好落在 ±f0，不能均匀采样",
  );

  const scatter: PackPoint = {
    id: "scatter",
    no: 1,
    title: "散点",
    question: "只画点？",
    params: [{ key: "A", label: "幅度", min: 1, max: 2, step: 1, default: 1, unit: "V" }],
    figure: {
      xLabel: "I",
      yLabel: "Q",
      from: "-2",
      to: "2",
      x: ["-1", "1"],
      curves: [{ label: "星座", expr: "A", marker: true }],
    },
    readouts: [{ label: "点数", expr: "2", digits: 0 }],
    conclusion: "只画点。",
    fail: { params: { A: 2 }, when: "A > 1", note: "点变多了。" },
  };
  const dots = viewOfPoint(scatter, defaultsOf(scatter));
  assert.equal(dots.series[0].marker, true, "marker 曲线要透传成只画点");
  assert.deepEqual(dots.series[0].points.map(([x]) => x), [-1, 1]);
});

test("内容包：参数键错、判据写坏、缺反例，校验器都要点名", () => {
  const base = readJson<CoursePack>("signals/course.json");
  const clone = (): CoursePack => JSON.parse(JSON.stringify(base)) as CoursePack;

  const missingFail = clone();
  delete (missingFail.points[0] as Partial<PackPoint>).fail;
  assert.ok(validatePack(missingFail).some((e) => e.includes("fail")));

  const badReadout = clone();
  badReadout.points[0]!.readouts[0]!.expr = "nope * 2";
  assert.ok(validatePack(badReadout).some((e) => e.includes("nope")));

  const offGrid = clone();
  offGrid.points[0]!.params[0]!.default = offGrid.points[0]!.params[0]!.min + 0.123;
  assert.ok(validatePack(offGrid).some((e) => e.includes("档")));

  const dupNo = clone();
  dupNo.points[1]!.no = dupNo.points[0]!.no;
  assert.ok(validatePack(dupNo).some((e) => e.includes("no")));

  const noQuestion = clone();
  noQuestion.points[0]!.question = "没有问号的题干";
  assert.ok(validatePack(noQuestion).some((e) => e.includes("？")));

  const badPlaceholder = clone();
  badPlaceholder.points[0]!.conclusion += " {{不存在的读数}}";
  assert.ok(
    validatePack(badPlaceholder).some((e) => e.includes("引用了没有的读数")),
    "主结论里对不上读数标签的占位符要报出来",
  );

  const badAltPlaceholder = clone();
  const altPoint = badAltPlaceholder.points.find((point) => (point.alternates?.length ?? 0) > 0)!;
  altPoint.alternates![0]!.conclusion += " {{g1}}";
  assert.ok(
    validatePack(badAltPlaceholder).some((e) => e.includes("引用了没有的读数")),
    "另讲结论里拿参数名当占位符也要报出来",
  );
});

test("内容包：规范文档点名了每一份包与每一个知识点", () => {
  const doc = readFileSync(new URL("../docs/criteria/R267-内容包规范.md", import.meta.url), "utf8");
  for (const entry of manifest.packs) {
    const pack = readJson<CoursePack>(entry.path);
    assert.ok(doc.includes(entry.course), `规范文档没写课程「${entry.course}」`);
    for (const point of pack.points) {
      assert.ok(doc.includes(point.id), `规范文档没写知识点「${point.id}」`);
    }
  }

  // README 里的总点数与每门课的点数，必须与清单实数一致。
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const total = manifest.packs.reduce((sum, entry) => sum + entry.points, 0);
  assert.ok(readme.includes(`${total} 个知识点`), `README 没写总点数 ${total}`);
});

test("内容包：散点组画成只画点的 series（星座图）", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  const point = pack.points.find((one) => one.id === "7-qpsk")!;
  const view = viewOfPoint(point, defaultsOf(point));
  assert.equal(view.series.length, 1);
  assert.equal(view.series[0]!.marker, true);
  assert.equal(view.series[0]!.points.length, 8);
  assert.equal(view.failed, false);
  const broken = viewOfPoint(point, failPresetOf(point));
  assert.equal(broken.failed, true);
  assert.ok(broken.readouts.some((readout) => readout.warn));
});

test("内容包：叠画组展开成 N 条折线（眼图）", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  const point = pack.points.find((one) => one.id === "6-isi")!;
  const view = viewOfPoint(point, defaultsOf(point));
  assert.equal(view.series.length, 12);
  assert.equal(view.series[0]!.marker, undefined);
  assert.ok(view.series[0]!.points.length > 100);
  assert.equal(view.failed, false);
  const broken = viewOfPoint(point, failPresetOf(point));
  assert.equal(broken.failed, true);
  assert.ok(broken.readouts.some((readout) => readout.warn));
});

test("内容包：副标题里不许写死点数（点数会变，必须由页面现算）", () => {
  for (const entry of manifest.packs) {
    const pack = readJson<CoursePack>(entry.path);
    assert.doesNotMatch(pack.subtitle ?? "", /[0-9]+\s*个知识点/, `${pack.id} 的 subtitle 里写死了点数`);
  }
});

test("内容包：左栏搜索按标题 / 编号筛，搜不到就是真的没有", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  assert.ok(pack.points.length > 50, "这册书得足够长，搜索才有意义");
  const hit = matchPoints(pack.points, "信道");
  assert.ok(hit.length > 0, "「信道」在这册书里应当搜得到");
  assert.ok(hit.length < pack.points.length, "搜索必须真的筛掉东西");
  for (const point of hit) {
    assert.ok(JSON.stringify(point).includes("信道"), `「${point.title}」里没有任何地方写「信道」，不该被搜出来`);
  }
  const last = pack.points[pack.points.length - 1]!;
  const byNo = matchPoints(pack.points, String(last.no));
  assert.ok(byNo.some((point) => point.id === last.id), "按编号也得搜得到");
  assert.deepEqual(matchPoints(pack.points, "这个词哪里都没有"), []);

  // 只搜标题会漏：「明明记得这句话」多半在题目、结论、读数标签或另讲里。
  const made = [
    {
      id: "x-demo",
      no: 9,
      title: "甲题",
      question: "问的是乙？",
      params: [{ key: "a", label: "参数丙", min: 0, max: 1, step: 0.1, default: 0.5 }],
      figure: { x: { label: "x", min: 0, max: 1, count: 11 }, series: [] },
      readouts: [{ label: "读数丁", expr: "a" }],
      conclusion: "结论戊",
      handsOn: ["先拖到己档"],
      alternates: [
        { title: "另讲庚", conclusion: "另一句辛", readouts: [{ label: "读数壬", expr: "a" }] },
      ],
    },
  ] as unknown as Parameters<typeof matchPoints>[0];
  for (const word of ["参数丙", "读数丁", "结论戊", "先拖到己档", "另讲庚", "另一句辛", "读数壬", "乙"]) {
    assert.equal(matchPoints(made, word).length, 1, `「${word}」应当搜得到这一屏`);
  }
  assert.equal(matchPoints(made, "x-demo").length, 1, "id 也要能搜");
  assert.equal(matchPoints(made, "9").length, 1, "编号也要能搜");
  assert.deepEqual(
    matchPoints(pack.points, "   ").map((point) => point.id),
    pack.points.map((point) => point.id),
    "空串（含全空格）要原样返回全部，顺序不变",
  );
});

test("内容包：左栏那个搜索框真的接上了，回车开第一个匹配", () => {
  const page = readFileSync(fileURLToPath(new URL("../src/labs/PackPage.tsx", import.meta.url)), "utf8");
  assert.ok(page.includes("matchPoints(pack.points, filter)"), "页面得用同一个筛选函数，别各写一套");
  assert.ok(page.includes('className="course-filter-input"'));
  assert.ok(page.includes("if (event.key !== 'Enter') return"));
  assert.ok(page.includes("${matched.length} / ${pack.points.length}"), "计数得现算，不写死");
  assert.ok(page.includes("{matched.map((item) =>"), "列表要渲染筛过的结果，不是全部");
});

test("内容包：结论里的 {{读数}} 换成当前值，认不出的标签原样留着", () => {
  const text = "调制度现在是 {{调制度}}，镜像抑制比 {{镜像抑制比}}；没有的 {{没这个读数}} 留着。";
  const readouts = [
    { label: "调制度", value: "50%", warn: false },
    { label: "镜像抑制比", value: "30.5 dB", warn: false },
  ];
  assert.equal(
    fillConclusion(text, readouts),
    "调制度现在是 50%，镜像抑制比 30.5 dB；没有的 {{没这个读数}} 留着。",
  );
});

test("内容包：曲线形状只认四种，写错了要报", () => {
  const entry = manifest.packs[0];
  const pack = JSON.parse(JSON.stringify(readJson<CoursePack>(entry.path))) as CoursePack;
  const point = pack.points[0];
  point.figure.curves = point.figure.curves ?? [];
  point.figure.curves[0] = { ...point.figure.curves[0], symbol: "star" as never };
  const problems = validatePack(pack);
  assert.ok(
    problems.some((one) => one.includes("symbol 只能是")),
    `写了 star 却没人管：${problems.join("；")}`,
  );
});

test("内容包：形状透传到画布序列上", () => {
  const entry = manifest.packs[0];
  const pack = readJson<CoursePack>(entry.path);
  const point = JSON.parse(JSON.stringify(pack.points[0])) as PackPoint;
  point.figure.curves = point.figure.curves ?? [];
  point.figure.curves[0] = { ...point.figure.curves[0], symbol: "diamond" };
  const view = viewOfPoint(point);
  assert.equal(view.series[0]?.symbol, "diamond", "引擎把形状丢了");
});

test("内容包：反例参数必须落在滑块档位上（全站扫一遍）", () => {
  for (const entry of manifest.packs) {
    const pack = readJson<CoursePack>(entry.path);
    for (const point of pack.points) {
      if (!point.fail) continue;
      const defs = new Map(point.params.map((one) => [one.key, one]));
      for (const [key, value] of Object.entries(point.fail.params ?? {})) {
        const def = defs.get(key);
        assert.ok(def !== undefined, `${point.id} 的反例参数「${key}」不是这一屏的滑块`);
        assert.ok(
          value >= def.min - 1e-9 && value <= def.max + 1e-9,
          `${point.id}.${key} = ${value} 不在滑块范围 ${def.min}..${def.max}`,
        );
        const steps = (value - def.min) / def.step;
        assert.ok(
          Math.abs(steps - Math.round(steps)) < 1e-6,
          `${point.id}.${key} = ${value} 不在档位上（从 ${def.min} 起每 ${def.step} 一档）`,
        );
      }
    }
  }
});

test("内容包：写歪的反例参数在草稿体检里会报出来", () => {
  const pack = readJson<CoursePack>(manifest.packs[0].path);
  const draft = JSON.parse(JSON.stringify(pack.points[0])) as PackPoint;
  const param = draft.params[0];
  draft.id = `${param.key}-off-step-draft`;
  draft.no = pack.points.length + 1;
  draft.title = `${draft.title}（档位测试）`;
  draft.question = `${draft.question}（档位测试）？`;
  draft.fail = { params: { [param.key]: param.min + param.step / 2 }, when: "x > 0", note: "档位测试" };
  const check = checkPoint(draft, pack.id, [pack]);
  assert.ok(
    check.issues.some((issue) => issue.text.includes("不在滑块档位上")),
    `没查出半档反例：${JSON.stringify(check.issues)}`,
  );
});

test("内容包：另讲里重复读数标签，草稿体检会报 warn", () => {
  const pack = readJson<CoursePack>(manifest.packs[0].path);
  const draft = JSON.parse(JSON.stringify(pack.points[0])) as PackPoint;
  draft.id = `alt-dup-${draft.id}`;
  draft.no = pack.points.length + 1;
  draft.title = `${draft.title}（另讲重标签测试）`;
  draft.question = `${draft.question}（另讲重标签测试）？`;
  draft.alternates = [
    {
      title: "换一种讲法",
      readouts: [
        { label: "同一个", expr: "1" },
        { label: "同一个", expr: "2" },
      ],
      conclusion: "看 {{同一个}}。",
    },
  ];
  const check = checkPoint(draft, pack.id, [pack]);
  assert.ok(
    check.issues.some(
      (issue) => issue.kind === "warn" && issue.topic === "alternate" && issue.text.includes("重了"),
    ),
    `没查出另讲重标签：${JSON.stringify(check.issues)}`,
  );
});

test("内容包：动手提示只收 1–4 条短句，空数组与超长都要报", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  const withHands = (handsOn: string[]) => {
    const copy = JSON.parse(JSON.stringify(pack)) as CoursePack;
    copy.points[0] = { ...copy.points[0]!, handsOn };
    return validatePack(copy);
  };
  assert.ok(withHands([]).some((one) => one.includes("handsOn 要是 1–4 条")));
  assert.ok(withHands(["一", "二", "三", "四", "五"]).some((one) => one.includes("handsOn 要是 1–4 条")));
  assert.ok(
    withHands(["这是一条明显超过一百二十个字的动手提示，".repeat(8)]).some((one) => one.includes("超过 120 字")),
  );
  assert.deepEqual(withHands(["把它拖到端点，看总功率停在多少。"]), []);
});

test("内容包：动手提示跟着这一屏走，没写的给空数组", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  const point = pack.points[0]!;
  assert.deepEqual(viewOfPoint({ ...point, handsOn: undefined }).handsOn, []);
  assert.deepEqual(viewOfPoint({ ...point, handsOn: ["拖到端点", "看第二条读数"] }).handsOn, [
    "拖到端点",
    "看第二条读数",
  ]);
});

test("内容包：作者取舍只收 1–3 条、每条不超 160 字，空串也要报", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  const withTradeoffs = (tradeoffs: string[]) => {
    const copy = JSON.parse(JSON.stringify(pack)) as CoursePack;
    copy.points[0] = { ...copy.points[0]!, tradeoffs };
    return validatePack(copy);
  };
  assert.ok(withTradeoffs([]).some((one) => one.includes("tradeoffs 要是 1–3 条")));
  assert.ok(withTradeoffs(["一", "二", "三", "四"]).some((one) => one.includes("tradeoffs 要是 1–3 条")));
  assert.ok(withTradeoffs(["", "二"]).some((one) => one.includes("第 1 条作者取舍是空的")));
  assert.ok(withTradeoffs(["取舍".repeat(90)]).some((one) => one.includes("超过 160 字")));
  assert.deepEqual(withTradeoffs(["为什么这样画：先看台阶，再推误差。"]), []);
});

test("内容包：作者取舍跟着这一屏走，没写的就不出现", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  const point = pack.points[0]!;
  assert.equal(viewOfPoint({ ...point, tradeoffs: undefined }).tradeoffs, undefined);
  assert.deepEqual(viewOfPoint({ ...point, tradeoffs: ["先画台阶，不画误差曲线。"] }).tradeoffs, [
    "先画台阶，不画误差曲线。",
  ]);
});

test("内容包：理论要点要写 definition，formula 与 magnitude 可选；空串、超长与多余键都要报", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  const withTheory = (theory: unknown) => {
    const copy = JSON.parse(JSON.stringify(pack)) as CoursePack;
    (copy.points[0] as unknown as Record<string, unknown>).theory = theory;
    return validatePack(copy);
  };
  assert.ok(withTheory("香农容量").some((one) => one.includes("theory 要是")));
  assert.ok(withTheory({}).some((one) => one.includes("theory 缺少 definition")));
  assert.ok(withTheory({ definition: "  " }).some((one) => one.includes("theory 缺少 definition")));
  assert.ok(withTheory({ definition: "定义".repeat(70) }).some((one) => one.includes("theory.definition 超过 120 字")));
  assert.ok(withTheory({ definition: "一句定义", formula: "" }).some((one) => one.includes("theory.formula")));
  assert.ok(withTheory({ definition: "一句定义", magnitude: "量级".repeat(70) }).some((one) => one.includes("theory.magnitude 超过 120 字")));
  assert.ok(withTheory({ definition: "一句定义", note: "多余" }).some((one) => one.includes("theory 有认不得的键")));
  assert.deepEqual(
    withTheory({
      definition: "香农容量是信道无差错传输速率的理论上限。",
      formula: "C = B·log₂(1 + S/N)",
      magnitude: "20 kHz、10 dB 时约 69.2 kb/s",
    }),
    [],
  );
});

test("内容包：理论要点跟着这一屏走，没写的就不出现；定义也能被搜到", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  const point = pack.points[0]!;
  assert.equal(viewOfPoint({ ...point, theory: undefined }).theory, undefined);
  const theory = {
    definition: "香农容量是信道无差错传输速率的理论上限。",
    formula: "C = B·log₂(1 + S/N)",
    magnitude: "20 kHz、10 dB 时约 69.2 kb/s",
  };
  assert.deepEqual(viewOfPoint({ ...point, theory }).theory, theory);
  assert.equal(matchPoints([{ ...point, theory: undefined }], "香农容量").length, 0);
  assert.equal(matchPoints([{ ...point, theory }], "香农容量").length, 1);
});

test("内容包：硬件落点要写 constraint，figures 可选 1–4 条；超长与多余键都要报", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  const withHardware = (hardware: unknown) => {
    const copy = JSON.parse(JSON.stringify(pack)) as CoursePack;
    (copy.points[0] as unknown as Record<string, unknown>).hardware = hardware;
    return validatePack(copy);
  };
  assert.ok(withHardware("FPGA").some((one) => one.includes("hardware 要是")));
  assert.ok(withHardware({}).some((one) => one.includes("hardware 缺少 constraint")));
  assert.ok(
    withHardware({ constraint: "约束".repeat(70) }).some((one) => one.includes("hardware.constraint 超过 120 字")),
  );
  assert.ok(withHardware({ constraint: "一句约束", figures: [] }).some((one) => one.includes("hardware.figures 要是 1–4 条")));
  assert.ok(
    withHardware({ constraint: "一句约束", figures: ["1", "2", "3", "4", "5"] }).some((one) =>
      one.includes("hardware.figures 要是 1–4 条"),
    ),
  );
  assert.ok(
    withHardware({ constraint: "一句约束", figures: ["量级".repeat(70)] }).some((one) =>
      one.includes("hardware 第 1 条超过 120 字"),
    ),
  );
  assert.ok(withHardware({ constraint: "一句约束", note: "多余" }).some((one) => one.includes("hardware 有认不得的键")));
  assert.deepEqual(withHardware({ constraint: "采样率须 ≥ 2f0，前端要抗混叠。", figures: ["f0=5 kHz → fs ≥ 10 kHz"] }), []);
});

test("内容包：硬件落点跟着这一屏走，没写的就不出现；约束也能被搜到", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  const point = pack.points[0]!;
  assert.equal(viewOfPoint({ ...point, hardware: undefined }).hardware, undefined);
  const hardware = { constraint: "采样率须 ≥ 2f0，前端要抗混叠。", figures: ["f0=5 kHz → fs ≥ 10 kHz"] };
  assert.deepEqual(viewOfPoint({ ...point, hardware }).hardware, hardware);
  assert.equal(matchPoints([{ ...point, hardware: undefined }], "抗混叠").length, 0);
  assert.equal(matchPoints([{ ...point, hardware }], "抗混叠").length, 1);
});

test("内容包：767 屏都补了理论要点，定义、公式与量级都不超 120 字", () => {
  let total = 0;
  let withFormula = 0;
  for (const entry of manifest.packs) {
    const pack = readJson<CoursePack>(entry.path);
    for (const point of pack.points) {
      total += 1;
      const theory = point.theory;
      assert.ok(theory, `${point.id} 没有 theory`);
      assert.ok(theory.definition.trim().length > 0, `${point.id} 的 definition 是空的`);
      assert.ok(theory.definition.length <= 120, `${point.id} 的 definition 超过 120 字`);
      for (const key of ["formula", "magnitude"] as const) {
        const value = theory[key];
        if (value === undefined) continue;
        assert.ok(value.trim().length > 0, `${point.id} 的 ${key} 是空的`);
        assert.ok(value.length <= 120, `${point.id} 的 ${key} 超过 120 字`);
      }
      if (theory.formula) withFormula += 1;
    }
  }
  assert.equal(total, 767);
  assert.ok(withFormula > 200, `带公式的屏只有 ${withFormula} 个`);
});

test("内容包：第二种讲法要写标题、结论与读数，最多四种", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  const point = pack.points[0]!;
  const broken = validatePack({
    ...pack,
    points: [{ ...point, alternates: [{ title: "", conclusion: "", readouts: [] }] }],
  });
  assert.ok(broken.some((one) => one.includes("没有 readouts")), broken.join("；"));
  assert.ok(broken.some((one) => one.includes("缺少 title")), broken.join("；"));
  const tooMany = validatePack({
    ...pack,
    points: [
      {
        ...point,
        alternates: [1, 2, 3, 4, 5].map((index) => ({
          title: `讲法${index}`,
          conclusion: "另一种说法",
          readouts: point.readouts,
        })),
      },
    ],
  });
  assert.ok(tooMany.some((one) => one.includes("最多 4 种讲法")), tooMany.join("；"));
});

test("内容包：第二种讲法换读数与结论，图还是同一张", () => {
  const entry = manifest.packs.find((one) => one.id === "comm")!;
  const pack = readJson<CoursePack>(entry.path);
  const point = pack.points[0]!;
  const first = point.readouts[0]!;
  const alternate = {
    title: "换个角度",
    conclusion: `另一种说法：{{${first.label}}}`,
    readouts: [{ ...first, label: `换过的${first.label}` }],
  };
  const withAlt = { ...point, alternates: [alternate] };
  const plain = viewOfPoint(withAlt);
  const other = viewOfPoint(withAlt, {}, 1);
  assert.deepEqual(other.series, plain.series);
  assert.equal(other.readouts[0]?.label, `换过的${first.label}`);
  assert.ok(other.conclusion.startsWith("另一种说法："));
  // 越界的讲法序号退回主读数，不抛错
  assert.equal(viewOfPoint(withAlt, {}, 9).readouts.length, plain.readouts.length);
});

test("覆盖报告：另讲列数的是 alternates 总数，comm 至少有一条示范", () => {
  const pack = readJson<CoursePack>("comm/course.json");
  const row = coverageOf(pack);
  const total = pack.points.reduce((n, point) => n + (point.alternates?.length ?? 0), 0);
  assert.equal(row.alternates, total);
  assert.ok(total >= 1);
  assert.ok(coverageTable([row]).split("\n")[0]?.includes("| 另讲 |"));
});

test("七个包都有第二种讲法，且换讲不动图", () => {
  const ids = ["signals", "dsp", "dsp-downey", "comm", "circuit", "mit6003", "image"];
  for (const id of ids) {
    const pack = readJson<CoursePack>(`${id}/course.json`);
    const total = pack.points.reduce((n, point) => n + (point.alternates?.length ?? 0), 0);
    assert.ok(total >= 1, `${id} 还一条另讲都没有`);
    const point = pack.points.find((p) => p.alternates && p.alternates.length > 0)!;
    const plain = viewOfPoint(point);
    const other = viewOfPoint(point, {}, 1);
    assert.deepEqual(other.series, plain.series, `${id} 的另讲改动了图`);
    assert.notEqual(other.conclusion, plain.conclusion, `${id} 的另讲结论没换`);
    assert.ok(other.readouts.length > 0);
  }
});

test("comm 的两屏第二种讲法：换读数不换图，默认参数下数值对得上", () => {
  const pack = readJson<CoursePack>("comm/course.json");
  const num = (text: string | undefined) => Number((text ?? "").match(/-?\d+(\.\d+)?/)?.[0] ?? "NaN");
  const pointOf = (id: string) => pack.points.find((point) => point.id === id)!;

  const iq = pointOf("comm-iq");
  const iqMain = viewOfPoint(iq, { g: 5, th: 2 });
  const iqAlt = viewOfPoint(iq, { g: 5, th: 2 }, 1);
  assert.deepEqual(iqAlt.series, iqMain.series);
  assert.notEqual(iqAlt.conclusion, iqMain.conclusion);
  assert.equal(iqAlt.readouts.length, 4);
  // 5% 幅度、2° 相位：单边压到 32.3 / 35.2 dB，合成 30.5 dB，余量 5
  assert.ok(Math.abs(num(iqAlt.readouts[0]!.value) - 32.3) < 0.1);
  assert.ok(Math.abs(num(iqAlt.readouts[1]!.value) - 35.2) < 0.1);
  assert.ok(Math.abs(num(iqAlt.readouts[2]!.value) - 30.5) < 0.1);
  assert.equal(num(iqAlt.readouts[3]!.value), 5);
  assert.ok(num(viewOfPoint(iq, { g: 8, th: 8 }, 1).readouts[3]!.value) < 0);

  const eye = pointOf("comm-eye");
  const eyeMain = viewOfPoint(eye, { alpha: 0.35 });
  const eyeAlt = viewOfPoint(eye, { alpha: 0.35 }, 1);
  assert.deepEqual(eyeAlt.series, eyeMain.series);
  assert.ok(Math.abs(num(eyeAlt.readouts[0]!.value) - 1.48) < 0.01);
  assert.ok(Math.abs(num(eyeAlt.readouts[1]!.value) - 148.1) < 0.1);
  assert.equal(num(eyeAlt.readouts[2]!.value), 26);
  assert.equal(num(eyeAlt.readouts[3]!.value), 0);
  assert.equal(num(viewOfPoint(eye, { alpha: 0.9 }, 1).readouts[3]!.value), 1);
});

test("每一屏的每一种另讲都满足：图不动、结论不同、读数非空", () => {
  for (const entry of manifest.packs) {
    const pack = readJson<CoursePack>(`${entry.id}/course.json`)
    for (const point of pack.points) {
      const alternates = point.alternates ?? []
      for (let index = 0; index < alternates.length; index += 1) {
        const plain = viewOfPoint(point)
        const other = viewOfPoint(point, {}, index + 1)
        assert.deepEqual(other.series, plain.series, `${entry.id}/${point.id} 第 ${index + 1} 种讲法改动了图`)
        assert.notEqual(other.conclusion, plain.conclusion, `${entry.id}/${point.id} 第 ${index + 1} 种讲法的结论没换`)
        assert.ok(other.readouts.length >= 1, `${entry.id}/${point.id} 第 ${index + 1} 种讲法没有读数`)
        for (const readout of other.readouts) {
          assert.ok(
            !/NaN|Infinity/.test(String(readout.value)),
            `${entry.id}/${point.id} ${readout.label} 不是有限值`,
          )
        }
      }
    }
  }
});

test("另讲候选：跳过已有另讲的屏，按滑块数与读数排序，条数受限", () => {
  const packs = manifest.packs.map((entry) => readJson<CoursePack>(entry.path));
  const all = alternateCandidates(packs, 1000);
  assert.ok(all.length > 0);
  for (const row of all) {
    const pack = packs.find((one) => one.id === row.pack)!;
    const point = pack.points.find((one) => one.id === row.id)!;
    assert.equal(point.alternates?.length ?? 0, 0, `${row.id} 已有另讲，不该进清单`);
  }
  for (let i = 1; i < all.length; i += 1) {
    const prev = all[i - 1]!;
    const row = all[i]!;
    assert.ok(
      prev.params > row.params || (prev.params === row.params && prev.readouts >= row.readouts),
      `${prev.id} 与 ${row.id} 排序不对`,
    );
  }
  assert.equal(alternateCandidates(packs, 5).length, Math.min(5, all.length));
  assert.deepEqual(alternateCandidates([]), []);
});
test("读数不接滑块：能识别出来，单独列，不进另讲候选", () => {
  const point = (id: string, expr: string): PackPoint => ({
    id,
    no: 1,
    title: "测试",
    question: "拖一拖？",
    params: [{ key: "a", label: "a", min: 1, max: 3, step: 1, default: 1 }],
    figure: { xLabel: "x", yLabel: "y", from: "0", to: "1", curves: [{ label: "y", expr: "a*x+1" }] },
    readouts: [
      { label: "第一条", expr },
      { label: "第二条", expr: "1" },
    ],
    conclusion: "看读数。",
  });
  const dynamic = point("x-dynamic", "a");
  const stuck = point("x-stuck", "7");
  // 默认值恰好落在最大值上：旧算法（默认 vs 最大）会误判成死的。
  const edge = {
    ...point("x-edge", "a"),
    params: [{ key: "a", label: "a", min: 1, max: 3, step: 1, default: 3 }],
  };
  // 关于中点对称：两头拨到端点读数一样，中间（a=0）明显不同。
  const symmetric = {
    ...point("x-symmetric", "abs(a)"),
    params: [{ key: "a", label: "a", min: -1, max: 1, step: 1, default: 1 }],
  };
  assert.equal(readoutsMove(dynamic), true);
  assert.equal(readoutsMove(edge), true);
  assert.equal(readoutsMove(symmetric), true);
  assert.equal(readoutsMove(stuck), false);
  assert.equal(readoutsMove({ ...stuck, params: [] }), false);

  const pack: CoursePack = {
    schema: 1,
    id: "p-test",
    title: "测试包",
    points: [dynamic, edge, symmetric, stuck],
  };
  const stuckRows = staticReadoutScreens([pack]);
  assert.deepEqual(stuckRows.map((row) => row.id), ["x-stuck"]);
  const candidates = alternateCandidates([pack]);
  assert.deepEqual(
    candidates.map((row) => row.id),
    ["x-dynamic", "x-edge", "x-symmetric"],
  );
});

test("另讲体检：同一条讲法里重了读数标签，要点名", () => {
  const point = (id: string, labels: string[]): PackPoint => ({
    id,
    no: 1,
    title: "测试",
    question: "拖一拖？",
    params: [{ key: "a", label: "a", min: 1, max: 3, step: 1, default: 1 }],
    figure: { xLabel: "x", yLabel: "y", from: "0", to: "1", curves: [{ label: "y", expr: "a*x+1" }] },
    readouts: labels.map((label) => ({ label, expr: "a" })),
    conclusion: "看读数。",
    alternates: [
      {
        title: "换一种讲法",
        readouts: labels.map((label) => ({ label, expr: "a" })),
        conclusion: "也是看读数。",
      },
    ],
  });
  const ok = point("x-ok", ["第一条", "第二条"]);
  const bad = point("x-bad", ["第一条", "第一条"]);
  const pack: CoursePack = { schema: 1, id: "p-alt", title: "测试包", points: [ok, bad] };
  const issues = findAlternateIssues(pack);
  assert.deepEqual(
    issues.map((issue) => [issue.at, issue.label, issue.count]),
    [["p-alt x-bad 第 1 种讲法", "第一条", 2]],
  );
  assert.deepEqual(findAlternateIssues({ ...pack, points: [ok] }), []);
});

test("内容包：R267 课程分布表的点数与清单一一对应", () => {
  const manifest = JSON.parse(readFileSync("public/content/index.json", "utf8")) as {
    packs: { points: number }[];
  };
  const doc = readFileSync("docs/criteria/R267-内容包规范.md", "utf8");
  const rows = doc.split(/\r?\n/).filter((line) => /^\| .+\| .+\| .+\| \d+（/.test(line));
  assert.equal(rows.length, manifest.packs.length, "R267 课程分布表的行数与清单的包数不等");
  const numbers = rows.map((line) => Number(line.match(/\| (\d+)（/)![1]));
  assert.deepEqual(
    numbers.sort((a, b) => a - b),
    manifest.packs.map((pack) => pack.points).sort((a, b) => a - b),
    "R267 课程分布表的点数与清单对不上",
  );
});

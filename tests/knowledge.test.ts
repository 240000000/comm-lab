import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import {
  chapterByNo,
  computeKnowledgePoint,
  KNOWLEDGE_CONTROLS,
} from "../src/core/course.ts";
import {
  KNOWLEDGE_POINTS,
  KNOWLEDGE_READY,
  KNOWLEDGE_TOTAL,
  knowledgeById,
  knowledgeForChapter,
  pointParams,
  readKnowledgeId,
} from "../src/course/knowledge.ts";

/** 注册表的 id 是地址栏参数，重复就是两条路由撞在一起，用户点哪个都一样。 */
test("知识点 id 不重复，且都是「章号-短名」形态", () => {
  const ids = KNOWLEDGE_POINTS.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[0-9]+-[a-z]+$/);
});

/** 参数键必须真名：多写一个键不会报错，只会静默落回默认档（第 5、10、13 章都栽过）。 */
test("每条知识点的参数键都在该章参数表里", () => {
  for (const item of KNOWLEDGE_POINTS) {
    const chapter = chapterByNo(item.no);
    assert.ok(chapter, `第 ${item.no} 章不存在`);
    const keys = new Set([
      ...chapter.params.map((param) => param.key),
      // 知识点自带的滑块（symbolRate/echo/taps/response）不在章参数表里，也算真参数。
      ...(item.controls ?? []).map((param) => param.key),
    ]);
    for (const key of Object.keys(item.params)) {
      assert.ok(
        keys.has(key),
        `${item.id} 的 params 里 ${key} 不是第 ${item.no} 章的真参数`,
      );
    }
    for (const key of Object.keys(item.failParams)) {
      assert.ok(
        keys.has(key),
        `${item.id} 的 failParams 里 ${key} 不是第 ${item.no} 章的真参数`,
      );
    }
  }
});

/** 反例档必须真的和默认档不同，否则「让它失效」按下去什么也不会发生。 */
test("每条知识点的反例档至少改一个键", () => {
  for (const item of KNOWLEDGE_POINTS) {
    const differing = Object.keys(item.failParams).filter(
      (key) => item.failParams[key] !== item.params[key],
    );
    assert.ok(
      differing.length > 0,
      `${item.id} 的 failParams 与 params 一模一样`,
    );
  }
});

/** 四样齐备里的一句话就是这句：疑问句要有问号，反例要说清哪个读数怎么变。 */
test("每条知识点都有疑问句与反例说明", () => {
  for (const item of KNOWLEDGE_POINTS) {
    assert.ok(item.title.length > 0, `${item.id} 没有标题`);
    assert.match(item.question, /？$/, `${item.id} 的 question 不是疑问句`);
    assert.ok(
      item.failNote.length >= 8,
      `${item.id} 的 failNote 太短，说不清反例`,
    );
  }
});

/**
 * 判据落在测试里：能点开的知识点必须「打开是站得住的、点失效是红的」。
 *
 * 这一条正是「只能看就是动画」那条质量线的机器版本——执行对话把 model 翻成
 * ready 之后，过不了这条就翻不回来。
 */
test("ready 的知识点：默认档不 failed，反例档 failed", () => {
  const ready = KNOWLEDGE_POINTS.filter((item) => item.status === "ready");
  assert.ok(ready.length > 0);
  assert.equal(ready.length, KNOWLEDGE_READY);
  for (const item of ready) {
    const chapter = chapterByNo(item.no);
    assert.ok(chapter?.compute, `第 ${item.no} 章没有 compute`);
    const run = (params: Record<string, number>) =>
      item.model
        ? computeKnowledgePoint(item.model, params)
        : chapter.compute(params);
    const ok = run(pointParams(item.no, item));
    assert.equal(ok.failed, false, `${item.id} 打开就红了：${item.title}`);
    const bad = run({ ...chapter.defaults, ...item.failParams });
    assert.equal(
      bad.failed,
      true,
      `${item.id} 点「让它失效」没变红：${item.title}`,
    );
  }
});

/**
 * R192 总账：135 条逐条对账，一条不漏，`136/136` 写进断言。
 *
 * 上面那条只说「每条都得过」，过了几条不进日志；这条把账记出来：总数变了、
 * 或者哪一条悄悄退回「默认档就红 / 反例档不红」，都得先改这里。
 * 总数与 README 的两处「136 个知识点」是同一个数，`npm run check:docs` 会复算。
 */
test("总账 136/136：每条知识点默认档不红、反例档红", () => {
  const ready = KNOWLEDGE_POINTS.filter((item) => item.status === "ready");
  assert.equal(ready.length, 136, "知识点总数变了：README 与 check:docs 要同步");
  const ok: string[] = [];
  for (const item of ready) {
    const chapter = chapterByNo(item.no);
    assert.ok(chapter, `第 ${item.no} 章不存在`);
    const base = pointParams(item.no, item);
    const run = (params: Record<string, number>) =>
      item.model
        ? computeKnowledgePoint(item.model, params)
        : chapter.compute(params);
    const good = run(base);
    assert.equal(good.failed, false, `${item.id} 默认档就红了`);
    const bad = run({ ...chapter.defaults, ...item.failParams });
    assert.equal(bad.failed, true, `${item.id} 反例档没红`);
    ok.push(item.id);
  }
  assert.equal(ok.length, 136, `总账只对上了 ${ok.length}/136`);
});

/**
 * 7-16、7-17 那一类：给比特率、调制阶数与滚降系数，直接算出带宽。
 * 题面数字照课本抄：2PSK 2400 b/s 的主瓣带宽是 2R_s = 4800 Hz；
 * MPSK 4800 b/s、M = 4、α = 1 时要占 4800 Hz，4000 Hz 的信道塞不下。
 */
test("带宽与滚降模块：两道真题的答案能直接抄", () => {
  const psk = computeKnowledgePoint("bw-rolloff", {
    kpbwrb: 2400,
    kpbwm: 2,
    kpbwa: 0,
    kpbwch: 10000,
  });
  assert.equal(psk.failed, false, "2400 b/s 的 2PSK 放进 10 kHz 信道不该红");
  assert.ok(
    psk.readouts.some((item) => item.label === "主瓣带宽 2R_s" && item.value === "4800 Hz"),
    `2PSK 2400 b/s 的主瓣带宽应为 4800 Hz，实际读数是 ${JSON.stringify(psk.readouts.map((item) => item.value))}`,
  );

  const mpsk = computeKnowledgePoint("bw-rolloff", {
    kpbwrb: 4800,
    kpbwm: 4,
    kpbwa: 1,
    kpbwch: 4000,
  });
  assert.equal(mpsk.failed, true, "α = 1 时 4PSK 要 4800 Hz，4000 Hz 塞不下");
  assert.ok(
    mpsk.conclusion.includes("4800 Hz") && mpsk.conclusion.includes("800 Hz"),
    `结论要报出 4800 Hz 与超出 800 Hz，实际是「${mpsk.conclusion}」`,
  );
});

/**
 * 11-8 那一类：给生成多项式，写出 (7,4) 循环码的全部码字，求最小码重与纠错能力。
 * 题面数字照课本抄：16 个码字、码率 4/7、d_min = 3、能纠 1 位；错 3 位就纠不回来。
 */
test("分组码模块：11-8 的码表能直接抄", () => {
  const code = computeKnowledgePoint("block-cyclic", {
    kpbn: 7,
    kpbk: 4,
    kpbe: 0,
  });
  assert.equal(code.failed, false, "(7,4) 循环码默认档不该红");
  assert.ok(
    code.readouts.some((item) => item.label === "码字个数" && item.value === "16 个"),
    `(7,4) 码应有 16 个码字，实际读数是 ${JSON.stringify(code.readouts.map((item) => item.value))}`,
  );
  assert.ok(
    code.readouts.some(
      (item) => item.label === "最小码重 d_min" && item.value === "3 位",
    ),
    `(7,4) 循环码的 d_min 应为 3，实际是 ${JSON.stringify(code.readouts.map((item) => item.value))}`,
  );
  assert.ok(
    code.conclusion.includes("4/7") && code.conclusion.includes("16 个码字"),
    `结论要报出 16 个码字与码率 4/7，实际是「${code.conclusion}」`,
  );

  const broken = computeKnowledgePoint("block-cyclic", {
    kpbn: 7,
    kpbk: 4,
    kpbe: 3,
  });
  assert.equal(broken.failed, true, "错 3 位超出 (7,4) 码能纠的 1 位，必须红");
  assert.ok(
    broken.conclusion.includes("3 位") && broken.conclusion.includes("1 位"),
    `结论要同时报出错 3 位与只能纠 1 位，实际是「${broken.conclusion}」`,
  );
});

/**
 * 6-7、7-5 那一类：给一串 0/1，按码型写出编码结果；给绝对码，写出 2DPSK 的差分码。
 * 题面数字照课本抄：1011000000000101 用 HDB3 传，AMI 会在 12 个连零上丢掉位定时；
 * 绝对码 011010 的差分成 b_n = 0 1 0 0 1 1。
 */
test("码型与差分码模块：6-7 与 7-5 的答案能直接抄", () => {
  const hdb3 = computeKnowledgePoint("linecode-waveform", {
    kpbw: 45061,
    kpbwl: 16,
    kpbc: 1,
    kpbcd: 0,
    kpbbr: 2400,
  });
  assert.equal(hdb3.failed, false, "HDB3 把连零替换掉了，不该红");
  const hdb3Code = hdb3.readouts.find((item) => item.label === "编码结果")?.value ?? "";
  assert.ok(hdb3Code.includes("V"), `HDB3 的编码结果要带 V 标记，实际是「${hdb3Code}」`);
  assert.ok(
    !/0 0 0 0/.test(hdb3Code.replace(/[+−][BV]/g, "1")),
    `HDB3 替换后不该再有 4 个连零，实际是「${hdb3Code}」`,
  );
  assert.ok(
    hdb3.conclusion.includes("HDB3"),
    `结论要说明是 HDB3 替换的，实际是「${hdb3.conclusion}」`,
  );

  const ami = computeKnowledgePoint("linecode-waveform", {
    kpbw: 45061,
    kpbwl: 16,
    kpbc: 0,
    kpbcd: 0,
    kpbbr: 2400,
  });
  assert.equal(ami.failed, true, "AMI 碰上 9 个连零必须红");
  assert.ok(
    ami.conclusion.includes("9 个连零") && ami.conclusion.includes("位定时"),
    `结论要报出 9 个连零与位定时丢失，实际是「${ami.conclusion}」`,
  );

  const dpsk = computeKnowledgePoint("linecode-waveform", {
    kpbw: 26,
    kpbwl: 6,
    kpbc: 3,
    kpbcd: 0,
    kpbbr: 1200,
  });
  assert.equal(dpsk.failed, false, "差分编码的 2DPSK 不该红");
  assert.ok(
    dpsk.readouts.some((item) => item.label === "编码结果" && item.value === "0 1 0 0 1 1"),
    `绝对码 011010 的差分码应为 0 1 0 0 1 1，实际是 ${JSON.stringify(dpsk.readouts.map((item) => item.value))}`,
  );

  const absolute = computeKnowledgePoint("linecode-waveform", {
    kpbw: 26,
    kpbwl: 6,
    kpbc: 3,
    kpbcd: 1,
    kpbbr: 1200,
  });
  assert.equal(absolute.failed, true, "退回绝对编码就有相位模糊，必须红");
});

/**
 * R198 链路预算：7-3 的 P = A²/2、7-12 的自由空间损耗、13-8 的余量。
 *
 * 验收口径是「对着屏幕抄答案」：A = 10 V 时载波功率必须读出 50 W；
 * 距离拉到 40000 km 与发射功率降到 0 dBm 这两档必须红，且结论把差值说出来。
 */
test("链路预算模块：7-3 的载波功率与 7-12、13-8 的余量能直接抄", () => {
  const base = {
    kplpt: 30,
    kpla: 10,
    kplgt: 10,
    kplgr: 10,
    kplf: 2,
    kpld: 10,
    kplt: 290,
    kplb: 100,
    kplnf: 2,
  };
  const view = computeKnowledgePoint("power-link", base);
  assert.equal(view.failed, false, "30 dBm、10 km 这一档该有富余，不该红");
  const carrier = view.readouts.find((item) => item.label.includes("载波功率"))?.value ?? "";
  assert.equal(carrier, "50.00 W", `A = 10 V 时载波功率应为 50 W，实际是「${carrier}」`);
  assert.ok(
    view.conclusion.includes("余量"),
    `绿档结论要给余量，实际是「${view.conclusion}」`,
  );

  const far = computeKnowledgePoint("power-link", { ...base, kpld: 40000 });
  assert.equal(far.failed, true, "40000 km 这一档必须红");
  assert.ok(
    far.conclusion.includes("差") && far.conclusion.includes("dB"),
    `红档结论要报出差多少 dB，实际是「${far.conclusion}」`,
  );

  const weak = computeKnowledgePoint("power-link", {
    kplpt: 0,
    kpla: 10,
    kplgt: 20,
    kplgr: 20,
    kplf: 1,
    kpld: 40000,
    kplt: 290,
    kplb: 10,
    kplnf: 2,
  });
  assert.equal(weak.failed, true, "13-8 把发射功率降到 0 dBm、距离拉满必须红");
});

/**
 * R193 可达性：反例值必须落在**这个知识点自己的滑块**能拨到的位置上。
 *
 * 「题目参数就是滑块」意味着反例得能用鼠标拖出来。两处曾经对不上：
 * `1-capacity` 的 `rate=500` 卡在档位中间（滑块从 8 起、步长 8，只能落在 496/504），
 * 拖到头也拨不出 500；其余键都还在章级参数表里，但知识点真正的滑块来自
 * `controls`（模型自带的 `KNOWLEDGE_CONTROLS[kind]`），不是章级 `params`——
 * 拿章参数表去量会得出「13-noise 的 σ=0.6 越界」这种假警报（它真正的上限是 0.9）。
 *
 * 只查「有滑块的键」：知识点专属、没做成滑块的键（`sym`、`basis` 之类）不在本题范围，
 * 它们是下一轮「有几种题就几个模块」要收的账。
 */
test("反例值都能在知识点自己的滑块上拨到", () => {
  const ready = KNOWLEDGE_POINTS.filter((item) => item.status === "ready");
  const problems: string[] = [];
  let checked = 0;
  for (const item of ready) {
    const chapter = chapterByNo(item.no);
    assert.ok(chapter, `第 ${item.no} 章不存在`);
    const base = pointParams(item.no, item);
    const controls =
      item.controls ??
      (item.model ? KNOWLEDGE_CONTROLS[item.model] : chapter.params);
    for (const [key, value] of Object.entries(item.failParams)) {
      const param = controls.find((one) => one.key === key);
      if (!param) continue;
      checked += 1;
      const max = param.maxFor ? param.maxFor(base) : param.max;
      if (value < param.min - 1e-9 || value > max + 1e-9) {
        problems.push(
          `${item.id} 的 ${key}=${value} 越出滑块区间 [${param.min}, ${max}]`,
        );
        continue;
      }
      if (param.step > 0) {
        const steps = (value - param.min) / param.step;
        if (Math.abs(steps - Math.round(steps)) > 1e-6) {
          problems.push(
            `${item.id} 的 ${key}=${value} 不在档位上（从 ${param.min} 起、步长 ${param.step}）`,
          );
        }
      }
    }
  }
  assert.ok(checked >= 190, `只查到 ${checked} 个带滑块的反例键，低于预期`);
  assert.deepEqual(problems, [], `反例拖不到：\n${problems.join("\n")}`);
});

/**
 * 点过名的 13 条再做一次单键敏感度：反例档里只要有**一个键**单独从默认拨到
 * 反例值就能变红，说明判据吃的是这个键本身，不是靠别的键凑出来的。
 * 只有整组键一起上才红的条目，用户拖动单个滑块等于看不到反例——那才是「不红」。
 */
test("13 条点名的知识点：反例档至少有一个键能单独弄红", () => {
  const ids = [
    "6-isi",
    "6-eye",
    "7-phase",
    "8-fragile",
    "8-headroom",
    "9-sample",
    "10-alias",
    "11-single",
    "12-auto",
    "12-period",
    "12-balance",
    "13-gain",
    "13-speed",
  ];
  for (const id of ids) {
    const item = knowledgeById(id);
    assert.ok(item, `${id} 不在注册表里`);
    const chapter = chapterByNo(item.no);
    assert.ok(chapter, `第 ${item.no} 章不存在`);
    const run = (params: Record<string, number>) =>
      item.model
        ? computeKnowledgePoint(item.model, params)
        : chapter.compute(params);
    const base = pointParams(item.no, item);
    const single = Object.keys(item.failParams).filter((key) =>
      run({ ...base, [key]: item.failParams[key] }).failed,
    );
    assert.ok(
      single.length > 0,
      `${id} 的 ${Object.keys(item.failParams).join("/")} 单独拨一个都不红`,
    );
  }
});

/** `model` 那几条是待办清单，不是能点的按钮：入口函数一律不返回它们。 */
test("model 的知识点不进任何入口", () => {
  // R152 起第 6 章那三条都补完了模型，这里允许 0 条；有 model 就一律不许进入口。
  const pending = KNOWLEDGE_POINTS.filter((item) => item.status === "model");
  for (const item of pending) {
    assert.equal(knowledgeById(item.id), null);
    assert.ok(!knowledgeForChapter(item.no).some((row) => row.id === item.id));
  }
  assert.equal(KNOWLEDGE_TOTAL, KNOWLEDGE_POINTS.length);
});

test("knowledgeForChapter 只返回本章、且都能点开", () => {
  for (const no of [1, 6, 13]) {
    for (const item of knowledgeForChapter(no)) {
      assert.equal(item.no, no);
      assert.equal(item.status, "ready");
    }
  }
  assert.deepEqual(knowledgeForChapter(99), []);
});

/** 老链接不能坏：`preset=b` 那种没有 kp，读出来必须是 null 而不是抛错。 */
test("readKnowledgeId 只认合法 id，其余一律 null", () => {
  assert.equal(readKnowledgeId("6-isi"), "6-isi");
  assert.equal(readKnowledgeId(" 6-eye "), "6-eye");
  assert.equal(readKnowledgeId("b"), null);
  assert.equal(readKnowledgeId("6-ISI"), null);
  assert.equal(readKnowledgeId(""), null);
  assert.equal(readKnowledgeId(null), null);
  assert.equal(knowledgeById("6-isi")?.title, "码间串扰");
});

/**
 * 桶容量是 2^k 不是 2^(n−k)：这两个数在 (7,4) 上正好是 16 与 8，
 * 概念一滑就把「每桶装几个」说成「有几个桶」，所以钉在读数里。
 */
test("第 11 章三条的读数与物理计数对得上", () => {
  const bucket = computeKnowledgePoint("ham-bucket", { level: 0, errors: 0 });
  assert.equal(bucket.readouts[0].value, "8");
  assert.equal(bucket.readouts[1].value, "16 个模式");
  assert.equal(bucket.failed, false);

  const dirty = computeKnowledgePoint("ham-bucket", { level: 0, errors: 2 });
  assert.equal(dirty.failed, true);
  assert.equal(dirty.readouts[3].value, "4 个");

  const miscorrect = computeKnowledgePoint("ham-miscorrect", {
    level: 0,
    errors: 2,
  });
  assert.equal(miscorrect.readouts[0].value, "21 / 21");
  assert.equal(miscorrect.readouts[1].value, "3 位");
  assert.match(miscorrect.conclusion, /比不纠（2 位）还远/);

  const silent = computeKnowledgePoint("ham-silent", { level: 0, errors: 3 });
  assert.equal(silent.readouts[0].value, "7 / 35");
  assert.equal(silent.failed, true);
});

/**
 * 0 号码字全是 +1：内积就退化成「另一个码字自己正负是否各半」。
 * 两个用户拿同一个码字时内积是自相关 N——这才是这条知识点能红的反例。
 */
test("第 12 章 Walsh 码：默认正交、同码必红", () => {
  const ok = computeKnowledgePoint("walsh-orth", { worder: 1, wcode: 1 });
  assert.equal(ok.failed, false);
  assert.equal(ok.readouts[0].value, "8 个码片");
  assert.equal(ok.readouts[1].value, "0");
  assert.equal(ok.readouts[2].value, "+1 有 4 个 · −1 有 4 个");
  assert.equal(ok.series.length, 2);
  assert.equal(ok.series[0].points.length, 16);

  const same = computeKnowledgePoint("walsh-orth", { worder: 1, wcode: 0 });
  assert.equal(same.failed, true);
  assert.equal(same.readouts[1].value, "8");
  assert.match(same.conclusion, /不同用户给不同码字/);

  const wide = computeKnowledgePoint("walsh-orth", { worder: 3, wcode: 5 });
  assert.equal(wide.failed, false);
  assert.equal(wide.readouts[0].value, "32 个码片");
  assert.equal(wide.readouts[2].value, "+1 有 16 个 · −1 有 16 个");
});

/**
 * 第 13 章三条：噪声把残余顶起来、判定带怎么算「锁住」、Costas 的 π 模糊。
 * 读数一律钉到数，避免「能变红但报的数不对」这种半绿半红。
 */
test("第 13 章：噪声残余、锁住判法、Costas 相位模糊", () => {
  const noise = computeKnowledgePoint("pll-noise", {
    k: 0.6,
    theta0: 2,
    sigma: 0.1,
  });
  assert.equal(noise.failed, false);
  assert.equal(noise.readouts[0].value, "0.088 弧度");
  assert.equal(noise.readouts[1].value, "0.109");
  assert.equal(noise.readouts[2].value, "0.81");
  assert.equal(noise.series[0].points.length, 601);

  const noisy = computeKnowledgePoint("pll-noise", {
    k: 0.6,
    theta0: 2,
    sigma: 0.6,
  });
  assert.equal(noisy.failed, true);
  assert.equal(noisy.readouts[0].value, "0.576 弧度");
  assert.equal(noisy.readouts[1].value, "0.655");
  assert.match(noisy.conclusion, /小角近似/);

  const locked = computeKnowledgePoint("pll-detect", {
    k: 0.6,
    theta0: 2,
    sigma: 0,
  });
  assert.equal(locked.failed, false);
  assert.equal(locked.readouts[0].value, "第 7 步");
  assert.equal(locked.readouts[1].value, "0 次");
  assert.equal(locked.readouts[3].value, "两种判法一致");

  const wobbly = computeKnowledgePoint("pll-detect", {
    k: 0.6,
    theta0: 2,
    sigma: 0.3,
  });
  assert.equal(wobbly.failed, true);
  assert.equal(wobbly.readouts[1].value, "2 次");
  assert.equal(wobbly.readouts[3].value, "两种判法打架");

  const costas = computeKnowledgePoint("costas-ambiguity", {
    k: 0.4,
    theta0: 1,
  });
  assert.equal(costas.failed, false);
  assert.equal(costas.readouts[1].value, "0.0°");
  assert.equal(costas.readouts[2].value, "同相（0°）");

  const flipped = computeKnowledgePoint("costas-ambiguity", {
    k: 0.4,
    theta0: 2,
  });
  assert.equal(flipped.failed, true);
  assert.equal(flipped.readouts[1].value, "180.0°");
  assert.equal(flipped.readouts[2].value, "整圈反相（180°）");
});

/**
 * 第 1 章八条：每个概念都得能算，不能只在纸上定义。
 * 读数钉到数，「默认绿、反例红」由上面的通用循环把关，这里只管数值对不对。
 */
test("第 1 章：样本数、熵上限、互信息、奈奎斯特、信噪比口径、量化、容量、速率", () => {
  const sample = computeKnowledgePoint("info-sample", {
    p: 0.125,
    sample: 2,
    basis: 0,
  });
  assert.equal(sample.failed, false);
  assert.equal(sample.readouts[1].value, "0.544 bit");
  assert.equal(sample.readouts[3].value, "0.5%");

  const fewSamples = computeKnowledgePoint("info-sample", {
    p: 0.01,
    sample: 0,
    basis: 0,
  });
  assert.equal(fewSamples.failed, true);
  assert.equal(fewSamples.readouts[3].value, "25.8%");

  const peak = computeKnowledgePoint("entropy-peak", { sym: 1, p: 0.25 });
  assert.equal(peak.failed, false);
  assert.equal(peak.readouts[1].value, "2.00 bit");
  assert.equal(peak.readouts[3].value, "100.0%");

  const skew = computeKnowledgePoint("entropy-peak", { sym: 1, p: 0.9 });
  assert.equal(skew.failed, true);
  assert.equal(skew.readouts[2].value, "0.627 bit");
  assert.equal(skew.readouts[3].value, "31.4%");

  const clean = computeKnowledgePoint("bsc-mutual", { q: 0.01 });
  assert.equal(clean.failed, false);
  assert.equal(clean.readouts[2].value, "0.919 bit");

  const hopeless = computeKnowledgePoint("bsc-mutual", { q: 0.5 });
  assert.equal(hopeless.failed, true);
  assert.equal(hopeless.readouts[2].value, "0.000 bit");

  const wide = computeKnowledgePoint("nyquist-band", { rate: 8, bw: 8 });
  assert.equal(wide.failed, false);
  assert.equal(wide.readouts[3].value, "4.0 kHz");

  const narrow = computeKnowledgePoint("nyquist-band", { rate: 8, bw: 2 });
  assert.equal(narrow.failed, true);
  assert.equal(narrow.readouts[3].value, "-2.0 kHz");

  const right = computeKnowledgePoint("snr-unit", {
    snr: 10,
    bw: 64,
    rate: 16,
    unit: 0,
  });
  assert.equal(right.failed, false);
  assert.equal(right.readouts[2].value, "16.0 dB");
  assert.equal(right.readouts[3].value, "0.0 dB");

  const confused = computeKnowledgePoint("snr-unit", {
    snr: 10,
    bw: 64,
    rate: 16,
    unit: 1,
  });
  assert.equal(confused.failed, true);
  assert.equal(confused.readouts[3].value, "6.0 dB");

  const fine = computeKnowledgePoint("quant-ceiling", { bits: 12 });
  assert.equal(fine.failed, false);
  assert.equal(fine.readouts[3].value, "74.0 dB");

  const coarse = computeKnowledgePoint("quant-ceiling", { bits: 6 });
  assert.equal(coarse.failed, true);
  assert.equal(coarse.readouts[3].value, "37.9 dB");

  const roomy = computeKnowledgePoint("shannon-limit", {
    bw: 64,
    snr: 20,
    rate: 100,
  });
  assert.equal(roomy.failed, false);
  assert.equal(roomy.readouts[2].value, "426 kb/s");
  assert.equal(roomy.readouts[3].value, "326 kb/s");

  const over = computeKnowledgePoint("shannon-limit", {
    bw: 64,
    snr: 20,
    rate: 500,
  });
  assert.equal(over.failed, true);
  assert.equal(over.readouts[3].value, "-74 kb/s");

  const easy = computeKnowledgePoint("rate-ber", { snr: 10, bw: 64, rate: 64 });
  assert.equal(easy.failed, false);
  assert.equal(easy.readouts[1].value, "3.87e-6");

  const rushed = computeKnowledgePoint("rate-ber", {
    snr: 10,
    bw: 64,
    rate: 1024,
  });
  assert.equal(rushed.failed, true);
  assert.equal(rushed.readouts[0].value, "-2.0 dB");
  assert.equal(rushed.readouts[1].value, "1.32e-1");
});

/**
 * 第 2 章八条：能量、功率、谱密度、自相关、时宽带宽、旁瓣、谱线、卷积。
 * 全都是「同一个波形换一种算法」的题，读数必须钉死，否则口径错了页面也不会响。
 */
test("第 2 章：能量口径、平均功率、谱密度、自相关、窄脉冲、旁瓣、谱线、卷积", () => {
  const energy = computeKnowledgePoint("sig-energy", {
    tau: 1.5,
    shape: 0,
    ebasis: 0,
  });
  assert.equal(energy.failed, false);
  assert.equal(energy.readouts[0].value, "1.500 ms");
  assert.equal(energy.readouts[1].value, "1.500 ms");
  assert.equal(energy.readouts[3].value, "0.0%");

  const wrongEnergy = computeKnowledgePoint("sig-energy", {
    tau: 1.5,
    shape: 0,
    ebasis: 1,
  });
  assert.equal(wrongEnergy.failed, true);
  assert.equal(wrongEnergy.readouts[2].value, "0.080 ms");
  assert.equal(wrongEnergy.readouts[3].value, "94.7%");

  const power = computeKnowledgePoint("sig-power", {
    tau: 1.5,
    shape: 0,
    pbasis: 0,
  });
  assert.equal(power.failed, false);
  assert.equal(power.readouts[0].value, "4.0 ms");
  assert.equal(power.readouts[2].value, "0.375");
  assert.equal(power.readouts[3].value, "3.000");

  const wrongPower = computeKnowledgePoint("sig-power", {
    tau: 1.5,
    shape: 0,
    pbasis: 1,
  });
  assert.equal(wrongPower.failed, true);

  const psd = computeKnowledgePoint("sig-psd", {
    tau: 1.5,
    shape: 0,
    psdbasis: 0,
  });
  assert.equal(psd.failed, false);
  assert.equal(psd.readouts[3].value, "6.02 dB");

  const wrongPsd = computeKnowledgePoint("sig-psd", {
    tau: 1.5,
    shape: 0,
    psdbasis: 1,
  });
  assert.equal(wrongPsd.failed, true);
  assert.equal(wrongPsd.readouts[3].value, "0.00 dB");

  const auto = computeKnowledgePoint("sig-auto", {
    tau: 1.5,
    shape: 0,
    abasis: 0,
  });
  assert.equal(auto.failed, false);
  assert.equal(auto.readouts[0].value, "48.000 ms");
  assert.equal(auto.readouts[1].value, "2.559 ms");

  const wrongAuto = computeKnowledgePoint("sig-auto", {
    tau: 1.5,
    shape: 0,
    abasis: 1,
  });
  assert.equal(wrongAuto.failed, true);

  const narrow = computeKnowledgePoint("sig-narrow", { tau: 1.5, shape: 0 });
  assert.equal(narrow.failed, false);
  assert.equal(narrow.readouts[1].value, "0.38 kHz");

  const sharper = computeKnowledgePoint("sig-narrow", { tau: 0.2, shape: 0 });
  assert.equal(sharper.failed, true);
  assert.equal(sharper.readouts[1].value, "2.13 kHz");

  const triangle = computeKnowledgePoint("sig-sidelobe", {
    tau: 1.5,
    shape: 1,
  });
  assert.equal(triangle.failed, false);
  assert.equal(triangle.readouts[2].value, "-26.2 dB");

  const rect = computeKnowledgePoint("sig-sidelobe", { tau: 1.5, shape: 0 });
  assert.equal(rect.failed, true);
  assert.equal(rect.readouts[2].value, "-12.9 dB");

  const line = computeKnowledgePoint("sig-line", {
    tau: 1.5,
    shape: 0,
    tbasis: 0,
  });
  assert.equal(line.failed, false);
  assert.equal(line.readouts[1].value, "0.250 kHz");

  const wrongLine = computeKnowledgePoint("sig-line", {
    tau: 1.5,
    shape: 0,
    tbasis: 1,
  });
  assert.equal(wrongLine.failed, true);

  const conv = computeKnowledgePoint("sig-conv", {
    tau: 1.5,
    shape: 0,
    cbasis: 0,
  });
  assert.equal(conv.failed, false);
  assert.equal(conv.readouts[1].value, "3.0 ms");
  assert.equal(conv.readouts[2].value, "2.3 ms");

  const wrongConv = computeKnowledgePoint("sig-conv", {
    tau: 1.5,
    shape: 0,
    cbasis: 1,
  });
  assert.equal(wrongConv.failed, true);
});

/**
 * 第 3 章八条：σ_T、集平均、漂移、自相关、高斯、瑞利、白噪声、系统放大。
 * 都是「一条随机曲线能不能代表整个随机过程」的题，读数全是统计量，必须钉死。
 */
test("第 3 章：σ_T、集平均、漂移、自相关、高斯、瑞利、白噪声、系统放大", () => {
  const sigma = computeKnowledgePoint("proc-sigma", {
    kind: 0,
    timeIndex: 3,
    k: 100,
  });
  assert.equal(sigma.failed, false);
  assert.equal(sigma.readouts[2].value, "0.0356");
  assert.equal(sigma.readouts[4].value, "1.12");

  const driftSigma = computeKnowledgePoint("proc-sigma", {
    kind: 2,
    timeIndex: 3,
    k: 100,
  });
  assert.equal(driftSigma.failed, true);
  assert.equal(driftSigma.readouts[4].value, "35.64");

  const ensemble = computeKnowledgePoint("proc-ensemble", {
    kind: 0,
    timeIndex: 3,
    k: 100,
  });
  assert.equal(ensemble.failed, false);
  assert.equal(ensemble.readouts[2].value, "0.030");
  assert.equal(ensemble.readouts[3].value, "0.095");

  const ensembleDrift = computeKnowledgePoint("proc-ensemble", {
    kind: 2,
    timeIndex: 3,
    k: 100,
  });
  assert.equal(ensembleDrift.failed, true);
  assert.equal(ensembleDrift.readouts[2].value, "0.273");

  const drift = computeKnowledgePoint("proc-drift", { kind: 0, timeIndex: 3 });
  assert.equal(drift.failed, false);
  assert.equal(drift.readouts[2].value, "0.046");

  const drifted = computeKnowledgePoint("proc-drift", {
    kind: 2,
    timeIndex: 3,
  });
  assert.equal(drifted.failed, true);
  assert.equal(drifted.readouts[2].value, "0.992");

  const acf = computeKnowledgePoint("proc-acf", { kind: 1, timeIndex: 3 });
  assert.equal(acf.failed, false);
  assert.equal(acf.readouts[0].value, "0.924");
  assert.equal(acf.readouts[1].value, "13 个样本");

  const whiteAcf = computeKnowledgePoint("proc-acf", { kind: 0, timeIndex: 3 });
  assert.equal(whiteAcf.failed, true);
  assert.equal(whiteAcf.readouts[1].value, "1 个样本");

  const gauss = computeKnowledgePoint("proc-gauss", { kind: 0 });
  assert.equal(gauss.failed, false);
  assert.equal(gauss.readouts[1].value, "1.008");
  assert.equal(gauss.readouts[2].value, "0.019");

  const driftGauss = computeKnowledgePoint("proc-gauss", { kind: 2 });
  assert.equal(driftGauss.failed, true);
  assert.equal(driftGauss.readouts[2].value, "0.499");

  const rayleigh = computeKnowledgePoint("proc-rayleigh", { rbasis: 0 });
  assert.equal(rayleigh.failed, false);
  assert.equal(rayleigh.readouts[0].value, "1.254");
  assert.equal(rayleigh.readouts[3].value, "0.033");

  const absOnly = computeKnowledgePoint("proc-rayleigh", { rbasis: 1 });
  assert.equal(absOnly.failed, true);
  assert.equal(absOnly.readouts[0].value, "0.800");
  assert.equal(absOnly.readouts[3].value, "0.737");

  const white = computeKnowledgePoint("proc-white", { kind: 0, timeIndex: 3 });
  assert.equal(white.failed, false);
  assert.equal(white.readouts[1].value, "0.010");

  const lowpass = computeKnowledgePoint("proc-white", {
    kind: 1,
    timeIndex: 3,
  });
  assert.equal(lowpass.failed, true);
  assert.equal(lowpass.readouts[1].value, "0.884");

  const filter = computeKnowledgePoint("proc-filter", {
    fbasis: 0,
    timeIndex: 3,
  });
  assert.equal(filter.failed, false);
  assert.equal(filter.readouts[1].value, "5.473");
  assert.equal(filter.readouts[2].value, "5.52");

  const filterWrong = computeKnowledgePoint("proc-filter", {
    fbasis: 1,
    timeIndex: 3,
  });
  assert.equal(filterWrong.failed, true);
  assert.equal(filterWrong.readouts[4].value, "口径错");
});

test("第 4 章：噪声系数、相干带宽、多普勒、路损、阴影、均衡、分集、热噪声", () => {
  const nf = computeKnowledgePoint("nf-cascade", { nfbasis: 0 });
  assert.equal(nf.failed, false);
  assert.equal(nf.readouts[2].value, "2.04 dB");
  assert.equal(nf.readouts[3].value, "3.96 dB");

  const nfSum = computeKnowledgePoint("nf-cascade", { nfbasis: 1 });
  assert.equal(nfSum.failed, true);
  assert.equal(nfSum.readouts[2].value, "6.00 dB");

  const flat = computeKnowledgePoint("coherence-band", {
    kpdelay: 1,
    kprate: 100,
  });
  assert.equal(flat.failed, false);
  assert.equal(flat.readouts[1].value, "200.0 kHz");

  const selective = computeKnowledgePoint("coherence-band", {
    kpdelay: 10,
    kprate: 100,
  });
  assert.equal(selective.failed, true);
  assert.equal(selective.readouts[1].value, "20.0 kHz");

  const slow = computeKnowledgePoint("doppler-spread", {
    kpspeed: 10,
    kpframe: 10,
  });
  assert.equal(slow.failed, false);
  assert.equal(slow.readouts[2].value, "19.04 ms");

  const fast = computeKnowledgePoint("doppler-spread", {
    kpspeed: 120,
    kpframe: 10,
  });
  assert.equal(fast.failed, true);
  assert.equal(fast.readouts[1].value, "266.7 Hz");

  const friis = computeKnowledgePoint("friis-loss", {
    kpdist: 1,
    kpfreq: 900,
    frbasis: 0,
  });
  assert.equal(friis.failed, false);
  assert.equal(friis.readouts[2].value, "91.52 dB");

  const friisMeters = computeKnowledgePoint("friis-loss", {
    kpdist: 1,
    kpfreq: 900,
    frbasis: 1,
  });
  assert.equal(friisMeters.failed, true);
  assert.equal(friisMeters.readouts[2].value, "151.52 dB");

  const shadow = computeKnowledgePoint("shadow-outage", {
    kpsigma: 4,
    kpmargin: 10,
  });
  assert.equal(shadow.failed, false);
  assert.equal(shadow.readouts[2].value, "0.62 %");

  const shadowBad = computeKnowledgePoint("shadow-outage", {
    kpsigma: 10,
    kpmargin: 3,
  });
  assert.equal(shadowBad.failed, true);
  assert.equal(shadowBad.readouts[2].value, "38.21 %");

  const taps = computeKnowledgePoint("equalizer-taps", {
    kpdelay: 1,
    kprate: 100,
  });
  assert.equal(taps.failed, false);
  assert.equal(taps.readouts[3].value, "2 个");

  const tapsLong = computeKnowledgePoint("equalizer-taps", {
    kpdelay: 5,
    kprate: 1024,
  });
  assert.equal(tapsLong.failed, true);
  assert.equal(tapsLong.readouts[2].value, "5.12 个");

  const div = computeKnowledgePoint("diversity-gain", { kpbranch: 2 });
  assert.equal(div.failed, false);
  assert.equal(div.readouts[2].value, "0.906 %");

  const divSingle = computeKnowledgePoint("diversity-gain", {
    kpbranch: 1,
  });
  assert.equal(divSingle.failed, true);
  assert.equal(divSingle.readouts[2].value, "9.516 %");

  const noise = computeKnowledgePoint("thermal-noise", {
    kpband: 1000,
    tnbasis: 0,
  });
  assert.equal(noise.failed, false);
  assert.equal(noise.readouts[1].value, "-114.0 dBm");

  const noiseWrong = computeKnowledgePoint("thermal-noise", {
    kpband: 1000,
    tnbasis: 1,
  });
  assert.equal(noiseWrong.failed, true);
  assert.equal(noiseWrong.readouts[1].value, "−174.00 dBm");
});

/**
 * 第 5 章八条：调制度、单双边带、包络 RC、卡森带宽、制度增益、预加重、门限、AM 与 FM。
 * 每条都同时钉「默认档绿」「反例档红」，只钉一头会在换参数时静默失守。
 */
test("第 5 章：调制度、单双边带、包络 RC、卡森带宽、制度增益、预加重、门限、AM 与 FM", () => {
  const am = computeKnowledgePoint("am-index", { m: 0.6 });
  assert.equal(am.failed, false);
  assert.equal(am.readouts[1].value, "0.40");

  const over = computeKnowledgePoint("am-index", { m: 1.4 });
  assert.equal(over.failed, true);
  assert.equal(over.readouts[1].value, "-0.40");

  const dsb = computeKnowledgePoint("dsb-ssb", { dbbasis: 0 });
  assert.equal(dsb.failed, false);
  assert.equal(dsb.readouts[2].value, "1.5 kHz");

  const ssbWide = computeKnowledgePoint("dsb-ssb", { dbbasis: 1 });
  assert.equal(ssbWide.failed, true);
  assert.equal(ssbWide.readouts[2].value, "3.0 kHz");

  const rc = computeKnowledgePoint("envelope-rc", { kprc: 50 });
  assert.equal(rc.failed, false);
  assert.equal(rc.readouts[2].value, "106.1 µs");

  const rcSlow = computeKnowledgePoint("envelope-rc", { kprc: 200 });
  assert.equal(rcSlow.failed, true);
  assert.equal(rcSlow.readouts[3].value, "RC 太大：对角线切割");

  const carson = computeKnowledgePoint("carson", { beta: 2, cabasis: 0 });
  assert.equal(carson.failed, false);
  assert.equal(carson.readouts[2].value, "9.0 kHz");

  const carsonShort = computeKnowledgePoint("carson", {
    beta: 2,
    cabasis: 1,
  });
  assert.equal(carsonShort.failed, true);
  assert.equal(carsonShort.readouts[2].value, "6.0 kHz");

  const gain = computeKnowledgePoint("fm-gain", { beta: 2, gbbasis: 0 });
  assert.equal(gain.failed, false);
  assert.equal(gain.readouts[1].value, "36.0 倍");
  assert.equal(gain.readouts[2].value, "15.56 dB");

  const gainShort = computeKnowledgePoint("fm-gain", { beta: 2, gbbasis: 1 });
  assert.equal(gainShort.failed, true);
  assert.equal(gainShort.readouts[1].value, "12.0 倍");

  const pre = computeKnowledgePoint("preemphasis", { kppre: 200 });
  assert.equal(pre.failed, false);
  assert.equal(pre.readouts[1].value, "0.80 kHz");

  const preHigh = computeKnowledgePoint("preemphasis", { kppre: 20 });
  assert.equal(preHigh.failed, true);
  assert.equal(preHigh.readouts[1].value, "7.96 kHz");

  const above = computeKnowledgePoint("fm-threshold", { beta: 2, snrIn: 25 });
  assert.equal(above.failed, false);
  assert.equal(above.readouts[1].value, "14.8 dB");
  assert.equal(above.readouts[3].value, "40.6 dB");

  const below = computeKnowledgePoint("fm-threshold", { beta: 2, snrIn: 8 });
  assert.equal(below.failed, true);
  assert.equal(below.readouts[3].value, "6.7 dB");

  const strong = computeKnowledgePoint("am-vs-fm", {
    m: 0.6,
    beta: 2,
    snrIn: 25,
  });
  assert.equal(strong.failed, false);
  assert.equal(strong.readouts[3].value, "FM 高 20.7 dB");

  const weak = computeKnowledgePoint("am-vs-fm", {
    m: 0.6,
    beta: 2,
    snrIn: 4,
  });
  assert.equal(weak.failed, true);
  assert.equal(weak.readouts[3].value, "AM 反而高 6.2 dB");
});

test("第 6、7 章补的三条：码型、上限、抗噪、相干、MFSK、QPSK", () => {
  const hdb3 = computeKnowledgePoint("line-code", { lcode: 1 });
  assert.equal(hdb3.failed, false);
  assert.equal(hdb3.readouts[1].value, "3 个码元");

  const ami = computeKnowledgePoint("line-code", { lcode: 0 });
  assert.equal(ami.failed, true);
  assert.equal(ami.readouts[1].value, "7 个码元");

  const fit = computeKnowledgePoint("nyquist-isi", { kpb: 4, kpbaud: 8 });
  assert.equal(fit.failed, false);
  assert.equal(fit.readouts[1].value, "8.0 kBd");

  const over = computeKnowledgePoint("nyquist-isi", { kpb: 2, kpbaud: 8 });
  assert.equal(over.failed, true);
  assert.equal(over.readouts[1].value, "4.0 kBd");

  const polar = computeKnowledgePoint("baseband-ber", {
    kpebn0: 13,
    kpbase: 0,
  });
  assert.equal(polar.failed, false);
  assert.equal(polar.readouts[2].value, "1.33e-10");
  assert.equal(polar.readouts[3].value, "10.5 dB");

  const uni = computeKnowledgePoint("baseband-ber", { kpebn0: 13, kpbase: 1 });
  assert.equal(uni.failed, true);
  assert.equal(uni.readouts[2].value, "3.97e-6");
  assert.equal(uni.readouts[3].value, "13.5 dB");

  const coh = computeKnowledgePoint("coherent-gap", { kpebn0: 13, kpdet: 0 });
  assert.equal(coh.failed, false);
  assert.equal(coh.readouts[2].value, "3.97e-6");
  assert.equal(coh.readouts[3].value, "0.71 dB");

  const non = computeKnowledgePoint("coherent-gap", { kpebn0: 13, kpdet: 1 });
  assert.equal(non.failed, true);
  assert.equal(non.readouts[2].value, "2.32e-5");

  const ask2 = computeKnowledgePoint("mfsk-band", { kpm: 0, kpbit: 10 });
  assert.equal(ask2.failed, false);
  assert.equal(ask2.readouts[2].value, "10.0 kHz");
  assert.equal(ask2.readouts[3].value, "1.00 倍");

  const ask16 = computeKnowledgePoint("mfsk-band", { kpm: 3, kpbit: 10 });
  assert.equal(ask16.failed, true);
  assert.equal(ask16.readouts[2].value, "20.0 kHz");
  assert.equal(ask16.readouts[3].value, "2.00 倍");

  const right = computeKnowledgePoint("qpsk-gap", {
    kpebn0: 10,
    kpqbasis: 0,
  });
  assert.equal(right.failed, false);
  assert.equal(right.readouts[2].value, "7.83e-4");

  const wrong = computeKnowledgePoint("qpsk-gap", { kpebn0: 10, kpqbasis: 1 });
  assert.equal(wrong.failed, true);
  assert.equal(wrong.readouts[2].value, "3.87e-6");
});

/** 第 8、9 章补的三条：峰均比、频带利用率、循环前缀；门限、接收带宽、积分窗。 */
test("第 8、9 章：峰均比、利用率、前缀、门限、带宽、积分窗", () => {
  const papr8 = computeKnowledgePoint("ofdm-papr", { subs: 0 });
  assert.equal(papr8.failed, false);
  assert.equal(papr8.readouts[1].value, "9.0 dB");

  const papr256 = computeKnowledgePoint("ofdm-papr", { subs: 3 });
  assert.equal(papr256.failed, true);
  assert.equal(papr256.readouts[1].value, "24.1 dB");

  const effQam = computeKnowledgePoint("band-efficiency", {
    mod: 1,
    alpha: 0.35,
  });
  assert.equal(effQam.failed, false);
  assert.equal(effQam.readouts[0].value, "2.96");
  assert.equal(effQam.readouts[1].value, "59.3 Mb/s");

  const effPsk = computeKnowledgePoint("band-efficiency", {
    mod: 0,
    alpha: 0.35,
  });
  assert.equal(effPsk.failed, true);
  assert.equal(effPsk.readouts[0].value, "1.48");
  assert.equal(effPsk.readouts[1].value, "29.6 Mb/s");

  const cpEighth = computeKnowledgePoint("cp-cost", { cp: 0 });
  assert.equal(cpEighth.failed, false);
  assert.equal(cpEighth.readouts[1].value, "88.9%");

  const cpHalf = computeKnowledgePoint("cp-cost", { cp: 2 });
  assert.equal(cpHalf.failed, true);
  assert.equal(cpHalf.readouts[1].value, "66.7%");

  const thr0 = computeKnowledgePoint("decide-threshold", { kpoff: 0 });
  assert.equal(thr0.failed, false);
  assert.equal(thr0.readouts[1].value, "1.91e-4");

  const thr06 = computeKnowledgePoint("decide-threshold", { kpoff: 0.6 });
  assert.equal(thr06.failed, true);
  assert.equal(thr06.readouts[1].value, "3.88e-2");

  const rx1 = computeKnowledgePoint("rx-bandwidth", { kprxB: 1 });
  assert.equal(rx1.failed, false);
  assert.equal(rx1.readouts[1].value, "0.00 dB");

  const rx06 = computeKnowledgePoint("rx-bandwidth", { kprxB: 0.6 });
  assert.equal(rx06.failed, true);
  assert.equal(rx06.readouts[1].value, "4.44 dB");

  const win1 = computeKnowledgePoint("integrate-window", { kpwin: 1 });
  assert.equal(win1.failed, false);
  assert.equal(win1.readouts[1].value, "100%");

  const win15 = computeKnowledgePoint("integrate-window", { kpwin: 1.5 });
  assert.equal(win15.failed, true);
  assert.equal(win15.readouts[2].value, "−1.76 dB");
});

test("第 10、11 章补的三条：量化噪声、复用、保持；交织、码率、校验", () => {
  const noise = computeKnowledgePoint("quant-noise", { bits: 8, amp: 1 });
  assert.equal(noise.failed, false);
  assert.equal(noise.readouts[0].value, "0.0078");
  assert.equal(noise.readouts[1].value, "5.09e-6");
  assert.equal(noise.readouts[3].value, "信噪比 49.9 dB");
  const noiseLow = computeKnowledgePoint("quant-noise", { bits: 8, amp: 0.02 });
  assert.equal(noiseLow.failed, true);
  assert.equal(noiseLow.readouts[3].value, "信噪比 15.9 dB，低于 20 dB");

  const tdm = computeKnowledgePoint("tdm-load", { fs: 4, bits: 8, mux: 8 });
  assert.equal(tdm.failed, false);
  assert.equal(tdm.readouts[2].value, "128 kHz");
  assert.equal(tdm.readouts[3].value, "不超过 256 kHz");
  const tdm32 = computeKnowledgePoint("tdm-load", { fs: 4, bits: 8, mux: 32 });
  assert.equal(tdm32.failed, true);
  assert.equal(tdm32.readouts[1].value, "1024 kb/s");
  assert.equal(tdm32.readouts[2].value, "512 kHz");

  const hold = computeKnowledgePoint("hold-aperture", { hold: 0.2 });
  assert.equal(hold.failed, false);
  assert.equal(hold.readouts[2].value, "0.58 dB");
  const hold45 = computeKnowledgePoint("hold-aperture", { hold: 0.45 });
  assert.equal(hold45.failed, true);
  assert.equal(hold45.readouts[2].value, "3.11 dB");

  const inter = computeKnowledgePoint("ham-interleave", {
    level: 0,
    inter: 4,
    burst: 4,
  });
  assert.equal(inter.failed, false);
  assert.equal(inter.readouts[3].value, "1 位");
  const inter1 = computeKnowledgePoint("ham-interleave", {
    level: 0,
    inter: 1,
    burst: 4,
  });
  assert.equal(inter1.failed, true);
  assert.equal(inter1.readouts[3].value, "4 位");

  const rate = computeKnowledgePoint("ham-rate", { level: 2 });
  assert.equal(rate.failed, false);
  assert.equal(rate.readouts[0].value, "0.839");
  assert.equal(rate.readouts[2].value, "0.76 dB");
  const rate7 = computeKnowledgePoint("ham-rate", { level: 0 });
  assert.equal(rate7.failed, true);
  assert.equal(rate7.readouts[2].value, "2.43 dB");

  const parity = computeKnowledgePoint("parity-check", { werr: 1 });
  assert.equal(parity.failed, false);
  assert.equal(parity.readouts[2].value, "查得出");
  const parity2 = computeKnowledgePoint("parity-check", { werr: 2 });
  assert.equal(parity2.failed, true);
  assert.equal(parity2.readouts[2].value, "查不出");
});

test("第 11、12、13 章补的八条：CRC、初态、本原、Gold、码分、帧同步、位定时、载波环", () => {
  const crc = computeKnowledgePoint("crc-burst", {
    crcbits: 2,
    crcburst: 12,
  });
  assert.equal(crc.failed, false);
  assert.equal(crc.readouts[0].value, "16 位");
  assert.equal(crc.readouts[2].value, "全部检出");
  const crc8 = computeKnowledgePoint("crc-burst", { crcbits: 1, crcburst: 12 });
  assert.equal(crc8.failed, true);
  assert.equal(crc8.readouts[3].value, "0.391%");

  const init = computeKnowledgePoint("seq-init", { seqinit: 0 });
  assert.equal(init.failed, false);
  assert.equal(init.readouts[1].value, "15 拍");
  const init0 = computeKnowledgePoint("seq-init", { seqinit: 1 });
  assert.equal(init0.failed, true);
  assert.equal(init0.readouts[1].value, "0 拍");

  const prim = computeKnowledgePoint("seq-primitive", { seqpoly: 0 });
  assert.equal(prim.failed, false);
  assert.equal(prim.readouts[1].value, "15 拍");
  const primBad = computeKnowledgePoint("seq-primitive", { seqpoly: 1 });
  assert.equal(primBad.failed, true);
  assert.equal(primBad.readouts[1].value, "5 拍");

  const gold = computeKnowledgePoint("gold-family", { gorder: 2 });
  assert.equal(gold.failed, false);
  assert.equal(gold.readouts[1].value, "513 条");
  assert.equal(gold.readouts[3].value, "6.5%");
  const gold5 = computeKnowledgePoint("gold-family", { gorder: 0 });
  assert.equal(gold5.failed, true);
  assert.equal(gold5.readouts[1].value, "33 条");
  assert.equal(gold5.readouts[3].value, "29.0%");

  const cdma = computeKnowledgePoint("cdma-capacity", { sf: 1, users: 64 });
  assert.equal(cdma.failed, false);
  assert.equal(cdma.readouts[1].value, "128 个");
  assert.equal(cdma.readouts[3].value, "0.49 倍");
  const cdmaBig = computeKnowledgePoint("cdma-capacity", {
    sf: 1,
    users: 256,
  });
  assert.equal(cdmaBig.failed, true);
  assert.equal(cdmaBig.readouts[3].value, "1.99 倍");

  const frame = computeKnowledgePoint("frame-sync", { syncbits: 16 });
  assert.equal(frame.failed, false);
  assert.equal(frame.readouts[1].value, "1.53e-5");
  const frame8 = computeKnowledgePoint("frame-sync", { syncbits: 8 });
  assert.equal(frame8.failed, true);
  assert.equal(frame8.readouts[1].value, "3.91e-3");

  const timing = computeKnowledgePoint("timing-loss", { bterr: 0.02 });
  assert.equal(timing.failed, false);
  assert.equal(timing.readouts[2].value, "0.35 dB");
  const timingBad = computeKnowledgePoint("timing-loss", { bterr: 0.2 });
  assert.equal(timingBad.failed, true);
  assert.equal(timingBad.readouts[2].value, "4.44 dB");

  const carrier = computeKnowledgePoint("carrier-loop", { loopkind: 1 });
  assert.equal(carrier.failed, false);
  assert.equal(carrier.readouts[1].value, "1.00 倍");
  const carrierSq = computeKnowledgePoint("carrier-loop", { loopkind: 0 });
  assert.equal(carrierSq.failed, true);
  assert.equal(carrierSq.readouts[2].value, "π 的整数倍");
});

test("第 4 章三条解题模块：视距、噪声温度、链路预算", () => {
  const horizon = computeKnowledgePoint("radio-horizon", {
    h1: 50,
    h2: 10,
    reqd: 40,
    vbasis: 0,
  });
  assert.equal(horizon.failed, false);
  assert.deepEqual(
    horizon.readouts.map((r) => r.value),
    ["29.1 km", "13.0 km", "42.2 km", "40 km"],
  );
  const horizonBad = computeKnowledgePoint("radio-horizon", {
    h1: 50,
    h2: 10,
    reqd: 40,
    vbasis: 1,
  });
  assert.equal(horizonBad.failed, true);
  assert.equal(horizonBad.readouts[2].value, "36.5 km");

  const teq = computeKnowledgePoint("noise-temp", {
    t0: 290,
    nf: 3,
    bwm: 1,
    tebasis: 0,
  });
  assert.equal(teq.failed, false);
  assert.deepEqual(
    teq.readouts.map((r) => r.value),
    ["2.00", "288.6 K", "-114.0 dBm", "量级正常"],
  );
  const teqBad = computeKnowledgePoint("noise-temp", {
    t0: 290,
    nf: 3,
    bwm: 1,
    tebasis: 1,
  });
  assert.equal(teqBad.failed, true);
  assert.equal(teqBad.readouts[1].value, "3.0 K");
  assert.equal(teqBad.readouts[3].value, "口径错");

  const link = computeKnowledgePoint("link-budget", {
    pt: 30,
    kpdist: 5,
    kpfreq: 2400,
    bwm: 1,
    nf: 3,
    lbbasis: 0,
  });
  assert.equal(link.failed, false);
  assert.deepEqual(
    link.readouts.map((r) => r.value),
    ["114.0 dB", "-84.0 dBm", "-111.0 dBm", "27.0 dB"],
  );
  const linkBad = computeKnowledgePoint("link-budget", {
    pt: 30,
    kpdist: 5,
    kpfreq: 2400,
    bwm: 1,
    nf: 3,
    lbbasis: 1,
  });
  assert.equal(linkBad.failed, true);
  assert.equal(linkBad.readouts[2].value, "-171.0 dBm");
  assert.equal(linkBad.readouts[3].value, "87.0 dB");
});

/** 题型模块的第一个样板：抽样定理题（10-2 / 10-3 / 10-6 那一类）。 */
test("抽样定理题型：最小抽样频率与混叠宽度", () => {
  const ok = computeKnowledgePoint("sample-spec", { kpfmax: 4, kpfs: 10 });
  assert.equal(ok.failed, false);
  assert.deepEqual(
    ok.readouts.map((r) => r.value),
    ["8.0 kHz", "4.0 kHz", "10.0 kHz", "0.0 kHz"],
  );
  assert.ok(ok.steps && ok.steps[0].includes("2 × 4.0 = 8.0"));
  assert.equal(ok.readouts[0].answer, true);

  const bad = computeKnowledgePoint("sample-spec", { kpfmax: 4, kpfs: 6 });
  assert.equal(bad.failed, true);
  assert.equal(bad.readouts[3].value, "2.0 kHz");
  assert.equal(bad.readouts[3].warn, true);
});

/** 题型模块第二例：码距与纠检能力（11-1 / 11-2）。 */
test("码距题型：可纠位数与可检位数", () => {
  const ok = computeKnowledgePoint("code-distance", { kpdmin: 3, kperr: 1 });
  assert.equal(ok.failed, false);
  assert.deepEqual(
    ok.readouts.map((r) => r.value),
    ["1 位", "2 位", "3 位", "1 位"],
  );
  const bad = computeKnowledgePoint("code-distance", { kpdmin: 3, kperr: 2 });
  assert.equal(bad.failed, true);
  const wider = computeKnowledgePoint("code-distance", { kpdmin: 5, kperr: 2 });
  assert.equal(wider.failed, false);
  assert.equal(wider.readouts[0].value, "2 位");
  assert.equal(wider.readouts[1].value, "4 位");
});

/** 题型模块第三例：带宽与码率预算（10-6 / 11-5 那一类）。 */
test("码率预算题型：单路、复用、折算与带宽", () => {
  const ok = computeKnowledgePoint("rate-budget", {
    kpfs: 8,
    bits: 8,
    mux: 4,
    kpratec: 1,
  });
  assert.equal(ok.failed, false);
  assert.deepEqual(
    ok.readouts.map((r) => r.value),
    ["128.0 kHz", "256.0 kb/s", "64.0 kb/s", "128.0 kHz", "8.0 kBd → 64.0 kb/s"],
  );
  const bad = computeKnowledgePoint("rate-budget", {
    kpfs: 8,
    bits: 8,
    mux: 16,
    kpratec: 1,
  });
  assert.equal(bad.failed, true);
  assert.equal(bad.readouts[0].value, "512.0 kHz");
  assert.equal(bad.readouts[3].value, "-256.0 kHz");
});

/** 题型模块第四例：给 Eb/N0 求误码率、反解所需 Eb/N0。 */
test("误码率题型：11 dB 达标、8 dB 差 1.59 dB", () => {
  const ok = computeKnowledgePoint("ber-answer", { kpebn0: 11, kptarget: -5 });
  assert.equal(ok.failed, false);
  assert.deepEqual(
    ok.readouts.map((r) => r.value),
    ["2.61e-7", "9.59 dB", "11.0 dB", "1.41 dB"],
  );
  const bad = computeKnowledgePoint("ber-answer", { kpebn0: 8, kptarget: -5 });
  assert.equal(bad.failed, true);
  assert.equal(bad.readouts[0].value, "1.91e-4");
  assert.equal(bad.readouts[3].value, "-1.59 dB");
});

test("随机过程过系统模块：3-1 与 3-6 的答案能直接抄", () => {
  const gauss = computeKnowledgePoint("random-process", {
    kprpmu: 0,
    kprpsg: 1,
    kprpa: 2,
    kprpb: 1,
    kprpm: 0,
    kprprc: 1,
    kprpbw: 10,
    kprpn0: 1,
    kprps: 1,
  });
  assert.equal(gauss.failed, false);
  assert.equal(gauss.readouts[0].value, "1.00 V");
  assert.equal(gauss.readouts[1].value, "2.00 V");
  assert.equal(gauss.readouts[2].value, "0.250 mW");
  assert.equal(gauss.readouts[4].value, "6.02 dB");

  const collapsed = computeKnowledgePoint("random-process", {
    kprpmu: 0,
    kprpsg: 1,
    kprpa: 0,
    kprpb: 1,
    kprpm: 0,
    kprprc: 1,
    kprpbw: 10,
    kprpn0: 1,
    kprps: 1,
  });
  assert.equal(collapsed.failed, true);
  assert.match(collapsed.conclusion, /一根线/);

  const psd = computeKnowledgePoint("random-process", {
    kprpmu: 0,
    kprpsg: 1,
    kprpa: 2,
    kprpb: 0,
    kprpm: 2,
    kprprc: 1,
    kprpbw: 10,
    kprpn0: 1,
    kprps: 0.05,
  });
  assert.equal(psd.failed, false);
  assert.equal(psd.readouts[2].value, "0.010 mW");
  assert.equal(psd.readouts[4].value, "6.99 dB");

  const noisy = computeKnowledgePoint("random-process", {
    kprpmu: 0,
    kprpsg: 1,
    kprpa: 2,
    kprpb: 0,
    kprpm: 2,
    kprprc: 1,
    kprpbw: 10,
    kprpn0: 20,
    kprps: 0.05,
  });
  assert.equal(noisy.failed, true);
  assert.equal(noisy.readouts[2].value, "0.200 mW");
  assert.match(noisy.conclusion, /噪声盖过信号/);
});

/**
 * R200 验收：模拟调制模块。
 * 5-1 / 5-2 给 A₀、m、R 求 AM 功率与带宽：1.125 W、2.0 kHz、G = 0.22；
 * 5-8 给 Δf、f_m 求 FM 带宽与制度增益：β = 5 → B = 12.0 kHz、G = 450。
 */
test("模拟调制模块：5-1、5-2 与 5-8 的答案能直接抄", () => {
  const am = computeKnowledgePoint("analog-mod", {
    kpamt: 0,
    kpamc: 10,
    kpamm: 0.5,
    kpama: 5,
    kpaml: 50,
    kpamf: 1,
    kpamd: 5,
    kpamn: 0.01,
    kpamch: 20,
  });
  assert.equal(am.failed, false);
  assert.equal(am.readouts[0].value, "1.125 W");
  assert.equal(am.readouts[1].value, "2.0 kHz");
  assert.equal(am.readouts[2].value, "0.22");

  const fm = computeKnowledgePoint("analog-mod", {
    kpamt: 3,
    kpamc: 10,
    kpamm: 0.5,
    kpama: 5,
    kpaml: 50,
    kpamf: 1,
    kpamd: 5,
    kpamn: 0.01,
    kpamch: 20,
  });
  assert.equal(fm.failed, false);
  assert.equal(fm.readouts[1].value, "12.0 kHz");
  assert.equal(fm.readouts[2].value, "450.00");

  const over = computeKnowledgePoint("analog-mod", {
    kpamt: 0,
    kpamc: 10,
    kpamm: 1.5,
    kpama: 5,
    kpaml: 50,
    kpamf: 1,
    kpamd: 5,
    kpamn: 0.01,
    kpamch: 20,
  });
  assert.equal(over.failed, true);
  assert.match(over.conclusion, /过调制/);

  const tooWide = computeKnowledgePoint("analog-mod", {
    kpamt: 3,
    kpamc: 10,
    kpamm: 0.5,
    kpama: 5,
    kpaml: 50,
    kpamf: 1,
    kpamd: 75,
    kpamn: 0.01,
    kpamch: 20,
  });
  assert.equal(tooWide.failed, true);
  assert.match(tooWide.conclusion, /比 20 kHz 的信道还宽/);
});

test("巴克码同步模块：13-4 与 13-6 的答案能直接抄", () => {
  const good = computeKnowledgePoint("barker-sync", {
    kpblen: 13,
    kpbert: 1,
    kpbpe: 0.01,
    kpbthr: 6,
    kpbwin: 4,
  });
  assert.equal(good.failed, false);
  assert.equal(good.readouts[0].value, "13");
  assert.equal(good.readouts[2].value, "13.00 : 1");
  assert.match(good.readouts[3].value, /87\.75%/);
  assert.equal(good.readouts[4].value, "0.000488");
  assert.match(good.conclusion, /主瓣 13、旁瓣 1/);

  const falseAlarm = computeKnowledgePoint("barker-sync", {
    kpblen: 5,
    kpbert: 1,
    kpbpe: 0.01,
    kpbthr: 3,
    kpbwin: 16,
  });
  assert.equal(falseAlarm.failed, true);
  assert.match(falseAlarm.conclusion, /假同步概率 0\.500000/);

  const tooHigh = computeKnowledgePoint("barker-sync", {
    kpblen: 7,
    kpbert: 0,
    kpbpe: 0.02,
    kpbthr: 9,
    kpbwin: 1,
  });
  assert.equal(tooHigh.failed, true);
  assert.match(tooHigh.conclusion, /压不过门限 9/);
});

test("卷积码模块：11-16 与 11-22 的答案能直接抄", () => {
  const short = computeKnowledgePoint("convolutional-code", {
    kpcn: 0,
    kpcb: 11,
    kpcbl: 4,
    kpcr: 3,
  });
  assert.equal(short.failed, false);
  assert.equal(short.readouts[0].value, "4 个");
  assert.equal(short.readouts[2].value, "5");
  assert.equal(short.readouts[3].value, "3.98 dB");
  assert.equal(short.readouts[4].value, "11 10 00 01");

  const shortFail = computeKnowledgePoint("convolutional-code", {
    kpcn: 0,
    kpcb: 11,
    kpcbl: 4,
    kpcr: 5,
  });
  assert.equal(shortFail.failed, true);
  assert.match(shortFail.conclusion, /还差 1\.02 dB/);

  const deep = computeKnowledgePoint("convolutional-code", {
    kpcn: 4,
    kpcb: 45,
    kpcbl: 6,
    kpcr: 7,
  });
  assert.equal(deep.failed, false);
  assert.equal(deep.readouts[0].value, "256 个");
  assert.equal(deep.readouts[3].value, "7.78 dB");

  const deepFail = computeKnowledgePoint("convolutional-code", {
    kpcn: 4,
    kpcb: 45,
    kpcbl: 6,
    kpcr: 8,
  });
  assert.equal(deepFail.failed, true);
  assert.match(deepFail.conclusion, /还差 0\.22 dB/);
});

/**
 * 6-3 / 6-4 / 6-9 给 H(ω) 与码元间隔求最大无 ISI 速率：
 * 理想低通 B = 10 kHz → t₀ = 50 μs、R_B = 20 kBd；
 * 升余弦 B = 10 kHz、α = 0.5 → R_B = 2B/(1+α) = 13.33 kBd。
 */
test("基带响应模块：6-3 与 6-9 的答案能直接抄", () => {
  const ideal = computeKnowledgePoint("baseband-response", {
    kpbbh: 0,
    kpbbb: 10,
    kpbba: 0,
    kpbbt: 50,
  });
  assert.equal(ideal.failed, false);
  assert.equal(ideal.readouts[0].value, "50.0 μs");
  assert.equal(ideal.readouts[1].value, "20.00 kBd");
  assert.match(ideal.conclusion, /无码间串扰/);

  const idealFail = computeKnowledgePoint("baseband-response", {
    kpbbh: 0,
    kpbbb: 10,
    kpbba: 0,
    kpbbt: 40,
  });
  assert.equal(idealFail.failed, true);
  assert.match(idealFail.conclusion, /25\.00 kBd/);
  assert.match(idealFail.conclusion, /码间串扰/);

  const rc = computeKnowledgePoint("baseband-response", {
    kpbbh: 2,
    kpbbb: 10,
    kpbba: 0.5,
    kpbbt: 100,
  });
  assert.equal(rc.failed, false);
  assert.equal(rc.readouts[1].value, "13.33 kBd");
  assert.equal(rc.readouts[3].value, "3.33 kBd");

  const rcFail = computeKnowledgePoint("baseband-response", {
    kpbbh: 2,
    kpbbb: 10,
    kpbba: 0.5,
    kpbbt: 70,
  });
  assert.equal(rcFail.failed, true);
  assert.match(rcFail.conclusion, /14\.29 kBd/);
});

test("确知信号频谱模块：2-9 与 2-10 的答案能直接抄", () => {
  const ch2 = chapterByNo(2)!;
  const sine = KNOWLEDGE_POINTS.find((item) => item.id === "2-sine")!;
  const def = computeKnowledgePoint("signal-spectrum", pointParams(2, sine));
  assert.equal(def.failed, false);
  assert.equal(def.readouts[0].value, "±2.0 kHz");
  assert.equal(def.readouts[1].value, "3.00 V");
  assert.match(def.conclusion, /两根线/);

  const bad = computeKnowledgePoint("signal-spectrum", {
    ...ch2.defaults,
    ...sine.failParams,
  });
  assert.equal(bad.failed, true);
  assert.match(bad.conclusion, /接不回一个周期/);

  const pulse = KNOWLEDGE_POINTS.find((item) => item.id === "2-pulse")!;
  const pdef = computeKnowledgePoint("signal-spectrum", pointParams(2, pulse));
  assert.equal(pdef.failed, false);
  assert.equal(pdef.readouts[0].value, "0.50 kHz");
  assert.equal(pdef.readouts[1].value, "2.50 kHz");
  assert.equal(pdef.readouts[2].value, "1.20 V");

  const pbad = computeKnowledgePoint("signal-spectrum", {
    ...ch2.defaults,
    ...pulse.failParams,
  });
  assert.equal(pbad.failed, true);
  assert.match(pbad.conclusion, /占空比 1\.33/);
});

test("同步误差模块：13-3 的答案能直接抄", () => {
  const ch13 = chapterByNo(13)!;
  const point = KNOWLEDGE_POINTS.find((item) => item.id === "13-sync")!;
  const def = computeKnowledgePoint("sync-error", pointParams(13, point));
  assert.equal(def.failed, false);
  assert.equal(def.readouts[0].value, "0.03 dB");
  assert.match(def.conclusion, /同步误差在这个量级还能忽略/);

  const bad = computeKnowledgePoint("sync-error", {
    ...ch13.defaults,
    ...point.failParams,
  });
  assert.equal(bad.failed, true);
  assert.equal(bad.readouts[2].value, "3.01 dB");
  assert.match(bad.conclusion, /3\.01 dB/);

  const late = computeKnowledgePoint("sync-error", {
    kpsebn: 20,
    kpseps: 12,
    kpsphi: 2,
    kpsalp: 0.35,
  });
  assert.equal(late.failed, true);
  assert.match(late.conclusion, /采样点偏了 12\.0%T/);
});

test("OOK 最佳门限模块：7-6 的答案能直接抄", () => {
  const point = KNOWLEDGE_POINTS.find((item) => item.id === "7-threshold")!;
  const def = computeKnowledgePoint("ook-threshold", pointParams(7, point));
  assert.equal(def.failed, false);
  assert.equal(def.readouts[0].value, "1.000 V");
  assert.equal(def.readouts[4].value, "1.00 倍");
  assert.match(def.conclusion, /最佳门限正好落在中点/);

  const bad = computeKnowledgePoint("ook-threshold", { ...point.failParams });
  assert.equal(bad.failed, true);
  assert.equal(bad.readouts[0].value, "0.901 V");
  assert.equal(bad.readouts[4].value, "1.75 倍");
  assert.match(bad.conclusion, /白付 1\.75 倍/);
});

test("m 序列模块：12-1 的答案能直接抄", () => {
  const ch12 = chapterByNo(12)!;
  const point = KNOWLEDGE_POINTS.find((item) => item.id === "12-mseq")!;
  const def = computeKnowledgePoint("pn-sequence", pointParams(12, point));
  assert.equal(def.failed, false);
  assert.equal(def.readouts[0].value, "1 + x + x^3");
  assert.equal(def.readouts[1].value, "7 拍");
  assert.equal(def.readouts[2].value, "4 / 3");
  assert.equal(def.readouts[3].value, "-0.1429");

  const bad = computeKnowledgePoint("pn-sequence", {
    ...ch12.defaults,
    ...point.failParams,
  });
  assert.equal(bad.failed, true);
  assert.equal(bad.readouts[1].value, "4 拍");
  assert.match(bad.conclusion, /不是本原/);
});

test("生成矩阵模块：11-16 的矩阵能直接抄", () => {
  const point = KNOWLEDGE_POINTS.find((item) => item.id === "11-conv");
  assert.ok(point);
  const view = computeKnowledgePoint("convolutional-code", pointParams(point.no, point));
  assert.equal(view.readouts[5].label, "生成矩阵（每行一条多项式）");
  assert.equal(view.readouts[5].value, "111；101");
  assert.equal(view.readouts[0].value, "4 个");
});

test("生成多项式展开：11-1 的 g(x) 能直接抄", () => {
  const point = KNOWLEDGE_POINTS.find((item) => item.id === "11-block");
  assert.ok(point);
  const view = computeKnowledgePoint("block-cyclic", pointParams(point.no, point));
  assert.equal(view.readouts[5].label, "生成多项式 g(x)");
  assert.equal(view.readouts[5].value, "g(x) = x³ + x + 1");
  assert.ok(view.readouts[5].hint?.includes("deg g = n − k = 3"));
  assert.equal(view.readouts[0].value, "16 个");
});
test("13 折线读数：10-13 与 10-14 的答案能直接抄", () => {
  const point = KNOWLEDGE_POINTS.find((item) => item.id === "10-compand");
  assert.ok(point);
  const view = computeKnowledgePoint("compand-gain", pointParams(point.no, point));
  assert.equal(view.readouts[4].label, "13 折线里落在第几段");
  assert.equal(view.readouts[4].value, "第 5 段（正半轴共 8 段）");
  assert.ok(view.readouts[4].hint?.includes("前两段斜率都是 16"));
  assert.equal(view.readouts[5].value, "0.00391");
  assert.equal(view.readouts[6].value, "2.0 倍");
});
test("最远通信距离：7-12 不用再自己反解 FSPL", () => {
  const point = KNOWLEDGE_POINTS.find((item) => item.id === "7-power");
  assert.ok(point);
  const view = computeKnowledgePoint("power-link", pointParams(point.no, point));
  assert.equal(view.readouts[5].label, "最远能传多远（余量刚好为 0）");
  assert.equal(view.readouts[5].value, "1498.8 km");
  assert.ok(view.readouts[5].hint?.includes("FSPL 最多 162.0 dB"));
  assert.equal(view.failed, false);
});
test("QPSK 相位映射：7-13 的相位序列能直接抄", () => {
  const point = KNOWLEDGE_POINTS.find((item) => item.id === "7-phases");
  assert.ok(point);
  const view = computeKnowledgePoint("phase-map", pointParams(point.no, point));
  assert.equal(view.failed, false);
  assert.equal(view.readouts[1].value, "270° / 180° / 0° / 90°");
  assert.equal(view.readouts[3].value, "1 位");
  assert.ok(view.conclusion.includes("00→0°"));
  const bad = computeKnowledgePoint("phase-map", { ...pointParams(point.no, point), ...point.failParams });
  assert.equal(bad.failed, true);
  assert.equal(bad.readouts[3].value, "2 位");
});

test("知识点的结论句与课程点一致，且都在两百字以内", () => {
  const pack = JSON.parse(
    readFileSync(new URL("../public/content/comm/course.json", import.meta.url), "utf8"),
  ) as { points: Array<{ id: string; conclusion: string }> };
  const byId = new Map(pack.points.map((point) => [point.id, point]));
  for (const item of KNOWLEDGE_POINTS) {
    assert.ok(item.summary.trim().length > 0, `${item.id} 没有结论句`);
    assert.ok(item.summary.length <= 200, `${item.id} 的结论句太长`);
    assert.equal(item.summary, byId.get(item.id)?.conclusion, `${item.id} 的结论句与课程点不一致`);
  }
});

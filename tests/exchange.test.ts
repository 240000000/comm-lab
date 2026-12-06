import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  EXCHANGE_FORMAT,
  EXCHANGE_VERSION,
  exchangeJson,
  mergePoint,
  parseExchange,
  parsePointExchange,
  pointExchangeJson,
  toExchange,
} from "../src/content/exchange.ts";
import type { CoursePack, PackManifest } from "../src/content/schema.ts";

const root = new URL("../public/content/", import.meta.url);
const readJson = <T>(rel: string): T =>
  JSON.parse(readFileSync(new URL(rel, root), "utf8")) as T;

const manifest = readJson<PackManifest>("index.json");

test("交换格式：七个包原样进出，字段一个不少", () => {
  for (const entry of manifest.packs) {
    const pack = readJson<CoursePack>(entry.path);
    const text = exchangeJson(pack, "2026-12-06T00:00:00.000Z");
    const wrapper = JSON.parse(text) as {
      format: string;
      version: number;
      exportedAt: string;
      pack: CoursePack;
    };
    assert.equal(wrapper.format, EXCHANGE_FORMAT);
    assert.equal(wrapper.version, EXCHANGE_VERSION);
    assert.equal(wrapper.exportedAt, "2026-12-06T00:00:00.000Z");
    assert.deepEqual(wrapper.pack, pack);

    const back = parseExchange(text);
    assert.deepEqual(back.warnings, []);
    assert.deepEqual(back.pack, pack);
  }
});

test("交换格式：不认识的字段也原样留着，不偷偷丢", () => {
  const pack = readJson<CoursePack>(manifest.packs[0].path);
  const withExtra = {
    ...pack,
    futureField: { note: "以后版本加的，旧工具不该丢" },
    points: pack.points.map((point) => ({ ...point, futurePointField: 1 })),
  } as CoursePack;
  const back = parseExchange(exchangeJson(withExtra));
  assert.deepEqual(back.pack, withExtra);
});

test("交换格式：裸包、旧版本与坏文件分别怎么处理", () => {
  const pack = readJson<CoursePack>(manifest.packs[0].path);

  const bare = parseExchange(JSON.stringify(pack));
  assert.deepEqual(bare.warnings, ["这是旧版裸包（没有 format 包装），已按当前格式读入。"]);
  assert.deepEqual(bare.pack, pack);

  const older = parseExchange(JSON.stringify({ ...toExchange(pack), version: 0 }));
  assert.deepEqual(older.warnings, ["文件是 v0，已按当前 v1 读入。"]);
  assert.deepEqual(older.pack, pack);

  assert.throws(() => parseExchange("这不是 json"), /不是 JSON/);
  assert.throws(() => parseExchange("[]"), /最外层应当是一个对象/);
  assert.throws(
    () => parseExchange(JSON.stringify({ format: EXCHANGE_FORMAT, pack })),
    /缺少格式版本号/,
  );
  assert.throws(
    () => parseExchange(JSON.stringify({ format: EXCHANGE_FORMAT, version: 9, pack })),
    /先升级工具/,
  );
  assert.throws(
    () => parseExchange(JSON.stringify({ format: EXCHANGE_FORMAT, version: 1, pack: {} })),
    /不是一个内容包/,
  );
  assert.throws(() => parseExchange(JSON.stringify({ hello: 1 })), /认不出这个文件/);

  assert.equal(toExchange(pack, 0).exportedAt, new Date(0).toISOString());
});

test("单点交换：一屏原样进出，合并时同 id 替换、否则追加", () => {
  const comm = readJson<CoursePack>("comm/course.json");
  const first = comm.points[0];
  const text = pointExchangeJson(comm, first.id, "2026-12-06T00:00:00.000Z");
  const back = parsePointExchange(text);
  assert.equal(back.packId, "comm");
  assert.equal(back.packTitle, comm.title);
  assert.deepEqual(back.point, first);
  assert.deepEqual(back.warnings, []);

  const added = { ...first, id: "comm-x-added", no: 999, title: "新加的一屏" };
  const appended = mergePoint(comm, { packId: "comm", point: added });
  assert.equal(appended.action, "added");
  assert.equal(appended.index, comm.points.length);
  assert.equal(appended.pack.points.at(-1)?.id, "comm-x-added");
  assert.deepEqual(appended.pack.points.slice(0, comm.points.length), comm.points);

  const replacedPoint = { ...first, title: "换过的标题" };
  const replaced = mergePoint(comm, { packId: "comm", point: replacedPoint });
  assert.equal(replaced.action, "replaced");
  assert.equal(replaced.index, 0);
  assert.equal(replaced.pack.points[0].title, "换过的标题");
  assert.equal(replaced.pack.points.length, comm.points.length);
  assert.equal(comm.points[0].title, first.title);
});

test("单点交换：包的 id 对不上、版本太新、缺字段都拒绝", () => {
  const comm = readJson<CoursePack>("comm/course.json");
  const point = comm.points[0];
  const text = pointExchangeJson(comm, point.id);

  assert.throws(() => pointExchangeJson(comm, "comm-no-such"), /没有这个点/);
  assert.throws(() => mergePoint(comm, { packId: "signals", point }), /接不进包/);

  const base = JSON.parse(text) as Record<string, unknown>;
  assert.throws(
    () => parsePointExchange(JSON.stringify({ ...base, version: 9 })),
    /先升级工具/,
  );
  const noPack = { ...base };
  delete noPack.packId;
  assert.throws(() => parsePointExchange(JSON.stringify(noPack)), /缺少所属包的 packId/);
  assert.throws(
    () => parsePointExchange(JSON.stringify({ ...base, point: {} })),
    /不是一个知识点/,
  );
  const older = parsePointExchange(JSON.stringify({ ...base, version: 0 }));
  assert.deepEqual(older.warnings, ["文件是 v0，已按当前 v1 读入。"]);
});

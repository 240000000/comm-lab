import test from "node:test";
import assert from "node:assert/strict";
import { dateLabel, handsOnJump, handsOnText } from "../src/course/dates.ts";

const YEAR = new Date().getFullYear();
const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12, 0, 0).getTime();

test("日期写法：中文/日文/韩文用「月日」，今年不带年", () => {
  assert.equal(dateLabel(at(YEAR, 12, 9), "zh-CN"), "12月9日");
  assert.equal(dateLabel(at(YEAR, 12, 9), "ja-JP"), "12月9日");
  assert.equal(dateLabel(at(YEAR, 12, 9), "ko-KR"), "12月9日");
});

test("日期写法：英文用「月/日」，德俄用「日.月.」", () => {
  assert.equal(dateLabel(at(YEAR, 12, 9), "en-US"), "12/9");
  assert.equal(dateLabel(at(YEAR, 12, 9), "de-DE"), "9.12.");
  assert.equal(dateLabel(at(YEAR, 12, 9), "ru-RU"), "9.12.");
});

test("日期写法：其他语言用「日/月」，跨年才带年", () => {
  assert.equal(dateLabel(at(YEAR, 12, 9), "fr-FR"), "9/12");
  assert.equal(dateLabel(at(YEAR - 1, 12, 9), "zh-CN"), `${YEAR - 1}年12月9日`);
  assert.equal(dateLabel(at(YEAR - 1, 12, 9), "en-US"), `12/9/${YEAR - 1}`);
});

test("日期写法：认不出区域时退回中文", () => {
  assert.equal(dateLabel(at(YEAR, 1, 2), ""), "1月2日");
  assert.equal(dateLabel(at(YEAR, 1, 2), "xx-YY"), "2/1");
});

const PARAMS = [
  { key: "m", min: 0, max: 1.5 },
  { key: "fm", min: 0.5, max: 5 },
];

test("动手提示：认出滑块和那一档，越界与认不出都不跳", () => {
  assert.deepEqual(handsOnJump("把滑块拖到 m=0，看边带", PARAMS), { key: "m", value: 0 });
  assert.deepEqual(handsOnJump("振幅拨到 fm=5 kHz 再听", PARAMS), { key: "fm", value: 5 });
  assert.equal(handsOnJump("拖到 m=9 的位置", PARAMS), null, "越界不许跳");
  assert.equal(handsOnJump("看看 dB 的变化", PARAMS), null, "没有滑块名不跳");
  assert.equal(handsOnJump("拖到 m=一档", PARAMS), null, "没有数不跳");
});

test("动手提示的说明：越界补一句，认不出就照原文", () => {
  assert.equal(handsOnText("拖到 m=0，看边带", PARAMS), "拖到 m=0，看边带");
  assert.equal(handsOnText("拖到 m=9 的位置", PARAMS), "拖到 m=9 的位置（这一档不在滑块范围里）");
  assert.equal(handsOnText("看看 dB 的变化", PARAMS), "看看 dB 的变化");
});

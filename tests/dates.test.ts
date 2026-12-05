import test from "node:test";
import assert from "node:assert/strict";
import { dateLabel } from "../src/course/dates.ts";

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

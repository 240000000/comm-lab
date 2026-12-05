/**
 * 日期写法跟着语言走。
 *
 * 界面是中文，但读的人可能把浏览器设成了 en-US、de-DE 或 ja-JP。
 * 这里不引 Intl（不同 Node/浏览器的 ICU 数据会变，测试会抖），
 * 只按语言给三种固定写法，够用且可复现。
 */

const YMD_LANGS = new Set(["zh", "ja", "ko"]);
const DMY_DOT_LANGS = new Set(["de", "ru", "pl", "tr", "cs", "hu"]);
const MDY_LANGS = new Set(["en"]);

function languageOf(locale: string): string {
  return locale.toLowerCase().split(/[-_]/)[0] || "zh";
}

/**
 * 把时间戳写成「12月9日」「12/9」「9.12.」这种本地习惯的短日期。
 * 跨年的日期才带年份，免得每天看「2026年」。
 */
export function dateLabel(ms: number, locale: string): string {
  const date = new Date(ms);
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const lang = languageOf(locale);
  const sameYear = new Date().getFullYear() === year;
  if (YMD_LANGS.has(lang)) return sameYear ? `${month}月${day}日` : `${year}年${month}月${day}日`;
  if (DMY_DOT_LANGS.has(lang)) return sameYear ? `${day}.${month}.` : `${day}.${month}.${year}`;
  if (MDY_LANGS.has(lang)) return sameYear ? `${month}/${day}` : `${month}/${day}/${year}`;
  return sameYear ? `${day}/${month}` : `${day}/${month}/${year}`;
}

/** 动手提示里认出来的「拨到哪一档」。 */
export type HandsOnJump = { key: string; value: number };

const WORD = /[a-z][a-z0-9]*/g;

function paramIn(text: string, params: { key: string; min: number; max: number }[]) {
  const names = new Set(params.map((one) => one.key));
  return [...text.matchAll(WORD)].find((match) => names.has(match[0])) ?? null;
}

/**
 * 从「把 m 拖到 0」「振幅拨到 amp=2」这类提示里认出滑块与那一档。
 * 认不出参数名、认不出数、或者数不在滑块范围里，都返回 null——宁可不跳，
 * 也不要把滑块拨到一个它到不了的位置。
 */
export function handsOnJump(
  text: string,
  params: { key: string; min: number; max: number }[],
): HandsOnJump | null {
  const found = paramIn(text, params);
  if (!found) return null;
  const key = found[0];
  const after = text.slice((found.index ?? 0) + key.length);
  const number = after.match(/-?\d+(?:\.\d+)?/);
  if (!number) return null;
  const value = Number(number[0]);
  if (!Number.isFinite(value)) return null;
  const param = params.find((one) => one.key === key)!;
  if (value < param.min - 1e-9 || value > param.max + 1e-9) return null;
  return { key, value };
}

/**
 * 给提示配一句能被读屏听到的说明：认得出就照原文，认不出参数就照原文，
 * 认出了参数但那一档在范围外时补一句「这一档不在滑块范围里」。
 */
export function handsOnText(text: string, params: { key: string; min: number; max: number }[]): string {
  if (handsOnJump(text, params)) return text;
  return paramIn(text, params) ? `${text}（这一档不在滑块范围里）` : text;
}

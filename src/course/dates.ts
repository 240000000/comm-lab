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

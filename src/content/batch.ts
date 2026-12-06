/**
 * 草稿批量的筛选逻辑：`content:batch --pick` 的解析与匹配。
 *
 * 放在 src/content 里是为了能被 node:test 直接测；脚本只管打印与写盘。
 * 筛选规则（写给使用者看）：
 *   1. 先按 id 精确匹配；匹配到就是它。
 *   2. 没有 id 精确命中时，按标题子串匹配（不区分大小写）。
 *   3. 标题命中多份算「说不清」，报出所有候选，不替人挑。
 *   4. 两边都没命中算「找不到」，同样报错退出，不静默跳过。
 */

export interface DraftLike {
  id: string;
  title: string;
}

export interface PickResult<T extends DraftLike> {
  /** 按草稿原顺序去重后的命中项。 */
  selected: T[];
  /** 一个都没命中的 token。 */
  missing: string[];
  /** 标题命中多份、无法判断的 token 与候选 id。 */
  ambiguous: Array<{ token: string; ids: string[] }>;
}

/** `--pick a,b , c` → ["a","b","c"]；空串、重复 token 丢掉。 */
export function parsePick(text: string | undefined): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  for (const raw of text.split(",")) {
    const value = raw.trim();
    if (value.length > 0) seen.add(value);
  }
  return [...seen];
}

/** 按 id 或标题子串挑草稿；匹配不上或说不清都交给调用方报错。 */
export function selectDrafts<T extends DraftLike>(drafts: T[], picks: string[]): PickResult<T> {
  const wanted = new Set<T>();
  const missing: string[] = [];
  const ambiguous: Array<{ token: string; ids: string[] }> = [];

  for (const token of picks) {
    const byId = drafts.filter((draft) => draft.id === token);
    if (byId.length > 0) {
      for (const draft of byId) wanted.add(draft);
      continue;
    }

    const needle = token.toLowerCase();
    const byTitle = drafts.filter((draft) => draft.title.toLowerCase().includes(needle));
    if (byTitle.length === 1) {
      wanted.add(byTitle[0]);
      continue;
    }
    if (byTitle.length > 1) {
      ambiguous.push({ token, ids: byTitle.map((draft) => draft.id) });
      continue;
    }
    missing.push(token);
  }

  return {
    selected: drafts.filter((draft) => wanted.has(draft)),
    missing,
    ambiguous,
  };
}

/**
 * 草稿批量的筛选逻辑：`content:batch --pick` 的解析与匹配。
 *
 * 放在 src/content 里是为了能被 node:test 直接测；脚本只管打印与写盘。
 * 筛选规则（写给使用者看）：
 *   1. 先按 id 精确匹配；匹配到就是它。
 *   2. 纯数字 token 按草稿编号 `no` 匹配（书的章节里「第 3 屏」比长 id 好记）。
 *   3. 带 `*` 的 token 按宽通配匹配 id 或标题（`*` 匹配任意字符，不分大小写）。
 *   4. 没有上面几种命中时，按标题子串匹配（不区分大小写）。
 *   5. 命中多份算「说不清」，报出所有候选，不替人挑。
 *   6. 都没命中算「找不到」，同样报错退出，不静默跳过。
 */

export interface DraftLike {
  id: string;
  title: string;
  /** 草稿里的编号；旧草稿可能没有，纯数字 token 只认有编号的草稿。 */
  no?: number;
}

export interface PickResult<T extends DraftLike> {
  /** 按草稿原顺序去重后的命中项。 */
  selected: T[];
  /** 一个都没命中的 token。 */
  missing: string[];
  /** 命中多份、无法判断的 token 与候选（id、标题、编号）。 */
  ambiguous: Array<{
    token: string;
    ids: string[];
    candidates: Array<{ id: string; title: string; no?: number }>;
  }>;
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

/** 只把 `*` 当通配，其余字符按字面量转义；整串匹配。 */
function globber(token: string): RegExp {
  const body = token
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}$`, "i");
}

/** 给「说不清」的候选留一份可打印的预览。 */
function preview<T extends DraftLike>(drafts: T[]) {
  return drafts.map((draft) => ({ id: draft.id, title: draft.title, no: draft.no }));
}

/** 按 id、编号、宽通配或标题子串挑草稿；匹配不上或说不清都交给调用方报错。 */
/** 批量脚本该捡起哪些文件：草稿是 .json，目录 JSON（*.outline.json）不是。 */
export function isDraftFile(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith(".json") && !lower.endsWith(".outline.json");
}

export function selectDrafts<T extends DraftLike>(drafts: T[], picks: string[]): PickResult<T> {
  const wanted = new Set<T>();
  const missing: string[] = [];
  const ambiguous: PickResult<T>["ambiguous"] = [];

  for (const token of picks) {
    const byId = drafts.filter((draft) => draft.id === token);
    if (byId.length > 0) {
      for (const draft of byId) wanted.add(draft);
      continue;
    }

    if (/^\d+$/.test(token)) {
      const number = Number(token);
      const byNumber = drafts.filter((draft) => draft.no === number);
      if (byNumber.length === 1) {
        wanted.add(byNumber[0]);
        continue;
      }
      if (byNumber.length > 1) {
        ambiguous.push({ token, ids: byNumber.map((draft) => draft.id), candidates: preview(byNumber) });
        continue;
      }
    }

    if (token.includes("*")) {
      const pattern = globber(token);
      const byGlob = drafts.filter(
        (draft) => pattern.test(draft.id) || pattern.test(draft.title),
      );
      if (byGlob.length === 1) {
        wanted.add(byGlob[0]);
        continue;
      }
      if (byGlob.length > 1) {
        ambiguous.push({ token, ids: byGlob.map((draft) => draft.id), candidates: preview(byGlob) });
        continue;
      }
      missing.push(token);
      continue;
    }

    const needle = token.toLowerCase();
    const byTitle = drafts.filter((draft) => draft.title.toLowerCase().includes(needle));
    if (byTitle.length === 1) {
      wanted.add(byTitle[0]);
      continue;
    }
    if (byTitle.length > 1) {
      ambiguous.push({ token, ids: byTitle.map((draft) => draft.id), candidates: preview(byTitle) });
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

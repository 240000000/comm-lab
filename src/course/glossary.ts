/** 术语 / 符号表：数据存 public/content/glossary.json，这里只放校验与检索。 */

export type GlossaryEntry = {
  term: string;
  en?: string;
  symbol?: string;
  course: string;
  pack: string;
  def: string;
};

export type GlossaryFile = {
  schema: number;
  entries: GlossaryEntry[];
};

function textOf(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** 校验词表；坏了直接抛，不静默跳过。返回原条目（去掉未定义的字段）。 */
export function validateGlossary(raw: unknown): GlossaryEntry[] {
  if (raw === null || typeof raw !== "object") throw new Error("术语表不是对象");
  const file = raw as Partial<GlossaryFile>;
  if (file.schema !== 1) throw new Error(`术语表 schema 应为 1，实际是 ${String(file.schema)}`);
  if (!Array.isArray(file.entries)) throw new Error("术语表缺少 entries 数组");
  const seen = new Set<string>();
  const out: GlossaryEntry[] = [];
  for (let i = 0; i < file.entries.length; i += 1) {
    const one = file.entries[i] as Record<string, unknown>;
    const label = `术语表第 ${i + 1} 条`;
    if (one === null || typeof one !== "object") throw new Error(`${label} 不是对象`);
    const term = textOf(one.term);
    const en = textOf(one.en);
    const symbol = textOf(one.symbol);
    const course = textOf(one.course);
    const pack = textOf(one.pack);
    const def = textOf(one.def);
    if (!term) throw new Error(`${label} 缺 term`);
    if (seen.has(term)) throw new Error(`术语表 term 重复：${term}`);
    if (!course) throw new Error(`${label}「${term}」缺 course`);
    if (!pack) throw new Error(`${label}「${term}」缺 pack`);
    if (!def) throw new Error(`${label}「${term}」缺 def`);
    seen.add(term);
    const entry: GlossaryEntry = { term, course, pack, def };
    if (en) entry.en = en;
    if (symbol) entry.symbol = symbol;
    out.push(entry);
  }
  if (out.length === 0) throw new Error("术语表是空的");
  return out;
}

const norm = (text: string): string => text.trim().toLowerCase();

/**
 * 查术语/符号：精确 > 前缀 > 包含；英文名与符号也参与匹配，定义只做兜底。
 */
export function searchGlossary(entries: GlossaryEntry[], query: string, limit = 20): GlossaryEntry[] {
  const q = norm(query);
  if (!q) return [];
  const scored: Array<{ entry: GlossaryEntry; score: number }> = [];
  for (const entry of entries) {
    const term = norm(entry.term);
    const en = entry.en ? norm(entry.en) : "";
    const symbol = entry.symbol ? norm(entry.symbol) : "";
    const def = norm(entry.def);
    let score = 0;
    if (term === q) score = 100;
    else if (term.startsWith(q)) score = 80;
    else if (term.includes(q)) score = 60;
    else if (en && en.includes(q)) score = 55;
    else if (symbol && symbol.includes(q)) score = 50;
    else if (def.includes(q)) score = 30;
    if (score === 0) continue;
    scored.push({ entry, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.entry.term.localeCompare(b.entry.term, "zh"))
    .slice(0, limit)
    .map((row) => row.entry);
}

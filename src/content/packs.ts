/**
 * 内容包的加载器：清单与包都是**运行时拉取的 JSON**，不 import 进 bundle。
 *
 * 这样加一门课的完整动作就是：往 `public/content/` 放两个 JSON、在清单里加一行。
 * 不经过 `npm run build`，也不改任何 TS。
 */

import type { CoursePack, PackManifest, PackManifestEntry, PackPoint } from "./schema.ts";
import { validateManifest, validatePack } from "./schema.ts";
import { validateGlossary, type GlossaryEntry } from "../course/glossary.ts";
import { hintText } from "../core/course.ts";

function contentBase(): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}content/`;
}

function timeoutSignal(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
    ? AbortSignal.timeout(ms)
    : undefined
}

async function fetchJson(url: string): Promise<unknown> {
  let last: string = ''
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, { cache: 'no-cache', signal: timeoutSignal(10000) })
      if (response.ok) return response.json() as Promise<unknown>
      last = `HTTP ${response.status}`
    } catch (error) {
      last = error instanceof Error ? error.message : String(error)
    }
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 300))
  }
  throw new Error(`读不到 ${url}：${last}`)
}

let manifestCache: Promise<PackManifestEntry[]> | null = null
const packCache = new Map<string, Promise<CoursePack>>()

/** 本机导入课包后让缓存失效；下一次读清单/包会重新取。 */
export function clearContentCache(): void {
  manifestCache = null
  packCache.clear()
}

/** 读清单；坏清单直接报出来，不静默跳过。 */
export function loadManifest(force = false): Promise<PackManifestEntry[]> {
  if (!force && manifestCache) return manifestCache
  const request = (async () => {
    const manifest = (await fetchJson(`${contentBase()}index.json`)) as PackManifest
    const problems = validateManifest(manifest)
    if (problems.length > 0) throw new Error(`内容包清单有问题：\n${problems.join("\n")}`)
    return manifest.packs
  })()
  manifestCache = request
  void request.catch(() => {
    if (manifestCache === request) manifestCache = null
  })
  return request
}

/** 读一个包；坏包直接报出来，并带上校验器给的全部原因。 */
export function loadPack(entry: PackManifestEntry, force = false): Promise<CoursePack> {
  const key = `${entry.id}:${entry.path}`
  if (!force) {
    const hit = packCache.get(key)
    if (hit) return hit
  }
  const request = (async () => {
    const pack = (await fetchJson(`${contentBase()}${entry.path}`)) as CoursePack
    const problems = validatePack(pack)
    if (problems.length > 0) throw new Error(`内容包「${entry.id}」有问题：\n${problems.join("\n")}`)
    return pack
  })()
  packCache.set(key, request)
  void request.catch(() => {
    if (packCache.get(key) === request) packCache.delete(key)
  })
  return request
}

/** 一次读全部包：单个包失败不拖垮整页，返回已读到的与失败的。 */
export async function loadAllPacks(): Promise<{ packs: CoursePack[]; failed: PackManifestEntry[] }> {
  const entries = await loadManifest()
  const results = await Promise.allSettled(entries.map((entry) => loadPack(entry)))
  const packs: CoursePack[] = []
  const failed: PackManifestEntry[] = []
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') packs.push(result.value)
    else failed.push(entries[index])
  })
  return { packs, failed }
}

/** 本机导入的包排前面，同一个 id 以本机那份为准。 */
export function mergePackEntries(
  manifest: PackManifestEntry[],
  local: PackManifestEntry[],
): PackManifestEntry[] {
  return [...local, ...manifest.filter((one) => !local.some((mine) => mine.id === one.id))]
}

/** 清单里登记的知识点总数：选课页要在不拉包的前提下把「几个实验点」写出来。 */
export function totalPoints(packs: PackManifestEntry[]): number {
  return packs.reduce((sum, pack) => sum + pack.points, 0);
}

/** 首页「换一门课」要的一行：课程名、教材名、点数、链接，四样就够排。 */
export interface PackRow {
  id: string;
  course: string;
  textbook: string;
  points: number;
  href: string;
}

/**
 * 把清单摊平成一行一行，按点数从多到少排。
 *
 * 排序写死一条：点数相同就按 id 排——否则每次刷新顺序可能不一样，
 * 首页那排卡片会跳。课程名与教材名缺了就用标题兜底，不让卡片空着。
 */
export function packRows(packs: PackManifestEntry[]): PackRow[] {
  return packs
    .map((pack) => ({
      id: pack.id,
      course: (pack.course ?? "").trim() || pack.title,
      textbook: (pack.textbook ?? "").trim() || pack.title,
      points: pack.points,
      href: `#/pack?id=${encodeURIComponent(pack.id)}`,
    }))
    .sort((a, b) => b.points - a.points || a.id.localeCompare(b.id));
}

/** 选课页要的分组：专业 → 课程 → 包。 */
export interface PackGroup {
  major: string;
  courses: Array<{ course: string; packs: PackManifestEntry[] }>;
}

export function groupPacks(packs: PackManifestEntry[]): PackGroup[] {
  const majors = new Map<string, Map<string, PackManifestEntry[]>>();
  for (const pack of packs) {
    const major = pack.major?.trim() || "未分专业";
    const course = pack.course?.trim() || "未分课程";
    if (!majors.has(major)) majors.set(major, new Map());
    const courses = majors.get(major)!;
    if (!courses.has(course)) courses.set(course, []);
    courses.get(course)!.push(pack);
  }
  return [...majors.entries()].map(([major, courses]) => ({
    major,
    courses: [...courses.entries()].map(([course, list]) => ({ course, packs: list })),
  }));
}

/** 一屏里所有能被人搜到的字：标题、题干、结论、动手提示、理论要点、读数标签、另讲的文案与读数、参数名。 */
function searchText(point: PackPoint): string {
  const parts = [point.title, point.question, point.conclusion, ...(point.handsOn ?? [])];
  if (point.theory) {
    parts.push(point.theory.definition, point.theory.formula ?? "", point.theory.magnitude ?? "");
  }
  if (point.hardware) {
    parts.push(point.hardware.constraint, ...(point.hardware.figures ?? []));
  }
  for (const readout of point.readouts) parts.push(readout.label, hintText(readout.hint) ?? "");
  for (const alternate of point.alternates ?? []) {
    parts.push(alternate.title, alternate.conclusion);
    for (const readout of alternate.readouts) parts.push(readout.label, hintText(readout.hint) ?? "");
  }
  for (const param of point.params) parts.push(param.label);
  return parts.join("\n").toLowerCase();
}

/**
 * 在一册知识点里搜：编号、id、标题、题干、结论、动手提示、读数标签、另讲、参数名都算。
 * 一本书上百个点时，左栏那串链接靠肉眼翻太费劲；光搜标题又会「明明记得这句话」搜不到。
 *
 * 空串返回全部原序；只做「包含」匹配，不做模糊打分——搜不到就是真的没有。
 */
export function matchPoints(points: PackPoint[], query: string): PackPoint[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return points;
  return points.filter(
    (point) =>
      String(point.no) === needle ||
      point.id.toLowerCase().includes(needle) ||
      searchText(point).includes(needle),
  );
}

/** 读术语/符号表；同样是运行时 JSON，坏文件直接报错。 */
export async function loadGlossary(): Promise<GlossaryEntry[]> {
  return validateGlossary(await fetchJson(`${contentBase()}glossary.json`));
}

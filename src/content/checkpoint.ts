/**
 * 知识点体检：把「一个草稿能不能进内容包」的五项检查抽成一个纯函数。
 *
 * 这是在 R402 的 `scripts/new-point.ts` 里长出来的第二条通道（批量导入），
 * 两条通道共用同一份判据，免得 CLI 与批量脚本各写一遍、慢慢走样：
 *
 * 1. 结构：拼进真包后 `validatePack` 不报错；
 * 2. 唯一：id 在全站（所有包）里不重复；
 * 3. 默认：默认参数下不标红；
 * 4. 反例：反例参数下必须标红，且至少一条读数是红字（`warnWhen` / `answer`）；
 * 5. 接线：每个参数拨到 min / max 时，画布签名（曲线 + 标记线）至少变一次。
 *
 * 只读，不碰文件系统：调用方负责读包、写盘与跑体检脚本。
 */
import { defaultsOf, failPresetOf, viewOfPoint } from "./engine.ts";
import { validatePack } from "./schema.ts";
import type { CoursePack, PackPoint } from "./schema.ts";

export type CheckIssue = {
  kind: "error" | "warn";
  /** 哪一项检查：结构 / 唯一 / 默认 / 反例 / 接线 */
  topic: "schema" | "id" | "normal" | "fail" | "slider" | "alternate";
  text: string;
};

export type ParamMotion = {
  key: string;
  atMin: number;
  atMax: number;
  /** 拨到 min / max 时画布签名是否变化（两处都不变 = 死滑块）。 */
  movedAtMin: boolean;
  movedAtMax: boolean;
};

export type PointCheck = {
  packId: string;
  id: string;
  issues: CheckIssue[];
  params: ParamMotion[];
  defaultFailed: boolean;
  failChecked: boolean;
  failFailed: boolean;
  failRedReadouts: number;
};

/** 画布签名：只认「用户看得见的东西」——曲线与竖标记线。 */
function signatureOf(point: PackPoint, overrides: Record<string, number>): string {
  const view = viewOfPoint(point, overrides);
  return JSON.stringify({ series: view.series, markerX: view.markerX ?? null });
}

function error(topic: CheckIssue["topic"], text: string): CheckIssue {
  return { kind: "error", topic, text };
}

function warn(topic: CheckIssue["topic"], text: string): CheckIssue {
  return { kind: "warn", topic, text };
}

/**
 * 体检一个草稿点。
 *
 * @param draft  还没进包的草稿（`pack` 字段由调用方剥掉）
 * @param packId 要进的包 id
 * @param packs  全站所有包（用于结构 / 唯一性检查），可含目标包
 */
export function checkPoint(draft: PackPoint, packId: string, packs: CoursePack[]): PointCheck {
  const issues: CheckIssue[] = [];
  const target = packs.find((pack) => pack.id === packId);
  if (target === undefined) {
    return {
      packId,
      id: draft.id,
      issues: [error("schema", `找不到内容包「${packId}」`)],
      params: [],
      defaultFailed: false,
      failChecked: false,
      failFailed: false,
      failRedReadouts: 0,
    };
  }

  // 2. id 全站唯一
  for (const pack of packs) {
    const dup = pack.points.find((point) => point.id === draft.id);
    if (dup !== undefined) {
      issues.push(error("id", `id「${draft.id}」已经被「${pack.title}」里的「${dup.title}」占了`));
      break;
    }
  }

  // 1. 结构：拼进真包再校验，其余检查都以「结构合法」为前提
  const trial: CoursePack = { ...target, points: [...target.points, draft] };
  for (const message of validatePack(trial)) {
    issues.push(error("schema", message));
  }
  if (issues.some((issue) => issue.kind === "error" && issue.topic === "schema")) {
    return {
      packId,
      id: draft.id,
      issues,
      params: [],
      defaultFailed: false,
      failChecked: false,
      failFailed: false,
      failRedReadouts: 0,
    };
  }

  // 2.5 另讲里别重读数标签：结论里的 {{标签}} 只对得上第一条
  draft.alternates?.forEach((alternate, index) => {
    const seen = new Set<string>();
    const repeated = new Set<string>();
    for (const readout of alternate.readouts) {
      if (seen.has(readout.label)) {
        repeated.add(readout.label);
      }
      seen.add(readout.label);
    }
    for (const label of repeated) {
      issues.push(
        warn("alternate", `第 ${index + 1} 种讲法里读数标签「${label}」重了：结论占位符只会对到第一条`),
      );
    }
  });

  let normalFailed = false;
  let failChecked = false;
  let failFailed = false;
  let failRed = 0;
  const params: ParamMotion[] = [];
  try {
    // 3. 默认不标红
    const normal = viewOfPoint(draft);
    normalFailed = normal.failed;
    if (normal.failed) {
      issues.push(error("normal", "默认参数下就标红了：反例要能红，但正例不能红"));
    }

    // 反例参数得是滑块真能拖到的档位：作者手写 3.7 而滑块步长 0.5 时，裁判永远见不到那一档。
    if (draft.fail !== undefined) {
      const defs = new Map(draft.params.map((one) => [one.key, one]));
      for (const [key, value] of Object.entries(draft.fail.params ?? {})) {
        const def = defs.get(key);
        if (def === undefined) {
          issues.push(error("fail", `反例参数「${key}」不是这一屏的滑块`));
          continue;
        }
        if (!Number.isFinite(value) || value < def.min - 1e-9 || value > def.max + 1e-9) {
          issues.push(error("fail", `反例参数「${key}」= ${value} 不在滑块范围 ${def.min}..${def.max} 里`));
          continue;
        }
        const steps = (value - def.min) / def.step;
        if (Math.abs(steps - Math.round(steps)) > 1e-6) {
          issues.push(
            error("fail", `反例参数「${key}」= ${value} 不在档位上（从 ${def.min} 起每 ${def.step} 一档）`),
          );
        }
      }
      if (!draft.fail.when.trim()) {
        issues.push(error("fail", "反例的 `when` 是空的：至少写一句判据"));
      }
    }

    // 4. 反例必须红，而且得有一条读数变红
    if (draft.fail !== undefined) {
      failChecked = true;
      const failView = viewOfPoint(draft, failPresetOf(draft));
      failFailed = failView.failed;
      failRed = failView.readouts.filter((readout) => readout.warn === true).length;
      if (!failFailed) {
        issues.push(error("fail", "反例参数下没标红：判据 `when` 与反例参数对不上"));
      }
      if (failRed === 0) {
        issues.push(error("fail", "反例红了，但没有一条读数标红：给关键读数加 `warnWhen`，或把 `answer` 标上"));
      }
    }

    // 5. 每个参数都要真的接进画布
    const base = signatureOf(draft, {});
    for (const param of draft.params) {
      const atMin = { ...defaultsOf(draft), [param.key]: param.min };
      const atMax = { ...defaultsOf(draft), [param.key]: param.max };
      const movedAtMin = signatureOf(draft, atMin) !== base;
      const movedAtMax = signatureOf(draft, atMax) !== base;
      if (!movedAtMin && !movedAtMax) {
        issues.push(
          error(
            "slider",
            `参数「${param.key}」拨到 ${param.min} / ${param.max} 画布都没变：只进了读数，没进图`,
          ),
        );
      }
      params.push({ key: param.key, atMin: param.min, atMax: param.max, movedAtMin, movedAtMax });
    }
  } catch (err) {
    // 结构合法不等于画得出来（比如模型把横轴起止写成同一个值）：
    // 只判这一点不过，别让一屏坏点拖垮整批生成或体检 CLI。
    issues.push(
      error("schema", `这一屏算不出图：${err instanceof Error ? err.message : String(err)}`),
    );
  }

  return {
    packId,
    id: draft.id,
    issues,
    params,
    defaultFailed: normalFailed,
    failChecked,
    failFailed,
    failRedReadouts: failRed,
  };
}

/** 体检结论是否放行（只看 error；warn 不拦）。 */
export function checkPassed(check: PointCheck): boolean {
  return !check.issues.some((issue) => issue.kind === "error");
}

/** 另讲里同一条里重了标签：结论占位符只对得上第一条，后一条读不到。 */
export type AlternateIssue = {
  kind: "duplicate";
  /** 出问题的那条讲法，形如「comm 11-conv 第 1 种讲法」。 */
  at: string;
  label: string;
  count: number;
};

/**
 * 把包里所有另讲的读数标签查一遍，报出同一条讲法里重复的标签。
 *
 * 只查重、不改内容：标签该叫什么，写的人自己决定。
 */
export function findAlternateIssues(pack: CoursePack): AlternateIssue[] {
  const issues: AlternateIssue[] = [];
  for (const point of pack.points) {
    (point.alternates ?? []).forEach((alternate, index) => {
      const counts = new Map<string, number>();
      for (const readout of alternate.readouts) {
        counts.set(readout.label, (counts.get(readout.label) ?? 0) + 1);
      }
      for (const [label, count] of counts) {
        if (count > 1) {
          issues.push({ kind: "duplicate", at: `${pack.id} ${point.id} 第 ${index + 1} 种讲法`, label, count });
        }
      }
    });
  }
  return issues;
}

/**
 * 课程视图。
 *
 * 左边是教材的 13 章目录，右边只渲染当前这一章的一屏：
 * 一句话问题、两三个滑块、一张图、三个读数、一句话结论。
 * 每章的计算都在 src/core/course.ts 里，页面只负责把参数递进去、把结果摆出来。
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { createDragCoalescer } from "./dragCommit";
import { setScreenContext } from "../course/screen.ts";
import { PackEntryCard } from "./PackEntryCard";
import { PackSwitcher } from "./PackSwitcher";
import {
  COURSE_CHAPTERS,
  DEEP_LAB_CHAPTERS,
  chapterByNo,
  type CourseChapter,
  type CourseParam,
  type CourseView,
  computeKnowledgePoint,
} from "../core/course.ts";
import {
  applyPreset,
  decodePreset,
  type PresetSpec,
} from "../answer/presets.ts";
import {
  presetParams,
  presetsForChapter,
  readPresetId,
  type CoursePresetId,
} from "../course/presets.ts";
import {
  knowledgeById,
  knowledgeForChapter,
  pointParams,
  readKnowledgeId,
  type KnowledgePoint,
} from "../course/knowledge.ts";
import { courseInteractionOf, snapCourseParam } from "../course/courseInteractions.ts";
import { chartLabel } from "./chartLabel.ts";
import { CourseChart } from "./CourseChart.tsx";
import { CourseLegend } from "./CourseLegend.tsx";
import { ParamSlider } from "./ParamSlider.tsx";
import { ReadoutHint } from "./ReadoutHint.tsx";
import { PdfPane, type PdfScale } from "./PdfPane.tsx";
import { getBookPdf, loadDoc } from "../course/pdfSource.ts";
import { parseScanCache, scanCacheKey } from "../course/scanCache.ts";
import type { ChapterScan } from "../course/chapterOcr.ts";
import { readOcrText, saveOcrText } from "../course/shelfDb.ts";
import type { OutlineEntry } from "../course/pdfOutline.ts";
import {
  DEFAULT_BOOK_ID,
  UNCOVERED_NOTE,
  billOf,
  bookById,
  bookFromSections,
  chapterPage,
  defaultShelfBook,
  evidenceOf,
  isPlayable,
  stableBookId,
} from "../course/shelf.ts";
import type { ShelfBook } from "../course/shelf.ts";
import {
  getShelf,
  importBook,
  markPdfSaved,
  noteStorage,
  removeBookById,
  setActive,
  useShelf,
} from "../course/shelfStore.ts";
import { saveOriginalPdf } from "./bookStorage.ts";

const START_CHAPTER = 2;

/** 打开原件的上限：484 页的扫描书解析要几十秒，但超过三分钟就是卡死了。 */
const DOC_OPEN_TIMEOUT_MS = 180_000;

/** 给任意 promise 套一个上限，超时就抛错——不然界面永远停在「0/13」。 */
function withTimeout<T>(
  task: Promise<T>,
  ms: number,
  message: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    task.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** 扫描件导入的三段状态：识别中、等确认、失败退回手动。 */
type OcrState =
  | { phase: "reading"; page: number; total: number }
  | {
      phase: "confirm";
      fileName: string;
      bookId: string;
      entries: OutlineEntry[];
      offset: number;
    }
  | { phase: "failed"; fileName: string; bookId: string; message: string };

/** 地址里带 ?no=5 时直接打开第 5 章，截图与分享都用得上。 */
function initialChapter(): number {
  const query = window.location.hash.split("?")[1] ?? "";
  const no = Number(new URLSearchParams(query).get("no"));
  return chapterByNo(no) ? no : START_CHAPTER;
}

/** 地址里带 ?embed=1 时是嵌入形态：答题模式右栏的 iframe 用它，只留当前章一屏。 */
/**
 * 地址栏里的 `preset=4:bandIndex=5,snr0Db=36.9897`：答题模式把左栏算出的
 * 那组参数带过来，右栏照同一组数渲染。解不开就当没传，不报错、不清页面。
 */
function readPreset(): PresetSpec | null {
  const query = window.location.hash.split("?")[1] ?? "";
  return decodePreset(new URLSearchParams(query).get("preset"));
}

/** 该章参数键表，applyPreset 只认这一章真有的键。 */
function paramKeys(chapter: CourseChapter): string[] {
  return chapter.params.map((item) => item.key);
}

/**
 * 地址里的 `preset=a` / `preset=b`：这一档的命名参数。
 *
 * 与上面那种 `preset=4:bandIndex=5` 共用同一个查询键，靠取值区分——只有 a / b
 * 两个字母才当档位，其余一律交给 decodePreset。不带这个参数时是 a 档，行为与
 * 只有 13 章默认参数的那一版逐字一致。
 */
function initialTier(): CoursePresetId {
  const query = window.location.hash.split("?")[1] ?? "";
  return readPresetId(new URLSearchParams(query).get("preset")) ?? "a";
}

/** 某一档的完整参数：b 档用命名档位那组，a 档用该章 defaults，再叠上答题模式带来的那组。 */
function tierParams(
  chapter: CourseChapter,
  tier: CoursePresetId,
  spec: PresetSpec | null,
): Record<string, number> {
  const base = tier === "b" ? presetParams(chapter.no, "b") : chapter.defaults;
  return applyPreset(base, spec, chapter.no, paramKeys(chapter));
}

/** 点档位按钮时把地址里的 preset 换掉，但不触发 hashchange（页面已经自己改好参数了）。 */
function writeTierToHash(no: number, tier: CoursePresetId) {
  const next = `#/course?no=${no}&preset=${tier}${embedQuery()}`;
  if (window.location.hash === next) return;
  window.history.replaceState(null, "", next);
}

function isEmbed(): boolean {
  const query = window.location.hash.split("?")[1] ?? "";
  return new URLSearchParams(query).get("embed") === "1";
}

/**
 * 改地址时要把 `embed=1` 带上：iframe 里换档位或点知识点后若丢掉它，
 * 页面会退回带 hero 的完整形态，还会把助教挂回来（答题页那个已经在了）。
 */
function embedQuery(): string {
  return isEmbed() ? "&embed=1" : "";
}

/**
 * 地址里的 `kp=6-isi`：认得出、且属于当前章，才算打开某个知识点。
 *
 * 认不出就当没传（老链接 `?no=6&preset=b` 一个字节都不用改，照旧按档位走）。
 */
function initialPoint(no: number): KnowledgePoint | null {
  const query = window.location.hash.split("?")[1] ?? "";
  const point = knowledgeById(
    readKnowledgeId(new URLSearchParams(query).get("kp")),
  );
  return point && point.no === no ? point : null;
}

/** 点知识点时把地址换成 `kp=` 形态；不写 preset，档位高亮回到 a。 */
function writePointToHash(no: number, id: string) {
  const next = `#/course?no=${no}&kp=${id}${embedQuery()}`;
  if (window.location.hash === next) return;
  window.history.replaceState(null, "", next);
}

/** 知识点那一屏的参数：章默认值打底，盖上知识点自己那几键，再叠答题模式带来的那组。 */
function pointScreenParams(
  chapter: CourseChapter,
  point: KnowledgePoint | null,
  spec: PresetSpec | null,
): Record<string, number> | null {
  if (!point) return null;
  const base = applyPreset(
    pointParams(chapter.no, point),
    spec,
    chapter.no,
    paramKeys(chapter),
  );
  // 知识点自带的那几键（symbolRate/echo/taps/response）不在章参数表里，applyPreset 会滤掉，这里补回来。
  return { ...base, ...point.params };
}

/** 目录一行：默认教材与导入教材共用这一种画法。 */
type TreeRow = {
  key: string;
  mark: string;
  done: boolean;
  no: string;
  title: string;
  note: string | null;
  active: boolean;
  disabled: boolean;
  onPick: () => void;
};

/** 目录与拖动无关，单独拿出来 memo，切参数时不跟着重渲染。 */
const CourseTree = memo(function CourseTree({ rows }: { rows: TreeRow[] }) {
  return (
    <nav className="course-tree" aria-label="课程目录">
      {rows.map((row) => (
        <button
          key={row.key}
          type="button"
          className={`course-item${row.active ? " active" : ""}${row.disabled ? " disabled" : ""}`}
          onClick={row.onPick}
          disabled={row.disabled}
        >
          <span className={`course-mark${row.done ? " done" : ""}`}>
            {row.mark}
          </span>
          <span className="course-no">{row.no}</span>
          <span className="course-title">
            {row.title}
            {row.note ? <em className="course-note">{row.note}</em> : null}
          </span>
        </button>
      ))}
    </nav>
  );
});

const Control = memo(function Control({
  paramKey,
  param,
  value,
  params,
  onChange,
  onDragStart,
  onDragEnd,
}: {
  paramKey: string;
  param: CourseParam;
  value: number;
  params: Record<string, number>;
  onChange: (key: string, value: number) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const handleChange = useCallback(
    (next: number) => onChange(paramKey, next),
    [onChange, paramKey],
  );
  // 上限可以跟着别的参数走（第 12 章的 τ 跟着 N）；不写 maxFor 的章还是用 param.max。
  const max = param.maxFor ? param.maxFor(params) : param.max;

  if (param.options) {
    return (
      <label className="control">
        <span className="control-label">
          {param.label}
          <b>{param.options[value]}</b>
        </span>
        <select
          value={value}
          onChange={(event) => handleChange(Number(event.target.value))}
        >
          {param.options.map((option, index) => (
            <option key={option} value={index}>
              {option}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <ParamSlider
      label={param.label}
      value={value}
      min={param.min}
      max={max}
      step={param.step}
      unit={param.unit}
      onChange={handleChange}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    />
  );
});

/**
 * 深度实验台入口。数据只有一处——`src/core/course.ts` 每章的 labs，
 * 这里只负责画：已实现的章（结论卡下面）与未实现的章（TodoScreen）共用，
 * 免得 labs 只写在一边、另一边成了死代码。没有 labs 的章不占位。
 */
function CourseLabs({ labs }: { labs?: { label: string; href: string }[] }) {
  if (!labs?.length) return null;
  return (
    <div className="course-labs">
      {labs.map((lab) => (
        <a className="course-btn" key={lab.href} href={lab.href}>
          去{/^[A-Za-z]/.test(lab.label) ? " " : ""}
          {lab.label}
        </a>
      ))}
    </div>
  );
}

const ChapterScreen = memo(function ChapterScreen({
  chapter,
  params,
  onChange,
  onDragStart,
  onDragEnd,
  onFail,
  onReset,
  view,
  evidence,
  canJumpPage,
  onJump,
  onJumpPage,
  tier,
  onTier,
  points,
  point,
  onPoint,
}: {
  chapter: CourseChapter;
  params: Record<string, number>;
  onChange: (key: string, value: number) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onFail: () => void;
  onReset: () => void;
  view: CourseView;
  evidence: ChapterScan | null;
  /** 只有存了原件的书才能翻页：只存目录的书翻过去是空白页，不如把话说清楚。 */
  canJumpPage: boolean;
  onJump: (no: number) => void;
  onJumpPage: (page: number) => void;
  /** 当前档位：参数条上方那两个小按钮里高亮的那个。 */
  tier: CoursePresetId;
  onTier: (id: CoursePresetId) => void;
  /** 本章能点开的知识点；空数组时这一行整块不渲染。 */
  points: KnowledgePoint[];
  /** 当前停在哪个知识点上：没点过是 null，走档位那条老路。 */
  point: KnowledgePoint | null;
  onPoint: (point: KnowledgePoint) => void;
}) {
  const presets = presetsForChapter(chapter.no);
  const screenKey = `${chapter.no}:${point?.id ?? ""}`;
  const interaction = courseInteractionOf(chapter, point, view);
  const dragKey = interaction.kind === "drag-marker" ? interaction.param : undefined;
  const controls = point?.controls ?? chapter.params;
  const [compareState, setCompareState] = useState<{ key: string; on: boolean } | null>(null);
  const [sweepState, setSweepState] = useState<{ key: string; on: boolean } | null>(null);
  const sweepTimer = useRef<number | null>(null);
  const compareOn =
    compareState?.key === screenKey ? compareState.on : Boolean(interaction.compareDefault);
  const sweeping = sweepState?.key === screenKey ? sweepState.on : false;
  const failParams = point
    ? { ...chapter.defaults, ...point.failParams }
    : chapter.failPreset;
  const compareView = compareOn
    ? point?.model
      ? computeKnowledgePoint(point.model, failParams)
      : chapter.compute
        ? chapter.compute(failParams)
        : null
    : null;

  useEffect(() => {
    if (sweepTimer.current !== null) {
      window.clearInterval(sweepTimer.current);
      sweepTimer.current = null;
    }
  }, [screenKey]);

  useEffect(
    () => () => {
      if (sweepTimer.current !== null) window.clearInterval(sweepTimer.current);
    },
    [],
  );

  const startSweep = () => {
    if (sweeping) return;
    const first = controls[0];
    if (!first) return;
    const key = screenKey;
    let step = 0;
    setSweepState({ key, on: true });
    if (sweepTimer.current !== null) window.clearInterval(sweepTimer.current);
    sweepTimer.current = window.setInterval(() => {
      step += 1;
      onChange(first.key, snapCourseParam(first, first.min + (first.max - first.min) * (step / 24)));
      if (step >= 24) {
        if (sweepTimer.current !== null) window.clearInterval(sweepTimer.current);
        sweepTimer.current = null;
        setSweepState({ key, on: false });
      }
    }, 45);
  };

  return (
    <>
      <p className="course-question">
        {point?.definition ? `${point.definition} ` : null}
        {point ? point.question : chapter.question}
      </p>
      <p className="interaction-hint">
        <span className="interaction-badge">{interaction.label}</span>
        {interaction.hint}
      </p>

      {points.length > 0 ? (
        <div
          className="course-presets course-knowledge"
          role="group"
          aria-label="本章知识点"
        >
          {points.map((item) => {
            const pointParams = { ...chapter.defaults, ...item.params };
            const pointView = item.model
              ? computeKnowledgePoint(item.model, pointParams)
              : chapter.compute
                ? chapter.compute(pointParams)
                : view;
            const spec = courseInteractionOf(chapter, item, pointView);
            return (
              <button
                key={item.id}
                type="button"
                className={`course-preset${item.id === point?.id ? " is-active" : ""}`}
                aria-pressed={item.id === point?.id}
                title={`第 ${chapter.no} 章 · ${item.title}｜让它失效：${item.failNote}`}
                onClick={() => onPoint(item)}
              >
                <span className="course-preset-id">知识点</span>
                {item.title}
                {item.id === point?.id ? (
                  <span className={`course-spec is-${spec.kind}`}>{spec.label}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="course-presets" role="group" aria-label="本章档位">
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`course-preset${preset.id === tier ? " is-active" : ""}`}
            aria-pressed={preset.id === tier}
            title={`第 ${chapter.no} 章 · ${preset.label}`}
            onClick={() => onTier(preset.id)}
          >
            <span className="course-preset-id">{preset.id.toUpperCase()}</span>
            {preset.label}
          </button>
        ))}
      </div>

      {interaction.kind === "compare" || interaction.kind === "sweep" ? (
        <div className="course-presets">
          {interaction.kind === "compare" ? (
            <button
              type="button"
              className={`course-preset${compareOn ? " is-active" : ""}`}
              onClick={() => setCompareState({ key: screenKey, on: !compareOn })}
            >
              {compareOn ? "对照档：开" : "对照档：关"}
            </button>
          ) : null}
          {interaction.kind === "sweep" ? (
            <button
              type="button"
              className={`course-preset${sweeping ? " is-active" : ""}`}
              onClick={startSweep}
              disabled={sweeping}
            >
              {sweeping ? "正在扫…" : "自动扫一遍"}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="course-params">
        {controls.map((param) => {
          const value = params[param.key];
          if (!Number.isFinite(value)) return null;
          if (param.key === dragKey) {
            return (
              <div className="control control-drag" key={param.key}>
                <span className="control-label">
                  {param.label}
                  <b>
                    {value}
                    {param.unit ? ` ${param.unit}` : ""}
                  </b>
                </span>
                <span className="control-hint">在图上左右拖竖线</span>
              </div>
            );
          }
          return (
            <Control
              key={param.key}
              paramKey={param.key}
              param={param}
              value={value}
              params={params}
              onChange={onChange}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
            />
          );
        })}
      </div>

      {view.problem ? (
        <p className="course-problem">
          <span>这道题在问</span>
          {view.problem}
        </p>
      ) : null}

      <div className={compareView ? "course-chart-compare" : undefined}>
      <div className="course-chart">
        <CourseLegend series={view.series} />
        <CourseChart
          label={chartLabel({
            no: chapter.no,
            title: chapter.title,
            question: chapter.question,
            readouts: view.readouts,
          })}
          series={view.series}
          xLabel={view.xLabel}
          yLabel={view.yLabel}
          logY={view.logY}
          logX={view.logX}
          bars={view.bars}
          stack={view.stack}
          guides={view.guides}
          xTicks={view.xTicks}
          yTicks={view.yTicks}
          markerX={view.markerX}
          markerLabel={view.markerLabel}
          xRange={view.xRange}
          yRange={view.yRange}
          highlightX={view.highlightX}
          onPickX={
            dragKey
              ? (value) => {
                  const param = controls.find((one) => one.key === dragKey);
                  if (param) onChange(dragKey, snapCourseParam(param, value));
                }
              : undefined
          }
        />
      </div>
      {compareView ? (
        <div className="course-compare">
          <p className="course-compare-label">对照档：让它失效</p>
          <CourseLegend series={compareView.series} />
          <CourseChart
            label={chartLabel({
              no: chapter.no,
              title: `${chapter.title} 的对照档`,
              question: chapter.question,
              readouts: compareView.readouts,
            })}
            series={compareView.series}
            xLabel={compareView.xLabel}
            yLabel={compareView.yLabel}
            logY={compareView.logY}
            logX={compareView.logX}
            bars={compareView.bars}
            stack={compareView.stack}
            guides={compareView.guides}
            xTicks={compareView.xTicks}
            yTicks={compareView.yTicks}
            markerX={compareView.markerX}
            markerLabel={compareView.markerLabel}
            xRange={compareView.xRange}
            yRange={compareView.yRange}
            highlightX={compareView.highlightX}
          />
          <p className="course-compare-note">
            {point?.failNote ?? "把这一屏成立的前提拆掉后的结果。"}
          </p>
        </div>
      ) : null}
      </div>

      <div className="readouts course-readouts">
        {view.readouts.map((readout) => (
          <article
            key={readout.label}
            className={`readout${readout.warn ? " warn" : ""}${readout.answer ? " answer" : ""}`}
          >
            <div className="readout-head">
              <h2>{readout.label}</h2>
              <p className="readout-value">{readout.value}</p>
            </div>
            <ReadoutHint hint={readout.hint} />
          </article>
        ))}
      </div>

      {view.steps && view.steps.length > 0 ? (
        <ol className="course-steps">
          {view.steps.map((step) => (
            <li key={step}>
              <code>{step}</code>
            </li>
          ))}
        </ol>
      ) : null}

      <section className={`course-conclusion${view.failed ? " failed" : ""}`}>
        <p>{view.conclusion}</p>
        {evidence ? (
          <p className="course-evidence">
            书上这一节：第 {chapter.no} 章 · 第 {evidence.page} 页
            {evidence.hits.length > 0
              ? ` · 命中 ${evidence.hits.join("、")}`
              : " · 没抠到概念词"}
            {evidence.topicNo && evidence.topicNo !== chapter.no
              ? ` · 最像第 ${evidence.topicNo} 章 ${evidence.name}`
              : ""}
            <button
              type="button"
              className="course-btn ghost"
              disabled={!canJumpPage}
              title={
                canJumpPage
                  ? undefined
                  : "本书只保存了目录，要看正文请重新导入并勾选保存原文件"
              }
              onClick={() => onJumpPage(evidence.page)}
            >
              翻到第 {evidence.page} 页
            </button>
            {canJumpPage ? null : (
              <span className="course-evidence-note">
                本书只保存了目录，要看正文请重新导入并勾选保存原文件
              </span>
            )}
            {evidence.topicNo && evidence.topicNo !== chapter.no ? (
              <button
                type="button"
                className="course-btn ghost"
                onClick={() => onJump(evidence.topicNo as number)}
              >
                去看
              </button>
            ) : null}
          </p>
        ) : null}
        <div className="course-actions">
          <button type="button" className="course-btn" onClick={onFail}>
            让它失效
          </button>
          <button type="button" className="course-btn ghost" onClick={onReset}>
            回到默认
          </button>
        </div>
        <CourseLabs labs={chapter.labs} />
      </section>
    </>
  );
});

const MAX_PDF_BYTES = 250 * 1024 * 1024;
const SLOW_PARSE_MS = 15_000;

/** 解析完先出账单；账单上点了「用这本书」才换左树。 */
type BillState = { fileName: string; book: ShelfBook };

type ImportState =
  | { status: "idle" }
  | { status: "parsing"; fileName: string; slow: boolean }
  | { status: "failed"; fileName: string; message: string };

export function CoursePage() {
  const [no, setNo] = useState(initialChapter);
  const chapter = chapterByNo(no) ?? chapterByNo(START_CHAPTER)!;
  // preset 只读一次：之后用户拖滑杆就是用户自己的事，不再被地址栏覆盖。
  const [presetSpec] = useState<PresetSpec | null>(readPreset);
  // 知识点也只在进来时读一次：`?no=6&kp=6-eye` 打开第 6 章的眼图那一屏。
  const [point, setPoint] = useState<KnowledgePoint | null>(() =>
    initialPoint(no),
  );
  // 档位同样只读一次；点档位按钮时这一份就是「当前高亮哪个」。
  const [tier, setTier] = useState<CoursePresetId>(initialTier);
  const initialParams = () =>
    pointScreenParams(chapter, point, presetSpec) ??
    tierParams(chapter, tier, presetSpec);
  const [params, setParams] = useState<Record<string, number>>(initialParams);
  const [committed, setCommitted] =
    useState<Record<string, number>>(initialParams);
  const dragRef = useRef(createDragCoalescer<Record<string, number>>());
  const paramsRef = useRef(params);

  /**
   * 助教小窗的「打开这一屏 →」是普通链接，走的是真 hashchange；而页内的档位/知识点
   * 按钮用 replaceState，不触发事件。所以这里只处理外部跳转：按地址里的 no/kp/preset
   * 整屏重开一次。没有这一段，点链接只会改地址栏，画面停在原来那一屏。
   */
  useEffect(() => {
    const onHashChange = () => {
      if (!window.location.hash.startsWith("#/course")) return;
      const nextNo = initialChapter();
      const nextChapter = chapterByNo(nextNo);
      if (!nextChapter) return;
      const nextSpec = readPreset();
      const nextPoint = initialPoint(nextNo);
      const nextTier = initialTier();
      const nextParams =
        pointScreenParams(nextChapter, nextPoint, nextSpec) ??
        tierParams(nextChapter, nextPoint ? "a" : nextTier, nextSpec);
      setNo(nextNo);
      setPoint(nextPoint);
      setTier(nextPoint ? "a" : nextTier);
      setParams(nextParams);
      paramsRef.current = nextParams;
      setCommitted(nextParams);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  const [importState, setImportState] = useState<ImportState>({
    status: "idle",
  });
  // 书架提到模块级（shelfStore）：首页和这里读同一份，落盘在本机 IndexedDB（刷新后还在）。
  const { books, activeId, pdfBytes } = useShelf();
  const [bill, setBill] = useState<BillState | null>(null);
  const [switching, setSwitching] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const slowTimer = useRef<number | null>(null);

  const book = bookById(books, activeId);
  const usingDefault = book.id === DEFAULT_BOOK_ID;
  const hasPdf = Boolean(pdfBytes[book.id]);
  // 书栏只在「这本书真有原件」时默认展开：只有目录的书展开也翻不了页。
  const [showBook, setShowBook] = useState(Boolean(pdfBytes[book.id]));
  // 用户手动开合过以后就不再自动展开，免得跟人抢。
  const userToggled = useRef(false);
  // 「导入后可同屏看书」直接借用导入入口：课程页自己的文件输入优先，
  // 没有就退回书架面板里的那个（首页扩展模式下才渲染）。
  const openBookImport = () => {
    const shelfInput =
      document.querySelector<HTMLInputElement>("input.shelf-file");
    const target = shelfInput ?? fileRef.current;
    target?.focus();
    target?.click();
  };
  // 原件是异步到位的（读 IndexedDB）：到了就把书栏自动展开一次。
  useEffect(() => {
    if (!hasPdf || userToggled.current) return;
    setShowBook(true);
  }, [hasPdf]);
  const [bookScale, setBookScale] = useState<PdfScale>("fit");

  // R114：书栏可拖宽，只解决「一边看课本一边做交互」的视野，不碰识别与渲染。
  // 宽度只活在组件 state 里：不写 localStorage、不写 IndexedDB，刷新即回默认。
  const BOOK_MIN = 300;
  const BOOK_MAX_RATIO = 0.6;
  const BOOK_DEFAULT_RATIO = 0.45;
  const BOOK_STEP = 16;
  const layoutRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLElement>(null);
  const drag = useRef<{
    startX: number;
    startWidth: number;
    usable: number;
  } | null>(null);
  const [bookWidth, setBookWidth] = useState<number | null>(null);
  const [bookUsable, setBookUsable] = useState(0);
  const clampBookWidth = (px: number, usable: number) =>
    Math.round(
      Math.min(
        Math.max(px, BOOK_MIN),
        Math.max(BOOK_MIN, usable * BOOK_MAX_RATIO),
      ),
    );
  // 可用宽度 = 版面宽度去掉左侧章节导航（264px）与分隔条（8px）。
  const measureBook = () => {
    const el = layoutRef.current;
    if (!el) return 0;
    return Math.max(0, el.clientWidth - 272);
  };
  // 版面一变就重算：没拖过就给 45%，拖过就把旧宽度夹回 [300px, 60%]。
  useEffect(() => {
    if (!showBook || !hasPdf) return;
    const apply = () => {
      const usable = measureBook();
      setBookUsable(usable);
      if (usable <= 0) return;
      setBookWidth((current) =>
        current === null
          ? Math.round(usable * BOOK_DEFAULT_RATIO)
          : clampBookWidth(current, usable),
      );
    };
    apply();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(apply);
    if (layoutRef.current) observer.observe(layoutRef.current);
    return () => observer.disconnect();
  }, [showBook, hasPdf]);
  const resetBookWidth = () => {
    const usable = measureBook();
    if (usable > 0) setBookWidth(Math.round(usable * BOOK_DEFAULT_RATIO));
  };
  const nudgeBookWidth = (delta: number) => {
    const usable = measureBook();
    if (usable <= 0) return;
    setBookWidth((current) =>
      clampBookWidth(
        (current ?? Math.round(usable * BOOK_DEFAULT_RATIO)) + delta,
        usable,
      ),
    );
  };
  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const usable = measureBook();
    const startWidth =
      paneRef.current?.getBoundingClientRect().width ??
      bookWidth ??
      Math.round(usable * BOOK_DEFAULT_RATIO);
    drag.current = { startX: event.clientX, startWidth, usable };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    // 分隔条往左拖 = 书栏变宽，所以位移取反。
    setBookWidth(
      clampBookWidth(
        state.startWidth - (event.clientX - state.startX),
        state.usable,
      ),
    );
  };
  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };
  const [scanState, setScanState] = useState<{
    key: string;
    scans?: ChapterScan[];
    progress?: { done: number; total: number };
    note?: string;
  } | null>(null);

  // 扫描版：有原件的书导入后自动读每章首页，给结论卡补一行「书上这一节」。
  // 「这本书扫过没有」放在 ref 里：把 scanState 当依赖会让 effect 自己触发自己，
  // 第一次 setScanState 就把 alive 置 false，后面的识别永远静默不跑（0/13 卡死）。
  const scanStarted = useRef<string | null>(null);
  useEffect(() => {
    if (usingDefault) return;
    // R126：原件是否在内存里要等异步读索引，早到的这一轮先别记「扫过了」，
    // 否则 hasPdf 还是 false 就 return，后面 blob 到位也不会再扫一次。
    let alive = true;
    const cacheKey = scanCacheKey(book.id);
    // 卡在哪一步要看得见：大扫描件慢起来是几分钟，光看 0/13 分不清是在解析
    // 原文件还是在等识别引擎。阶段写在 <html data-r108stage>，截图与脚本都能读。
    const stage = (name: string, detail = "") => {
      document.documentElement.dataset.r108stage = detail
        ? `${name}:${detail}`
        : name;
    };
    void (async () => {
      // 先看上次识别的结果：原件被清掉也要让证据行说出页码，只是翻不过去。
      const cached = parseScanCache(await readOcrText(cacheKey));
      if (!alive) return;
      if (cached) {
        setScanState({ key: book.id, scans: cached });
        // 缓存里也带着每章那段文字（R126 起才有），同样挂回书上去。
        if (book.chapters.some((chapter) => !chapter.body)) {
          const { attachOcrBodies } = await import("../course/chapterBody.ts");
          const withBodies = attachOcrBodies(book, cached);
          if (withBodies.short.length < book.chapters.length)
            importBook(withBodies.book);
        }
      }
      if (!hasPdf) return;
      if (scanStarted.current === book.id) return;
      scanStarted.current = book.id;
      const blob = await getBookPdf(book.id);
      if (!blob || !alive) return;
      stage("blob", String(blob.size));
      setScanState({
        key: book.id,
        progress: { done: 0, total: book.chapters.length },
      });
      // 右侧预览已经把这本书解析开了就借它的 doc：153 MB 的扫描件在同一页
      // 开两份，解析会卡到进度条永远停在 0/13 且不报错。
      stage("open");
      const loaded = await withTimeout(
        loadDoc(book.id),
        DOC_OPEN_TIMEOUT_MS,
        "打开原文件超时",
      ).catch((error: unknown) => {
        stage(
          "open-failed",
          error instanceof Error ? error.message : "打开失败",
        );
        return null;
      });
      if (!alive) return;
      if (!loaded || loaded.status !== "ok") {
        setScanState({ key: book.id, note: "原件没能打开，正文识别跳过" });
        return;
      }
      stage("ocr");
      const { recognizeChapterHeads } = await import("../course/chapterOcr.ts");
      const outcome = await recognizeChapterHeads(
        book.id,
        blob,
        book.chapters,
        (progress) => {
          if (alive)
            setScanState({
              key: book.id,
              progress: { done: progress.done, total: progress.total },
            });
        },
        { doc: loaded.doc },
      );
      if (!alive) return;
      if (outcome.ok) {
        console.info("[R108]", JSON.stringify(outcome.scans));
        document.documentElement.dataset.r108 = JSON.stringify(outcome.scans);
        setScanState({ key: book.id, scans: outcome.scans });
        void saveOcrText(cacheKey, JSON.stringify(outcome.scans));
        // R126：把每章认到的正文挂回书上，覆盖判定才有东西可读。
        const { attachOcrBodies } = await import("../course/chapterBody.ts");
        const withBodies = attachOcrBodies(book, outcome.scans);
        if (withBodies.short.length < book.chapters.length)
          importBook(withBodies.book);
      } else {
        setScanState({ key: book.id, note: outcome.message });
      }
    })();
    return () => {
      alive = false;
    };
    // 依赖里不能放 scanState：它一写入就会重跑 effect、把 alive 置 false，
    // 识别链在第一个 await 之后就静默退出了（曾经卡在 0/13 的原因）。
  }, [book, hasPdf, usingDefault]);

  const chapterScanOf = useCallback(
    (chapterNo: number): ChapterScan | null => {
      const bookChapter = book.chapters.find(
        (chapter) => chapter.topicId === String(chapterNo),
      );
      if (!scanState || scanState.key !== book.id || !scanState.scans)
        return null;
      return (
        scanState.scans.find(
          (scan) => scan.chapterNo === (bookChapter?.no ?? chapterNo),
        ) ?? null
      );
    },
    [book, scanState],
  );
  const pageKey = `${book.id}:${no}`;
  const [pageChoice, setPageChoice] = useState<{
    key: string;
    page: number;
  } | null>(null);
  const [ocrState, setOcrState] = useState<OcrState | null>(null);
  const [ocrDraft, setOcrDraft] = useState("");
  const ocrAbort = useRef<AbortController | null>(null);
  const ocrFile = useRef<File | null>(null);
  const bookPage =
    pageChoice && pageChoice.key === pageKey
      ? pageChoice.page
      : chapterPage(book, no);
  const changeBookPage = (next: number) => {
    setPageChoice({ key: `${book.id}:${no}`, page: next });
  };
  const billStat = bill ? billOf(bill.book) : null;

  const pointModel = point?.model;
  const view = useMemo(
    () =>
      pointModel
        ? computeKnowledgePoint(pointModel, committed)
        : chapter.compute
          ? chapter.compute(committed)
          : null,
    [chapter, committed, pointModel],
  );

  // 把「这一屏」登记给助教：换章、换知识点、拖滑块都会更新；离开这一页就清空。
  useEffect(() => {
    if (!view) {
      setScreenContext(null);
      return;
    }
    const slider = (param: CourseParam) => {
      const value = params[param.key];
      if (value === undefined) return null;
      const text = param.options
        ? (param.options[value] ?? String(value))
        : `${value}${param.unit}`;
      return { label: param.label, value: text };
    };
    setScreenContext({
      no: chapter.no,
      title: point ? point.title : chapter.title,
      params: chapter.params.flatMap((param) => {
        const row = slider(param);
        return row ? [row] : [];
      }),
      conclusion: view.conclusion,
      figure: {
        xLabel: view.xLabel,
        yLabel: view.yLabel,
        series: view.series.map((one) => one.name),
      },
      readouts: view.readouts
        .slice(0, 3)
        .map((readout) => ({ label: readout.label, value: readout.value })),
    });
    return () => setScreenContext(null);
  }, [chapter, point, params, view]);

  const pick = useCallback(
    (next: number) => {
      const target = chapterByNo(next);
      if (!target) return;
      // 切章回该章的 a 档：b 档是「这一章的另一组参数」，跨章带着没意义。
      const nextParams = tierParams(target, "a", presetSpec);
      setPoint(null);
      setTier("a");
      setNo(next);
      setParams(nextParams);
      paramsRef.current = nextParams;
      setCommitted(nextParams);
    },
    [presetSpec],
  );

  /** 点参数条上方那两个档名按钮：换成本档的整组参数，地址栏也跟着改成 preset=a|b。 */
  const chooseTier = useCallback(
    (id: CoursePresetId) => {
      const next = tierParams(chapter, id, presetSpec);
      // 档位和知识点是两条路：点了档位就不再声称「正停在某个知识点上」。
      setPoint(null);
      setTier(id);
      setParams(next);
      paramsRef.current = next;
      setCommitted(next);
      writeTierToHash(chapter.no, id);
    },
    [chapter, presetSpec],
  );

  /**
   * 点知识点按钮：换成这一屏的整组参数，地址栏改成 `kp=`。
   *
   * 与档位不同，知识点自带一句疑问句与一个反例，所以「让它失效」跳的是
   * 知识点自己的 failParams，而不是整章那一组。
   */
  const choosePoint = useCallback(
    (next: KnowledgePoint) => {
      const params = pointScreenParams(chapter, next, presetSpec) ?? {
        ...chapter.defaults,
      };
      setPoint(next);
      setTier("a");
      setParams(params);
      paramsRef.current = params;
      setCommitted(params);
      writePointToHash(chapter.no, next.id);
    },
    [chapter, presetSpec],
  );

  const setParam = useCallback(
    (key: string, value: number) => {
      const next = { ...paramsRef.current, [key]: value };
      // 上限跟着别的参数走时（第 12 章的 τ 跟着 N），把越界的值收回来：拖完 τ 再降级数，不留框外的值。
      for (const item of chapter.params) {
        const max = item.maxFor ? item.maxFor(next) : item.max;
        if (next[item.key] > max) next[item.key] = max;
        if (next[item.key] < item.min) next[item.key] = item.min;
      }
      paramsRef.current = next;
      setParams(next);
      dragRef.current.push(next, setCommitted);
    },
    [chapter],
  );

  const onDragStart = useCallback(() => dragRef.current.begin(), []);
  const onDragEnd = useCallback(() => dragRef.current.end(setCommitted), []);

  const onFail = useCallback(() => {
    // 停在某个知识点上时跳它自己的反例档：那一组参数才是这一屏的「让它失效」。
    const preset = point
      ? { ...chapter.defaults, ...point.failParams }
      : chapter.failPreset;
    // 演示失败的那组参数不属于任何一档：把高亮退回 a 档，别让按钮指着假的「当前档」。
    setTier("a");
    paramsRef.current = preset;
    setParams(preset);
    setCommitted(preset);
  }, [chapter, point]);

  const onReset = useCallback(() => {
    const base =
      pointScreenParams(chapter, point, presetSpec) ??
      tierParams(chapter, "a", presetSpec);
    setTier("a");
    paramsRef.current = base;
    setParams(base);
    setCommitted(base);
  }, [chapter, point, presetSpec]);

  const stopSlowTimer = useCallback(() => {
    if (slowTimer.current !== null) {
      window.clearTimeout(slowTimer.current);
      slowTimer.current = null;
    }
  }, []);

  /** 有原文件就按开关存；OCRed 的书也能存原件。 */
  const saveIfWanted = useCallback(async (file: File, bookId: string) => {
    if (!getShelf().keepPdf) {
      noteStorage("这次只存了目录（「导入时同时保存原文件」关着）");
      return;
    }
    const saved = await saveOriginalPdf(file, bookId);
    if (saved.status === "saved") markPdfSaved(bookId, saved.bytes);
    else noteStorage(saved.message);
  }, []);

  /** 扫描件：读前 12 页找目录页，OCR 一页，抠出章名后等用户确认。 */
  const tryOcrOutline = useCallback(
    async (file: File, fileName: string, bookId: string) => {
      ocrFile.current = file;
      setOcrState({ phase: "reading", page: 0, total: 1 });
      try {
        const ocr = await import("../course/ocr.ts");
        const outlineOcr = await import("../course/outlineOcr.ts");
        const { loadFromPdfjs } = await import("../course/pdfSource.ts");
        const { extractDocText } = await import("../course/pdfText.ts");
        const doc = await loadFromPdfjs(
          new Uint8Array(await file.arrayBuffer()),
        );
        let pages: string[] = [];
        let pageCount = 0;
        try {
          pageCount = doc.numPages;
          pages = (await extractDocText(doc)).pages;
        } finally {
          await doc.destroy();
        }
        // 有文字层就直接挑目录页；扫描件没有文字，只能逐页 OCR 再挑。
        let tocPages: string[] = [];
        const textToc = outlineOcr.findTocPage(pages);
        if (textToc > 0) {
          tocPages = pages.slice(textToc - 1, textToc + 8);
        } else {
          const controller = new AbortController();
          ocrAbort.current = controller;
          const limit = Math.min(20, pageCount);
          const scanned: string[] = [];
          const collect = async (
            from: number,
            to: number,
          ): Promise<string[]> => {
            if (to <= from) return [];
            const outcome = await ocr.recognizePages(
              file,
              Array.from({ length: to - from }, (_, index) => from + index + 1),
              (progress) =>
                setOcrState({
                  phase: "reading",
                  page: progress.page,
                  total: progress.total,
                }),
              { bookId, signal: controller.signal },
            );
            if (!outcome.ok) throw new Error(outcome.message);
            return outcome.pages.map((item) => item.text);
          };
          // 真书的目录紧挨着前言，扫前 4 页就能认出来；认不出才往后翻到第 20 页。
          scanned.push(...(await collect(0, Math.min(4, limit))));
          let tocIndex = outlineOcr.findTocPage(scanned);
          if (tocIndex < 0 && limit > 4) {
            scanned.push(...(await collect(4, limit)));
            tocIndex = outlineOcr.findTocPage(scanned);
          }
          ocrAbort.current = null;
          if (tocIndex < 0) throw new Error("前 20 页里没找到目录页");
          // 目录常常跨四五页，只取「目录」那页会漏掉后半本的章；按编号密度把所有目录页捡回来。
          const dense = outlineOcr.tocDensePages(scanned);
          tocPages =
            dense.length > 0
              ? dense.map((index) => scanned[index])
              : scanned.slice(tocIndex - 1, tocIndex + 8);
        }
        // 扫描件的「第 N 章」常被认成「第 针 章」，改按目录里的「N.1」定章；
        // 有文字层的书照旧走章名那一套。
        let entries = outlineOcr.parseTocChapters(tocPages);
        if (entries.length === 0) {
          entries = outlineOcr
            .parseTocEntries(tocPages.join("\n"))
            .filter((entry) => entry.depth === 0);
        }
        if (entries.length === 0)
          throw new Error("目录页的文字认出来了，但没抠出章名");
        setOcrState({ phase: "confirm", fileName, bookId, entries, offset: 0 });
      } catch (error) {
        setOcrState({
          phase: "failed",
          fileName,
          bookId,
          message:
            error instanceof Error ? error.message : "识别失败，可以手动输目录",
        });
      } finally {
        ocrAbort.current = null;
      }
    },
    [setOcrState],
  );

  /** 确认表 → 建书；页码按偏移换算成 PDF 页号。 */
  const confirmOcrBook = useCallback(async () => {
    if (!ocrState || ocrState.phase !== "confirm") return;
    const { mapPrintedPages } = await import("../course/outlineOcr.ts");
    const title = ocrState.fileName.replace(/\.pdf$/i, "");
    const mapped = mapPrintedPages(ocrState.entries, ocrState.offset);
    const added = bookFromSections(title, mapped, ocrState.bookId);
    importBook(added);
    setBill({ fileName: ocrState.fileName, book: added });
    setOcrState(null);
    setImportState({ status: "idle" });
    noteStorage("目录来自扫描件 OCR，页码按确认的偏移换算");
    const file = ocrFile.current;
    if (file) await saveIfWanted(file, added.id);
  }, [ocrState, saveIfWanted, setOcrState]);

  /** 手动粘目录 → 建书；一行一章，格式同书签。 */
  const confirmManualOcr = useCallback(async () => {
    if (!ocrState || ocrState.phase !== "failed") return;
    const outline = await import("../course/pdfOutline.ts");
    const lines = ocrDraft
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const entries = outline
      .chaptersFromTextLines(lines)
      .filter((entry) => entry.depth === 0);
    if (entries.length === 0) {
      setOcrState({
        ...ocrState,
        message: "这段文字里没认出「第N章」，一行写一章试试",
      });
      return;
    }
    const title = ocrState.fileName.replace(/\.pdf$/i, "");
    const added = bookFromSections(title, entries, `imported-${Date.now()}`);
    importBook(added);
    setBill({ fileName: ocrState.fileName, book: added });
    setOcrState(null);
    setImportState({ status: "idle" });
    noteStorage("目录是手动粘进来的");
    const file = ocrFile.current;
    if (file) await saveIfWanted(file, added.id);
  }, [ocrDraft, ocrState, saveIfWanted, setOcrState]);

  const handleFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      const fileName = file.name;
      if (!/\.pdf$/i.test(fileName)) {
        setImportState({
          status: "failed",
          fileName,
          message: "这里只认 PDF，选一个 .pdf 文件试试。",
        });
        return;
      }
      if (file.size > MAX_PDF_BYTES) {
        setImportState({
          status: "failed",
          fileName,
          message: "这个文件超过 250 MB，先换一本小点的。",
        });
        return;
      }
      setImportState({ status: "parsing", fileName, slow: false });
      slowTimer.current = window.setTimeout(() => {
        setImportState((prev) =>
          prev.status === "parsing" ? { ...prev, slow: true } : prev,
        );
      }, SLOW_PARSE_MS);
      // 解析层整块懒加载：pdfOutline 和自己那套关键词表不进主包，
      // 只有真的选了文件才把这几个模块拉下来。
      const outline = await import("../course/pdfOutline.ts");
      try {
        const bytes = await file.arrayBuffer();
        const bookId = await stableBookId(fileName, new Uint8Array(bytes));
        const forceOcr =
          new URLSearchParams(window.location.search).get("noOutline") === "1";
        if (forceOcr) {
          setImportState({ status: "idle" });
          await tryOcrOutline(file, fileName, bookId);
          return;
        }
        // 同上：书签解析会转移 ArrayBuffer，文字层留原件。
        const entries = await outline.parsePdfOutline(bytes.slice(0));
        if (entries.length === 0) {
          // 扫描件没有书签、文字层也抠不出章名：先试 OCR 读目录页，失败再退回手动输入。
          setImportState({ status: "idle" });
          await tryOcrOutline(file, fileName, bookId);
          return;
        }
        const title = fileName.replace(/\.pdf$/i, "");
        let added = bookFromSections(title, entries, bookId);
        // R126：数字版顺手把文字层按章切了；失败就只剩标题兜底，界面会写明。
        try {
          const { readPdfText } = await import("../course/pdfText.ts");
          const { attachTextLayer } = await import("../course/chapterBody.ts");
          const text = await readPdfText(new Uint8Array(bytes));
          try {
            added = attachTextLayer(added, text.text.pages);
          } finally {
            await text.destroy();
          }
        } catch (error) {
          console.warn("[R126] 文字层没读成，这一本只能按标题认", error);
        }
        importBook(added);
        setBill({ fileName, book: added });
        setImportState({ status: "idle" });
        // 目录已经进内存、也落了盘；原文件按开关与空间另存，存不下不影响这本书能不能用。
        noteStorage(null);
        if (!getShelf().keepPdf) {
          noteStorage("这次只存了目录（「导入时同时保存原文件」关着）");
          return;
        }
        const saved = await saveOriginalPdf(file, added.id);
        if (saved.status === "saved") markPdfSaved(added.id, saved.bytes);
        else noteStorage(saved.message);
      } catch (error) {
        setImportState({
          status: "failed",
          fileName,
          message:
            error instanceof outline.PdfOutlineError
              ? error.message
              : "这本 PDF 读不动，换一本试试。",
        });
      } finally {
        stopSlowTimer();
      }
    },
    [stopSlowTimer, tryOcrOutline],
  );

  /** 一章里挑第一个真能玩的，挑不到就回默认起始章。 */
  const firstPlayable = useCallback((target: ShelfBook): number => {
    const first = target.chapters.find((entry) => isPlayable(entry));
    return first?.topicId ? Number(first.topicId) : START_CHAPTER;
  }, []);

  const useThisBook = useCallback(() => {
    if (!bill) return;
    setActive(bill.book.id);
    pick(firstPlayable(bill.book));
    setBill(null);
    setSwitching(false);
  }, [bill, firstPlayable, pick]);

  const dismissBill = useCallback(() => setBill(null), []);

  const switchBook = useCallback(
    (id: string) => {
      const target = bookById(books, id);
      setActive(target.id);
      pick(firstPlayable(target));
      setSwitching(false);
    },
    [firstPlayable, pick, books],
  );

  const dropBook = useCallback(
    (id: string) => {
      if (id === DEFAULT_BOOK_ID) return;
      removeBookById(id);
      if (id === activeId) {
        pick(firstPlayable(defaultShelfBook()));
      }
    },
    [activeId, firstPlayable, pick],
  );

  const rows = useMemo<TreeRow[]>(() => {
    if (usingDefault) {
      return COURSE_CHAPTERS.map((item) => ({
        key: `default-${item.no}`,
        mark: DEEP_LAB_CHAPTERS.includes(item.no) ? "●" : "○",
        done: item.implemented,
        no: String(item.no).padStart(2, "0"),
        title: item.title,
        note: null,
        active: item.no === no,
        disabled: false,
        onPick: () => pick(item.no),
      }));
    }
    return book.chapters.map((entry, index) => {
      const target = entry.topicId
        ? chapterByNo(Number(entry.topicId))
        : undefined;
      return {
        key: `book-${index}`,
        mark: target ? "●" : "○",
        done: Boolean(target?.implemented),
        no: String(entry.no ?? index + 1).padStart(2, "0"),
        title: target ? `第 ${target.no} 章 · ${target.title}` : entry.rawTitle,
        note: target ? null : "暂无仿真",
        active: Boolean(target) && target!.no === no,
        disabled: !target,
        onPick: () => {
          if (target) pick(target.no);
        },
      };
    });
  }, [book, no, pick, usingDefault]);

  const embed = isEmbed();

  // 嵌入形态（答题模式右栏的 iframe）要把内容高度报给父页面：课程视图一屏五段比
  // 560px 高得多，父页面不给够高度，右栏就只能在 iframe 里内滚，「能拖的图」要翻半天才露头。
  useEffect(() => {
    if (!embed) return;
    const report = () => {
      const height = Math.ceil(document.documentElement.scrollHeight);
      if (height > 0)
        window.parent?.postMessage(
          { type: "comm-lab:embed-height", height },
          "*",
        );
    };
    report();
    const observer = new ResizeObserver(report);
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, [embed]);

  return (
    <main className={`lab course${embed ? " is-embed" : ""}`}>
      {embed ? null : (
        <>
          <a className="back" href="#/">
            ← 返回首页
          </a>
          <header className="lab-head lab-head-compact">
            <p className="eyebrow">
              课程视图 · {usingDefault ? "13 章" : book.title}
            </p>
            <h1>把整本书摊成 13 格，一次只看一格</h1>
            <p className="lede">
              左边是目录，点一章，右边给一屏：一句话问题、两三个滑块、一张图、三个读数、一句话结论。
              {usingDefault
                ? " 13 章全部能拖，另有实验台可以直接跳到对应的交互页。"
                : " 现在用的是你导入的教材，目录存在这台机器的浏览器里，刷新后仍是这一本。"}
            </p>
            <a className="limits-hint" href="#/limits?part=course">
              已知限制 · 查看
            </a>
            <PackEntryCard />
          </header>

          <section className="textbook-bar">
            <div className="textbook-head">
              <p className="textbook-current">
                当前教材：<strong>{book.title}</strong>
              </p>
              <div className="textbook-actions">
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="course-file"
                  aria-label="导入教材 PDF"
                  onChange={(event) => {
                    void handleFile(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <button
                  type="button"
                  className="course-btn ghost"
                  onClick={() => fileRef.current?.click()}
                >
                  导入一本书
                </button>
                <button
                  type="button"
                  className="course-btn ghost"
                  onClick={() => setSwitching((open) => !open)}
                >
                  {switching ? "收起" : "切换"}
                </button>
              </div>
            </div>
            <p className="textbook-note">
              目录存在这台机器的浏览器里，刷新后还是这一本，要换书点「切换」；原文件按书架面板的
              「导入时同时保存原文件」开关决定存不存，存不存都不上传。
            </p>
            {switching ? (
              <ul className="textbook-list">
                {books.map((item) => {
                  const stat = billOf(item);
                  return (
                    <li key={item.id}>
                      <span className="textbook-list-title">{item.title}</span>
                      <span className="textbook-list-bill">
                        {stat.playable} / {stat.total} 章能玩
                      </span>
                      <button
                        type="button"
                        className="course-btn ghost"
                        onClick={() => switchBook(item.id)}
                        disabled={item.id === book.id}
                      >
                        {item.id === book.id ? "使用中" : "用这本"}
                      </button>
                      <button
                        type="button"
                        className="course-btn ghost"
                        onClick={() => dropBook(item.id)}
                        disabled={item.id === DEFAULT_BOOK_ID}
                      >
                        移除
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </section>

          {usingDefault || !hasPdf ? null : (
            <p className="course-scan-note">
              {scanState?.key === book.id && scanState.progress ? (
                <>
                  {`扫描版 · 正在识别正文 ${scanState.progress.done}/${scanState.progress.total} 章`}
                  {/* R135：正文识别是几分钟的事，用骨架呼吸条表示还在动，不转圈。 */}
                  <span className="skeleton-bar wide" aria-hidden="true" />
                </>
              ) : null}
              {scanState?.key === book.id && scanState.scans
                ? `扫描版 · 正文已识别 ${scanState.scans.filter((scan) => scan.chars > 80).length}/${book.chapters.length} 章`
                : null}
              {scanState?.key === book.id && scanState.note
                ? `正文识别没成：${scanState.note}`
                : null}
            </p>
          )}
          <div className="course-book-toggle">
            <button
              type="button"
              className="course-book-toggle-btn"
              onClick={() => {
                userToggled.current = true;
                if (!hasPdf) {
                  openBookImport();
                  return;
                }
                setShowBook((open) => !open);
              }}
            >
              {!hasPdf
                ? "导入后可同屏看书"
                : showBook
                  ? "收起书栏"
                  : "同屏看书"}
            </button>
            {!hasPdf ? (
              <span className="course-book-toggle-note">
                本书只有目录，导入原文件后这里能翻书
              </span>
            ) : null}
          </div>
        </>
      )}
      <div
        ref={layoutRef}
        className={`course-layout${showBook && hasPdf ? " with-book" : ""}`}
        style={
          showBook && hasPdf && bookWidth !== null
            ? { gridTemplateColumns: `264px minmax(0, 1fr) 8px ${bookWidth}px` }
            : undefined
        }
      >
        {embed ? null : (
          <div className="course-side">
            {importState.status === "parsing" ? (
              <p className="course-import-status">
                正在读《{importState.fileName}》的目录…
                {importState.slow
                  ? " 还在解析，大文件要等一会儿，可以继续等。"
                  : ""}
              </p>
            ) : null}

            {importState.status === "failed" ? (
              <p className="course-import-status failed">
                {importState.message}
              </p>
            ) : null}

            {ocrState && ocrState.phase === "reading" ? (
              <div className="course-ocr" role="status">
                <p>
                  正在识别目录页 {ocrState.page}/{ocrState.total}…
                </p>
                <button
                  type="button"
                  className="course-btn ghost"
                  onClick={() => ocrAbort.current?.abort()}
                >
                  取消
                </button>
              </div>
            ) : null}

            {ocrState && ocrState.phase === "confirm" ? (
              <div className="course-ocr" role="dialog" aria-label="确认目录">
                <p className="course-preview-title">{ocrState.fileName}</p>
                <p className="course-preview-meta">
                  从目录页认出 {ocrState.entries.length} 章。页码是书上印的；PDF
                  页 = 书内页 + 偏移。
                </p>
                <ul className="course-ocr-list">
                  {ocrState.entries.map((entry, index) => (
                    <li key={`ocr-${index}`}>
                      <span className="course-ocr-title">{entry.rawTitle}</span>
                      <input
                        type="number"
                        min={1}
                        aria-label={`${entry.rawTitle} 的书内页码`}
                        value={entry.page ?? 1}
                        onChange={(event) => {
                          const page = Number(event.target.value);
                          setOcrState((prev) =>
                            prev && prev.phase === "confirm"
                              ? {
                                  ...prev,
                                  entries: prev.entries.map((item, i) =>
                                    i === index ? { ...item, page } : item,
                                  ),
                                }
                              : prev,
                          );
                        }}
                      />
                    </li>
                  ))}
                </ul>
                <label className="course-ocr-offset">
                  偏移
                  <input
                    type="number"
                    aria-label="PDF 页与书内页的偏移"
                    value={ocrState.offset}
                    onChange={(event) => {
                      const offset = Number(event.target.value);
                      setOcrState((prev) =>
                        prev && prev.phase === "confirm"
                          ? { ...prev, offset }
                          : prev,
                      );
                    }}
                  />
                </label>
                <div className="course-actions">
                  <button
                    type="button"
                    className="course-btn"
                    onClick={() => void confirmOcrBook()}
                  >
                    按这张表建书
                  </button>
                  <button
                    type="button"
                    className="course-btn ghost"
                    onClick={() => setOcrState(null)}
                  >
                    取消
                  </button>
                </div>
              </div>
            ) : null}

            {ocrState && ocrState.phase === "failed" ? (
              <div className="course-ocr" role="dialog" aria-label="手动输目录">
                <p className="course-preview-title">自动识别没成</p>
                <p className="course-preview-meta">
                  {ocrState.message}。把目录粘在下面，一行一章。
                </p>
                <textarea
                  className="course-ocr-manual"
                  rows={6}
                  aria-label="手动输入章名"
                  value={ocrDraft}
                  onChange={(event) => setOcrDraft(event.target.value)}
                  placeholder={"第1章 绪论\n第2章 确知信号"}
                />
                <div className="course-actions">
                  <button
                    type="button"
                    className="course-btn"
                    onClick={() => void confirmManualOcr()}
                  >
                    用这段文字建书
                  </button>
                  <button
                    type="button"
                    className="course-btn ghost"
                    onClick={() => setOcrState(null)}
                  >
                    取消
                  </button>
                </div>
              </div>
            ) : null}

            {bill && billStat ? (
              <div className="course-bill" role="dialog" aria-label="教材账单">
                <p className="course-preview-title">{bill.book.title}</p>
                <p className="course-preview-meta">
                  来自《{bill.fileName}》：只读了书签，正文一个字节都没留。
                </p>
                <ul className="course-bill-lines">
                  <li>识别到 {billStat.total} 章</li>
                  <li>其中 {billStat.playable} 章有可交互模型</li>
                  <li>
                    其余 {billStat.uncovered} 章：{UNCOVERED_NOTE}
                  </li>
                </ul>
                <ol className="course-bill-list">
                  {bill.book.chapters.map((entry, index) => (
                    <li
                      key={`bill-${index}`}
                      className={isPlayable(entry) ? undefined : "miss"}
                    >
                      <span className="course-bill-title">
                        {entry.rawTitle}
                      </span>
                      <span className="course-bill-evidence">
                        {evidenceOf(entry)}
                      </span>
                    </li>
                  ))}
                </ol>
                <div className="course-actions">
                  <button
                    type="button"
                    className="course-btn"
                    onClick={useThisBook}
                  >
                    用这本书
                  </button>
                  <button
                    type="button"
                    className="course-btn ghost"
                    onClick={dismissBill}
                  >
                    先不看
                  </button>
                </div>
              </div>
            ) : (
              <CourseTree rows={rows} />
            )}
          </div>
        )}

        {/* R135：切章时右栏整块重新进场（淡入 + 上移 8px），key 用章号触发重播。 */}
        <section className="course-main pane-enter" key={chapter.no}>
          {view ? (
            <ChapterScreen
              chapter={chapter}
              params={params}
              onChange={setParam}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onFail={onFail}
              onReset={onReset}
              view={view}
              evidence={chapterScanOf(no)}
              canJumpPage={hasPdf && !usingDefault}
              onJump={(next) => pick(next)}
              onJumpPage={(next) => {
                userToggled.current = true;
                setShowBook(true);
                changeBookPage(next);
              }}
              tier={tier}
              onTier={chooseTier}
              points={knowledgeForChapter(no)}
              point={point}
              onPoint={choosePoint}
            />
          ) : (
            <TodoScreen chapter={chapter} />
          )}
        </section>

        {showBook && hasPdf ? (
          <div
            className="course-book-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="拖动调整书栏宽度"
            aria-valuemin={
              bookUsable > 0
                ? Math.max(1, Math.round((BOOK_MIN / bookUsable) * 100))
                : 30
            }
            aria-valuemax={60}
            aria-valuenow={
              bookUsable > 0 && bookWidth !== null
                ? Math.round((bookWidth / bookUsable) * 100)
                : 45
            }
            tabIndex={0}
            title="拖动调整书栏宽度；双击复位；左右方向键每次 16 px"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onDoubleClick={resetBookWidth}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                nudgeBookWidth(BOOK_STEP);
              } else if (event.key === "ArrowRight") {
                event.preventDefault();
                nudgeBookWidth(-BOOK_STEP);
              } else if (event.key === "Home") {
                event.preventDefault();
                resetBookWidth();
              }
            }}
          />
        ) : null}

        {showBook && hasPdf ? (
          <aside
            ref={paneRef}
            className="course-book-pane"
            aria-label="教材原文"
          >
            <button
              type="button"
              className="course-book-close"
              onClick={() => {
                userToggled.current = true;
                setShowBook(false);
              }}
              aria-label="收起书栏"
            >
              收起
            </button>
            <PdfPane
              bookId={book.id}
              page={bookPage}
              onPageChange={changeBookPage}
              scale={bookScale}
              onScaleChange={setBookScale}
              chapterCount={book.chapters.length}
            />
          </aside>
        ) : null}
      </div>
      <PackSwitcher />
      {/* 助教小窗固定在右下角：演示时给评委一个「随口问一句」的入口，不进 iframe。 */}
    </main>
  );
}

function TodoScreen({ chapter }: { chapter: CourseChapter }) {
  return (
    <section className="course-todo">
      <p className="eyebrow">
        第 {chapter.no} 章 · {chapter.title}
      </p>
      <h2>未实现</h2>
      <p className="course-reason">{chapter.reason}</p>
      <CourseLabs labs={chapter.labs} />
    </section>
  );
}

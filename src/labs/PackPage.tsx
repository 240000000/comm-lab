/**
 * 内容包页面：把所有课程都当成「一份 JSON + 一套通用引擎」来跑。
 *
 * 页面上没有一行课内公式——滑块来自 `params`，曲线来自 `figure`，
 * 读数来自 `readouts`，红不红来自 `fail.when`。所以加一门课只是往
 * `public/content/` 里多放一个目录，再在清单里登记一行。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CourseSeries } from '../core/course'
import { CourseChart } from './CourseChart'
import { ReadoutHint } from './ReadoutHint'
import { dateLabel, handsOnJump, handsOnText } from '../course/dates'
import {
  defaultsOf,
  failPresetOf,
  paramsOf,
  viewOfPoint,
} from '../content/engine'
import { groupPacks, loadManifest, loadPack, matchPoints, mergePackEntries } from '../content/packs'
import { clampAlt, clampQueryParams, interactionOf, snapParam } from '../content/interactions'
import { LOCAL_PACK_PATH, getLocalPack, listLocalPacks } from '../content/localPacks'
import { pointsExchangeJson } from '../content/exchange-points'
import { noteStorage } from '../course/shelfStore'
import { originLabel } from '../content/origin'
import type { CoursePack, PackManifestEntry, PackPoint } from '../content/schema'
import { packHash, parsePackQuery } from '../router'
import { PackChallenge } from './PackChallenge'
import {
  judgeGuess,
  numberIn,
  predictPrompt,
  verdictText,
  type Guess,
  type Verdict,
} from './predict'
import {
  altByPack,
  assignPack,
  dueByPack,
  dueReviews,
  exportReviews,
  firstSkipOnly,
  importSkips,
  masteryOf,
  mergeReviews,
  missedLastTime,
  parseReviews,
  planReason,
  readProgress,
  writeProgress,
  type ProgressRecord,
  nextReview,
  nextAlt,
  planAltCount,
  packProgress,
  planOf,
  popSkip,
  settleOf,
  pressedOn,
  pushSkip,
  readSkips,
  skippedFrom,
  writeSkips,
  type SkipBatch,
  altPresses,
  recentActivity,
  startOfLocalDay,
  previewMerge,
  readReviews,
  reviewLabel,
  summarizeMerge,
  upsertReview,
  writeReviews,
  type MergeSummary,
  type ReviewRecord,
  type ReviewSort,
} from '../course/review'

// 把「现在」包一层：React 的纯度检查只认直接调 Date.now，事件处理与派生都要用。
const now = () => Date.now()
const localeOf = () => (typeof navigator === 'undefined' ? 'zh-CN' : navigator.language)

type Status =
  | { kind: 'loading' }
  | { kind: 'ready'; pack: CoursePack; entries: PackManifestEntry[] }
  | { kind: 'failed'; message: string }

type Tuning = { point: string; params: Record<string, number> }

const SERIES_COLORS = ['#2563eb', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0891b2']

function seriesOfView(view: ReturnType<typeof viewOfPoint>): CourseSeries[] {
  return view.series
}

export function PackPage() {
  const query = parsePackQuery(window.location.hash)
  const [status, setStatus] = useState<Status>({ kind: 'loading' })
  const [pointId, setPointId] = useState(query.point)
  const [tuning, setTuning] = useState<Tuning | null>(null)
  // 同一张图的第几种讲法：记在「哪一屏 + 序号」上，换屏自动回到主读数。
  // 地址里带 alt 时按它打开——复习队列能把人送回上次看的那种讲法。
  const [altPick, setAltPick] = useState<{ id: string; index: number } | null>(() =>
    query.alt > 0 && query.point ? { id: query.point, index: query.alt } : null,
  )
  const stageRef = useRef<HTMLElement | null>(null)
  // 地址栏参数只并进默认值一次；之后再拖动不再覆盖用户当前这屏。
  const [copied, setCopied] = useState(false)
  // 先猜后看：开着的时候，滑块一动先把读数藏起来，让用户押一个方向。
  const [quizzing, setQuizzing] = useState(false)
  const [pendingBefore, setPendingBefore] = useState<number | null>(null)
  const [lastGuess, setLastGuess] = useState<{
    pick: Guess
    verdict: Verdict
    before: number | null
    after: number | null
  } | null>(null)
  // 复习记录：押完一次就记一次，下次什么时候再来由 review.ts 算。
  const [reviews, setReviews] = useState<ReviewRecord[]>(() =>
    typeof window === 'undefined' ? [] : readReviews(window.localStorage),
  )
  // 「换一把」时记下跳过的那几屏：按天落盘，刷新后接着用，跨天由 readSkips 清空。
  const [skipStack, setSkipStack] = useState<SkipBatch[]>(() =>
    typeof window === 'undefined' ? [] : readSkips(window.localStorage, now()),
  )

  // 换一把的批次按天落盘：刷新后还记得今天换过几把，跨天自动清空。
  useEffect(() => {
    if (typeof window !== 'undefined') writeSkips(window.localStorage, now(), skipStack)
  }, [skipStack])
  // 点柱条看那一天押了哪些屏；null 表示收起。
  const [pickedDay, setPickedDay] = useState<number | null>(null)
  // 导入前的预览：先算清会新增/更新/保留哪些，确认后才动手。
  const [pendingImport, setPendingImport] = useState<{
    incoming: ReviewRecord[]
    summary: MergeSummary
    skips: SkipBatch[]
  } | null>(null)
  // 复习板只看某一门课，或全站；排序在「按到期」和「按连对少」之间切换。
  const [reviewCourse, setReviewCourse] = useState<string>('all')
  const [reviewSort, setReviewSort] = useState<ReviewSort>('due')

  // 进度备份：换浏览器/换机器时不至于从零开始。
  function downloadReviews() {
    if (typeof window === 'undefined' || reviews.length === 0) return
    const blob = new Blob([exportReviews(reviews, now(), skipStack)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'comm-lab-review.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  function importReviews(file: File) {
    void file.text().then((text) => {
      const incoming = parseReviews(text)
      if (!incoming) return
      const skips = importSkips(text, now()) ?? []
      setPendingImport({ incoming, summary: summarizeMerge(reviews, incoming), skips })
    })
  }

  function confirmImport() {
    if (!pendingImport) return
    const merged = mergeReviews(reviews, pendingImport.incoming)
    setReviews(merged)
    writeReviews(window.localStorage, merged)
    if (pendingImport.skips.length > 0) {
      setSkipStack((stack) => {
        const seen = new Set(stack.map((batch) => batch.join('|')))
        const fresh = pendingImport.skips.filter((batch) => !seen.has(batch.join('|')))
        return [...stack, ...fresh].slice(-20)
      })
    }
    setPendingImport(null)
  }

  useEffect(() => {
    let alive = true
    const load = (async () => {
      // 本机导入的包排在清单前面：同一个 id 以本机那份为准，作者刚传的理应先看到。
      const local = await listLocalPacks()
      const manifest = await loadManifest()
      const entries = mergePackEntries(manifest, local)
      const entry =
        entries.find((one) => one.id === query.id) ?? entries[0]
      if (!entry) throw new Error('内容包清单是空的：public/content/index.json 里没有登记任何包')
      const pack =
        entry.path === LOCAL_PACK_PATH
          ? await getLocalPack(entry.id)
          : await loadPack(entry)
      if (!pack) throw new Error(`本机存的课包「${entry.title}」读不出来，可能被浏览器的存储清理掉了`)
      return { pack, entries }
    })()
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(
        () => reject(new Error('读内容包超时（12 秒）：可能是浏览器存储或网络卡住，点「重试」再来一次')),
        12000,
      )
    })
    void Promise.race([load, timeout])
      .then(({ pack, entries }) => {
        if (!alive) return
        setStatus({ kind: 'ready', pack, entries })
        // 老记录没有课程归属与标题：包加载好后补上这个包的部分，队列才能按课程分组。
        const titles = new Map(pack.points.map((one) => [one.id, one.title]))
        const fresh = readReviews(window.localStorage)
        const filled = assignPack(fresh, pack.id, titles)
        if (filled !== fresh) writeReviews(window.localStorage, filled)
        setReviews(filled)
      })
      .catch((error) => {
        if (!alive) return
        setStatus({ kind: 'failed', message: error instanceof Error ? error.message : String(error) })
      })
    return () => {
      alive = false
    }
  }, [query.id])

  // 老记录没有课程归属与标题：包加载好后补上这个包的部分，队列才能按课程分组。

  // 桌面先展开书目，让人看见整门课有多少知识点；窄屏折起来，先看实验台。
  const [treeOpen, setTreeOpen] = useState(() => window.innerWidth > 900)

  // 每一屏自己的交互状态：状态里带 point id，换屏后旧状态自然失效，不用 effect 里 setState。
  const [compareState, setCompareState] = useState<{ point: string; on: boolean } | null>(null)
  const [probeState, setProbeState] = useState<{ point: string; row: number; col: number } | null>(null)
  const [bitState, setBitState] = useState<{ point: string; index: number } | null>(null)
  const [sweepState, setSweepState] = useState<{ point: string; on: boolean } | null>(null)
  const sweepTimer = useRef<number | null>(null)

  // 一本课一百多个点时，靠肉眼在左栏翻太费劲：就地按标题 / 编号筛。
  const [filter, setFilter] = useState('')

  // 换包、换知识点之后浏览器不会自己动滚动位置：长包（148 个点）会停在半截。
  // 折起来的书单会先把版面上移，所以等一帧再滚，否则会滚过题目。
  const backToStage = () => {
    setTreeOpen(false)
    requestAnimationFrame(() => {
      stageRef.current?.scrollIntoView({ block: 'start' })
    })
  }

  const point: PackPoint | null = useMemo(() => {
    if (status.kind !== 'ready') return null
    const found = status.pack.points.find((one) => one.id === pointId)
    return found ?? status.pack.points[0] ?? null
  }, [status, pointId])

  useEffect(() => {
    if (sweepTimer.current !== null) {
      window.clearInterval(sweepTimer.current)
      sweepTimer.current = null
    }
  }, [point?.id])

  useEffect(
    () => () => {
      if (sweepTimer.current !== null) window.clearInterval(sweepTimer.current)
    },
    [],
  )

  // 上次看到哪一屏：点一开就写，读只用于「接着看」那一行；每次渲染读一次 localStorage。
  const resume: ProgressRecord | null =
    status.kind === 'ready' && pointId ? readProgress(window.localStorage) : null
  useEffect(() => {
    if (status.kind !== 'ready' || !point) return
    writeProgress(window.localStorage, {
      pack: status.pack.id,
      id: point.id,
      title: point.title,
      at: Date.now(),
    })
  }, [status, point])

  // 地址里带的参数（分享链接 / 刷新）只当首屏默认值：不必 setState 去「灌」，
  // 渲染期合并一次即可；用户一拖滑块，tuning 就接管，这几行不再起作用。
  const altIndex = point && altPick && altPick.id === point.id ? clampAlt(point, altPick.index) : 0
  // R719：地址里的数值只认本屏参数，且按 min/max/step 夹取；手敲 fs=999999 不再让读数与滑块对不上。
  const seeded = point ? { ...defaultsOf(point), ...clampQueryParams(point, query.params) } : {}
  const params = point
    ? (tuning && tuning.point === point.id ? tuning.params : seeded)
    : {}
  const view = point ? viewOfPoint(point, params, altIndex) : null
  const firstReadout = view?.readouts[0] ?? null
  // R719：坏地址进页面后先规范一次——参数夹到本屏规格、越界 alt 回主视图、
  // 未知包 id 回到实际显示的那份包。用 replaceState 不新增历史，也不覆盖用户后来拖的滑块。
  useEffect(() => {
    if (status.kind !== 'ready' || !point) return
    const current = parsePackQuery(window.location.hash)
    const defaults = defaultsOf(point)
    const values = { ...defaults, ...clampQueryParams(point, current.params) }
    const changed: Record<string, number> = {}
    for (const [key, value] of Object.entries(values)) {
      if (value !== defaults[key]) changed[key] = value
    }
    const canonical = packHash(status.pack.id, point.id, changed, clampAlt(point, current.alt))
    if (canonical !== window.location.hash) window.history.replaceState(null, '', canonical)
  }, [status, point])
  // 押注还没揭晓时，读数和结论都先藏起来；揭晓后自动放出。
  const hidingReadouts = quizzing && pendingBefore !== null
  const review = reviews.find((item) => item.id === (point?.id ?? ''))
  const splitCols = new Set(view?.matrix?.blocks?.cols ?? [])
  const splitRows = new Set(view?.matrix?.blocks?.rows ?? [])

  if (status.kind === 'loading') {
    return (
      <main className="lab course">
        <p className="lede">正在读内容包…</p>
      </main>
    )
  }

  if (status.kind === 'failed') {
    return (
      <main className="lab course">
        <a className="back" href="#/">
          ← 返回首页
        </a>
        <header className="lab-head">
          <p className="eyebrow">内容包读不出来</p>
          <h1>这份 JSON 没通过自检</h1>
          <p className="lede">{status.message}</p>
          <button type="button" className="course-btn" onClick={() => window.location.reload()}>
            重试
          </button>
        </header>
      </main>
    )
  }

  const pack = status.pack
  const shown = point
  const groups = groupPacks(status.entries)
  const failed = view?.failed ?? false
  const interaction = shown ? interactionOf(shown, pack.id) : null
  const dragKey = interaction?.kind === 'drag-marker' ? interaction.param : undefined
  const compareDefault = interaction?.kind === 'compare' ? Boolean(interaction.compareDefault) : false
  const compareOn = shown && compareState?.point === shown.id ? compareState.on : compareDefault
  const probe =
    shown && probeState?.point === shown.id
      ? { row: probeState.row, col: probeState.col }
      : null
  const selectedBit = shown && bitState?.point === shown.id ? bitState.index : null
  const sweeping = shown && sweepState?.point === shown.id ? sweepState.on : false
  const compareParams =
    compareOn && shown && interaction?.kind === 'compare' ? failPresetOf(shown) : null
  const compareView = compareParams && shown ? viewOfPoint(shown, compareParams) : null
  const bits =
    interaction?.kind === 'bit-flip' && view
      ? (view.series[0]?.points ?? []).slice(0, 64).map(([x, y]) => ({
          index: Math.round(x),
          value: y > 0 ? 1 : 0,
        }))
      : []
  const selected = selectedBit === null ? null : bits.find((one) => one.index === selectedBit) ?? null

  const startSweep = () => {
    if (!shown || sweeping) return
    const param = paramsOf(shown)[0]
    if (!param) return
    const id = shown.id
    const base = {
      ...(tuning && tuning.point === id ? tuning.params : defaultsOf(shown)),
    }
    const steps = 24
    let step = 0
    setSweepState({ point: id, on: true })
    if (sweepTimer.current !== null) window.clearInterval(sweepTimer.current)
    sweepTimer.current = window.setInterval(() => {
      step += 1
      const value = snapParam(param, param.min + (param.max - param.min) * (step / steps))
      const next = { ...base, [param.key]: value }
      setTuning({ point: id, params: next })
      syncAddress(id, next, altIndex)
      if (step >= steps) {
        if (sweepTimer.current !== null) window.clearInterval(sweepTimer.current)
        sweepTimer.current = null
        setSweepState({ point: id, on: false })
      }
    }, 45)
  }
  // 这一本里到点该复习的（越早到期越靠前）；没有记录就不显示入口。
  const dueHere = dueReviews(reviews, now()).filter((item) =>
    pack.points.some((candidate) => candidate.id === item.id),
  )
  // 全站到点的记录按课程分组：列表视图的复习队列用它，跨包也能直接跳。
  const mastery = masteryOf(reviews, now())
  const activity = recentActivity(reviews, now())
  const weekStart = startOfLocalDay(now()) - 6 * 24 * 60 * 60 * 1000
  const weekEnd = startOfLocalDay(now()) + 24 * 60 * 60 * 1000
  const weekAlt = altPresses(reviews, weekStart, weekEnd)
  const weekAltByPack = altByPack(reviews, weekStart, weekEnd)
  const topAlt = weekAltByPack.find((row) => row.alternate > 0)
  const topAltName = topAlt
    ? status.entries.find((item) => item.id === topAlt.pack)?.title ?? topAlt.pack
    : ''
  let altSummaryTail = '。'
  if (weekAlt.alternate === 0) altSummaryTail = '——同一屏也可以试试别的讲法。'
  else if (topAltName) altSummaryTail = `，最多的是「${topAltName}」。`
  const activityTotal = activity.reduce((sum, count) => sum + count, 0)
  const activityPeak = Math.max(1, ...activity)
  const dayMs = 24 * 60 * 60 * 1000
  const todayStart = startOfLocalDay(now())
  const pickedPresses =
    pickedDay === null
      ? []
      : pressedOn(reviews, todayStart - pickedDay * dayMs, todayStart - (pickedDay - 1) * dayMs)
  const pickedTotal = pickedPresses.reduce((sum, row) => sum + row.count, 0)
  const dueGroups = dueByPack(reviews, now(), reviewSort)
  const dueTotal = mastery.due
  const reviewCourses = dueGroups.map((group) => ({
    id: group.pack,
    title: status.entries.find((one) => one.id === group.pack)?.title ?? group.pack,
    count: group.records.length,
  }))
  const visibleGroups =
    reviewCourse === 'all'
      ? dueGroups
      : dueGroups.filter((group) => group.pack === reviewCourse)
  // 今天先做哪三屏：到点的优先，不够就补最不熟的。
  const skippedIds = skippedFrom(skipStack)
  const plan = planOf(reviews, now(), 3, skippedIds)
  const settle = plan[0] ? settleOf(plan[0], now()) : null
  const progresses = packProgress(reviews, now())
  const importPreview = pendingImport ? previewMerge(reviews, pendingImport.incoming) : []

  // 地址栏只写跟默认值不一样的参数：分享出去的链接短，刷新也能复原。
  const changedParams = (target: PackPoint, values: Record<string, number>) => {
    const defaults = defaultsOf(target)
    const out: Record<string, number> = {}
    for (const [key, value] of Object.entries(values)) {
      if (value !== defaults[key]) out[key] = value
    }
    return out
  }
  const syncAddress = (nextPoint: string, values: Record<string, number>, alt = 0) => {
    const target = pack.points.find((one) => one.id === nextPoint)
    const changed = target ? changedParams(target, values) : {}
    window.history.replaceState(null, '', packHash(pack.id, nextPoint, changed, alt))
    // 地址变了就顺手记一笔「上次看到哪」，接着看时连滑块与讲法一起复原。
    if (target) {
      writeProgress(window.localStorage, {
        pack: pack.id,
        id: nextPoint,
        title: target.title,
        at: now(),
        params: changed,
        ...(alt > 0 ? { alt } : {}),
      })
    }
  }
  // 换讲法：记住这一屏用第几种，并把它写进地址，复制链接/刷新能回到同一种讲法。
  const pickAlternate = (id: string, index: number) => {
    setAltPick({ id, index })
    syncAddress(id, params, index)
  }
  // 换点走同一条路：改地址、换选中、把视线带回题目。搜索框回车与点链接共用。
  const resetPrediction = () => {
    setPendingBefore(null)
    setLastGuess(null)
  }
  const openWithAlt = (id: string, alt: number, values: Record<string, number> = {}) => {
    setPointId(id)
    setAltPick(alt > 0 ? { id, index: alt } : null)
    syncAddress(id, values, alt)
    resetPrediction()
    backToStage()
  }
  const openPoint = (id: string) => openWithAlt(id, 0)
  // 复习队列里可能是别的包：本包就直接换点，别的包就改地址让路由重新加载。
  // R719：用 hash 赋值而不是 location.replace——后者会把当前这屏从历史里抹掉，
  // 用户点完跨包链接按「后退」会跳过原来那本教材。
  const goTo = (packId: string, id: string, alt = 0, values: Record<string, number> = {}) => {
    if (packId === pack.id) openWithAlt(id, alt, values)
    else window.location.assign(packHash(packId, id, values, alt))
  }
  // 押一个方向：拿拖动前记下的读数与现在的读数比，揭晓后立刻放出读数。
  // 同时把这一题记进复习队列：押对拉长间隔，押错回到 10 分钟档。
  const answer = (pick: Guess) => {
    const after = numberIn(firstReadout?.value)
    const verdict = judgeGuess(pick, pendingBefore, after)
    setLastGuess({ pick, verdict, before: pendingBefore, after })
    setPendingBefore(null)
    if (point) {
      const next = nextReview(
        reviews.find((item) => item.id === point.id),
        verdict === 'right',
        now(),
        point.id,
        pack.id,
        point.title,
        altIndex,
        point.alternates?.length ?? 0,
      )
      const merged = upsertReview(reviews, next)
      setReviews(merged)
      writeReviews(window.localStorage, merged)
    }
  }
  // 复制当前这屏的链接（含滑块参数）；剪贴板不可用（http 或旧浏览器）时退回提示框。
  const copyLink = async () => {
    const url = window.location.href
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('复制这个链接', url)
    }
  }
  const matched = matchPoints(pack.points, filter)

  return (
    <main className="lab course">
      <a className="back" href="#/">
        ← 返回首页
      </a>
      <header className="lab-head lab-head-compact">
        <p className="eyebrow">
          {pack.major ? `${pack.major} · ` : ''}
          {pack.course}
          {pack.textbook ? ` · ${pack.textbook}` : ''}
        </p>
        <h1>{pack.title}</h1>
        {resume && (resume.pack !== pack.id || resume.id !== (point?.id ?? '')) ? (
          <p className="resume-line">
            上次看到
            <button
              type="button"
              className="resume-link"
              onClick={() => goTo(resume.pack, resume.id, resume.alt ?? 0, resume.params ?? {})}
            >
              {resume.title}
            </button>
            ，可以接着看。
          </p>
        ) : null}
        <p className="lede">
          {pack.points.length} 个知识点，全部写在 JSON 里
          {pack.subtitle ? ` · ${pack.subtitle}` : ''}
        </p>
        <p className="pack-actions">
          <button
            type="button"
            onClick={() => {
              const text = pointsExchangeJson(pack, 'all')
              const blob = new Blob([text], { type: 'application/json' })
              const url = URL.createObjectURL(blob)
              const link = document.createElement('a')
              link.href = url
              link.download = `${pack.id}-points.json`
              link.click()
              URL.revokeObjectURL(url)
              noteStorage(`已导出 ${pack.points.length} 个知识点：${pack.id}-points.json`)
            }}
          >
            导出知识点包
          </button>
          <span className="pack-actions-hint">导出的是给人用的 JSON：对方在「添加文件」里选它，就会并进同名课包。</span>
        </p>
      </header>

      {plan.length > 0 ? (
        <section className="study-plan" aria-label="今天先做这三屏">
          <p className="study-plan-head">
            <strong>今天先做这三屏</strong>
            <span className="review-board-when">到点的先来，不够三屏就补最不熟的</span>
            <button
              type="button"
              className="review-board-sort"
              onClick={() => setSkipStack((prev) => pushSkip(prev, plan.map((record) => record.id)))}
              disabled={plan.length === 0}
            >
              换一把
            </button>
            <button
              type="button"
              className="review-board-sort"
              onClick={() => setSkipStack(popSkip)}
              disabled={skipStack.length === 0}
            >
              换回来
            </button>
            <button
              type="button"
              className="review-board-sort"
              onClick={() => setSkipStack(firstSkipOnly)}
              disabled={skipStack.length < 2}
            >
              回到最早那批
            </button>
            {skipStack.length > 0 ? (
              <span className="study-plan-skips">
                已换过 {skipStack.length} 把
                {skipStack.length >= 2 ? '，想从头看就点「回到最早那批」' : ''}
              </span>
            ) : null}
            {settle ? (
              <button
                type="button"
                className="study-settle"
                onClick={() => setSkipStack((prev) => pushSkip(prev, [settle.record.id]))}
              >
                过一阵再说 · {settle.days} 天后
              </button>
            ) : null}
          </p>
          <ol className="study-plan-list">
            {plan.map((record, index) => {
              const entry = status.entries.find((one) => one.id === record.pack)
              const altCount = planAltCount(
                record,
                pack.id,
                (id) => pack.points.find((one) => one.id === id)?.alternates?.length ?? 0,
              )
              const tryAlt = nextAlt(record.alt, altCount)
              return (
                <li key={record.id}>
                  <span className="study-plan-index">{index + 1}</span>
                  <a
                    href={packHash(record.pack ?? '', record.id, {}, tryAlt)}
                    onClick={(event) => {
                      event.preventDefault()
                      goTo(record.pack ?? '', record.id, tryAlt)
                    }}
                  >
                    {record.label ?? record.id}
                    {missedLastTime(record) ? (
                      <span className="review-board-miss">· 上次押错</span>
                    ) : null}
                  </a>
                  {record.alt ? (
                    <span className="review-board-alt">· 上次看第 {record.alt} 种讲法</span>
                  ) : null}
                  {tryAlt > 0 ? (
                    <span className="review-board-alt">· 这次换第 {tryAlt} 种试试</span>
                  ) : null}
                  <span className="study-plan-pack">{entry?.title ?? record.pack}</span>
                  {missedLastTime(record) ? (
                    <span className="study-plan-miss">上次押错</span>
                  ) : null}
                  <span className="study-plan-why">{planReason(record, now())}</span>
                  <span className="review-board-when">
                    {reviewLabel(record.due, now())}（{dateLabel(record.due, localeOf())}）
                  </span>
                </li>
              )
            })}
          </ol>
        </section>
      ) : skipStack.length > 0 ? (
        // R719：全跳过时计划区会整个消失，以前连「换回来」按钮也一起没了，
        // 用户当天被卡死（跳过批次还落了盘），空态却说「今天都押过一遍了」。
        <section className="study-plan" aria-label="换一把的恢复">
          <p className="study-plan-head">
            <strong>这 {skipStack.length} 把都换完了</strong>
            <span className="review-board-when">今天到点的屏是被换掉的，不是押过了</span>
            <button type="button" className="review-board-sort" onClick={() => setSkipStack(popSkip)}>
              换回来
            </button>
            <button
              type="button"
              className="review-board-sort"
              onClick={() => setSkipStack(firstSkipOnly)}
              disabled={skipStack.length < 2}
            >
              回到最早那批
            </button>
          </p>
          <p className="study-plan-empty">换回来接着押，或者从下面的复习队列里随便挑一屏。</p>
        </section>
      ) : reviews.length > 0 ? (
        <p className="study-plan-empty">
          今天都押过一遍了——明天再来，或者从下面的队列里随便挑一屏。
        </p>
      ) : null}

        {progresses.length > 0 ? (
          <section className="review-report" aria-label="学习报告">
            <p className="review-report-head">
              <b>学习报告</b>
              <span className="review-board-when">
                押过 {progresses.reduce((sum, row) => sum + row.total, 0)} 屏 · 稳{' '}
                {progresses.reduce((sum, row) => sum + row.mastered, 0)} 屏
              </span>
              <span className="review-report-week" title={`近 7 天押过 ${activityTotal} 次`}>
                {activity.map((count, index) => {
                  const daysAgo = activity.length - 1 - index
                  const label = daysAgo === 0 ? '今天' : `${daysAgo} 天前`
                  return (
                    <button
                      key={index}
                      type="button"
                      className={`review-week-bar${pickedDay === daysAgo ? ' is-picked' : ''}`}
                      style={{ height: `${4 + Math.round((count / activityPeak) * 10)}px` }}
                      aria-pressed={pickedDay === daysAgo}
                      aria-label={`${label} ${count} 次，点开看是哪几屏`}
                      onClick={() => setPickedDay(pickedDay === daysAgo ? null : daysAgo)}
                    />
                  )
                })}
              </span>
            </p>
            {weekAlt.total > 0 ? (
              <p className="review-report-alt">
                近 7 天押了 {weekAlt.total} 次，其中 {weekAlt.alternate} 次换着讲法看
                {altSummaryTail}
              </p>
            ) : null}
            {pickedDay !== null ? (
              <div className="review-day">
                <p className="review-day-head">
                  {pickedDay === 0 ? '今天' : `${pickedDay} 天前`}押过 {pickedTotal} 次
                  {pickedPresses.length > 0 ? `，共 ${pickedPresses.length} 屏` : ''}
                </p>
                {pickedPresses.length === 0 ? (
                  <p className="review-day-empty">那一天没有押过。</p>
                ) : (
                  <ul className="review-day-list">
                    {pickedPresses.map((row) => (
                      <li key={row.id}>
                        <a
                          href={packHash(row.pack ?? '', row.id, {}, row.alt ?? 0)}
                          onClick={() => goTo(row.pack ?? '', row.id, row.alt ?? 0)}
                        >
                          <span className="review-day-title">{row.label ?? row.id}</span>
                          <span className="review-day-pack">
                            {status.entries.find((one) => one.id === row.pack)?.title ?? row.pack}
                          </span>
                          <span className="review-day-count">×{row.count}</span>
                          {row.alt ? (
                            <span className="review-day-alt">第 {row.alt} 种讲法</span>
                          ) : null}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
            <ul className="review-report-list">
              {progresses.map((row) => {
                const entry = status.entries.find((item) => item.id === row.pack)
                const altRow = weekAltByPack.find((item) => item.pack === row.pack)
                return (
                  <li key={row.pack} className="review-report-row">
                    <span className="review-report-pack">{entry?.title ?? row.pack}</span>
                    <span className="review-report-bar" aria-hidden="true">
                      <i className="review-report-seg mastered" style={{ width: `${(row.mastered / row.total) * 100}%` }} />
                      <i className="review-report-seg learning" style={{ width: `${(row.learning / row.total) * 100}%` }} />
                      <i className="review-report-seg due" style={{ width: `${(row.due / row.total) * 100}%` }} />
                    </span>
                    <span className="review-report-count">
                      稳 {row.mastered} · 在学 {row.learning} · 到点 {row.due}
                    </span>
                    {altRow && altRow.alternate > 0 ? (
                      <span className="review-report-altcount">换讲法 {altRow.alternate} 次</span>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </section>
        ) : null}

      {dueTotal > 0 ? (
        <section className="review-board" aria-label="全站复习队列">
          <p className="review-board-head">
            全站该复习 <b>{dueTotal}</b> 个 · 在学 <b>{mastery.learning}</b> · 稳{' '}
            <b>{mastery.mastered}</b>
            <span className="review-board-backup">
              <button type="button" className="review-board-chip" onClick={downloadReviews}>
                导出进度
              </button>
              <label className="review-board-chip">
                导入进度
                <input
                  type="file"
                  accept="application/json,.json"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) importReviews(file)
                    event.target.value = ''
                  }}
                />
              </label>
            </span>
          </p>
          <p className="review-board-filter">
            <button
              type="button"
              className={'review-board-chip' + (reviewCourse === 'all' ? ' active' : '')}
              onClick={() => setReviewCourse('all')}
            >
              全部 {dueTotal}
            </button>
            {reviewCourses.map((course) => (
              <button
                key={course.id}
                type="button"
                className={'review-board-chip' + (reviewCourse === course.id ? ' active' : '')}
                onClick={() => setReviewCourse(course.id)}
              >
                {course.title} {course.count}
              </button>
            ))}
            <button
              type="button"
              className="review-board-sort"
              onClick={() => setReviewSort(reviewSort === 'due' ? 'streak' : 'due')}
            >
              {reviewSort === 'due' ? '按到期' : '按连对少'}
            </button>
          </p>
          <ul className="review-board-list">
            {visibleGroups.map((group) => {
              const entry = status.entries.find((one) => one.id === group.pack)
              return (
                <li key={group.pack} className="review-board-group">
                  <span className="review-board-pack">{entry?.title ?? group.pack}</span>
                  <span className="review-board-earliest">
                    最早 {reviewLabel(group.records[0].due, now())}
                  </span>
                  {group.records.slice(0, 3).map((record) => (
                    <a
                      key={record.id}
                      href={packHash(group.pack, record.id, {}, record.alt ?? 0)}
                      onClick={(event) => {
                        event.preventDefault()
                        goTo(group.pack, record.id, record.alt ?? 0)
                      }}
                    >
                      {record.label ?? record.id}
                      <span className="review-board-when">{reviewLabel(record.due, now())}</span>
                    </a>
                  ))}
                </li>
              )
            })}
          </ul>
          {visibleGroups.length === 0 ? (
            <p className="review-board-empty">这个课程暂时没有到点的屏。</p>
          ) : null}
        </section>
      ) : null}

      <nav className="pack-strip" aria-label="换一份教材">
        {status.entries.map((one) => (
          <a
            key={one.id}
            className={'pack-pill' + (one.id === pack.id ? ' active' : '')}
            href={'#/pack?id=' + one.id}
            onClick={(event) => {
              event.preventDefault()
              backToStage()
              window.location.hash = '#/pack?id=' + one.id
            }}
          >
            <span className="pack-pill-course">{one.course}</span>
            <span className="pack-pill-book">{one.textbook ?? one.title}</span>
            <span className="pack-pill-count">{one.points}</span>
          </a>
        ))}
      </nav>

      <button
        type="button"
        className="course-tree-toggle"
        aria-expanded={treeOpen}
        onClick={() => setTreeOpen((one) => !one)}
      >
        {treeOpen ? '收起书目与知识点' : `换教材 / 换知识点（${pack.points.length} 个点）`}
      </button>
      <div className={'pack-workbench' + (treeOpen ? ' is-open' : '')}>
      <div className={'course-tree-wrap' + (treeOpen ? ' open' : '')}>
      <nav className="course-tree" aria-label="课程与知识点">
        {groups.map((group) => (
          <div key={group.major}>
            <p className="course-major">{group.major}</p>
            {group.courses.map((course) => (
              <div key={`${group.major}-${course.course}`}>
                <p className="course-title">{course.course}</p>
                {course.packs.map((one) => (
                  <a
                    key={one.id}
                    className={`course-pack${one.id === pack.id ? ' active' : ''}`}
                    href={`#/pack?id=${one.id}`}
                    onClick={(event) => {
                      event.preventDefault()
                      window.location.hash = `#/pack?id=${one.id}`
                    }}
                  >
                    {one.title}
                    {one.textbook ? <span className="course-textbook">{one.textbook}</span> : null}
                  </a>
                ))}
              </div>
            ))}
          </div>
        ))}
        <div className="course-filter">
          <input
            className="course-filter-input"
            type="search"
            value={filter}
            aria-label="在这一本的知识点里搜标题、题目、结论、读数或参数"
            placeholder={`在 ${pack.points.length} 个知识点里搜标题、题目、结论`}
            onChange={(event) => setFilter(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              const first = matched[0]
              if (!first) return
              event.preventDefault()
              openPoint(first.id)
            }}
          />
          <p className="course-filter-count">
            {filter.trim() ? `${matched.length} / ${pack.points.length}` : `${pack.points.length} 个知识点`}
          </p>
        </div>
        {matched.length === 0 ? (
          <p className="course-note">标题、题目、结论、读数和参数里都没有「{filter.trim()}」。换个词，或者清空搜索看全部 {pack.points.length} 个。</p>
        ) : null}
        <p className="course-title">{pack.course} · 这一本里的知识点</p>
        {matched.map((item) => {
          const spec = interactionOf(item, pack.id)
          return (
            <a
              key={item.id}
              className={`course-item${item.id === shown?.id ? ' active' : ''}`}
              href={`#/pack?id=${pack.id}&kp=${item.id}`}
              onClick={(event) => {
                event.preventDefault()
                openPoint(item.id)
              }}
            >
              <span className="course-no">{item.no}</span>
              <span className="course-title">{item.title}</span>
              {item.id === shown?.id ? (
                <span className={`course-spec is-${spec.kind}`}>{spec.label}</span>
              ) : null}
            </a>
          )
        })}
      </nav>
      </div>

      {shown && view ? (
        <section className="course-main pane-enter" ref={stageRef}>
          <p className="course-question">{shown.question}</p>
          {interaction ? (
            <p className="interaction-hint">
              <span className="interaction-badge">{interaction.label}</span>
              {interaction.hint}
            </p>
          ) : null}
          {point?.origin && originLabel(point.origin) ? (
            <p className="course-origin">出自 {originLabel(point.origin)}</p>
          ) : null}

          {shown.alternates && shown.alternates.length > 0 ? (
            <div className="course-alternates" role="tablist" aria-label="这一屏的几种讲法">
              <button
                type="button"
                role="tab"
                aria-selected={altIndex === 0}
                className={`course-alternate${altIndex === 0 ? ' is-active' : ''}`}
                onClick={() => pickAlternate(shown.id, 0)}
              >
                主读数
              </button>
              {shown.alternates.map((alt, index) => (
                <button
                  key={alt.title}
                  type="button"
                  role="tab"
                  aria-selected={altIndex === index + 1}
                  className={`course-alternate${altIndex === index + 1 ? ' is-active' : ''}`}
                  onClick={() => pickAlternate(shown.id, index + 1)}
                >
                  {alt.title}
                </button>
              ))}
            </div>
          ) : null}

          <div className="course-presets">
            <button
              type="button"
              className={`course-preset${!failed ? ' is-active' : ''}`}
              onClick={() => {
                const next = defaultsOf(shown)
                setTuning({ point: shown.id, params: next })
                syncAddress(shown.id, next, altIndex)
                resetPrediction()
              }}
            >
              回到默认
            </button>
            <button
              type="button"
              className={`course-preset${failed ? ' is-active' : ''}`}
              onClick={() => {
                const next = failPresetOf(shown)
                setTuning({ point: shown.id, params: next })
                syncAddress(shown.id, next, altIndex)
                resetPrediction()
              }}
            >
              让它失效
            </button>
            {interaction?.kind === 'compare' ? (
              <button
                type="button"
                className={`course-preset${compareOn ? ' is-active' : ''}`}
                onClick={() => setCompareState({ point: shown.id, on: !compareOn })}
              >
                {compareOn ? '对照档：开' : '对照档：关'}
              </button>
            ) : null}
            {interaction?.kind === 'sweep' ? (
              <button
                type="button"
                className={`course-preset${sweeping ? ' is-active' : ''}`}
                onClick={startSweep}
                disabled={sweeping}
              >
                {sweeping ? '正在扫…' : '自动扫一遍'}
              </button>
            ) : null}
            <button
              type="button"
              className={`course-preset${quizzing ? ' is-active' : ''}`}
              onClick={() => {
                setQuizzing(!quizzing)
                resetPrediction()
              }}
            >
              {quizzing ? '预测模式：开' : '预测模式：关'}
            </button>
            <button type="button" className="course-preset" onClick={() => void copyLink()}>
              {copied ? '已复制' : '复制本屏链接'}
            </button>
            <a
              className="course-preset"
              href={`#/lesson?id=${encodeURIComponent(pack.id)}&kp=${encodeURIComponent(shown.id)}`}
            >
              课堂模式
            </a>
            {dueHere.length > 0 ? (
              <button
                type="button"
                className="course-preset review-chip"
                onClick={() => openPoint(dueHere[0].id)}
              >
                该复习 {dueHere.length} 个
              </button>
            ) : null}
          </div>

          <div className="course-params">
            {paramsOf(shown).map((param) => {
              const value = params[param.key] ?? param.default
              if (param.key === dragKey) {
                return (
                  <div className="control control-drag" key={param.key}>
                    <span className="control-label">
                      {param.label}
                      <b>
                        {value}
                        {param.unit ? ` ${param.unit}` : ''}
                      </b>
                    </span>
                    <span className="control-hint">在图上左右拖竖线</span>
                  </div>
                )
              }
              return (
                <label className="control" key={param.key}>
                  <span className="control-label">
                    {param.label}
                    <b>
                      {value}
                      {param.unit ? ` ${param.unit}` : ''}
                    </b>
                  </span>
                  <input
                    type="range"
                    min={param.min}
                    max={param.max}
                    step={param.step}
                    value={value}
                    onChange={(event) => {
                      const next = {
                        ...(tuning && tuning.point === shown.id ? tuning.params : defaultsOf(shown)),
                        [param.key]: Number(event.target.value),
                      }
                      setTuning({ point: shown.id, params: next })
                      syncAddress(shown.id, next, altIndex)
                      if (quizzing) {
                        setPendingBefore(numberIn(firstReadout?.value))
                        setLastGuess(null)
                      }
                    }}
                  />
                </label>
              )
            })}
          </div>

          {bits.length > 0 ? (
            <div className="bit-strip" role="group" aria-label="这一屏的序列位">
              {bits.map((bit) => (
                <button
                  key={bit.index}
                  type="button"
                  className={`bit-cell${selectedBit === bit.index ? ' is-active' : ''}`}
                  onClick={() => setBitState({ point: shown.id, index: bit.index })}
                  aria-label={`第 ${bit.index + 1} 位，值 ${bit.value}`}
                >
                  {bit.value}
                </button>
              ))}
            </div>
          ) : null}
          {selected ? (
            <p className="bit-note">
              第 {selected.index + 1} 位 = {selected.value}；点别的位，或者改上面的初态/抽头再看整条序列。
            </p>
          ) : null}

          <div className={compareView ? 'course-chart-wrap course-chart-compare' : 'course-chart-wrap'}>
          <div
            className={
              view.matrix && seriesOfView(view).length > 0 ? 'course-chart course-figure-stack' : 'course-chart'
            }
          >
            {seriesOfView(view).length > 0 ? (
              <CourseChart
                series={seriesOfView(view)}
                xLabel={shown.figure.xLabel}
                yLabel={shown.figure.yLabel}
                logX={shown.figure.logX}
                logY={shown.figure.logY}
                bars={shown.figure.bars}
                xTicks={shown.figure.xTicks}
                labels={view.labels}
                series2={view.series2}
        yLabel2={view.yLabel2}
        markerX={view.markerX}
                onPickX={
                  dragKey
                    ? (value) => {
                        const param = shown.params.find((one) => one.key === dragKey)
                        if (!param) return
                        const next = {
                          ...(tuning && tuning.point === shown.id ? tuning.params : defaultsOf(shown)),
                          [dragKey]: snapParam(param, value),
                        }
                        setTuning({ point: shown.id, params: next })
                        syncAddress(shown.id, next, altIndex)
                      }
                    : undefined
                }
                label={`${shown.title}：${shown.figure.yLabel} 随 ${shown.figure.xLabel} 变化${
                  seriesOfView(view).length > 0
                    ? `，曲线为 ${seriesOfView(view).map((one) => one.name).join('、')}`
                    : ''
                }${failed ? '；当前处于「让它失效」档，读数已标红' : ''}`}
              />
            ) : null}
            {view.matrix ? (
              <>
              <table className="course-matrix" aria-label={`${shown.title} 的表格`}>
                <thead>
                  <tr>
                    <th scope="col">{view.matrix.yLabel ?? ''}</th>
                    {view.matrix.xLabels.map((label, col) => (
                      <th scope="col" key={label} className={splitCols.has(col) ? 'split-l' : undefined}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.matrix.yLabels.map((rowLabel, row) => (
                    <tr key={rowLabel}>
                      <th scope="row" className={splitRows.has(row) ? 'split-t' : undefined}>
                        {rowLabel}
                      </th>
                      {view.matrix!.xLabels.map((colLabel, col) => {
                        const value = view.matrix!.cells[row * view.matrix!.xLabels.length + col]
                        return (
                          <td
                            key={colLabel}
                            className={
                              [
                                splitCols.has(col) ? 'split-l' : '',
                                splitRows.has(row) ? 'split-t' : '',
                                probe?.col === col ? 'probe-col' : '',
                                probe?.row === row ? 'probe-row' : '',
                                probe?.col === col && probe?.row === row ? 'probe-cell' : '',
                              ]
                                .filter(Boolean)
                                .join(' ') || undefined
                            }
                            onPointerEnter={() => setProbeState({ point: shown.id, row, col })}
                            onClick={() => setProbeState({ point: shown.id, row, col })}
                          >
                            {Number.isFinite(value) ? value.toFixed(view.matrix!.digits ?? 0) : '—'}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {probe ? (
                <p className="matrix-probe-note">
                  {view.matrix.xLabels[probe.col]} · {view.matrix.yLabels[probe.row]}：
                  {Number.isFinite(
                    view.matrix.cells[probe.row * view.matrix.xLabels.length + probe.col],
                  )
                    ? view.matrix.cells[probe.row * view.matrix.xLabels.length + probe.col].toFixed(
                        view.matrix.digits ?? 0,
                      )
                    : '—'}
                </p>
              ) : null}
              </>
            ) : null}
          </div>

          {compareView ? (
            <div className="course-compare">
              <p className="course-compare-label">对照档：让它失效</p>
              <CourseChart
                series={compareView.series}
                xLabel={shown.figure.xLabel}
                yLabel={shown.figure.yLabel}
                logX={shown.figure.logX}
                logY={shown.figure.logY}
                bars={shown.figure.bars}
                xTicks={shown.figure.xTicks}
                labels={compareView.labels}
                series2={compareView.series2}
                yLabel2={compareView.yLabel2}
                markerX={compareView.markerX}
                label={`${shown.title} 的对照档：让它失效`}
              />
              {shown.fail ? <p className="course-compare-note">{shown.fail.note}</p> : null}
            </div>
          ) : null}
          </div>

          {quizzing ? (
            <div className="predict">
              {!lastGuess && pendingBefore === null ? (
                <p className="predict-hint">预测模式开着：先拖一下滑块，再押读数会往哪走。</p>
              ) : null}
              {!lastGuess && pendingBefore !== null && firstReadout ? (
                <>
                  <p className="predict-question">{predictPrompt(firstReadout.label)}</p>
                  <div className="predict-choices">
                    <button type="button" className="chip" onClick={() => answer('up')}>
                      会变大 ↑
                    </button>
                    <button type="button" className="chip" onClick={() => answer('down')}>
                      会变小 ↓
                    </button>
                  </div>
                </>
              ) : null}
              {lastGuess ? (
                <p className={`predict-result ${lastGuess.verdict}`} role="status">
                  {verdictText(lastGuess.verdict, lastGuess.before, lastGuess.after)}
                  {firstReadout ? (
                    <span className="predict-now">
                      {' '}现在：{firstReadout.label} = {firstReadout.value}
                    </span>
                  ) : null}
                </p>
              ) : null}
              {lastGuess && review ? (
                <p className="review-note">
                下次复习：{reviewLabel(review.due, now())}（{dateLabel(review.due, localeOf())}）
              </p>
              ) : null}
            </div>
          ) : null}

          {hidingReadouts ? (
            <p className="predict-hint">读数先收起来——押完再看。</p>
          ) : (
            <>
          <div className="readouts course-readouts">
            {view.readouts.map((readout, index) => (
              <div
                key={`${readout.label}-${index}`}
                className={`readout${readout.warn ? ' warn' : ''}${readout.answer ? ' answer' : ''}`}
                style={{ borderLeftColor: SERIES_COLORS[index % SERIES_COLORS.length] }}
              >
                <div className="readout-head">{readout.label}</div>
                <p className="readout-value">{readout.value}</p>
                <ReadoutHint hint={readout.hint} />
              </div>
            ))}
          </div>

          {view.theory ? (
            <section className="pack-theory" aria-label="理论要点">
              <h3>理论要点</h3>
              <dl>
                <div>
                  <dt>定义</dt>
                  <dd>{view.theory.definition}</dd>
                </div>
                {view.theory.formula ? (
                  <div>
                    <dt>公式</dt>
                    <dd>{view.theory.formula}</dd>
                  </div>
                ) : null}
                {view.theory.magnitude ? (
                  <div>
                    <dt>量级</dt>
                    <dd>{view.theory.magnitude}</dd>
                  </div>
                ) : null}
              </dl>
            </section>
          ) : null}

          {view.hardware ? (
            <section className="pack-theory pack-hardware" aria-label="硬件落点">
              <h3>硬件落点</h3>
              <dl>
                <div>
                  <dt>约束</dt>
                  <dd>{view.hardware.constraint}</dd>
                </div>
                {(view.hardware.figures ?? []).length > 0 ? (
                  <div>
                    <dt>量级</dt>
                    <dd>{(view.hardware.figures ?? []).join("；")}</dd>
                  </div>
                ) : null}
              </dl>
            </section>
          ) : null}

          {(view.handsOn ?? []).length > 0 ? (
            <section className="hands-on" aria-label="动手试试">
              <h3>动手试试</h3>
              <ul>
                {(view.handsOn ?? []).map((line) => {
                  const jump = handsOnJump(line, shown.params)
                  return (
                    <li key={line}>
                      <button
                        type="button"
                        disabled={!jump}
                        aria-label={jump ? `照着做：${line}` : handsOnText(line, shown.params)}
                        onClick={() => {
                          if (!jump) return
                          const next = {
                            ...(tuning && tuning.point === shown.id ? tuning.params : defaultsOf(shown)),
                            [jump.key]: jump.value,
                          }
                          setTuning({ point: shown.id, params: next })
                          syncAddress(shown.id, next, altIndex)
                        }}
                      >
                        {handsOnText(line, shown.params)}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}

          {(shown.tradeoffs ?? []).length > 0 ? (
            <details className="pack-tradeoffs">
              <summary>作者取舍：为什么这样画</summary>
              <ul>
                {(shown.tradeoffs ?? []).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </details>
          ) : null}

          <section className={`course-conclusion${view.failed ? ' failed' : ''}`}>
            <p>{view.conclusion}</p>
            {view.failed && shown.fail ? <p className="course-evidence">{shown.fail.note}</p> : null}
          </section>
            </>
          )}

          <PackChallenge pack={pack} />

          <div className="course-actions">
            <a className="course-btn" href="#/course">
              换一门课看老内容
            </a>
            <a className="course-btn ghost" href="#/">
              回首页
            </a>
          </div>
        </section>
      ) : null}
      </div>
      {pendingImport ? (
        <div className="import-dialog" role="dialog" aria-label="导入复习记录">
          <div className="import-dialog-head">
            <b>导入复习记录</b>
            <span>
              新增 {pendingImport.summary.added} · 更新 {pendingImport.summary.updated} · 保留{' '}
              {pendingImport.summary.kept}
            </span>
            {pendingImport.skips.length > 0 ? (
              <span className="import-dialog-skips">
                另带 {pendingImport.skips.length} 把今天的跳过批次
              </span>
            ) : null}
          </div>
          <ul className="import-dialog-list">
            {importPreview.slice(0, 12).map((row) => (
              <li key={row.id}>
                <span className="import-dialog-title">{row.label ?? row.id}</span>
                <span className="import-dialog-delta">
                  {row.before === null ? '新' : `连对 ${row.before} → ${row.after}`}
                  {row.action === 'keep' ? '（保留现有）' : ''}
                </span>
              </li>
            ))}
          </ul>
          {importPreview.length > 12 ? (
            <p className="import-dialog-more">还有 {importPreview.length - 12} 条没展开。</p>
          ) : null}
          <div className="import-dialog-actions">
            <button type="button" className="course-btn" onClick={confirmImport}>
              确认导入
            </button>
            <button type="button" className="course-btn ghost" onClick={() => setPendingImport(null)}>
              取消
            </button>
          </div>
        </div>
      ) : null}
    </main>
  )
}

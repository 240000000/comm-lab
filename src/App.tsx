import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import './App.css'
import { currentRoute, type Route } from './router'
import { AssistantDock } from "./labs/AssistantDock.tsx";
import { Pet } from "./labs/Pet.tsx";
import { GlossaryDock } from "./labs/GlossaryDock.tsx";
// 七个页面各走各包：首页只加载壳与它自己，进哪一页才拉那一页的算法与留白。
// 之前八个 return 全是静态 import，首屏把课程、OFDM、答题全都一起下载了。
const QamPage = lazy(() => import('./labs/QamPage').then((m) => ({ default: m.QamPage })))
const ConvPage = lazy(() => import('./labs/ConvPage').then((m) => ({ default: m.ConvPage })))
const OfdmPage = lazy(() => import('./labs/OfdmPage').then((m) => ({ default: m.OfdmPage })))
const MissionPage = lazy(() => import('./labs/MissionPage').then((m) => ({ default: m.MissionPage })))
const CoursePage = lazy(() => import('./labs/CoursePage').then((m) => ({ default: m.CoursePage })))
const SolvePage = lazy(() => import('./labs/SolvePage'))
const LimitsPage = lazy(() => import('./labs/LimitsPage').then((m) => ({ default: m.LimitsPage })))
// 内容包页单独一块：它只读 JSON + 通用引擎，不进主包。
const PackPage = lazy(() => import('./labs/PackPage').then((m) => ({ default: m.PackPage })))
const PathPage = lazy(() => import('./labs/PathPage').then((m) => ({ default: m.PathPage })))
const CalendarPage = lazy(() => import('./labs/CalendarPage').then((m) => ({ default: m.CalendarPage })))
const CounterexamplePage = lazy(() =>
  import('./labs/CounterexamplePage').then((m) => ({ default: m.CounterexamplePage })),
)
const ReviewPage = lazy(() => import('./labs/ReviewPage').then((m) => ({ default: m.ReviewPage })))
const SearchPage = lazy(() => import('./labs/SearchPage').then((m) => ({ default: m.SearchPage })))
const LessonPage = lazy(() => import('./labs/LessonPage').then((m) => ({ default: m.LessonPage })))
const ReportPage = lazy(() => import('./labs/ReportPage').then((m) => ({ default: m.ReportPage })))
const ProjectPage = lazy(() => import('./labs/ProjectPage').then((m) => ({ default: m.ProjectPage })))
const ArcadePage = lazy(() => import('./labs/ArcadePage').then((m) => ({ default: m.ArcadePage })))
const SiegePage = lazy(() => import('./labs/SiegePage').then((m) => ({ default: m.SiegePage })))
import { HomeBackdrop } from './labs/HomeBackdrop'
import { HomeParticles } from './labs/HomeParticles'
import { PackShelf } from './labs/PackShelf'
import { ShortFilm } from './labs/ShortFilm'
import { bookById, nextBookId } from './course/shelf'
import {
  clearAllPdfs,
  clearPdf,
  getShelf,
  hydrate,
  importBook,
  markPdfSaved,
  noteStorage,
  removeBookById,
  removeImportedBooks,
  setActive,
  setKeepPdf,
  useShelf,
} from './course/shelfStore'
import { readBookFile, type BookImportState } from './labs/bookImport'
import { saveOriginalPdf } from './labs/bookStorage'
import { ShelfPanel } from './labs/ShelfPanel'
import { classifyImport } from './content/import-kind'
import { MAX_TEXT_BYTES, TOO_LARGE_TEXT_MESSAGE, bookFromText } from './labs/textBookImport'
import { parseExchange } from './content/exchange'
import { validatePack } from './content/schema'
import { bookSectionsForModel, chapterTitleOf, draftPackFromBook } from './content/draftFromBook'
import { bookNeedsOcr, ocrBookForModel } from './content/ocr-book'
import { LOCAL_PACK_PATH, getLocalPack, listLocalPacks, saveLocalPack } from './content/localPacks'
import { loadManifest, loadPack } from './content/packs'
import { importPointsBundle, pointsBundleOf } from './content/pack-import'
import { ModulePanel } from './labs/ModulePanel'

type StepArtKind = 'book' | 'camera' | 'slider'

// 三分钟路径的小图：纯内联 SVG，跟着页面走，不额外请求资源。
function StepArt({ kind }: { kind: StepArtKind }) {
  const common = { width: 56, height: 44, viewBox: '0 0 56 44', 'aria-hidden': true as const }
  if (kind === 'book') {
    return (
      <svg {...common} className="path-art">
        <rect x="8" y="6" width="34" height="32" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M25 6v32" stroke="currentColor" strokeWidth="1.2" opacity="0.55" />
        <path d="M13 14h8M13 20h8M30 14h8M30 20h8" stroke="currentColor" strokeWidth="1.2" opacity="0.75" />
        <path d="M42 30l7 5-7 5z" fill="currentColor" opacity="0.8" />
      </svg>
    )
  }
  if (kind === 'camera') {
    return (
      <svg {...common} className="path-art">
        <rect x="7" y="12" width="34" height="24" rx="4" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="24" cy="24" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M17 12l3-4h8l3 4" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M44 20v10" stroke="currentColor" strokeWidth="1.4" opacity="0.7" />
      </svg>
    )
  }
  return (
    <svg {...common} className="path-art">
      <path d="M6 26c6-14 12 14 18 0s12 10 18-4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M6 34h44" stroke="currentColor" strokeWidth="1.2" opacity="0.5" />
      <circle cx="36" cy="22" r="3.2" fill="currentColor" />
      <path d="M36 8v9" stroke="currentColor" strokeWidth="1.4" opacity="0.7" />
    </svg>
  )
}

function CardArt({ kind }: { kind: string }) {
  const common = { viewBox: '0 0 120 36', className: 'card-art', 'aria-hidden': true }
  if (kind === 'course') {
    return (
      <svg {...common}>
        <path d="M8 8h44v22H8zM68 8h44v22H68z" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M52 8c4 2 8 2 16 0M52 30c4-2 8-2 16 0" fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".6" />
        <path d="M16 15h28M16 21h22M76 15h28M76 21h20" stroke="currentColor" strokeWidth="1.1" opacity=".55" />
      </svg>
    )
  }
  if (kind === 'solve') {
    return (
      <svg {...common}>
        <rect x="28" y="8" width="64" height="22" rx="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="60" cy="19" r="7" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="60" cy="19" r="2.4" fill="currentColor" />
        <path d="M28 14h-8v10h8" fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".65" />
      </svg>
    )
  }
  if (kind === 'qam') {
    return (
      <svg {...common}>
        <line x1="60" y1="4" x2="60" y2="32" stroke="currentColor" strokeWidth="1" opacity=".35" />
        <line x1="26" y1="18" x2="94" y2="18" stroke="currentColor" strokeWidth="1" opacity=".35" />
        {[[44,10],[44,26],[60,10],[60,26],[76,10],[76,26],[60,18]].map(([x,y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="2.6" fill="currentColor" />
        ))}
      </svg>
    )
  }
  if (kind === 'conv') {
    return (
      <svg {...common}>
        <path d="M8 8h26l26 20h26M8 28h26l26-20h26" fill="none" stroke="currentColor" strokeWidth="1.3" />
        {[[8,8],[34,8],[60,28],[86,28],[8,28],[34,28],[60,8],[86,8]].map(([x,y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="currentColor" />
        ))}
      </svg>
    )
  }
  if (kind === 'ofdm') {
    return (
      <svg {...common}>
        {[24,38,52,66,80,94].map((x, index) => (
          <line key={x} x1={x} y1="30" x2={x} y2={8 + (index % 3) * 5} stroke="currentColor" strokeWidth="1.4" opacity={0.5 + index * 0.07} />
        ))}
        <path d="M8 30h104" stroke="currentColor" strokeWidth="1" opacity=".4" />
      </svg>
    )
  }
  if (kind === 'mission') {
    return (
      <svg {...common}>
        <circle cx="60" cy="18" r="13" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="60" cy="18" r="6" fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".65" />
        <path d="M53 18l5 5 9-10" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    )
  }
  if (kind === 'arcade') {
    return (
      <svg {...common}>
        {[20, 44, 68, 92].map((x, index) => (
          <rect key={x} x={x} y={8 + index * 2} width="16" height={16 - index * 2} rx="3" fill="none" stroke="currentColor" strokeWidth="1.3" opacity={0.5 + index * 0.12} />
        ))}
        <path d="M20 30h88" stroke="currentColor" strokeWidth="1" opacity=".4" />
        <path d="M60 4l1.6 3.4L65 9l-3.4 1.6L60 14l-1.6-3.4L55 9l3.4-1.6z" fill="currentColor" />
      </svg>
    )
  }
  if (kind === 'siege') {
    return (
      <svg {...common}>
        <path d="M14 28c14 0 14-14 28-14s14 14 28 14 14-10 28-10" fill="none" stroke="currentColor" strokeWidth="1.4" opacity=".55" strokeDasharray="3 3" />
        {[24, 56, 88].map((x) => (
          <g key={x}>
            <path d={`M${x} 20l6-9 6 9v10h-12z`} fill="none" stroke="currentColor" strokeWidth="1.3" />
            <circle cx={x + 6} cy="16" r="2" fill="currentColor" />
          </g>
        ))}
        <path d="M60 4l1.6 3.4L65 9l-3.4 1.6L60 14l-1.6-3.4L55 9l3.4-1.6z" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <path d="M12 26c10-18 18 4 28-4s16 8 26 0 20 2 30-4" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

const modules = [
  {
    id: 'course',
    tag: '课程视图',
    name: '课程视图（13 章）',
    desc: '13 章逐章可交互，每章两个命名档位共 26 个入口；导入课本后左右同屏看书，目录与正文都对得回原页',
    href: '#/course',
  },
  {
    id: 'solve',
    tag: '答题模式',
    name: '答题模式',
    desc: '上传题目截图，接了模型就把原图交给模型作答，没接模型时本机识别、内置题库演示',
    href: '#/solve',
  },
  {
    id: 'qam',
    tag: '实验台',
    name: 'QAM 星座实验台',
    desc: '四档阶数（BPSK / QPSK / 16QAM / 64QAM）的星座与噪声云、EVM 与误符号率实时读数',
    href: '#/qam',
  },
  {
    id: 'conv',
    tag: '实验台',
    name: '卷积码与 Viterbi',
    desc: '短序列四行对照、硬判决与软判决两套译码器、三条线的误码对比',
    href: '#/conv',
  },
  {
    id: 'ofdm',
    tag: '实验台',
    name: 'OFDM 时频链路',
    desc: '两径信道、循环前缀长度可拖，看 CP 之外的延时怎么把子载波上的点推出方框',
    href: '#/ofdm',
  },
  {
    id: 'mission',
    tag: '任务模式',
    name: '任务模式',
    desc: '五道小题，答案都落在前三个实验台上：读一个数、看一个现象、数几位错、答概念、选方案',
    href: '#/mission',
  },
  {
    id: 'arcade',
    tag: '十三章闯关',
    name: '十三章闯关小游戏',
    desc: '词表把八本书 780 屏归到 13 章，每章 6 道从内容现算的混合题，连击计分、通关授星，答完直达那一屏',
    href: '#/arcade',
  },
  {
    id: 'siege',
    tag: '剧情塔防',
    name: '熵潮 · 灯塔防线',
    desc: '三幕剧情 + 13 章战役：780 屏现算成六类知识塔，克制环、协同光环、四种技能与知识检定，守住相干核心',
    href: '#/siege',
  },
]

/**
 * 地址里带 ?embed=1 是答题模式右栏的 iframe：那种形态不挂助教，免得挡住一屏实验。
 *
 * 参数在 hash 里（`#/course?no=12&embed=1`），`location.search` 永远是空的——
 * 只看 search 会让 iframe 里也挂出一个助教，和答题页自己的那个并排出现。
 */
function isEmbed(): boolean {
  const query = window.location.hash.split("?")[1] ?? "";
  if (new URLSearchParams(query).get("embed") === "1") return true;
  return new URLSearchParams(window.location.search).get("embed") === "1";
}

/**
 * 每个页面共用的一层壳。
 *
 * 助教小窗挂在这一层、而不是挂在某个页面里——所以切到哪一页它都在，
 * 收起态的位置也跨页面保持一致（位置存在 localStorage 里）。
 */
function PageShell({ children }: { children: ReactNode }) {
  const [embed] = useState(() => isEmbed());
  const route = currentRoute();
  return (
    <>
      <Suspense fallback={<p className="route-loading">正在装这一页…</p>}>{children}</Suspense>
      {embed ? null : (
        <>
          {route === 'home' ? <Pet /> : null}
          <GlossaryDock />
          <AssistantDock />
        </>
      )}
    </>
  );
}

export default function App() {
  const [route, setRoute] = useState<Route>(currentRoute)
  const [hash, setHash] = useState(() => window.location.hash)
  // 首页两种模式：默认模式就是原来那四张卡，扩展模式放教材导入与功能模块表。
  // 进课程视图的唯一入口是书架上的某本书：点它就把那本设为当前书并跳过去。
  // 只活在组件里，不写 hash——冻结期不动路由，URL 记不住模式。
  const [homeMode, setHomeMode] = useState<'default' | 'extra'>('default')
  // 书架是模块级状态（shelfStore）：这一页与课程视图读同一份，落盘在 IndexedDB。
  const shelf = useShelf()
  const activeBook = bookById(shelf.books, shelf.activeId)
  const [importState, setImportState] = useState<BookImportState>({ status: 'idle' })
  // 正在往本机存原文件的文件名；存的过程可能几秒，面板要显示出来。
  const [savingName, setSavingName] = useState<string | null>(null)
  // R730：一键全自动是可选增强，默认关——没配模型端点时项目照旧离线可用。
  // 勾上才把文字稿正文发到配置的端点；整条模型链动态加载，不进首屏包。
  const [llmAuto, setLlmAuto] = useState(false)
  const [llmNote, setLlmNote] = useState<string | null>(null)
  // R732：模型还在答的时候挡住下一次导入；llmBusy 给书架面板禁用文件入口。
  const [llmBusy, setLlmBusy] = useState(false)
  const llmBusyRef = useRef(false)

  // 挂载时读一次本机书架。读完之前面板说「正在读取」，课程视图照旧用默认那本渲染。
  useEffect(() => {
    void hydrate()
  }, [])

  // 点书架上的书：先把它设为当前书，再跳课程视图。
  // 路由是手写 hash，改 location.hash 会触发 hashchange，上面的监听会重渲染。
  const enterCourse = (id: string) => {
    setActive(id)
    window.location.hash = '#/course'
  }

  // 选完文件就地变成一本书：解析成功才进书架并切过去，失败只说人话，书架不动。
  // 目录先落盘，原文件按开关与空间另存——存不下不影响这一轮用这本书。
  // 课包与知识点包走这条路：先认点级交换文件——
  // 同名课包在就并进去，不在就单独成一本；都不是就按整包解析。
  // 没通过校验就原样停下——不能先存进去再让人在选课页才发现它是坏的。
  const importPackFile = async (file: File) => {
    setImportState({ status: 'parsing', fileName: file.name })
    try {
      const text = await file.text()
      const bundle = pointsBundleOf(text)
      if (bundle) {
        const entries = [...(await listLocalPacks()), ...(await loadManifest())]
        const target = entries.find((entry) => entry.id === bundle.source.packId) ?? null
        const base = target
          ? await (target.path === LOCAL_PACK_PATH ? getLocalPack(target.id) : loadPack(target))
          : null
        let outcome
        try {
          outcome = importPointsBundle(bundle, base)
        } catch (error) {
          setImportState({
            status: 'failed',
            fileName: file.name,
            message: `${error instanceof Error ? error.message : String(error)}（浏览器里不替你做 --force 覆盖，请用命令行导入）`,
          })
          return
        }
        const { pack, plan } = outcome
        if (plan && plan.added + plan.replaced === 0) {
          setImportState({ status: 'idle' })
          noteStorage(`这份知识点包里的 ${plan.unchanged} 个点都在「${pack.title}」里了，没有要并的`)
          window.location.hash = `#/pack?id=${encodeURIComponent(pack.id)}`
          return
        }
        const problems = validatePack(pack)
        if (problems.length > 0) {
          setImportState({
            status: 'failed',
            fileName: file.name,
            message: `知识点包有 ${problems.length} 处没过校验，第一条：${problems[0]}`,
          })
          return
        }
        const saved = await saveLocalPack(pack)
        if (!saved) {
          setImportState({ status: 'failed', fileName: file.name, message: '这台机器的浏览器没让存（可能是隐私模式）' })
          return
        }
        setImportState({ status: 'idle' })
        noteStorage(
          plan
            ? `知识点包已并入「${pack.title}」：新增 ${plan.added} 个、替换 ${plan.replaced} 个、未变 ${plan.unchanged} 个`
            : `知识点包已成一本新课：${pack.title} · ${pack.points.length} 个知识点`,
        )
        window.location.hash = `#/pack?id=${encodeURIComponent(pack.id)}`
        return
      }
      const { pack, warnings } = parseExchange(text)
      const problems = validatePack(pack)
      if (problems.length > 0) {
        setImportState({
          status: 'failed',
          fileName: file.name,
          message: `课包有 ${problems.length} 处没过校验，第一条：${problems[0]}`,
        })
        return
      }
      const saved = await saveLocalPack(pack)
      if (!saved) {
        setImportState({ status: 'failed', fileName: file.name, message: '这台机器的浏览器没让存（可能是隐私模式）' })
        return
      }
      setImportState({ status: 'idle' })
      noteStorage(
        `课包已存本机：${pack.title} · ${pack.points.length} 个知识点` +
          (warnings.length > 0 ? `（${warnings[0]}）` : ''),
      )
      window.location.hash = `#/pack?id=${encodeURIComponent(pack.id)}`
    } catch (error) {
      setImportState({
        status: 'failed',
        fileName: file.name,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  // R732：一键全自动的唯一入口——文字稿与带正文的课本都走这里。
  // 同一时间只放一单；模型没答完时 llmBusy 为 true，书架面板的文件入口跟着禁用。
  const runLlm = async (
    args: {
      text?: string
      sections?: { title: string; text: string }[]
      bookId: string
      bookTitle: string
      chapters: string[]
    },
    waiting: string,
  ): Promise<{ ok: boolean; message: string }> => {
    if (llmBusyRef.current) return { ok: false, message: '上一份还在让模型读，等它答完再导入。' }
    llmBusyRef.current = true
    setLlmBusy(true)
    setLlmNote(waiting)
    try {
      const { generateFromText } = await import('./content/llm-browser')
      const result = await generateFromText({ ...args, text: args.text ?? '', onProgress: (note) => setLlmNote(note) })
      setLlmNote(result.message)
      return { ok: result.status === 'ok', message: result.message }
    } catch (error) {
      const message = `一键生成没成：${error instanceof Error ? error.message : String(error)}`
      setLlmNote(message)
      return { ok: false, message }
    } finally {
      llmBusyRef.current = false
      setLlmBusy(false)
    }
  }

  // 文字稿与字幕走第三条路：切章、认主题、进书架，不存原文。
  const importTextFile = async (file: File) => {
    setImportState({ status: 'parsing', fileName: file.name })
    if (file.size > MAX_TEXT_BYTES) {
      setImportState({ status: 'failed', fileName: file.name, message: TOO_LARGE_TEXT_MESSAGE })
      return
    }
    const text = await file.text()
    const book = bookFromText(file.name, text, nextBookId(getShelf().books))
    if (!book) {
      setImportState({
        status: 'failed',
        fileName: file.name,
        message: '这份稿子里没切出章节：Markdown 至少要有一个标题行，字幕至少要有一条时间轴',
      })
      return
    }
    importBook(book)
    setActive(book.id)
    setImportState({ status: 'idle' })
    if (!llmAuto) {
      setLlmNote(null)
      noteStorage('文字稿只存目录与章节标题，原文没有留在本机')
      return
    }
    // 勾了一键全自动：正文（与认出的章名）交给模型，体检放行的屏存进本机内容包。
    const run = await runLlm(
      { text, bookId: book.id, bookTitle: book.title, chapters: book.chapters.map(chapterTitleOf) },
      '正在把这份文字稿交给模型生成可交互屏…（正文会发到你配置的端点）',
    )
    noteStorage(run.message)
  }

  const importFile = async (file: File) => {
    if (llmBusyRef.current) return
    const kind = classifyImport(file.name)
    if (kind === 'pack') {
      await importPackFile(file)
      return
    }
    if (kind === 'text') {
      await importTextFile(file)
      return
    }
    setImportState({ status: 'parsing', fileName: file.name })
    const result = await readBookFile(file, nextBookId(getShelf().books))
    if (!result.ok) {
      setImportState({ status: 'failed', fileName: file.name, message: result.message })
      return
    }
    importBook(result.book)
    setActive(result.book.id)
    setImportState({ status: 'idle' })
    // R727：目录认出章之后，顺手按章生成一份能拖的草稿，存进本机内容包。
    // 公式与反例由作者后补，文案里明写「草稿」，不假装读懂了教材。
    const messages: string[] = []
    let currentBook = result.book
    const saveDraft = async () => {
      const draft = draftPackFromBook(currentBook)
      const draftSaved = draft ? await saveLocalPack(draft) : false
      if (draftSaved && draft) {
        messages.push(
          `按 ${draft.points.length} 章生成了 ${draft.points.length} 屏可拖草稿（换一门课里叫「${draft.title}」），公式与反例待填`,
        )
      } else if (draft) {
        messages.push('这台机器没让存草稿包（可能是隐私模式），书还是照常进了书架')
      }
    }
    // R735：勾了一键全自动、书又没有正文字层（扫描版），先在本机 OCR 各章开头几页再让模型读。
    if (llmAuto && bookNeedsOcr(currentBook) && bookSectionsForModel(currentBook) === null) {
      llmBusyRef.current = true
      setLlmBusy(true)
      try {
        const ocr = await ocrBookForModel(currentBook, file, (note) => setLlmNote(note))
        messages.push(ocr.message)
        if (ocr.ok) {
          currentBook = ocr.book
          importBook(currentBook)
        }
      } catch (error) {
        messages.push(`扫描版 OCR 没成：${error instanceof Error ? error.message : String(error)}`)
      } finally {
        llmBusyRef.current = false
        setLlmBusy(false)
      }
    }
    // R733：勾了一键全自动、书里又抽出了正文字层（或刚 OCR 出了字），就按章分批让模型读；
    // 模型没给出屏（没配端点、超时、体检全不过）才退回目录草稿。
    const book = llmAuto ? bookSectionsForModel(currentBook) : null
    if (book) {
      const run = await runLlm(
        {
          sections: book.sections,
          bookId: currentBook.id,
          bookTitle: currentBook.title,
          chapters: book.sections.map((section) => section.title),
        },
        `正在把这本书的正文分批交给模型生成可交互屏…（共 ${book.chars} 字 / ${book.sections.length} 章，会发到你配置的端点）`,
      )
      messages.push(run.message)
      if (book.truncated) {
        messages.push(
          `正文太长，只送了前 ${book.chars} 字（${book.sections.length}/${book.totalChapters} 章）`,
        )
      }
      if (!run.ok) await saveDraft()
    } else {
      if (llmAuto) {
        messages.push(
          currentBook !== result.book
            ? '扫描版 OCR 没认出正文，只按目录生成草稿'
            : '这本书没抽出正文字层（可能是扫描版），只按目录生成草稿',
        )
      }
      await saveDraft()
    }

    if (!shelf.keepPdf) {
      messages.push('这次只存了目录（「导入时同时保存原文件」关着）')
      noteStorage(messages.join('；') || null)
      return
    }
    setSavingName(file.name)
    const saved = await saveOriginalPdf(file, result.book.id)
    setSavingName(null)
    if (saved.status === 'saved') markPdfSaved(result.book.id, saved.bytes)
    else messages.push(saved.message)
    noteStorage(messages.length > 0 ? messages.join('；') : null)
  }

  useEffect(() => {
    const onHashChange = () => {
      setRoute(currentRoute())
      setHash(window.location.hash)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  if (route === 'pack') {
    return (
      <PageShell>
        <PackPage key={hash} />
      </PageShell>
    )
  }

  if (route === 'lesson') {
    return (
      <PageShell>
        <LessonPage key={hash} />
      </PageShell>
    )
  }

  if (route === 'report') {
    return (
      <PageShell>
        <ReportPage />
      </PageShell>
    )
  }

  if (route === 'project') {
    return (
      <PageShell>
        <ProjectPage key={hash} />
      </PageShell>
    )
  }

  if (route === 'arcade') {
    return (
      <PageShell>
        <ArcadePage key={hash} />
      </PageShell>
    )
  }

  if (route === 'siege') {
    return (
      <PageShell>
        <SiegePage key={hash} />
      </PageShell>
    )
  }

  if (route === 'path') {
    return (
      <PageShell>
        <PathPage />
      </PageShell>
    )
  }

  if (route === 'calendar') {
    return (
      <PageShell>
        <CalendarPage />
      </PageShell>
    )
  }

  if (route === 'counterexamples') {
    return (
      <PageShell>
        <CounterexamplePage />
      </PageShell>
    )
  }

  if (route === 'review') {
    return (
      <PageShell>
        <ReviewPage />
      </PageShell>
    )
  }

  if (route === 'search') {
    return (
      <PageShell>
        <SearchPage />
      </PageShell>
    )
  }

  if (route === 'qam') {
    return (
      <PageShell>
        <QamPage />
      </PageShell>
    )
  }

  if (route === 'conv') {
    return (
      <PageShell>
        <ConvPage />
      </PageShell>
    )
  }

  if (route === 'ofdm') {
    return (
      <PageShell>
        <OfdmPage />
      </PageShell>
    )
  }

  if (route === 'mission') {
    return (
      <PageShell>
        <MissionPage />
      </PageShell>
    )
  }

  if (route === 'course') {
    return (
      <PageShell>
        <CoursePage />
      </PageShell>
    )
  }

  if (route === 'solve') {
    return (
      <PageShell>
        <SolvePage />
      </PageShell>
    )
  }

  if (route === 'limits') {
    return (
      <PageShell>
        <LimitsPage />
      </PageShell>
    )
  }

  return (
    <PageShell>
    <div className="home">
      <HomeBackdrop />
      <HomeParticles />
      <main className="shell">
        <header className="hero">
        <div className="hero-copy">
          <p className="eyebrow">八本教材 · 交互实验室</p>
          <h1>把公式拖成能看见的波形</h1>
          <p className="lede">八本教材、六门课、780 个知识点：每个公式都能拖出波形，拖坏了它会告诉你为什么。</p>
          <div className="cta">
            <a className="cta-main" href="#/course">
              进课程视图
            </a>
            <span className="badge">v0.12 · 7 本教材 · 换课入口 · 教材导入</span>
            <a className="cta-ghost" href="https://github.com/240000000/comm-lab" target="_blank" rel="noreferrer">
              源码仓库
            </a>
          </div>
        </div>
        <aside className="hero-note">
          <p className="hero-note-title">有依据，也有边界</p>
          <p className="hero-note-body">
             通信原理做得最全（13 章、167 个知识点）；信号与系统 100 个、数字信号处理（程佩青）100 个、数字信号处理（换教材）100 个，电路分析一百个点、数字图像处理一百个点，MIT 6.003 一百个点，都能拖。换一门课在下面的卡片里；换教材只识别目录，不保证每章都有实验。
          </p>
          <a className="hero-note-link" href="#/limits">
            看看现在能做什么 →
          </a>
        </aside>
      </header>

      <p className="home-tour">
        <ShortFilm
          file="product-tour.mp4"
          poster="poster.png"
          folder="tour"
                  seconds={50}
                  previewAt={17}
          label="看一遍：拖坏一个前提、问助教一句、再搜一屏"
          caption="旁白由本机语音合成生成，画面取自线上同一套页面。"
          dialogLabel="站内演示"
        />
      </p>

      <div className="home-modes" role="group" aria-label="首页模式">
        <button
          type="button"
          className={homeMode === 'default' ? 'home-mode on' : 'home-mode'}
          aria-pressed={homeMode === 'default'}
          onClick={() => setHomeMode('default')}
        >
          默认模式
        </button>
        <button
          type="button"
          className={homeMode === 'extra' ? 'home-mode on' : 'home-mode'}
          aria-pressed={homeMode === 'extra'}
          onClick={() => setHomeMode('extra')}
        >
          扩展模式
        </button>
      </div>

      <section className="path-band" aria-label="三分钟路径">
        <p className="path-head">
          三分钟路径
          <span>按顺序点三下，就知道这个页面能干什么</span>
        </p>
        <ol className="path-steps">
          <li>
            <button type="button" className="path-step" onClick={() => setHomeMode('extra')}>
              <StepArt kind="book" />
              <span className="path-body">
                <span className="path-no">①</span>
                <span className="path-title">把课本拖进来</span>
                <span className="path-line">打开扩展模式的书架面板，拖一份 PDF 进去，13 章自动对上目录。</span>
              </span>
            </button>
          </li>
          <li>
            <a className="path-step" href="#/solve">
              <StepArt kind="camera" />
              <span className="path-body">
                <span className="path-no">②</span>
                <span className="path-title">拍一道题</span>
                <span className="path-line">上传题目截图，看它落到第几章、要不要跳回实验台读一个数。</span>
              </span>
            </a>
          </li>
          <li>
            <a className="path-step" href="#/course?no=6">
              <StepArt kind="slider" />
              <span className="path-body">
                <span className="path-no">③</span>
                <span className="path-title">拖滑块看它失效</span>
                <span className="path-line">第 6 章把滚降系数压小、采样点拖偏，黄色警示会告诉你眼图闭了。</span>
              </span>
            </a>
          </li>
        </ol>
        <p className="path-more">
          <a href="#/calendar">一学期怎么用 · 16 周排课 →</a>
        </p>
      </section>

      {homeMode === 'default' ? (
      <>
      <section className="grid home-grid" aria-label="实验模块">
        {modules.map((m) => {
          return (
            <a key={m.id} className="card" href={m.href}>
              <CardArt kind={m.id} />
              <div className="card-head">
                <span className="card-tag">{m.tag}</span>
                <h2>{m.name}</h2>
              </div>
              <p className="card-desc">{m.desc}</p>
              <span className="card-enter">进入 →</span>
            </a>
          )
        })}
      </section>
      <PackShelf />
      </>
      ) : (
        <section className="home-extra" aria-label="扩展模式面板">
          <ShelfPanel
            books={shelf.books}
            activeId={shelf.activeId}
            importState={importState}
            ready={shelf.ready}
            storedIds={shelf.storedIds}
            pdfBytes={shelf.pdfBytes}
            keepPdf={shelf.keepPdf}
            savingName={savingName}
            persistNote={shelf.persistNote}
            onPick={enterCourse}
            onRemove={removeBookById}
            onClearPdf={clearPdf}
            onClearAllPdfs={clearAllPdfs}
            onRemoveImported={removeImportedBooks}
            onImport={importFile}
            onToggleKeepPdf={setKeepPdf}
            llmAuto={llmAuto}
            llmBusy={llmBusy}
            llmNote={llmNote}
            onToggleLlmAuto={setLlmAuto}
          />

          <ModulePanel book={activeBook} />

          <section className="home-extra-block" aria-label="答题模式入口">
            <h2 className="home-extra-title">答题模式</h2>
            <a className="solve-entry" href="#/solve">
              <span className="solve-entry-main">答题模式 · 上传题目截图</span>
              <span className="solve-entry-desc">
                上传一张题目截图，本机识别题面、定位到对应章节，并在右侧直接打开实验台。
              </span>
              <span className="card-enter">进入 →</span>
            </a>
          </section>
        </section>
      )}

        <footer className="foot">
          <p>纯前端实现 · 全部计算在浏览器内完成 · 不依赖后端服务</p>
          <a className="foot-limits" href="#/limits">
            已知限制 · 查看
          </a>
          <a className="foot-limits" href="#/review">
            评语与回应 · 查看
          </a>
          <a className="foot-limits" href="#/search">
            搜一屏 · 查看
          </a>
          <a className="foot-limits" href="#/report">
            学习报告 · 查看
          </a>
          <a className="foot-limits" href="#/arcade">
            十三章闯关 · 查看
          </a>
          <a className="foot-limits" href="#/siege">
            灯塔防线 · 查看
          </a>
        </footer>
      </main>
    </div>
    </PageShell>
  )
}

/**
 * 《熵潮 · 灯塔防线》主页面：剧情 → 13 章战役 → 塔防战斗 → 结算，外加 780 卡图鉴与成就。
 *
 * 页面只摆状态与收集点击：rAF 每帧调 `stepSiege` 拿新状态、用 `boardOf` 的图元画 canvas，
 * HUD 每 5 帧同步一次 React 树（画布 60fps、界面 12fps，互不拖累）。
 * 一切游戏数值来自 `siege.ts` / `codex.ts` / `lore.ts`，成绩与图鉴检视写本机 `commlab.siege.v1`。
 * 地址形如 `#/siege`（可带 `?ch=ch08` 直接进一章）。
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { loadAllPacks } from '../content/packs.ts'
import { codexOf, codexStats, cardById, type CodexCard } from '../course/codex.ts'
import { boardOf, type Board } from '../course/siegeDraw.ts'
import {
  ACHIEVEMENTS, ACTS, CHAPTER_LORE, chapterLore, chapterMissions, enemyBandOf,
  FACTIONS, PROLOGUE, TOWER_CLASSES, towerClassOf, type DialogueLine,
} from '../course/lore.ts'
import {
  answerQuiz, beginBattle, canDeploy, canPickRelic, canSpendToken, canUseHeroSkill, canUseSkill, castHeroSkill, castSkill, deployCost, deployTower,
  canFuse, fuseTowers, fusionPreview, GRID_H, GRID_W, launchWave, mergeSiegeRun, nextWave, parseSiegeSave, pickRelic, sellTower, serializeSiegeSave, spendToken, upgradeCost, sellRefund, waveRecipe,
  focusAtCell, placeBlocker, canPlaceBlocker, BLOCKER_COST, BLOCKER_MAX, canRedrawHand, redrawHand, REDRAW_COST,
  siegePath, siegeReport, siegeSummary, SKILLS, SIEGE_STORAGE_KEY, startSiege, stepSiege, upgradeTower,
  type SiegeSave, type SiegeState,
} from '../course/siege.ts'
import { HEROES, heroImage, heroOf, portraitUri, teamBonus, type Hero } from '../course/heroes.ts'
import { FUSION_RECIPES } from '../course/fusion.ts'
import {
  beatHeroHint, chapterBeat, choiceEffectText, endingOf, epilogueLines, interlude, resolveChoice,
  type ChoiceEffect,
} from '../course/story.ts'
import { relicOf, UNLOCK_TIERS, unlockedRelics, unlockTier } from '../course/relics.ts'
import { insightBonus, quizTactic, relicAnchor } from '../course/insight.ts'
import {
  ASCENSIONS, ascensionRule, campaignMap, mapLayers, mapNodesOfLayer, NODE_KINDS,
  nodeSupply, runScore, waveIntent, type MapNodeKind,
} from '../course/campaign.ts'

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; codex: CodexCard[]; save: SiegeSave }
  | { kind: 'failed'; message: string }

const TOPIC_KEY = 'commlab.siege.topic.v1'
// R715：只认 ch01–ch13（旧的 ^ch\d\d$ 会放过 ch00/ch99 这类不存在的章号，开局全落回第一章但界面显示歪）。
const TOPIC_RE = /^ch(0[1-9]|1[0-3])$/

function readTopic(): string {
  try {
    const at = window.location.hash.indexOf('?')
    const value = new URLSearchParams(at === -1 ? '' : window.location.hash.slice(at + 1)).get('ch')
    if (value && TOPIC_RE.test(value)) return value
    const stored = window.localStorage.getItem(TOPIC_KEY)
    return stored && TOPIC_RE.test(stored) ? stored : 'ch01'
  } catch {
    return 'ch01'
  }
}

function loadSave(): SiegeSave {
  try {
    return parseSiegeSave(window.localStorage.getItem(SIEGE_STORAGE_KEY))
  } catch {
    return parseSiegeSave(null)
  }
}

function storyFor(topicId: string, firstTime: boolean): DialogueLine[] {
  const lore = chapterLore(topicId)
  const intro: DialogueLine[] = lore.intro.map((text, i) => ({
    who: i === lore.intro.length - 1 ? '灯塔守望者' : '旁白',
    side: i === lore.intro.length - 1 ? 'right' : 'left',
    text,
  }))
  const head: DialogueLine = { who: '旁白', side: 'left', text: `【${lore.node}】${lore.epigraph}` }
  return firstTime ? [...PROLOGUE, head, ...intro] : [head, ...intro]
}

// ---------------------------------------------------------------- canvas 绘制

function drawBoard(ctx: CanvasRenderingContext2D, board: Board): void {
  const CW = 576
  const CH = 384
  const sx = CW / board.width
  const sy = CH / board.height
  const px = (x: number) => x * sx
  const py = (y: number) => y * sy
  ctx.clearRect(0, 0, CW, CH)
  ctx.fillStyle = '#f4f1ea'
  ctx.fillRect(0, 0, CW, CH)
  // 网格
  ctx.strokeStyle = '#e6dfd1'
  ctx.lineWidth = 1
  for (let x = 0; x <= board.width; x += 1) {
    ctx.beginPath(); ctx.moveTo(px(x), 0); ctx.lineTo(px(x), CH); ctx.stroke()
  }
  for (let y = 0; y <= board.height; y += 1) {
    ctx.beginPath(); ctx.moveTo(0, py(y)); ctx.lineTo(CW, py(y)); ctx.stroke()
  }
  // 路径：宽底线 + 亮芯 + 箭头
  if (board.path.length > 1) {
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#dfd0ad'
    ctx.lineWidth = 30
    ctx.beginPath()
    board.path.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p.x), py(p.y)) : ctx.lineTo(px(p.x), py(p.y))))
    ctx.stroke()
    ctx.strokeStyle = '#f8efd8'
    ctx.lineWidth = 18
    ctx.stroke()
    ctx.setLineDash([6, 10])
    ctx.strokeStyle = '#c9a86a'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.setLineDash([])
    const first = board.path[0]
    const last = board.path[board.path.length - 1]
    for (const [p, color, label] of [[first, '#3f7d6a', '信源'], [last, '#b0455f', '核心']] as const) {
      ctx.fillStyle = color
      ctx.beginPath(); ctx.arc(px(p.x), py(p.y), 13, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#fff'
      ctx.font = '10px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(label, px(p.x), py(p.y) + 3)
    }
  }
  // 射程环常驻（R696）：覆盖即几何，每座塔都得看得见它罩住哪段路；阵列塔另叠一层光环。
  for (const tower of board.towers) {
    ctx.save()
    ctx.strokeStyle = tower.color
    ctx.globalAlpha = tower.selected ? 0.5 : 0.22
    ctx.lineWidth = tower.selected ? 2 : 1
    ctx.setLineDash(tower.selected ? [] : [4, 5])
    ctx.beginPath(); ctx.arc(px(tower.x), py(tower.y), tower.range * sx, 0, Math.PI * 2); ctx.stroke()
    ctx.setLineDash([])
    if (tower.glyph === '❖') {
      ctx.strokeStyle = 'rgba(176,69,95,0.18)'
      ctx.lineWidth = 2
      ctx.beginPath(); ctx.arc(px(tower.x), py(tower.y), tower.range * sx * 0.85, 0, Math.PI * 2); ctx.stroke()
    }
    ctx.restore()
  }
  // 落点预览
  if (board.preview) {
    const p = board.preview
    ctx.fillStyle = p.ok ? 'rgba(63,125,106,0.16)' : 'rgba(192,57,43,0.14)'
    ctx.strokeStyle = p.ok ? '#3f7d6a' : '#c0392b'
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.arc(px(p.x), py(p.y), p.range * sx, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    ctx.fillRect(px(p.x) - 16, py(p.y) - 16, 32, 32)
  }
  // 塔
  for (const tower of board.towers) {
    const x = px(tower.x)
    const y = py(tower.y)
    ctx.save()
    if (tower.selected) {
      ctx.strokeStyle = '#2f6f6b'
      ctx.lineWidth = 2
      ctx.setLineDash([4, 4])
      ctx.beginPath(); ctx.arc(x, y, tower.range * sx, 0, Math.PI * 2); ctx.stroke()
      ctx.setLineDash([])
    }
    ctx.fillStyle = '#fffdf8'
    ctx.strokeStyle = tower.color
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(x - 16, y - 16, 32, 32, 7)
    ctx.fill(); ctx.stroke()
    ctx.fillStyle = tower.color
    ctx.font = '18px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(tower.glyph, x, y + 1)
    // 等级点
    for (let i = 0; i < tower.level; i += 1) {
      ctx.beginPath(); ctx.arc(x - 9 + i * 9, y + 20, 2.6, 0, Math.PI * 2); ctx.fill()
    }
    if (tower.shield > 0) {
      ctx.strokeStyle = 'rgba(46,125,79,0.75)'
      ctx.lineWidth = 2
      ctx.beginPath(); ctx.arc(x, y, 21, 0, Math.PI * 2); ctx.stroke()
    }
    ctx.restore()
  }
  // 拦截闸（R701）：路径格上的栏杆 + 耐久条
  for (const block of board.blockers) {
    const x = px(block.x)
    const y = py(block.y)
    ctx.fillStyle = '#5c6b73'
    ctx.strokeStyle = '#2f3a40'
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.roundRect(x - 14, y - 10, 28, 20, 4); ctx.fill(); ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.font = '11px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('闸', x, y + 1)
    const ratio = block.maxHp > 0 ? Math.max(0, Math.min(1, block.hp / block.maxHp)) : 0
    ctx.fillStyle = 'rgba(0,0,0,0.15)'
    ctx.fillRect(x - 14, y - 18, 28, 4)
    ctx.fillStyle = ratio > 0.4 ? '#3f7d6a' : '#c0392b'
    ctx.fillRect(x - 14, y - 18, 28 * ratio, 4)
  }
  // 弹道
  for (const shot of board.shots) {
    ctx.strokeStyle = shot.color
    ctx.globalAlpha = 0.75
    ctx.lineWidth = shot.chain > 1 ? 2.4 : 1.6
    ctx.beginPath(); ctx.moveTo(px(shot.fromX), py(shot.fromY)); ctx.lineTo(px(shot.toX), py(shot.toY)); ctx.stroke()
    if (shot.chain > 1) {
      ctx.fillStyle = shot.color
      ctx.beginPath(); ctx.arc(px(shot.toX), py(shot.toY), 4, 0, Math.PI * 2); ctx.fill()
    }
    ctx.globalAlpha = 1
  }
  // 敌人
  for (const enemy of board.enemies) {
    const x = px(enemy.x)
    const y = py(enemy.y)
    const r = enemy.boss ? 15 : 10
    ctx.fillStyle = enemy.color
    ctx.globalAlpha = enemy.slow ? 0.65 : 1
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    if (enemy.boss) {
      ctx.strokeStyle = '#c0392b'
      ctx.lineWidth = 2
      ctx.beginPath(); ctx.arc(x, y, r + 4, 0, Math.PI * 2); ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = '#fff'
    ctx.font = `${enemy.boss ? 14 : 10}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(enemy.glyph, x, y + 1)
    // 血条
    const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp))
    ctx.fillStyle = 'rgba(0,0,0,0.14)'
    ctx.fillRect(x - 13, y - r - 8, 26, 4)
    ctx.fillStyle = ratio > 0.5 ? '#3f7d6a' : ratio > 0.25 ? '#d98c1f' : '#c0392b'
    ctx.fillRect(x - 13, y - r - 8, 26 * ratio, 4)
    if (enemy.slow) {
      ctx.fillStyle = '#1f7a8c'
      ctx.fillText('❄', x + 12, y - r - 4)
    }
    // R701 行为特性徽记：分裂 / 相位护壳 / 突进
    if (enemy.trait) {
      ctx.fillStyle = '#4a4a4a'
      ctx.font = '9px sans-serif'
      ctx.fillText(enemy.trait === 'split' ? '✂' : enemy.trait === 'phase' ? '◐' : '»', x - 13, y - r - 4)
    }
    // R701 集火标记
    if (enemy.focus) {
      ctx.strokeStyle = '#c0392b'
      ctx.lineWidth = 2
      ctx.beginPath(); ctx.arc(x, y, r + 6, 0, Math.PI * 2); ctx.stroke()
    }
  }
  // 粒子
  for (const one of board.particles) {
    ctx.globalAlpha = Math.min(1, one.life / 12)
    ctx.fillStyle = one.color
    const size = one.kind === 'boom' ? 6 : one.kind === 'heal' ? 4 : 3
    ctx.beginPath(); ctx.arc(px(one.x), py(one.y), size, 0, Math.PI * 2); ctx.fill()
    ctx.globalAlpha = 1
  }
  // 键盘准星：canvas 拿到焦点时画一个看得见的落点框，键盘用户才知道自己在哪一格。
  if (board.cursor) {
    const x = px(board.cursor.x)
    const y = py(board.cursor.y)
    ctx.save()
    ctx.strokeStyle = '#2f6f6b'
    ctx.lineWidth = 2.5
    ctx.setLineDash([7, 5])
    ctx.strokeRect(x - sx / 2 + 2, y - sy / 2 + 2, sx - 4, sy - 4)
    ctx.setLineDash([])
    ctx.fillStyle = '#2f6f6b'
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      ctx.fillRect(x + dx * (sx / 2 - 2) - 2, y + dy * (sy / 2 - 2) - 2, 4, 4)
    }
    ctx.restore()
  }
}

// ---------------------------------------------------------------- 小组件

function Stars({ n }: { n: number }) {
  return <span className="siege-stars" aria-label={`${n} 星`}>{'★'.repeat(n)}{'☆'.repeat(3 - n)}</span>
}

/** 立绘：ComfyUI 真图优先，缺资源时退回程序化 SVG，保证任何部署下都不空框。 */
function HeroPortrait({ hero, full = false, className, alt }: { hero: Hero; full?: boolean; className?: string; alt?: string }) {
  return (
    <img className={className} src={heroImage(hero, full)} alt={alt ?? `${hero.name} · ${hero.title}`}
      onError={(e) => { const el = e.currentTarget; if (!el.dataset.fallback) { el.dataset.fallback = '1'; el.src = portraitUri(hero, full ? 512 : 64) } }} />
  )
}

// ---------------------------------------------------------------- 主组件

export function SiegePage() {
  const initialTopic = useMemo(() => readTopic(), [])
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })
  const [topicId, setTopicId] = useState(initialTopic)
  const stateRef = useRef<SiegeState | null>(null)
  const [snap, setSnap] = useState<SiegeState | null>(null)
  const codexRef = useRef<CodexCard[]>([])
  const [save, setSave] = useState<SiegeSave>(() => loadSave())
  const [selectedCard, setSelectedCard] = useState<string | null>(null)
  const [selectedTower, setSelectedTower] = useState<string | null>(null)
  // 点不可用的手牌卡（塔位已满 / 带宽不足）时给一句原因，而不是默默选中。
  const [cardNote, setCardNote] = useState('')
  // R701：点「拦截闸」按钮后进入放置态，下一次画布点击落在路径格上就放闸。
  const [placingBlocker, setPlacingBlocker] = useState(false)
  const [hoverCell, setHoverCell] = useState<number | null>(null)
  // 键盘准星：canvas 拿到焦点后，方向键在 12×8 网格里走，Enter 等于在准星处点一下。
  const [cursorCell, setCursorCell] = useState<number | null>(null)
  // 人物与分支叙事：编队、本章场景、已选抉择（抉择效果要在开局时算进引擎）。
  const [team, setTeam] = useState<string[]>(() => loadSave().team)
  const [choiceId, setChoiceId] = useState<string | null>(null)
  const [choiceResolved, setChoiceResolved] = useState<{ id: string; effect: ChoiceEffect; affinity: number; reply: string } | null>(null)
  const choiceRef = useRef<typeof choiceResolved>(null)
  const [storyIndex, setStoryIndex] = useState(0)
  const [typed, setTyped] = useState(0)
  const [panel, setPanel] = useState<'map' | 'codex' | 'achievements' | 'route' | 'insight'>('map')
  const [filter, setFilter] = useState({ chapter: '', faction: '', tower: '', q: '' })
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const selRef = useRef<string | null>(null)
  const twRef = useRef<string | null>(null)
  const hoverRef = useRef<number | null>(null)
  const cursorRef = useRef<number | null>(null)
  const reportedRef = useRef('')

  // 画布循环要读最新的选中态，但 ref 不能在 render 里写：统一由这个 effect 同步。
  useEffect(() => {
    selRef.current = selectedCard
    twRef.current = selectedTower
    hoverRef.current = hoverCell
    cursorRef.current = cursorCell
    choiceRef.current = choiceResolved
  }, [selectedCard, selectedTower, hoverCell, cursorCell, choiceResolved])

  const apply = (fn: (s: SiegeState, codex: CodexCard[]) => SiegeState) => {
    const cur = stateRef.current
    if (!cur) return
    const next = fn(cur, codexRef.current)
    if (next !== cur) {
      stateRef.current = next
      setSnap(next)
    }
  }

  // 加载内容包 → 现算 780 卡 → 开一局
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const { packs } = await loadAllPacks()
        if (packs.length === 0) throw new Error('内容包一个都读不出来，780 张知识塔无从现算')
        const codex = codexOf(packs)
        const s = loadSave()
        if (!alive) return
        codexRef.current = codex
        const state = startSiege(codex, initialTopic, 20261219, {
          team: s.team, affinity: s.affinity, ascension: s.ascension,
          bossPool: unlockedRelics(s.unlockPoints), codexSeen: s.codexSeen,
        })
        stateRef.current = state
        setSnap(state)
        setSave(s)
        setLoad({ kind: 'ready', codex, save: s })
      } catch (error) {
        if (alive) setLoad({ kind: 'failed', message: error instanceof Error ? error.message : String(error) })
      }
    })()
    return () => { alive = false }
  }, [initialTopic])

  // rAF：stepSiege 推进 + boardOf 画图 + 结算写档
  useEffect(() => {
    if (load.kind !== 'ready') return
    let raf = 0
    let frame = 0
    const loop = () => {
      // canvas 在剧情阶段不挂载，进战斗才出现；每帧现取才能拿到真正的 2d 上下文。
      const ctx = canvasRef.current?.getContext('2d') ?? null
      const cur = stateRef.current
      if (cur) {
        // 战术暂停：选中手牌或塔时冻结战斗推进，画布照画，落塔/取消后自动恢复。
        // 引擎层 preparing（布阵期）与 pendingQuiz（检定弹窗）也会让 stepSiege 原样返回。
        const planning = !!selRef.current || !!twRef.current
        const next = planning ? cur : stepSiege(cur)
        if (next !== cur) {
          stateRef.current = next
          frame += 1
          if (frame % 5 === 0 || next.phase !== 'battle' || next.pendingQuiz) setSnap(next)
        }
        if (ctx) {
          try {
            drawBoard(ctx, boardOf(next, codexRef.current, {
              selectedCard: selRef.current, selectedTower: twRef.current,
              hoverCell: hoverRef.current, cursorCell: cursorRef.current,
            }))
          } catch (error) {
            // 以前这里静默吞异常，画布空白而闸门只验 DOM 就一路绿灯；现在至少留下告警。
            console.warn('[siege] 画布绘制失败', error)
          }
        }
        const key = `${next.topicId}:${next.seed}:${next.phase}`
        if ((next.phase === 'won' || next.phase === 'lost') && reportedRef.current !== key) {
          reportedRef.current = key
          const report = siegeReport(next)
          const beatAffinity = choiceRef.current?.affinity ?? 0
          const score = runScore({
            won: report.won, stars: report.stars, wave: next.wave,
            quizRight: report.quizRight, kills: report.kills, ascension: next.ascension,
            relics: next.relics.map(relicOf).filter((one): one is NonNullable<typeof one> => !!one),
          })
          setSave((prev) => {
            const merged = mergeSiegeRun(prev, report, [], Date.now(), {
              affinity: beatAffinity,
              team: next.team,
              ending: report.won && next.topicId === 'ch13' ? endingOf(prev.affinity + beatAffinity).id : undefined,
              score, ascension: next.ascension, relics: next.relics,
            })
            try { window.localStorage.setItem(SIEGE_STORAGE_KEY, serializeSiegeSave(merged)) } catch { /* 隐私模式 */ }
            return merged
          })
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [load.kind])

  // 剧情打字机
  const beat = useMemo(() => chapterBeat(topicId), [topicId])
  const storyLines: DialogueLine[] = useMemo(
    () => (load.kind !== 'ready' ? [] : [
      ...storyFor(topicId, save.runs.length === 0),
      { who: '旁白', side: 'left', text: beat.narration },
      { who: beat.heroName, side: 'right', text: beat.line },
      { who: '旁白', side: 'left', text: beatHeroHint(topicId) },
    ]),
    [load.kind, topicId, save.runs.length, beat],
  )
  const currentLine = storyLines[Math.min(storyIndex, storyLines.length - 1)]
  useEffect(() => {
    if (!currentLine || snap?.phase !== 'story') return
    const timer = window.setInterval(() => {
      setTyped((n) => {
        if (n >= currentLine.text.length) { window.clearInterval(timer); return n }
        return n + 2
      })
    }, 24)
    return () => window.clearInterval(timer)
  }, [storyIndex, currentLine, snap?.phase])

  /** 一局的开局选项：编队、抉择、倾向、难度词条与已解锁的 Boss 遗物池，全部从存档现读。 */
  // R714：从远征路线带节点进来后，选抉择/换编队/调进阶都要保留原节点（否则补给与精英加成被悄悄重置成普通战役）。
  const runOptions = (extra: { team?: string[]; choice?: ChoiceEffect; nodeKind?: MapNodeKind } = {}) => ({
    team: extra.team ?? team,
    choice: extra.choice ?? choiceResolved?.effect ?? {},
    affinity: save.affinity,
    ascension: save.ascension,
    bossPool: unlockedRelics(save.unlockPoints),
    nodeKind: extra.nodeKind ?? stateRef.current?.nodeKind ?? ('battle' as MapNodeKind),
    codexSeen: save.codexSeen,
  })

  const enterChapter = (nextTopic: string, firstTime = false, nodeKind: MapNodeKind = 'battle') => {
    reportedRef.current = ''
    const state = startSiege(codexRef.current, nextTopic, 20261219, runOptions({ nodeKind }))
    stateRef.current = state
    setSnap(state)
    setTopicId(nextTopic)
    setStoryIndex(0)
    setTyped(0)
    setChoiceId(null)
    setChoiceResolved(null)
    setSelectedCard(null)
    setSelectedTower(null)
    setHoverCell(null)
    setCursorCell(null)
    // R715：换章时把上一局的拦截闸放置态与提示语一起清掉，免得在新章布阵期第一下点击意外落闸。
    setPlacingBlocker(false)
    setCardNote('')
    try { window.localStorage.setItem(TOPIC_KEY, nextTopic) } catch { /* 隐私模式 */ }
    // R717：地址栏的 ?ch= 也要换成当前这一章；否则从 ?ch=ch03 进来再换到别的章，刷新会跳回 ch03。
    try { window.history.replaceState(null, '', `#/siege?ch=${encodeURIComponent(nextTopic)}`) } catch { /* 忽略 */ }
    if (firstTime) setFilter((f) => ({ ...f, chapter: '' }))
  }

  /** 选一个分支抉择：效果要在开局时算进引擎，所以重建这一局（仍是 story 阶段）。 */
  const chooseBeat = (id: string) => {
    if (choiceId === id) return
    const resolved = resolveChoice(beat, id)
    if (!resolved) return
    setChoiceId(id)
    setChoiceResolved({ id, effect: resolved.effect, affinity: resolved.affinity, reply: resolved.reply })
    const fresh = startSiege(codexRef.current, topicId, 20261219, runOptions({ choice: resolved.effect }))
    stateRef.current = fresh
    setSnap(fresh)
    setStoryIndex(0)
    setTyped(0)
  }

  /** 换编队：主将是第一位，最多三人；同样重建这一局让天赋立刻生效。 */
  const toggleMember = (id: string) => {
    // R714：旧写法 `[...team, id].slice(-3)` 在三人满员时再点第四人会把第一位主将悄悄挤掉；
    // 现在满员时换掉最后一位辅佐（主将始终保留），点已入队的人则下掉（不下掉最后一位）。
    if (team.includes(id)) {
      if (team.length <= 1) return
      const next = team.filter((one) => one !== id)
      setTeam(next)
      persistTeam(next)
      return
    }
    const next = team.length >= 3 ? [...team.slice(0, 2), id] : [...team, id]
    setTeam(next)
    persistTeam(next)
  }
  const persistTeam = (next: string[]) => {
    if (next.length === 0) return
    setSave((prev) => {
      const merged = { ...prev, team: next }
      try { window.localStorage.setItem(SIEGE_STORAGE_KEY, serializeSiegeSave(merged)) } catch { /* 隐私模式 */ }
      return merged
    })
    const fresh = startSiege(codexRef.current, topicId, 20261219, runOptions({ team: next }))
    stateRef.current = fresh
    setSnap(fresh)
  }

  /** 进阶难度：改存档并重建本局，词条在开局就落进资源与敌方血量。 */
  const setAscension = (level: number) => {
    setSave((prev) => {
      const merged = { ...prev, ascension: level }
      try { window.localStorage.setItem(SIEGE_STORAGE_KEY, serializeSiegeSave(merged)) } catch { /* 隐私模式 */ }
      return merged
    })
    const fresh = startSiege(codexRef.current, topicId, 20261219, { ...runOptions(), ascension: level })
    stateRef.current = fresh
    setSnap(fresh)
  }

  // R714：点手牌（鼠标与数字键）走同一套判定；点不动时给原因，而不是默默选中后点空地被清掉。
  const pickCard = (id: string) => {
    const cur = stateRef.current
    if (!cur) return
    if (selectedCard === id) { setSelectedCard(null); setCardNote(''); return }
    const card = cardById(codexRef.current, id)
    if (!card) return
    if (cur.towers.length >= cur.maxTowers) {
      setSelectedCard(null); setSelectedTower(null)
      setCardNote(`塔位已满 ${cur.towers.length}/${cur.maxTowers}：先升级、出售或融合腾位，不能再部署`)
      return
    }
    if (cur.bandwidth < deployCost(cur, card)) {
      setSelectedCard(null); setSelectedTower(null)
      setCardNote(`带宽不足：这张卡要 ${deployCost(cur, card)} 带宽，现在只有 ${Math.floor(cur.bandwidth)}`)
      return
    }
    setSelectedCard(id); setSelectedTower(null); setCardNote('')
  }

  /** 为什么这一格放不了：给具体原因，避免点了没反应。 */
  const deployReason = (cell: number): string => {
    const cur = stateRef.current
    const card = selectedCard ? cardById(codexRef.current, selectedCard) : undefined
    if (!cur || !card) return '这里不能部署'
    if (cur.choice.bannedTower === card.tower) return `本章抉择禁用「${TOWER_CLASSES.find((one) => one.id === card.tower)?.name ?? card.tower}」，换一类塔或别的卡`
    if (cur.bossRule.kind === 'banTower' && cur.wave === cur.waveTotal && cur.bossRule.tower === card.tower) return `Boss 波禁用「${towerClassOf(card.tower).name}」，不能再部署`
    if (cur.towers.length >= cur.maxTowers) return `塔位已满 ${cur.towers.length}/${cur.maxTowers}`
    if (cur.bandwidth < deployCost(cur, card)) return `带宽不足（要 ${deployCost(cur, card)}，现在 ${Math.floor(cur.bandwidth)}）`
    if (cur.towers.some((one) => one.cell === cell)) return '这一格已经有塔了'
    if (siegePath(cur.topicId).includes(cell)) return '路径格是敌人走的道，塔只能放在旁边的空地（点路径上的敌人可标集火）'
    return '这里不能部署'
  }

  // 鼠标点击和键盘 Enter 走同一条落子逻辑，画布不另算一份游戏状态。
  const activateCell = (cell: number) => {
    // R701：拦截闸放置态——落在路径空格上才放闸并退出；非法格保留放置态并说明原因。
    if (placingBlocker) {
      const cur = stateRef.current
      if (!cur) return
      if (canPlaceBlocker(cur, cell)) {
        apply((s) => placeBlocker(s, cell))
        setPlacingBlocker(false)
      } else {
        setCardNote('拦截闸只能放在路径空格上（最多 2 座、4 带宽，且只在布阵期/波间）')
      }
      return
    }
    const tower = stateRef.current?.towers.find((one) => one.cell === cell)
    if (tower) {
      setSelectedTower(tower.uid)
      setSelectedCard(null)
      return
    }
    const cur = stateRef.current
    if (selectedCard && cur) {
      if (!canDeploy(cur, codexRef.current, selectedCard, cell)) {
        setCardNote(deployReason(cell))
        return // 保留选中的卡，玩家可以直接再点一格
      }
      apply((s, c) => deployTower(s, c, selectedCard, cell))
      setSelectedCard(null)
    } else {
      setSelectedTower(null)
      // R701：没选卡也没点塔时，点路径格里的敌人 = 切换集火标记。
      apply((s) => focusAtCell(s, cell))
    }
  }

  /** 键盘布阵：方向键/WASD 走准星，1–9 选手牌，Enter/空格落子，Esc 清选择。 */
  const onCanvasKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const key = event.key
    const at = cursorCell ?? 0
    const x = at % GRID_W
    const y = Math.floor(at / GRID_W)
    let next: number | null = null
    if (key === 'ArrowLeft' || key === 'a') next = y * GRID_W + Math.max(0, x - 1)
    else if (key === 'ArrowRight' || key === 'd') next = y * GRID_W + Math.min(GRID_W - 1, x + 1)
    else if (key === 'ArrowUp' || key === 'w') next = Math.max(0, y - 1) * GRID_W + x
    else if (key === 'ArrowDown' || key === 's') next = Math.min(GRID_H - 1, y + 1) * GRID_W + x
    else if (key === 'Enter' || key === ' ') activateCell(at)
    else if (key === 'Escape') { setSelectedCard(null); setSelectedTower(null); setPlacingBlocker(false) }
    else if (/^[1-9]$/.test(key)) {
      const id = stateRef.current?.hand[Number(key) - 1]
      if (id) pickCard(id)
    } else return
    event.preventDefault()
    if (next !== null) { setCursorCell(next); setHoverCell(null) }
  }

  const onCanvasClick = (event: MouseEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * GRID_W
    const y = ((event.clientY - rect.top) / rect.height) * GRID_H
    if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return
    const cell = Math.floor(y) * GRID_W + Math.floor(x)
    setCursorCell(cell)
    activateCell(cell)
  }

  const onCanvasMove = (event: MouseEvent<HTMLCanvasElement>) => {
    if (!selectedCard) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * GRID_W
    const y = ((event.clientY - rect.top) / rect.height) * GRID_H
    if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) { setHoverCell(null); return }
    setHoverCell(Math.floor(y) * GRID_W + Math.floor(x))
  }

  if (load.kind === 'loading') {
    return <div className="lab course siege-page"><div className="siege-loading">正在现算 780 张知识塔…</div></div>
  }
  if (load.kind === 'failed') {
    return <div className="lab course siege-page"><div className="siege-loading">读不到内容包：{load.message}</div></div>
  }
  const codex = load.codex
  const state = snap
  if (!state) return <div className="lab course siege-page"><div className="siege-loading">准备战场…</div></div>
  const stats = codexStats(codex)
  const summary = siegeSummary(save)
  const report = siegeReport(state)
  const affinity = save.affinity + (choiceResolved?.affinity ?? 0)
  const ending = endingOf(affinity)
  const nextWaveNo = Math.min(state.waveTotal, state.wave + 1)
  const intent = waveIntent(state.topicId, nextWaveNo, state.waveTotal, state.seed)
  // R696：下一波真实构成（频段几只）当场现算，HUD 直接告诉玩家这波该摆什么塔。
  const recipe = waveRecipe(state.topicId, nextWaveNo, state.waveTotal, state.seed)
  const composition = [...new Set(recipe.bands)].map((band) => ({
    band, count: recipe.bands.filter((one) => one === band).length,
  })).sort((a, b) => b.count - a.count)
  const routeNodes = campaignMap()
  const insightTree = insightBonus(codex, save.codexSeen)
  const insightNodes = insightTree.nodes
  const missions = chapterMissions(state.topicId)
  const lore = chapterLore(state.topicId)
  const selectedTowerRow = state.towers.find((one) => one.uid === selectedTower)
  const selectedTowerCard = selectedTowerRow ? cardById(codex, selectedTowerRow.cardId) : undefined
  const selectedCardRow = selectedCard ? cardById(codex, selectedCard) : undefined

  // 图鉴筛选：现算 780 卡里挑
  let shown = codex
  if (filter.chapter) shown = shown.filter((one) => one.chapter === filter.chapter)
  if (filter.faction) shown = shown.filter((one) => one.faction === filter.faction)
  if (filter.tower) shown = shown.filter((one) => one.tower === filter.tower)
  if (filter.q.trim()) {
    const q = filter.q.trim().toLowerCase()
    shown = shown.filter((one) => one.title.toLowerCase().includes(q) || one.id.toLowerCase().includes(q))
  }
  shown = shown.slice(0, 60)

  return (
    <div className="lab course siege-page">
      <header className="siege-head">
        <span className="eyebrow">策略塔防 · 剧情战役 · 知识检定</span>
        <h1>熵潮 · 灯塔防线</h1>
        <p className="lede">七座灯塔、十三条信道链、780 张从内容现算的知识塔。把相干性，一寸一寸夺回来。</p>
        <div className="siege-head-meta">
          <span>已光复 {summary.cleared}/13 章</span>
          <span>累计 {summary.totalStars} 星</span>
          <span>成就 {summary.achievements.length}/{ACHIEVEMENTS.length}</span>
          <span>图鉴 {stats.cards} 卡 · {stats.quizzes} 题</span>
        </div>
      </header>

      {/* 剧情对话 */}
      {state.phase === 'story' ? (
        <section className="siege-story" aria-label="本章剧情">
          <div className="siege-story-act">{ACTS.find((a) => a.id === lore.act)?.name} · {lore.node} · {beat.scene}</div>
          <div className="siege-stage-frame">
            <div className="siege-hero-card" style={{ borderColor: heroOf(beat.heroId).color }}>
              <HeroPortrait hero={heroOf(beat.heroId)} full className="siege-hero-portrait"
                alt={`${heroOf(beat.heroId).name} · ${heroOf(beat.heroId).title} 立绘`} />
              <div className="siege-hero-meta">
                <b>{heroOf(beat.heroId).name}</b>
                <span>{heroOf(beat.heroId).title} · {heroOf(beat.heroId).faction}</span>
                <p className="siege-hero-persona">{heroOf(beat.heroId).persona}</p>
                <p className="siege-hero-quote">「{heroOf(beat.heroId).quote}」</p>
                <p className="siege-hero-passive">天赋「{heroOf(beat.heroId).passive.name}」：{heroOf(beat.heroId).passive.desc}</p>
                <p className="siege-hero-skill">专属技「{heroOf(beat.heroId).skill.name}」：{heroOf(beat.heroId).skill.desc}</p>
                <p className="siege-hero-bio">{heroOf(beat.heroId).bio.join(' ')}</p>
              </div>
            </div>
            <div className="siege-story-text">
              <p className="siege-narration">{beat.narration}</p>
              <div className={`siege-dialogue is-${currentLine?.side ?? 'left'}`}>
                <span className="siege-dialogue-who">{currentLine?.who}</span>
                <p>{currentLine?.text.slice(0, typed) ?? ''}<span className="siege-caret">▍</span></p>
              </div>
              <div className="siege-story-actions">
                <span className="siege-story-count">{Math.min(storyIndex + 1, storyLines.length)} / {storyLines.length}</span>
                <button type="button" className="course-btn" onClick={() => {
                  if (storyIndex < storyLines.length - 1) { setTyped(0); setStoryIndex(storyIndex + 1) }
                  else apply((s) => beginBattle(s, true))
                }}>
                  {storyIndex < storyLines.length - 1 ? '继续 →' : '进入防线 · 开始布阵'}
                </button>
                <a className="course-btn" href={lore ? `#/arcade?ch=${state.topicId}` : '#/arcade'}>先做本章闯关题 →</a>
              </div>
            </div>
          </div>

          <div className="siege-story-choices" role="group" aria-label="本章抉择">
            <div className="siege-choices-head">本章抉择 · 选一条路再开打（不选也能直接开打，默认走最稳那条）</div>
            <div className="siege-choices-list">
              {beat.choices.map((one) => (
                <button type="button" key={one.id}
                  className={`siege-choice${choiceId === one.id ? ' is-on' : ''}`}
                  aria-pressed={choiceId === one.id}
                  onClick={() => chooseBeat(one.id)}>
                  <span className="siege-choice-kind">{one.kind}</span>
                  <b>{one.text}</b>
                  <small>{one.cost}</small>
                </button>
              ))}
            </div>
            {choiceResolved ? (
              <p className="siege-choice-reply">
                {heroOf(beat.heroId).name}：{choiceResolved.reply} · 实际效果：{choiceEffectText(choiceResolved.effect) || '无'} · 相干倾向 {choiceResolved.affinity >= 0 ? '+' : ''}{choiceResolved.affinity}
              </p>
            ) : null}
          </div>

          <div className="siege-team" role="group" aria-label="守望者编队">
            <div className="siege-team-head">守望者编队 · 第一位是主将（专属技由主将决定，天赋 100%）· 辅佐位天赋按 60% 生效 · 满员时点新人会替换最后一位辅佐 · 当前 {teamBonus(team).bonds.length} 对羁绊</div>
            <div className="siege-team-list">
              {HEROES.map((hero) => (
                <button type="button" key={hero.id}
                  className={`siege-team-member${team.includes(hero.id) ? ' is-on' : ''}`}
                  style={{ borderColor: hero.color }}
                  aria-pressed={team.includes(hero.id)}
                  onClick={() => toggleMember(hero.id)}>
                  <HeroPortrait hero={hero} alt="" />
                  <span>{hero.name}</span>
                  <small>{team[0] === hero.id ? '主将' : team.includes(hero.id) ? '辅佐' : hero.title}</small>
                </button>
              ))}
            </div>
            <p className="siege-team-bonus">
              编队加成：起始带宽 +{Math.round(teamBonus(team).startBandwidth)} · 能量 +{Math.round(teamBonus(team).startEnergy)}
              {teamBonus(team).bonds.length ? ` · 羁绊「${teamBonus(team).bonds.map((one) => `${heroOf(one.a).name}×${heroOf(one.b).name}`).join('、')}」` : ''}
            </p>
          </div>
          <div className="siege-ascension" role="group" aria-label="进阶难度">
            <div className="siege-team-head">
              进阶难度 {save.ascension} · {ascensionRule(save.ascension).desc} · 永久解锁点 {save.unlockPoints}
              {unlockTier(save.unlockPoints).next !== null ? ` / 下一档 ${unlockTier(save.unlockPoints).next}` : ' / 全 Boss 遗物已解锁'}
              （{UNLOCK_TIERS[unlockTier(save.unlockPoints).tier].name}）
            </div>
            <div className="siege-asc-list">
              {ASCENSIONS.map((rule) => (
                <button type="button" key={rule.level}
                  className={`siege-asc-btn${save.ascension === rule.level ? ' is-on' : ''}`}
                  aria-pressed={save.ascension === rule.level}
                  title={rule.desc}
                  onClick={() => setAscension(rule.level)}>
                  {rule.level} · {rule.name}
                </button>
              ))}
            </div>
            <p className="siege-team-bonus">局末分数换解锁点，逐档把带负面强遗物放进三选一池；难度越高分数加成越大。</p>
          </div>
          <p className="siege-story-objective">本章目标：{lore.objective} · 主线频段「{enemyBandOf(lore.dominant).name}」 · 天敌塔「{towerClassOf(enemyBandOf(lore.dominant).weakTo).name}」</p>
          <p className="siege-interlude">{interlude(topicId, CHAPTER_LORE[Math.min(12, CHAPTER_LORE.findIndex((one) => one.topicId === topicId) + 1)].topicId).title}：{interlude(topicId, CHAPTER_LORE[Math.min(12, CHAPTER_LORE.findIndex((one) => one.topicId === topicId) + 1)].topicId).text}</p>
        </section>
      ) : null}

      {/* 战斗与结算 */}
      {state.phase !== 'story' ? (
        <div className="siege-layout">
          <aside className="siege-side">
            <div className="siege-panel-tabs" role="group" aria-label="侧栏面板">
              <button type="button" className={panel === 'map' ? 'is-on' : ''} onClick={() => setPanel('map')}>战役地图</button>
              <button type="button" className={panel === 'codex' ? 'is-on' : ''} onClick={() => setPanel('codex')}>知识图鉴</button>
              <button type="button" className={panel === 'achievements' ? 'is-on' : ''} onClick={() => setPanel('achievements')}>任务成就</button>
              <button type="button" className={panel === 'route' ? 'is-on' : ''} onClick={() => setPanel('route')}>远征路线</button>
              <button type="button" className={panel === 'insight' ? 'is-on' : ''} onClick={() => setPanel('insight')}>知识天赋</button>
            </div>

            {panel === 'map' ? (
              <div className="siege-map">
                {ACTS.map((act) => (
                  <div className="siege-act" key={act.id}>
                    <h3>{act.name}</h3>
                    <p className="siege-act-epigraph">{act.epigraph}</p>
                    <ol className="siege-nodes">
                      {CHAPTER_LORE.filter((one) => one.act === act.id).map((one) => {
                        const cleared = summary.chapters.includes(one.topicId)
                        return (
                          <li key={one.topicId} className={one.topicId === state.topicId ? 'is-current' : ''}>
                            <button type="button" onClick={() => enterChapter(one.topicId)}>
                              <span className="siege-node-glyph">{cleared ? '✦' : '◇'}</span>
                              <span className="siege-node-name">{one.node}</span>
                              <span className="siege-node-star">{summary.best[one.topicId] ? '★'.repeat(summary.best[one.topicId]) : ''}</span>
                            </button>
                          </li>
                        )
                      })}
                    </ol>
                  </div>
                ))}
              </div>
            ) : null}

            {panel === 'codex' ? (
              <div className="siege-codex">
                <details className="siege-fusion-codex">
                  <summary>融合配方图鉴 · {FUSION_RECIPES.length} 种确定性组合（点开查）</summary>
                  <div className="siege-fusion-grid">
                    {FUSION_RECIPES.map((one) => (
                      <span key={one.id} className="siege-fusion-recipe" title={one.desc}>
                        {one.glyph} {one.name} · {towerClassOf(one.a).short}+{towerClassOf(one.b).short}
                      </span>
                    ))}
                  </div>
                </details>
                <p className="siege-codex-count">{stats.cards} 张卡 / {stats.quizzes} 道检定题 · 六类塔 {TOWER_CLASSES.map((t) => stats.towers[t.id]).join(' / ')}</p>
                <div className="siege-codex-filters">
                  <select aria-label="按章筛选" value={filter.chapter} onChange={(e) => setFilter({ ...filter, chapter: e.target.value })}>
                    <option value="">全 13 章</option>
                    {CHAPTER_LORE.map((one) => <option key={one.topicId} value={one.topicId}>{one.node}</option>)}
                  </select>
                  <select aria-label="按学派筛选" value={filter.faction} onChange={(e) => setFilter({ ...filter, faction: e.target.value })}>
                    <option value="">全 7 学派</option>
                    {FACTIONS.map((one) => <option key={one.id} value={one.id}>{one.short}</option>)}
                  </select>
                  <select aria-label="按塔类筛选" value={filter.tower} onChange={(e) => setFilter({ ...filter, tower: e.target.value })}>
                    <option value="">全 6 类</option>
                    {TOWER_CLASSES.map((one) => <option key={one.id} value={one.id}>{one.short}</option>)}
                  </select>
                  <input aria-label="搜卡名" placeholder="搜卡名 / id" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
                </div>
                <ul className="siege-codex-list">
                  {shown.map((card) => (
                    <li key={card.id}>
                      <button type="button" onClick={() => {
                        setSave((prev) => {
                          if (prev.codexSeen.includes(card.id)) return prev
                          const next = { ...prev, codexSeen: [...prev.codexSeen, card.id].slice(-800) }
                          try { window.localStorage.setItem(SIEGE_STORAGE_KEY, serializeSiegeSave(next)) } catch { /* 隐私模式 */ }
                          return next
                        })
                      }}>
                        <span className="siege-codex-glyph" style={{ color: towerClassOf(card.tower).color }}>{towerClassOf(card.tower).glyph}</span>
                        <span className="siege-codex-name">{card.title}</span>
                        <span className="siege-codex-rarity">{'★'.repeat(card.rarity)}</span>
                      </button>
                      <a className="siege-codex-href" href={card.href} title="去这一屏自己拖一遍">↗</a>
                    </li>
                  ))}
                </ul>
                <p className="siege-codex-hint">点卡记入图鉴检视（已看 {summary.codexSeen} 张），↗ 直达那一屏。每屏的读数、结论与理论都在卡面数值里。</p>
              </div>
            ) : null}

            {panel === 'achievements' ? (
              <div className="siege-achievements">
                <h3>本章任务</h3>
                <ul className="siege-missions">
                  {missions.map((m) => (
                    <li key={m.id} className={report.missions.includes(m.id) ? 'is-done' : ''}>
                      <span className="siege-mission-mark">{report.missions.includes(m.id) ? '✓' : '○'}</span>
                      <span><b>{m.kind === 'main' ? '主线' : m.kind === 'side' ? '支线' : '挑战'}</b> {m.title}</span>
                    </li>
                  ))}
                </ul>
                <h3>跨章成就</h3>
                <ul className="siege-ach-list">
                  {ACHIEVEMENTS.map((a) => (
                    <li key={a.id} className={summary.achievements.includes(a.id) ? 'is-done' : ''}>
                      <span>{a.glyph}</span> {a.name} <small>{a.desc}</small>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {panel === 'route' ? (
              <div className="siege-route" role="group" aria-label="远征路线">
                <p className="siege-route-intro">三幕树状远征：同层并列节点是可选分支，节点类型决定本章开局补给。点节点直接带补给开一局。</p>
                <div className="siege-route-legend">
                  {(Object.keys(NODE_KINDS) as MapNodeKind[]).map((kind) => (
                    <span key={kind} className={`siege-route-kind is-${kind}`} title={NODE_KINDS[kind].desc}>
                      {NODE_KINDS[kind].glyph} {NODE_KINDS[kind].name}
                    </span>
                  ))}
                </div>
                <div className="siege-route-layers">
                  {mapLayers(routeNodes).map((layer, at) => {
                    const here = mapNodesOfLayer(routeNodes, layer)
                    return (
                      <div className="siege-route-layer" key={layer}>
                        <div className="siege-route-layer-head">
                          第 {at + 1} 段 · {ACTS.find((a) => a.id === here[0]?.act)?.name ?? '远征'}
                          <small>可接 {here[0]?.next.length ?? 0} 个下一层节点</small>
                        </div>
                        <div className="siege-route-branches">
                          {here.map((node) => {
                            const info = NODE_KINDS[node.kind]
                            const supply = nodeSupply(node.kind)
                            return (
                              <button type="button" key={node.id}
                                className={`siege-route-node is-${node.kind}${node.topicId === state.topicId ? ' is-current' : ''}`}
                                aria-label={`${node.name} · ${info.name} · ${info.desc}`}
                                title={`${info.desc} · 开局补给：带宽 +${supply.bandwidth} / 能量 +${supply.energy} / 相干度 +${supply.core}${supply.relicOffer ? ' / 开局即出遗物三选一' : ''}`}
                                onClick={() => enterChapter(node.topicId, false, node.kind)}>
                                <span className="siege-route-node-glyph">{info.glyph}</span>
                                <span className="siege-route-node-name">{node.name}</span>
                                <span className="siege-route-node-kind">{info.name}</span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
                <p className="siege-route-hint">共 {routeNodes.length} 个节点 / {mapLayers(routeNodes).length} 段；精英/补给站/相干核心开局就送一次遗物三选一，精英敌方血量 +12%，篝火拔高相干度上限，补给站额外给 14 带宽。</p>
              </div>
            ) : null}

            {panel === 'insight' ? (
              <div className="siege-insight" role="group" aria-label="知识天赋树">
                <p className="siege-insight-intro">天赋不是点出来的，是<b>真看过</b> 780 屏知识点换来的：在图鉴里检视过一屏，对应塔类与幕的进度 +1，加成由该组代表屏的真实读数现算。</p>
                <div className="siege-insight-summary">
                  已解锁 {insightTree.bonus.unlocked.length}/{insightNodes.length} 节点 · 起始带宽 +{Math.round(insightTree.bonus.startBandwidth)}
                  {' · '}相干度上限 +{Math.round(insightTree.bonus.coreMax)} · 每波能量 +{Math.round(insightTree.bonus.waveEnergy)}
                  {' · '}全塔伤害 +{Math.round(insightTree.bonus.damage * 100)}% · 射程 +{insightTree.bonus.range.toFixed(2)}
                </div>
                <div className="siege-insight-tree">
                  {insightNodes.map((node) => (
                    <div key={node.id} className={`siege-insight-node${node.unlocked ? ' is-on' : ''}`}>
                      <span className="siege-insight-glyph">{node.glyph}</span>
                      <div className="siege-insight-body">
                        <b>{node.name}<em>{node.unlocked ? '已解锁' : `${node.seen}/${node.required} 屏`}</em></b>
                        <small>{node.desc}</small>
                        <a href={node.anchor.href} title="去这一屏自己拖一遍">↗ {node.anchor.title} {node.anchor.readingText}</a>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="siege-route-hint">图鉴里的「点卡记入检视」就是解锁动作；↗ 直达那一屏，读数、结论与理论都在卡面数值里。</p>
              </div>
            ) : null}
          </aside>

          <main className="siege-stage">
            <div className="siege-hud">
              <div className="siege-res siege-core"><span>相干度</span><b>{Math.round(state.core)}</b><i style={{ width: `${state.core}%` }} /></div>
              <div className="siege-res siege-band"><span>带宽</span><b>{Math.floor(state.bandwidth)}</b></div>
              <div className="siege-res siege-energy"><span>能量</span><b>{Math.floor(state.energy)}</b></div>
              <div className="siege-wave">第 <b>{state.wave}</b> / {state.waveTotal} 波</div>
              <div className="siege-tower-limit" title="场上知识塔上限（初始 3 座，每清 2 波 +1）：铺满后只能升级、出售或融合腾位">知识塔 <b>{state.towers.length}</b>/{state.maxTowers}</div>
              <div className="siege-combo">连击 <b>{state.combo}</b> · 检定 {state.quizRight}/{state.quizCount} · 奖励 <b>{state.quizCharges}</b></div>
            </div>
            <div className="siege-team-bar" role="group" aria-label="出战守望者">
              {state.team.map((id, index) => {
                const hero = heroOf(id)
                return (
                  <span key={id} className={`siege-team-chip${index === 0 ? ' is-lead' : ''}`} style={{ borderColor: hero.color }}>
                    <HeroPortrait hero={hero} alt="" />
                    <b>{hero.name}</b>
                    <small>{index === 0 ? `主将 · ${hero.skill.name}` : '辅佐'}</small>
                  </span>
                )
              })}
              {state.surge > 0 ? <span className="siege-team-fx">伤害 ×1.6 · {Math.ceil(state.surge / 60)}s</span> : null}
              {state.slow > 0 ? <span className="siege-team-fx">全场减速 · {Math.ceil(state.slow / 60)}s</span> : null}
            </div>
            <div className="siege-intel" aria-label="敌人意图与本局构筑">
              <div className="siege-intent">
                <b>下一波</b> 第 {intent.wave} 波 · <span className="siege-wave-kind">{recipe.name}</span> · {intent.note}
                <small>{recipe.hint} · {intent.scout}</small>
                <div className="siege-composition" role="group" aria-label="下一波频段构成">
                  {composition.map((one) => (
                    <span key={one.band} className={`siege-comp-chip is-${one.band}`} title={enemyBandOf(one.band).desc}>
                      {enemyBandOf(one.band).glyph} {enemyBandOf(one.band).short} ×{one.count}
                    </span>
                  ))}
                </div>
              </div>
              <div className="siege-relics" role="group" aria-label="已持有遗物">
                {state.relics.length ? state.relics.map((id) => {
                  const one = relicOf(id)
                  return one ? <span className="siege-relic-chip" key={id} title={`${one.desc}（${one.lore}）`}>{one.glyph} {one.name}</span> : null
                }) : <span className="siege-relic-empty">暂无遗物 · 清完一波可三选一</span>}
              </div>
              <span className="siege-asc-chip">进阶 {state.ascension} · {ascensionRule(state.ascension).name} · Boss「{state.bossRule.name}」</span>
            </div>
            <div className="siege-tokens" role="group" aria-label="洞察标记">
              <span className="siege-tokens-head">洞察标记 {state.tokens.length}/{state.tokenCap} · 答对检定攒下，点一下消耗成战术效果</span>
              {state.tokens.length ? state.tokens.map((token, at) => (
                <button type="button" key={`${token.id}-${at}`} className="siege-token"
                  disabled={!canSpendToken(state, at)}
                  title={`${token.desc}（来自「${token.title}」）`}
                  onClick={() => apply((s) => spendToken(s, at))}>
                  {token.glyph} {token.name}
                </button>
              )) : <span className="siege-tokens-empty">暂无 · 部署 / 升级 / 技能前的知识检定答对即可获得</span>}
              {state.pierce > 0 ? <span className="siege-team-fx">破甲 ×1.25 · {Math.ceil(state.pierce / 60)}s</span> : null}
            </div>
            <div className="siege-canvas-wrap">
              <canvas
                ref={canvasRef}
                className="siege-canvas"
                width={576}
                height={384}
                tabIndex={0}
                role="img"
                aria-label={`${lore.node}战场：12 乘 8 网格，${state.towers.length} 座知识塔，${state.enemies.length} 只熵潮病害。键盘：方向键移动准星，数字键选手牌，Enter 落子，Escape 取消`}
                onClick={onCanvasClick}
                onMouseMove={onCanvasMove}
                onMouseLeave={() => setHoverCell(null)}
                onKeyDown={onCanvasKeyDown}
                onFocus={() => setCursorCell((cell) => cell ?? 0)}
              />
              <span className="siege-key-live" role="status" aria-live="polite">
                {cursorCell === null ? '' : `准星：第 ${cursorCell % GRID_W + 1} 列、第 ${Math.floor(cursorCell / GRID_W) + 1} 行`}
              </span>
              {state.preparing ? (
                <div className="siege-launch" role="group" aria-label="布阵期">
                  <span>布阵期 · 现在摆塔不会掉相干度，摆好了再放怪</span>
                  <button type="button" className="course-btn" onClick={() => apply((s) => launchWave(s))}>放怪 · 开打第 {state.wave} 波 →</button>
                </div>
              ) : null}
              {state.betweenWaves ? (
                <div className="siege-wave-banner">
                  <span>第 {state.wave} 波清空，补给已到 · 趁现在选手牌点空地布塔（波间不刷怪、不回能，画面静止）</span>
                  {state.core <= 40 ? <span className="siege-wave-warn">相干度偏低，先补一道防线再开波</span> : null}
                  <button type="button" className="course-btn" onClick={() => apply((s) => nextWave(s))}>开始下一波（开波补给 +6 带宽，点完随即来袭）</button>
                </div>
              ) : null}
            </div>
            {state.offer.length > 0 && (state.betweenWaves || (state.preparing && state.wave === 1)) ? (
              <div className="siege-offer" role="group" aria-label="三选一战术遗物">
                <div className="siege-offer-head">
                  {state.preparing && state.wave === 1
                    ? `节点开局补给 · 三选一战术遗物（${NODE_KINDS[state.nodeKind].name}；选一条永久改写规则 · 选定前有一道知识检定）`
                    : `第 ${state.wave} 波清空 · 三选一战术遗物（选一条永久改写规则 · 选定前有一道知识检定）`}
                </div>
                <div className="siege-offer-list">
                  {state.offer.map((id) => {
                    const one = relicOf(id)
                    if (!one) return null
                    const anchor = relicAnchor(one, codex)
                    return (
                      <button type="button" key={id}
                        className={`siege-offer-card is-${one.rarity}`}
                        aria-label={`选择遗物 ${one.name}：${one.desc}${one.drawback ? `；代价 ${one.drawback}` : ''}`}
                        disabled={!canPickRelic(state, id)}
                        onClick={() => apply((s, c) => pickRelic(s, c, id))}>
                        <span className="siege-offer-glyph">{one.glyph}</span>
                        <b>{one.name}</b>
                        <span className="siege-offer-rarity">{one.rarity === 'boss' ? 'Boss 遗物' : one.rarity === 'rare' ? '稀有' : '普通'}</span>
                        <span className="siege-offer-desc">{one.desc}</span>
                        <span className="siege-offer-lore">{one.lore}</span>
                        <span className="siege-offer-anchor" title="这一条规则锚定在 780 屏的哪一屏、哪一格真实读数上">↗ 教材锚点 · {anchor.title} {anchor.readingText}</span>
                        {one.drawback ? <span className="siege-offer-drawback">代价 · {one.drawback}</span> : null}
                      </button>
                    )
                  })}
                </div>
                {state.relic.drawbacks.length ? (
                  <p className="siege-offer-note">已背负的代价：{state.relic.drawbacks.join('、')}</p>
                ) : null}
              </div>
            ) : null}
            <p className="siege-tip">
              {selectedCardRow
                ? `已选「${selectedCardRow.title.slice(0, 18)}」· ${towerClassOf(selectedCardRow.tower).mechanic} · 点画布空地或把准星移过去按 Enter 部署（${deployCost(state, selectedCardRow)} 带宽）`
                : selectedTowerRow
                  ? `已选场上塔 ${towerClassOf(selectedTowerRow.tower).name} · ${selectedTowerRow.level} 级 · 强度 ${selectedTowerRow.power}`
                  : cardNote
                    ? <b className="siege-tip-warn">{cardNote}</b>
                    : '点手牌选卡（或按 1–9）→ 点画布空地部署；方向键移准星、Enter 落子。点场上塔可升级或出售。六类塔各有克制，2 格内同学派/同章/阵列塔有协同（上限 +90%）。'}
            </p>
            <p className="siege-key-hint">键盘也能打完全场：Tab 到战场 → 方向键 / WASD 移准星 → 1–9 选手牌 → Enter / 空格部署或选塔 → Esc 取消选择。</p>
            <div className="siege-hand-tools">
              <button type="button" className="course-btn" disabled={!canRedrawHand(state)} onClick={() => apply((s, c) => redrawHand(s, c))}>重抽手牌（{REDRAW_COST} 带宽）</button>
              <button type="button" className={`course-btn siege-blocker-toggle${placingBlocker ? ' is-on' : ''}`}
                disabled={!placingBlocker && !(state.blockers.length < BLOCKER_MAX && state.bandwidth >= BLOCKER_COST && (state.preparing || state.betweenWaves))}
                onClick={() => setPlacingBlocker((v) => !v)}>
                {placingBlocker ? '点路径格放拦截闸（Esc 取消）' : `拦截闸 ${state.blockers.length}/${BLOCKER_MAX}（${BLOCKER_COST} 带宽）`}
              </button>
              <span className="siege-hand-note">点路径上的敌人标集火（所有塔优先打它）</span>
            </div>
            <div className="siege-hand" role="group" aria-label="手牌">
              {state.hand.map((id) => {
                const card = cardById(codex, id)
                if (!card) return null
                const cls = towerClassOf(card.tower)
                const afford = state.bandwidth >= deployCost(state, card)
                const room = state.towers.length < state.maxTowers
                return (
                  <button
                    type="button"
                    key={id}
                    className={`siege-card${selectedCard === id ? ' is-selected' : ''}${afford && room ? '' : ' is-poor'}`}
                    onClick={() => pickCard(id)}
                  >
                    <span className="siege-card-top"><i style={{ color: cls.color }}>{cls.glyph}</i>{cls.short}<em>{'★'.repeat(card.rarity)}</em></span>
                    <span className="siege-card-name">{card.title}</span>
                    <span className="siege-card-meta">强度 {card.power} · 射程 {card.range} · {deployCost(state, card)} 带宽</span>
                    {room ? null : <span className="siege-card-full">塔位已满 {state.towers.length}/{state.maxTowers}</span>}
                    {card.affixes.length > 0 ? <span className="siege-card-affix">{card.affixes[0]}</span> : null}
                  </button>
                )
              })}
            </div>
            <div className="siege-skills" role="group" aria-label="主动技能">
              {SKILLS.map((sk) => {
                const ready = canUseSkill(state, sk.id)
                return (
                  <button
                    type="button"
                    key={sk.id}
                    className="siege-skill"
                    disabled={!ready}
                    title={sk.desc}
                    onClick={() => apply((s, c) => castSkill(s, c, sk.id))}
                  >
                    <span>{sk.glyph} {sk.name}</span>
                    <small>{sk.cost} 能量{state.cooldowns[sk.id] > 0 ? ` · 冷却 ${Math.ceil(state.cooldowns[sk.id] / 60)}s` : ''}</small>
                  </button>
                )
              })}
              <button
                type="button"
                className="siege-skill is-hero"
                disabled={!canUseHeroSkill(state)}
                title={state.bonus.skill.desc}
                onClick={() => apply((s, c) => castHeroSkill(s, c))}
              >
                <span>{state.bonus.skill.glyph} {state.bonus.skill.name} · {heroOf(state.team[0]).name}</span>
                <small>{state.bonus.skill.cost} 能量{state.heroCd > 0 ? ` · 冷却 ${Math.ceil(state.heroCd / 60)}s` : ''}</small>
              </button>
              <span className="siege-skill-note">部署装置 / 选遗物 / 放技能都要过知识检定：答对才放行并叠连击；答错这一步作废、扣 2 带宽</span>
            </div>
            {selectedTowerRow ? (
              <div className="siege-tower-actions" role="group" aria-label="塔操作">
                <span>{towerClassOf(selectedTowerRow.tower).name} · {selectedTowerRow.level} 级 · 护盾 {Math.round(selectedTowerRow.shield)}
                  {selectedTowerCard ? ` · 升级需 ${upgradeCost(selectedTowerRow, selectedTowerCard)} 带宽` : ''}
                </span>
                <button type="button" className="course-btn"
                  disabled={!selectedTowerCard || selectedTowerRow.level >= 3 || !!state.pendingQuiz || state.bandwidth < upgradeCost(selectedTowerRow, selectedTowerCard)}
                  title={selectedTowerRow.level >= 3 ? '已满 3 级' : selectedTowerCard ? `花 ${upgradeCost(selectedTowerRow, selectedTowerCard)} 带宽升一级（挂一次知识检定）` : undefined}
                  onClick={() => apply((s, c) => upgradeTower(s, c, selectedTowerRow.uid))}>
                  {selectedTowerRow.level >= 3 ? '已满级' : selectedTowerCard ? `升级（${upgradeCost(selectedTowerRow, selectedTowerCard)} 带宽）` : '升级'}
                </button>
                <button type="button" className="course-btn" disabled={!!state.pendingQuiz}
                  title={selectedTowerCard ? `退还该塔，回收 ${sellRefund(selectedTowerRow, selectedTowerCard)} 带宽，卡回手牌` : undefined}
                  onClick={() => { apply((s, c) => sellTower(s, c, selectedTowerRow.uid)); setSelectedTower(null) }}>
                  {selectedTowerCard ? `出售回收（+${sellRefund(selectedTowerRow, selectedTowerCard)} 带宽）` : '出售回收'}
                </button>
                <a className="course-btn" href={cardById(codex, selectedTowerRow.cardId)?.href ?? '#/pack'}>看这一屏 →</a>
              </div>
            ) : null}
            {selectedTowerRow && (state.preparing || state.betweenWaves) ? (
              <div className="siege-fusion" role="group" aria-label="塔融合">
                <div className="siege-fusion-head">塔融合 · 选另一座塔合流（两塔并一，威力 ×1.85；花 6 带宽；只在布阵期/波间）</div>
                <div className="siege-fusion-list">
                  {state.towers.filter((one) => one.uid !== selectedTowerRow.uid && canFuse(state, selectedTowerRow.uid, one.uid)).map((one) => {
                    const preview = fusionPreview(state, selectedTowerRow.uid, one.uid)
                    return (
                      <button type="button" key={one.uid} className="siege-fusion-btn"
                        onClick={() => { apply((s) => fuseTowers(s, selectedTowerRow.uid, one.uid)); setSelectedTower(null) }}>
                        <b>{preview?.glyph ?? '✦'} {preview?.name ?? '融合'}</b>
                        <small>{preview?.desc} · 将升到 {preview?.level} 级</small>
                      </button>
                    )
                  })}
                  {!state.towers.some((one) => one.uid !== selectedTowerRow.uid && canFuse(state, selectedTowerRow.uid, one.uid))
                    ? <span className="siege-fusion-empty">没有可融合的塔（融合后塔、带宽不足或战斗中不能融）</span> : null}
                </div>
              </div>
            ) : null}
          </main>

          <aside className="siege-info">
            <h3 className="siege-log-head">战场简报 <small>{chapterLore(state.topicId).node}</small></h3>
            <p className="siege-objective">{lore.objective}</p>
            <div className="siege-band-legend">
              <span className="siege-legend-title">克制环（本章主频段 {enemyBandOf(lore.dominant).name}）</span>
              <ul>
                {TOWER_CLASSES.map((one) => (
                  <li key={one.id}><i style={{ color: one.color }}>{one.glyph}</i> {one.short} → 克 {enemyBandOf(one.counters).short}</li>
                ))}
              </ul>
            </div>
            <ul className="siege-log" aria-label="战报">
              {[...state.log].reverse().slice(0, 12).map((line, i) => <li key={`${i}-${line.slice(0, 8)}`}>{line}</li>)}
            </ul>
            <p className="siege-stat">击杀 {state.stats.kills} · 漏过 {state.stats.leaks} · 克制命中 {state.stats.counterHits} · 学派 {state.stats.factionsUsed.length} · 塔类 {state.stats.towersUsed.length}</p>
          </aside>
        </div>
      ) : null}

      {/* 知识检定弹窗 */}
      {state.pendingQuiz ? (
        <div className="siege-quiz-mask" role="dialog" aria-modal="true" aria-label="知识检定">
          <section className="siege-quiz">
            <span className="eyebrow">知识检定 · 答对才执行 · 本波奖励剩余 {state.quizCharges}</span>
            <h2>{state.pendingQuiz.quiz.prompt}</h2>
            <p className="siege-quiz-kind">
              {state.pendingQuiz.quiz.kind === 'hit' ? '数值命中' : state.pendingQuiz.quiz.kind === 'match' ? '定义配对' : '结论判断'}
              {' · '}来自「{cardById(codex, state.pendingQuiz.cardId)?.title.slice(0, 22) ?? '知识塔'}」
            </p>
            <div className="siege-quiz-options" role="group" aria-label="检定选项">
              {state.pendingQuiz.quiz.options.map((option, at) => (
                <button type="button" key={`${at}-${option}`} className="siege-quiz-option" onClick={() => apply((s, c) => answerQuiz(s, c, at))}>
                  <span>{String.fromCharCode(65 + at)}</span> {option}
                </button>
              ))}
            </div>
            <p className="siege-quiz-hint">{state.quizCharges > 0
              ? `答对：这一步执行，连击 +1、能量 +${10 + 2 * (state.combo + 1)}；答错：这一步作废并扣 2 带宽。`
              : '本波奖励额度已用完：答对只记 1 次答对，不再叠连击与能量；答错这一步作废并扣 2 带宽。'}</p>
            {(() => {
              const card = cardById(codex, state.pendingQuiz.cardId)
              if (!card) return null
              const token = quizTactic(state.pendingQuiz.quiz, card)
              return <p className="siege-quiz-token">这一屏答对还会攒下「{token.glyph} {token.name}」：{token.desc}</p>
            })()}
            <a className="course-btn" href={state.pendingQuiz.quiz.href}>去这一屏找答案 →</a>
          </section>
        </div>
      ) : null}

      {/* 结算 */}
      {state.phase === 'won' || state.phase === 'lost' ? (
        <section className="siege-result" aria-label="本局结算">
          <span className="eyebrow">{state.phase === 'won' ? '链路光复' : '防线失守'}</span>
          <h2>{state.phase === 'won' ? lore.victory : lore.defeat}</h2>
          <div className="siege-result-stars"><Stars n={report.stars} /> <span>{report.won ? `${report.core}% 相干度` : `撑到第 ${report.wave} 波`}</span></div>
          <div className="siege-result-grid">
            <div><b>{report.kills}</b><span>击杀</span></div>
            <div><b>{report.leaks}</b><span>漏过</span></div>
            <div><b>{report.counterHits}</b><span>克制命中</span></div>
            <div><b>{report.quizRight}/{report.quizCount}</b><span>检定答对</span></div>
            <div><b>{report.maxCombo}</b><span>最高连击</span></div>
            <div><b>{report.missions.length}/{report.missionCount}</b><span>任务完成</span></div>
          </div>
          {report.leaks > 0 && report.leakWaves.length > 0 ? (
            <p className="siege-result-leaks">漏怪按波归因：{report.leakWaves.map((one) => `第 ${one.wave} 波 ×${one.count}`).join(' · ')}</p>
          ) : null}
          {report.achievements.length > 0 ? (
            <p className="siege-result-ach">本局解锁：{report.achievements.map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.name ?? id).join('、')}</p>
          ) : null}
          {state.phase === 'won' ? (
            <div className="siege-ending">
              <span className="eyebrow">相干倾向 {affinity >= 0 ? '+' : ''}{affinity} · {state.topicId === 'ch13' ? `结局「${ending.name}」` : `当前走向「${ending.name}」`}</span>
              {state.topicId === 'ch13' ? (
                <>
                  <h3>{ending.glyph} {ending.name}</h3>
                  <p className="siege-epilogue">{epilogueLines(ending, state.team).map((one) => one.text).join(' ')}</p>
                </>
              ) : null}
              <p className="siege-ending-hint">{ending.hint}{state.topicId === 'ch13' ? '' : ' · 十三盏灯全亮后，倾向会决定最后的结局。'}</p>
            </div>
          ) : null}
          <div className="siege-result-actions">
            <button type="button" className="course-btn" onClick={() => enterChapter(state.topicId)}>重打本章</button>
            {state.phase === 'won' && CHAPTER_LORE.findIndex((one) => one.topicId === state.topicId) < 12 ? (
              <button type="button" className="course-btn" onClick={() => enterChapter(CHAPTER_LORE[CHAPTER_LORE.findIndex((one) => one.topicId === state.topicId) + 1].topicId)}>进入下一章 →</button>
            ) : null}
            <a className="course-btn" href={`#/arcade?ch=${state.topicId}`}>做本章闯关题 →</a>
            <a className="course-btn" href="#/report">看学习报告 →</a>
          </div>
        </section>
      ) : null}

      <footer className="siege-foot">
        <p>全部 780 张知识塔、780 道检定题、十三章剧情与六类克制，均由八本内容包现算；战斗引擎纯函数、同种子可复现，成绩只存本机。</p>
        <a className="foot-limits" href="#/arcade">十三章闯关 · 查看</a>
        <a className="foot-limits" href="#/limits">已知限制 · 查看</a>
      </footer>
    </div>
  )
}

/**
 * 项目任务卡页（`#/project`，可带 `?id=comm`）：把一份课包派生成 3 张 PBL 项目卡。
 *
 * 借鉴 OpenMAIC 的项目式学习（PBL）形态：每张卡有角色、情境、步骤、验收清单与交付物，
 * 但全部由内容包现算（`projectBriefs`），不接模型、不写死答案。
 * 打勾状态只存在本机 `commlab.projects.v1`，不上传。
 */
import { useEffect, useMemo, useState } from 'react'
import { loadManifest, loadPack, mergePackEntries } from '../content/packs'
import { LOCAL_PACK_PATH, getLocalPack, listLocalPacks } from '../content/localPacks'
import {
  PROJECT_KEY,
  parseProjectStore,
  projectBriefs,
  projectMarkdown,
  projectProgress,
  serializeProjectStore,
  toggleCheck,
  type ProjectBrief,
  type ProjectStore,
} from '../course/project'
import { parsePackQuery } from '../router'
import type { CoursePack } from '../content/schema'

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; packs: CoursePack[] }
  | { kind: 'failed'; message: string }

function loadStore(): ProjectStore {
  try {
    return parseProjectStore(window.localStorage.getItem(PROJECT_KEY))
  } catch {
    return {}
  }
}

function saveStore(store: ProjectStore) {
  try {
    window.localStorage.setItem(PROJECT_KEY, serializeProjectStore(store))
  } catch {
    // 存储不可用时本页仍可打勾，只是刷新后不保留。
  }
}

export function ProjectPage() {
  const query = useMemo(() => parsePackQuery(window.location.hash), [])
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [store, setStore] = useState<ProjectStore>(() => loadStore())
  const [note, setNote] = useState('')

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const [local, manifest] = await Promise.all([listLocalPacks(), loadManifest()])
        const entries = mergePackEntries(manifest, local)
        const packs: CoursePack[] = []
        for (const entry of entries) {
          try {
            const pack =
              entry.path === LOCAL_PACK_PATH ? await getLocalPack(entry.id) : await loadPack(entry)
            if (pack) packs.push(pack)
          } catch {
            // 单个包读不出来不拖垮整页，其余包照常展示。
          }
        }
        if (packs.length === 0) throw new Error('一个内容包都没读出来')
        if (alive) setState({ kind: 'ready', packs })
      } catch (error) {
        if (alive) setState({ kind: 'failed', message: error instanceof Error ? error.message : String(error) })
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  if (state.kind === 'loading') {
    return (
      <main className="lab course project-page">
        <p className="lede">正在读内容包…</p>
      </main>
    )
  }
  if (state.kind === 'failed') {
    return (
      <main className="lab course project-page">
        <p className="lede">项目卡暂时生成不了：{state.message}。</p>
        <a className="course-btn" href="#/pack?id=comm">
          先去看内容包
        </a>
      </main>
    )
  }

  const pack = state.packs.find((one) => one.id === query.id) ?? state.packs[0]!
  const briefs = projectBriefs(pack)
  const checkedOf = (brief: ProjectBrief) => store[brief.id] ?? []

  const toggle = (brief: ProjectBrief, checkId: string) => {
    const nextChecked = toggleCheck(checkedOf(brief), checkId)
    const nextStore: ProjectStore = { ...store }
    if (nextChecked.length > 0) nextStore[brief.id] = nextChecked
    else delete nextStore[brief.id]
    setStore(nextStore)
    saveStore(nextStore)
  }

  const copy = async (brief: ProjectBrief) => {
    try {
      await navigator.clipboard.writeText(projectMarkdown(brief))
      setNote(`已复制「${brief.title}」的任务卡全文。`)
    } catch {
      setNote('这个浏览器没给剪贴板权限；验收清单可直接在页面上打勾。')
    }
  }

  const doneBriefs = briefs.filter((brief) => {
    const progress = projectProgress(brief, checkedOf(brief))
    return progress.total > 0 && progress.done === progress.total
  }).length

  return (
    <main className="lab course project-page">
      <p className="lede">
        <a href="#/">← 首页</a> · 项目任务卡 · <a href="#/report">学习报告 →</a>
      </p>
      <h1>项目任务卡</h1>
      <p className="lede project-lede">
        把一屏知识点做成一张小项目：有角色、有步骤、有验收清单和交付物。任务与标准都从当前内容包现算，
        打勾只存在本机浏览器里。
      </p>

      <nav className="project-tabs" aria-label="选择课包">
        {state.packs.map((one) => (
          <a
            key={one.id}
            className={`project-tab${one.id === pack.id ? ' is-active' : ''}`}
            href={`#/project?id=${encodeURIComponent(one.id)}`}
            aria-current={one.id === pack.id ? 'page' : undefined}
          >
            {one.title}
          </a>
        ))}
      </nav>

      <p className="project-summary">
        「{pack.title}」共 {briefs.length} 张项目卡，已完成 {doneBriefs} 张。
        {briefs.length > 0 ? (
          <button
            type="button"
            className="project-clear"
            onClick={() => {
              const nextStore: ProjectStore = { ...store }
              for (const brief of briefs) delete nextStore[brief.id]
              setStore(nextStore)
              saveStore(nextStore)
              setNote('已清空本包项目卡上的打勾记录（其他包不受影响）。')
            }}
          >
            清空本包打勾
          </button>
        ) : null}
      </p>
      {note ? (
        <p className="report-note" role="status">
          {note}
        </p>
      ) : null}

      {briefs.length === 0 ? (
        <p className="report-empty">
          这份内容包还没有可验收的屏（需要 fail 与 theory 字段）；换一份包，或按交换格式补全后再试。
        </p>
      ) : (
        <ol className="project-list">
          {briefs.map((brief, index) => {
            const checked = checkedOf(brief)
            const progress = projectProgress(brief, checked)
            const href = `#/pack?id=${encodeURIComponent(brief.pack)}&point=${encodeURIComponent(brief.pointId)}`
            return (
              <li key={brief.id} className="project-card">
                <header className="project-card-head">
                  <span className="project-card-no">项目 {index + 1}</span>
                  <h2>{brief.title}</h2>
                  <span className="project-card-progress">
                    {progress.done} / {progress.total} 项
                  </span>
                </header>
                <div className="project-card-bar" aria-hidden="true">
                  <span style={{ width: `${progress.percent}%` }} />
                </div>
                <p className="project-card-role">
                  <strong>角色</strong> {brief.role} · <a href={href}>去这一屏</a> ·{' '}
                  <a href={`#/lesson?id=${encodeURIComponent(brief.pack)}&kp=${encodeURIComponent(brief.pointId)}`}>
                    课堂模式
                  </a>
                </p>
                <p className="project-card-scenario">{brief.scenario}</p>
                <div className="project-card-goal">
                  <span>要回答的问题</span>
                  <p>{brief.goal}</p>
                </div>
                <ol className="project-steps">
                  {brief.steps.map((step) => (
                    <li key={step.title}>
                      <a href={step.href}>
                        <strong>{step.title}</strong>
                      </a>
                      <span>{step.detail}</span>
                    </li>
                  ))}
                </ol>
                <fieldset className="project-checks">
                  <legend>验收清单</legend>
                  {brief.checks.map((check) => {
                    const on = checked.includes(check.id)
                    return (
                      <label key={check.id} className={`project-check${on ? ' is-done' : ''}`}>
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => toggle(brief, check.id)}
                        />
                        <span>{check.text}</span>
                      </label>
                    )
                  })}
                </fieldset>
                <footer className="project-card-foot">
                  <p>
                    <strong>交付物</strong> {brief.deliverable}
                  </p>
                  <button type="button" onClick={() => void copy(brief)}>
                    复制任务卡
                  </button>
                </footer>
              </li>
            )
          })}
        </ol>
      )}
    </main>
  )
}

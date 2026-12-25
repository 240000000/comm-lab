/**
 * 手写 hash 路由。
 *
 * 约定：
 * - 首页是 `#/`，课程视图是 `#/course`，内容包是 `#/pack`（可带 `?id=signals`），
 *   QAM 页是 `#/qam`，卷积码页是 `#/conv`，
 *   OFDM 页是 `#/ofdm`，任务模式是 `#/mission`，答题模式是 `#/solve`，
 *   已知限制页是 `#/limits`（可带 `?part=import|solve|course|labs|privacy` 定位到小节）；
 *   课堂模式是 `#/lesson`（可带 `?id=comm&kp=<知识点>`，与 `#/pack` 同一套查询串）；
 *   学习报告是 `#/report`，项目任务卡是 `#/project`（可带 `?id=comm`）；
 *   十三章闯关是 `#/arcade`（可带 `?ch=ch08` 直接进一章），
 *   灯塔防线（剧情塔防）是 `#/siege`（可带 `?ch=ch08` 直接进一章）；
 * - 只靠 location.hash + hashchange 驱动，不引第三方路由库、不存额外状态，
 *   所以刷新、前进后退、地址栏手敲都走同一条路径；
 * - 空 hash 与未知路径一律回首页，避免手敲错地址出现空白页。
 */

export type Route =
  | 'home'
  | 'course'
  | 'pack'
  | 'qam'
  | 'conv'
  | 'ofdm'
  | 'mission'
  | 'solve'
  | 'limits'
  | 'path'
  | 'calendar'
  | 'counterexamples'
  | 'review'
  | 'search'
  | 'lesson'
  | 'report'
  | 'project'
  | 'arcade'
  | 'siege'

/**
 * 把 location.hash 解析成路由名。纯函数，不碰 window，便于单测。
 *
 * 任务模式回填实验台时地址会带查询串（`#/qam?order=16&snr=12&bits=1000`），
 * 路由只认问号前面的路径，查询串交给页面自己读。
 */
export function parseHash(hash: string): Route {
  const at = hash.indexOf('?')
  const withoutQuery = at === -1 ? hash : hash.slice(0, at)
  const path = withoutQuery.replace(/^#/, '').replace(/\/+$/, '')
  if (path === '/course') return 'course'
  if (path === '/pack') return 'pack'
  if (path === '/qam') return 'qam'
  if (path === '/conv') return 'conv'
  if (path === '/ofdm') return 'ofdm'
  if (path === '/mission') return 'mission'
  if (path === '/solve') return 'solve'
  if (path === '/limits') return 'limits'
  if (path === '/path') return 'path'
  if (path === '/calendar') return 'calendar'
  if (path === '/counterexamples') return 'counterexamples'
  if (path === '/review') return 'review'
  if (path === '/search') return 'search'
  if (path === '/lesson') return 'lesson'
  if (path === '/report') return 'report'
  if (path === '/project') return 'project'
  if (path === '/arcade') return 'arcade'
  if (path === '/siege') return 'siege'
  return 'home'
}

/** 当前地址对应的路由。 */
export function currentRoute(): Route {
  return parseHash(window.location.hash)
}

/**
 * 内容包页面要显示的包 id：`#/pack?id=signals` → `signals`，没写就返回空串
 * （页面据此显示第一份包，地址栏保持干净）。
 */
export type PackQuery = { id: string; point: string; params: Record<string, number>; alt: number }

export function parsePackQuery(hash: string): PackQuery {
  const at = hash.indexOf('?')
  const query = at === -1 ? '' : hash.slice(at + 1)
  const params = new URLSearchParams(query)
  const values: Record<string, number> = {}
  // 除了 id / kp / alt，其余键都当成滑块参数：数值才收，非数值忽略（手敲错地址不炸）。
  for (const [key, raw] of params) {
    if (key === 'id' || key === 'kp' || key === 'point' || key === 'alt') continue
    if (raw.trim() === '') continue
    const number = Number(raw)
    if (Number.isFinite(number)) values[key] = number
  }
  // 第几种讲法：正整数才算，0 与坏值都回到主视图。
  const altNumber = Number(params.get('alt') ?? 0)
  return {
    id: (params.get('id') ?? '').trim(),
    // R716：知识点的参数名在站内有两套写法——包页/课堂自己拼的是 `kp`，而反例索引、日历、路径、
    // 项目任务卡、学习报告生成的是 `point=`。以前只读 `kp`，那些入口点进来全落在包的第一屏；
    // 现在两种都认（`kp` 优先），并都从滑块参数里剔除。
    point: (params.get('kp') ?? params.get('point') ?? '').trim(),
    params: values,
    alt: Number.isInteger(altNumber) && altNumber > 0 ? altNumber : 0,
  }
}

/**
 * 把「包 + 知识点 + 非默认参数」拼回 hash，地址栏与「复制本屏链接」共用。
 * 参数按原样写，排序交给 URLSearchParams（插入顺序），刷新后复原同一屏。
 */
export function packHash(id: string, point = '', params: Record<string, number> = {}, alt = 0): string {
  const search = new URLSearchParams()
  search.set('id', id)
  if (point) search.set('kp', point)
  if (alt > 0) search.set('alt', String(alt))
  for (const [key, value] of Object.entries(params)) search.set(key, String(value))
  return `#/pack?${search.toString()}`
}

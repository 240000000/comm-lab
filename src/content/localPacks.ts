// 从别人机器上导进来的课包，存在浏览器里：刷新还在，换课页能把它们和仓库里的包
// 排在一起。单独一个库，不动书架那个库的版本号——书架升级一次要迁移书与 PDF，
// 为了存几份 JSON 去动它不划算。
import type { CoursePack, PackManifestEntry } from './schema'

/** 清单里的 path 用这个值表示「不在 public/content 下，在本机库里」。 */
export const LOCAL_PACK_PATH = 'local'

const DB_NAME = 'comm-lab-local-packs'
const DB_VERSION = 1
const STORE = 'packs'

/** 把包折成清单行；点数现算，不手写。 */
export function packToEntry(pack: CoursePack): PackManifestEntry {
  return {
    id: pack.id,
    title: pack.title,
    subtitle: pack.subtitle,
    major: pack.major,
    course: pack.course,
    textbook: pack.textbook,
    path: LOCAL_PACK_PATH,
    points: pack.points.length,
  }
}

let dbPromise: Promise<IDBDatabase | null> | null = null
let dbUnavailable = false

function openDb(): Promise<IDBDatabase | null> {
  if (dbUnavailable) return Promise.resolve(null)
  if (dbPromise) return dbPromise
  if (typeof indexedDB === 'undefined') {
    dbUnavailable = true
    return Promise.resolve(null)
  }
  dbPromise = new Promise((resolve) => {
    let settled = false
    const finish = (db: IDBDatabase | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (!db) dbPromise = null
      resolve(db)
    }
    const timer = setTimeout(() => {
      dbUnavailable = true
      finish(null)
    }, 1500)
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
    }
    request.onsuccess = () => {
      if (settled) {
        request.result.close()
        return
      }
      request.result.onclose = () => {
        dbPromise = null
      }
      finish(request.result)
    }
    request.onerror = () => finish(null)
    request.onblocked = () => {
      dbUnavailable = true
      finish(null)
    }
  })
  return dbPromise
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<T | null> {
  const db = await openDb()
  if (!db) return null
  return new Promise((resolve) => {
    let settled = false
    const finish = (value: T | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => {
      dbUnavailable = true
      finish(null)
    }, 1500)
    try {
      const tx = db.transaction(STORE, mode)
      const request = run(tx.objectStore(STORE))
      request.onsuccess = () => finish(request.result as T)
      request.onerror = () => finish(null)
      tx.oncomplete = () => {}
      tx.onerror = () => finish(null)
      tx.onabort = () => finish(null)
    } catch {
      finish(null)
    }
  })
}

let listCache: Promise<PackManifestEntry[]> | null = null

export function invalidateLocalPacks(): void {
  listCache = null
}

export function listLocalPacks(force = false): Promise<PackManifestEntry[]> {
  if (!force && listCache) return listCache
  const request = (async () => {
    const rows = await withStore<CoursePack[]>('readonly', (store) => store.getAll())
    if (!rows) return []
    return rows
      .filter((pack) => pack && typeof pack.id === 'string' && Array.isArray(pack.points))
      .map(packToEntry)
      .sort((a, b) => b.points - a.points || a.id.localeCompare(b.id))
  })()
  listCache = request
  void request.catch(() => {
    if (listCache === request) listCache = null
  })
  return request
}

export async function getLocalPack(id: string): Promise<CoursePack | null> {
  return withStore<CoursePack>('readonly', (store) => store.get(id))
}

export async function saveLocalPack(pack: CoursePack): Promise<boolean> {
  const saved = await withStore<IDBValidKey>('readwrite', (store) => store.put(pack))
  if (saved !== null) invalidateLocalPacks()
  return saved !== null
}

export async function removeLocalPack(id: string): Promise<void> {
  await withStore<undefined>('readwrite', (store) => store.delete(id))
  invalidateLocalPacks()
}

/** 一本书派生的两个本机包 id：按章草稿（draft-）与模型生成（llm-）；规则与 draftPackId / localPackIdOf 一致。 */
export function bookLocalPackIds(bookId: string): string[] {
  const base = (bookId ?? '').toLowerCase()
  const draft = base.replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
  const llm = base.replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '')
  return [`draft-${draft || 'imported'}`, `llm-${llm || 'book'}`]
}

/** 书从书架删掉/清空后，连带删掉按它生成的草稿包与模型包；用户独立导入的课包不动。 */
export async function removeBookLocalPacks(bookId: string): Promise<void> {
  invalidateLocalPacks()
  for (const id of bookLocalPackIds(bookId)) await removeLocalPack(id)
}

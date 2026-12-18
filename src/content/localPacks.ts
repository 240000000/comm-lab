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

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    let settled = false
    const finish = (db: IDBDatabase | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(db)
    }
    const timer = setTimeout(() => finish(null), 1500)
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
      finish(request.result)
    }
    request.onerror = () => finish(null)
    request.onblocked = () => finish(null)
  })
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
    const timer = setTimeout(() => finish(null), 1500)
    try {
      const tx = db.transaction(STORE, mode)
      const request = run(tx.objectStore(STORE))
      request.onsuccess = () => finish(request.result as T)
      request.onerror = () => finish(null)
      tx.oncomplete = () => db.close()
      tx.onerror = () => finish(null)
      tx.onabort = () => finish(null)
    } catch {
      db.close()
      finish(null)
    }
  })
}

export async function listLocalPacks(): Promise<PackManifestEntry[]> {
  const rows = await withStore<CoursePack[]>('readonly', (store) => store.getAll())
  if (!rows) return []
  return rows
    .filter((pack) => pack && typeof pack.id === 'string' && Array.isArray(pack.points))
    .map(packToEntry)
    .sort((a, b) => b.points - a.points || a.id.localeCompare(b.id))
}

export async function getLocalPack(id: string): Promise<CoursePack | null> {
  return withStore<CoursePack>('readonly', (store) => store.get(id))
}

export async function saveLocalPack(pack: CoursePack): Promise<boolean> {
  const saved = await withStore<IDBValidKey>('readwrite', (store) => store.put(pack))
  return saved !== null
}

export async function removeLocalPack(id: string): Promise<void> {
  await withStore<undefined>('readwrite', (store) => store.delete(id))
}

import { msg as tx } from './i18n'
import { rollup, type Mode, type TaskRow } from './batch'
import type { Layout } from './layout'
export type Project = {
  rows: TaskRow[]
  mode: Mode
  temporary: Mode[]
  layout: Layout
}
import { lockBatch, unlockBatch, type BatchSession, type Vault } from './vault'
export type Entry = {
  encrypted?: boolean
  id: string
  name: string
  rev: number
  updated: number
  stats: ReturnType<typeof rollup>
}
export type Single = {
  kind: '库存' | '通用'
  counts: ReturnType<typeof rollup>['counts']
  sources: string[]
}
export type Report = {
  auto?: number
  locked?: Single['kind']
  single?: Single
  id: string
  name: string
  batch: string
  updated: number
  size: number
  title: string
}
type Header = Omit<Project, 'rows'> & { ids: number[] }
export const stores = [
  'catalog',
  'projects',
  'parts',
  'reports',
  'files',
  'templates',
]
export async function transaction<T>(
  names: string[],
  write: boolean,
  work: (
    get: (n: string) => IDBObjectStore,
    done: (x: T) => void,
    fail: (msg: string) => void,
  ) => void,
) {
  const db = await new Promise<IDBDatabase>((yes, no) => {
    const req = indexedDB.open('rowrecheck-work-v1', 1)
    req.onupgradeneeded = () =>
      stores.forEach((n) => req.result.createObjectStore(n))
    req.onerror = () => no(req.error)
    req.onsuccess = () => yes(req.result)
  })
  try {
    return await new Promise<T>((yes, no) => {
      const tx = db.transaction(names, write ? 'readwrite' : 'readonly')
      let result: T
      tx.oncomplete = () => yes(result)
      tx.onabort = () => no(tx.error)
      try {
        work(
          (n) => tx.objectStore(n),
          (x) => {
            result = x
          },
          (msg) => {
            no(new Error(msg))
            tx.abort()
          },
        )
      } catch (e) {
        tx.abort()
        no(e)
      }
    })
  } finally {
    db.close()
  }
}
export function storageMessage(e: unknown) {
  if (
    e instanceof Error &&
    (e.message.startsWith('批次') ||
      e.message === tx(changed) ||
      e.message === tx('批次加密状态已变化，请重新解锁。') ||
      e.message === tx('批次含超过 5 MiB 的文件，请移除或替换后保存。'))
  )
    return e.message
  return tx('本机存储不可用、文件已变化或空间不足。请检查权限和磁盘空间。')
}
const owned = new WeakSet<File>()
function remember(rows: TaskRow[]) {
  for (const row of rows)
    for (const ref of [row.a, row.b, row.unknown]) if (ref) owned.add(ref.file)
}
async function copySources(rows: TaskRow[]) {
  const copy = []
  for (const r of rows) {
    let row = r
    for (const key of ['a', 'b', 'unknown'] as const) {
      const ref = r[key]
      if (!ref || owned.has(ref.file)) continue
      const f = ref.file
      if (f.size > 5 * 1024 * 1024)
        throw Error(tx('批次含超过 5 MiB 的文件，请移除或替换后保存。'))
      const file = new File([await f.arrayBuffer()], f.name, {
        type: f.type,
        lastModified: f.lastModified,
      })
      owned.add(file)
      row = { ...row, [key]: { ...ref, file } }
    }
    copy.push(row)
  }
  return copy
}
const range = (id: string) =>
  IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER])
const tables = ['catalog', 'projects', 'parts']
const changed = '批次已在其他窗口修改或删除。请另存新批次或重新打开历史。'
export async function checkpoint(
  project: Project,
  name: string,
  previous?: Entry,
  before: TaskRow[] = [],
  secret?: BatchSession,
) {
  const { rows: input, ...config } = project
  const rows = await copySources(input)
  if (previous && Boolean(previous.encrypted) !== Boolean(secret))
    throw Error(tx('批次加密状态已变化，请重新解锁。'))
  const vault = secret
    ? await lockBatch({ ...config, rows }, secret)
    : undefined
  const id = previous?.id ?? crypto.randomUUID()
  const entry: Entry = {
    id,
    name,
    rev: (previous?.rev ?? 0) + 1,
    updated: Date.now(),
    ...(secret ? { encrypted: true } : {}),
    stats: rollup(secret ? [] : rows),
  }
  return transaction<{ entry: Entry; rows: TaskRow[] }>(
    tables,
    true,
    (get, done, fail) => {
      const check = get('catalog').get(id)
      check.onsuccess = () => {
        if (check.result?.rev !== previous?.rev) return fail(tx(changed))
        if (vault) {
          get('projects').put(vault, id)
          get('catalog').put(entry, id)
          done({ entry, rows })
          return
        }
        const parts = get('parts')
        const ids = rows.map((r) => r.id)
        for (const row of before)
          if (!ids.includes(row.id)) parts.delete([id, row.id])
        for (const row of rows)
          if (!previous || !before.includes(row)) parts.put(row, [id, row.id])
        get('projects').put({ ...config, ids }, id)
        get('catalog').put(entry, id)
        done({ entry, rows })
      }
    },
  )
}
export async function restore(entry: Entry, secret?: BatchSession) {
  if (entry.encrypted) {
    if (!secret) throw Error(tx('批次需要口令。'))
    const vault = await transaction<Vault>(tables, false, (get, done, fail) => {
      const check = get('catalog').get(entry.id),
        file = get('projects').get(entry.id)
      file.onsuccess = () => {
        if (!check.result?.encrypted || check.result.rev !== entry.rev)
          return fail(tx(changed))
        done(file.result)
      }
    })
    const project = await unlockBatch(vault, secret)
    remember(project.rows)
    return project
  }
  return transaction<Project>(tables, false, (get, done, fail) => {
    const check = get('catalog').get(entry.id),
      header = get('projects').get(entry.id),
      parts = get('parts').getAll(range(entry.id))
    parts.onsuccess = () => {
      if (check.result?.rev !== entry.rev) return fail(tx(changed))
      const h: Header = header.result
      const map = new Map<number, TaskRow>(parts.result.map((r) => [r.id, r]))
      const rows = h?.ids?.map((id) => map.get(id)!)
      if (
        !rows?.length ||
        rows.some(
          (r) =>
            !r ||
            (!r.a && !r.b && !r.unknown) ||
            [r.a, r.b, r.unknown].some((f) => f && !(f.file instanceof File)) ||
            (r.out && !(r.out.detail instanceof Blob)),
        )
      )
        return fail(tx('批次数据不完整，无法恢复。'))
      remember(rows)
      done({ rows, mode: h.mode, temporary: h.temporary, layout: h.layout })
    }
  })
}
export function eraseBatch(entry: Entry) {
  return transaction<void>(tables, true, (get, done, fail) => {
    const check = get('catalog').get(entry.id)
    check.onsuccess = () => {
      if (check.result?.rev !== entry.rev) return fail(tx(changed))
      get('catalog').delete(entry.id)
      get('projects').delete(entry.id)
      get('parts').delete(range(entry.id))
      done()
    }
  })
}
export function archiveReport(
  batch: string,
  name: string,
  title: string,
  blob: Blob,
  single?: Single,
  locked?: Single['kind'],
) {
  const report: Report = {
    single,
    locked,
    batch,
    name,
    title,
    id: crypto.randomUUID(),
    updated: Date.now(),
    size: blob.size,
  }
  return transaction<void>(['reports', 'files'], true, (get, done) => {
    get('reports').put(report, report.id)
    get('files').put(blob, report.id)
    done()
  })
}
export function eraseReport(id: string) {
  return transaction<void>(['reports', 'files'], true, (get, done) => {
    get('reports').delete(id)
    get('files').delete(id)
    done()
  })
}
export function reportFile(id: string) {
  return transaction<Blob>(['files'], false, (get, done, fail) => {
    const q = get('files').get(id)
    q.onsuccess = () =>
      q.result instanceof Blob ? done(q.result) : fail(tx('批次报告已不存在。'))
  })
}
export function catalog<K extends 'catalog' | 'reports' | 'templates'>(
  name: K,
) {
  return transaction<
    { catalog: Entry; reports: Report; templates: Layout }[K][]
  >([name], false, (get, done) => {
    const q = get(name).getAll()
    q.onsuccess = () => done(q.result)
  })
}
export function saveLayout(l: Layout, remove = false) {
  return transaction<void>(['templates'], true, (get, done) => {
    if (remove) get('templates').delete(l.name)
    else get('templates').put(l, l.name)
    done()
  })
}

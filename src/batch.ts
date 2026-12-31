import { msg as tx, locale, type Locale } from './i18n'
import type { Rule } from './library'
import type { Template } from './storage'
import type { Status } from './engine'

// Rotate parsers between pairs only. Large or compressed inputs can leave large decoder heaps.
export function recycleBatch(
  low: boolean,
  pairs: number,
  bytes: number,
  excel: boolean,
) {
  return (
    pairs >= (low ? 2 : excel ? 4 : 8) || bytes >= (low ? 2 : 4) * 1024 * 1024
  )
}

export type Mode =
  | { kind: 'general'; rule?: Rule; industry?: import('./industry').Industry }
  | { kind: 'inventory'; rule?: Template }
export const modeLabel = (m: Mode) =>
  (m.kind === 'general' ? tx('通用') : tx('库存')) +
  ' · ' +
  (m.rule?.name ??
    (m.kind === 'general'
      ? m.industry
        ? tx(m.industry)
        : undefined
      : undefined) ??
    tx('按列名推荐'))
export type RangeSpec = {
  sheet?: string
  line?: number
  depth?: number
  end?: number
  ack?: boolean
}
export type Setup = { a: RangeSpec; b: RangeSpec; identical?: boolean }
export type FileRef = { id: number; file: File; path?: string }
export type BatchNotes = {
  mapping: string
  warning: string
  sources: [string, string]
}
export type Summary = BatchNotes & {
  alternate?: BatchNotes & { lang: Locale }
  counts: Record<Status, number>
  total: number
  shared: number
  detail: Blob
  lines: number
  preview: string[][]
}
export function notesFor(out: Omit<Summary, 'preview'> | undefined) {
  return out?.alternate?.lang === locale() ? out.alternate : out
}
export type TaskRow = {
  id: number
  a?: FileRef
  b?: FileRef
  unknown?: FileRef
  origin: string
  setup: Setup
  mode: Mode
  attempts: number
  retry?: boolean
  error?: string
  out?: Summary
  meta?: [string[], string[]]
}
export type Side = 'a' | 'b' | 'unknown'
export const left = (x: TaskRow) => x.a ?? x.unknown
export const paired = (x: ReportRow) => !!x.a && !!x.b
export const rowState = (r: ReportRow) =>
  !paired(r)
    ? tx('未配对')
    : r.out
      ? tx('已完成')
      : r.error
        ? tx('失败')
        : tx('待核对')
export const fresh = (): Setup => ({ a: {}, b: {} })
export function revise(r: TaskRow, p: Partial<TaskRow>): TaskRow {
  return {
    ...r,
    retry: !!r.error || r.retry,
    ...p,
    out: undefined,
    error: undefined,
    meta: undefined,
  }
}
const date =
  /(?:^|[ _.-]|(?<=[^0-9]))((?:19|20)\d{2})[年月._-]?(0[1-9]|1[0-2])(?:[月._-]?(0[1-9]|[12]\d|3[01])日?)?月?(?!\d)/g
const clean = (x: string) =>
  x
    .toLowerCase()
    .trim()
    .replace(/^[\s._-]+|[\s._-]+$/g, '')
export function signature(name: string) {
  const base = clean(name.replace(/\.(xlsx|csv)$/i, ''))
    .replace(/((?:19|20)\d{2}[年._-])([1-9])(?=$|[月._-])/g, '$10$2')
    .replace(/((?:19|20)\d{2}[年._-]\d{2}[月._-])([1-9])(?=$|日)/g, '$10$2')
  const markers = Array.from(
    base.matchAll(
      /上期|本期|上月|本月|旧版|新版|(?<![a-z0-9])(?:old|new|before|after|previous|current)(?![a-z0-9])/g,
    ),
  )
  if (markers.length > 1) return { key: '' }
  const tag = markers[0]?.[0]
  const side: Side = tag
    ? /^(上期|上月|旧版|old|before|previous)$/.test(tag)
      ? 'a'
      : 'b'
    : 'unknown'
  const raw = tag ? clean(base.replace(tag, '')) : base
  const dates = Array.from(raw.matchAll(date))
  if (dates.length > 1) return { key: '', side }
  const d = dates[0]
  if (
    d &&
    d[3] &&
    new Date(Date.UTC(+d[1], +d[2] - 1, +d[3])).getUTCDate() !== +d[3]
  )
    return { key: '', side }
  const key = d ? clean(raw.replace(d[0], d.index === 0 ? '' : '_')) : raw
  return {
    key: key || (tag ? '#period' : d ? '#date' : ''),
    side,
    stamp: d ? d[1] + d[2] + (d[3] || '') : undefined,
  }
}

type ReportRef = { path?: string; file: Pick<File, 'name'> }
export type ReportRow = Pick<
  TaskRow,
  'id' | 'origin' | 'mode' | 'attempts' | 'error'
> & {
  a?: ReportRef
  b?: ReportRef
  unknown?: ReportRef
  out?: Omit<Summary, 'preview'>
}
// Never send source blobs, setup or previews back to the export worker.
export function reportRows(
  rows: TaskRow[],
  includeDetails = true,
): ReportRow[] {
  const label = (ref?: FileRef) =>
    ref && { path: ref.path, file: { name: ref.file.name } }
  const empty = new Blob()
  return rows.map(
    ({ id, origin, mode, attempts, error, a, b, unknown, out }) => {
      const result: ReportRow = {
        id,
        origin,
        mode,
        attempts,
        error,
        a: label(a),
        b: label(b),
        unknown: label(unknown),
      }
      if (out) {
        const { preview, detail, ...stats } = out
        result.out = { ...stats, detail: includeDetails ? detail : empty }
      }
      return result
    },
  )
}
export const fileLabel = (f?: ReportRef) => f?.path || f?.file.name || ''
export function folderFiles(files: File[]) {
  return files.filter(
    (f) =>
      /\.(xlsx|csv)$/i.test(f.name) &&
      !f.name.startsWith('~$') &&
      !(f.webkitRelativePath || f.name)
        .split('/')
        .some((x) => x.startsWith('.') || x === '__MACOSX'),
  )
}
export function fileSignature(f: FileRef): {
  key: string
  side?: Side
  stamp?: string
} {
  if (!f.path) return signature(f.file.name)
  const parts = f.path.split('/').map(signature)
  const sides = new Set(
    parts.map((x) => x.side).filter((x) => x && x !== 'unknown'),
  )
  const dates = new Set(parts.map((x) => x.stamp).filter(Boolean))
  if (parts.some((x) => !x.key) || sides.size > 1 || dates.size > 1)
    return { key: '' }
  const filename = parts.pop()!
  const dirs = parts
    .map((x) => x.key)
    .filter((k) => k !== '#period' && k !== '#date')
  return {
    key: JSON.stringify([...dirs, filename.key]),
    side: [...sides][0] ?? 'unknown',
    stamp: [...dates][0],
  }
}
// Match only unique names. Once reviewed, a pair must not change behind the user.
export function arrange(rows: TaskRow[]): TaskRow[] {
  const byKey = new Map<string, TaskRow[]>()
  for (const r of rows) {
    if (r.origin === '手动指定' || r.attempts) continue
    const { key } = fileSignature((left(r) ?? r.b)!)
    if (key) byKey.set(key, [...(byKey.get(key) ?? []), r])
  }
  const changes = new Map<number, TaskRow | null>()
  for (const group of byKey.values()) {
    const files = group.flatMap((r) =>
      [r.a, r.b, r.unknown].filter((x): x is FileRef => !!x),
    )
    if (files.length > 2) {
      for (const r of group)
        if (paired(r)) {
          changes.set(r.id, {
            ...r,
            b: undefined,
            origin: '同名冲突',
            setup: fresh(),
          })
          changes.set(r.b!.id, {
            id: r.b!.id,
            b: r.b,
            origin: '同名冲突',
            mode: r.mode,
            attempts: 0,
            setup: fresh(),
          })
        }
      continue
    }
    if (group.length !== 2) continue
    let [l, r] = group
    let [first, second] = files.map(fileSignature)
    let reason = '名称匹配'
    if (l.unknown || r.unknown) {
      if (
        !first.stamp ||
        !second.stamp ||
        first.stamp.length !== second.stamp.length ||
        first.stamp === second.stamp
      )
        continue
      if (first.stamp > second.stamp) [l, r] = [r, l]
      if (l.b || r.a) continue
      reason = '日期匹配'
    } else {
      if (l.b) {
        ;[l, r] = [r, l]
        ;[first, second] = [second, first]
      }
      if (!l.a || !r.b) continue
      if (
        first.stamp &&
        second.stamp &&
        (first.stamp.length !== second.stamp.length ||
          first.stamp > second.stamp)
      )
        continue
    }
    const a = l.a ?? l.unknown,
      b = r.b ?? r.unknown
    if (!a || !b) continue
    changes.set(l.id, {
      ...l,
      a,
      b,
      unknown: undefined,
      origin: a.path || b.path ? '目录 · ' + reason : reason,
    })
    changes.set(r.id, null)
  }
  const result = rows.flatMap((r) =>
    changes.has(r.id) ? (changes.get(r.id) ?? []) : r,
  )
  for (const [id, x] of changes)
    if (x && !rows.some((r) => r.id === id)) result.push(x)
  return result
}
export function addFiles(
  rows: TaskRow[],
  files: FileRef[],
  side: Side,
  mode: Mode,
) {
  if (rows.reduce((n, r) => n + (paired(r) ? 2 : 1), 0) + files.length > 100)
    throw Error(tx('每批最多 100 份文件。请分批导入。'))
  const incoming = files.map((ref) => {
    const type =
      side === 'unknown' ? (fileSignature(ref).side ?? 'unknown') : side
    return {
      id: ref.id,
      [type]: ref,
      origin: '待指定',
      mode,
      attempts: 0,
      setup: fresh(),
    } as TaskRow
  })
  return arrange([...rows, ...incoming])
}
export function manual(rows: TaskRow[], id: number, other: number) {
  const r = rows.find((x) => x.id === id)
  if (!r || !left(r)) return rows
  const target = rows.find((x) => x.id === other && x.id !== id && !x.a)
  if (other && !target) return rows
  const next = rows
    .filter((x) => x !== target)
    .map((x) =>
      x !== r
        ? x
        : revise(r, {
            a: left(r),
            unknown: undefined,
            b: target?.b ?? target?.unknown,
            origin: '手动指定',
            setup: fresh(),
            attempts: 0,
            retry: false,
          }),
    )
  if (r.b)
    next.push({
      b: r.b,
      id: r.b.id,
      origin: '手动指定',
      mode: r.mode,
      setup: fresh(),
      attempts: 0,
    })
  return next
}
export const emptyCounts = () => ({
  changed: 0,
  same: 0,
  pending: 0,
  added: 0,
  removed: 0,
})
export function rollup(rows: ReportRow[]) {
  const counts = emptyCounts()
  let completed = 0,
    failed = 0,
    total = 0,
    waiting = 0,
    lines = 0,
    bytes = 0
  for (const r of rows) {
    if (r.out) {
      completed++
      total += r.out.total
      lines += r.out.lines
      bytes += r.out.detail.size
      for (const k of Object.keys(counts) as Status[])
        counts[k] += r.out.counts[k]
    } else if (r.error) failed++
    else if (paired(r)) waiting++
  }
  return {
    completed,
    failed,
    waiting,
    unpaired: rows.length - completed - failed - waiting,
    total,
    counts,
    lines,
    bytes,
  }
}

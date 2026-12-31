import { msg as tx } from './i18n'
import { fields, roles, type Role, type Mapping } from './engine'

export type Columns = Record<Role, string>
export type Template = {
  name: string
  columns: [Columns, Columns]
  saved: string
}
export function selectColumns(headers: string[], map: Mapping) {
  return Object.fromEntries(
    fields.map((key) => [key, headers[map[key]] ?? '']),
  ) as Columns
}
export function restore(headers: string[], columns: Columns) {
  return Object.fromEntries(
    fields.map((key) => [
      key,
      columns[key] ? headers.indexOf(columns[key]) : -1,
    ]),
  ) as Mapping
}
export function missing(headers: string[], columns: Columns) {
  return fields
    .filter((f) => columns[f] && !headers.includes(columns[f]))
    .map((k) => roles[k])
}
// Only labels and metadata enter this store. Never persist workbook rows.
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('rowrecheck-templates', 1)
    request.onupgradeneeded = () =>
      request.result.createObjectStore('rules', { keyPath: 'name' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(Error(tx('存储被占用')))
  })
}
export async function templates(change?: {
  save?: Template
  remove?: string
  batch?: Template[]
  beforeCommit?: (items: Template[]) => void
}) {
  const db = await open()
  try {
    return await new Promise<Template[]>((resolve, reject) => {
      const tx = db.transaction('rules', change ? 'readwrite' : 'readonly')
      const store = tx.objectStore('rules')
      if (change?.remove) store.delete(change.remove)
      if (change?.save) store.add(change.save)
      for (const item of change?.batch ?? []) store.add(item)
      const read = store.getAll()
      read.onsuccess = () => {
        try {
          change?.beforeCommit?.(read.result)
        } catch (err) {
          tx.abort()
          reject(err)
        }
      }
      tx.oncomplete = () => resolve(read.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

const schema = 'rowrecheck/rules-1'
export function encodeRules(rules: Template[]) {
  return JSON.stringify({ schema, rules }, null, 2)
}
function invalid(): never {
  throw Error(
    tx(
      '备份内容无效。请选择核表记导出的规则 JSON，不能含数据行、空字段或重复列。',
    ),
  )
}
function shape(value: unknown, keys: string[]) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== keys.length ||
    keys.some((key) => !Object.hasOwn(value, key))
  )
    invalid()
}
function clean(value: unknown, limit: number, optional = false) {
  if (
    typeof value !== 'string' ||
    value.length > limit ||
    value.trim() !== value ||
    (!optional && !value) ||
    /[\u0000-\u001f]/.test(value)
  )
    invalid()
  return value
}
export function decodeRules(raw: string, current: Template[]): Template[] {
  if (new TextEncoder().encode(raw).length > 512000)
    throw Error(tx('规则文件超过 500 KiB，请分批导入。'))
  let json
  try {
    json = JSON.parse(raw)
  } catch {
    invalid()
  }
  shape(json, ['schema', 'rules'])
  if (
    json.schema !== schema ||
    !Array.isArray(json.rules) ||
    !json.rules.length ||
    json.rules.length > 200
  )
    invalid()
  const names = new Set(current.map((r) => r.name))
  return json.rules.map((t: Template) => {
    shape(t, ['name', 'columns', 'saved'])
    const base = clean(t.name, 48)
    let name = base,
      num = 1
    while (names.has(name)) {
      name = base.slice(0, 37) + tx(' (导入 ') + num++ + ')'
    }
    names.add(name)
    if (!Array.isArray(t.columns) || t.columns.length !== 2) invalid()
    for (const c of t.columns) {
      shape(c, fields)
      const values = fields
        .map((k) => clean(c[k], 4096, k === 'bin').toLowerCase())
        .filter(Boolean)
      if (new Set(values).size !== values.length) invalid()
    }
    return { name, columns: t.columns, saved: clean(t.saved, 60) }
  })
}

import { msg as tx } from './i18n'
import {
  transaction,
  stores,
  type Entry,
  type Report,
  type Project,
} from './archive'
import { rollup, type TaskRow } from './batch'
import { currentLibrary, importPlan, prepare, packRules } from './migration'
import { colors, formats, type Layout } from './layout'
import type { Vault } from './vault'
const currentVault = new TextEncoder().encode('RRCBK003')
const withVault = new TextEncoder().encode('RRCBK002')
const magic = new TextEncoder().encode('RRCBK001')
const chunk = 4 * 1024 * 1024,
  limit = 1024 * 1024 * 1024
const invalid = '备份已损坏、版本不兼容或口令不正确。'
function check(ok: unknown): asserts ok {
  if (!ok) throw Error(tx(invalid))
}
function number(n: number) {
  const a = new Uint8Array(4)
  new DataView(a.buffer).setUint32(0, n)
  return a
}
async function keyFor(password: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}
// One authenticated record per chunk. The header binds the full length, the IV binds the position.
async function crypt(
  input: Blob,
  head: Uint8Array<ArrayBuffer>,
  pw: string | CryptoKey,
  dec: boolean,
) {
  // Batch records have a session root. The random salt in each header gives each record a fresh AES key.
  const key =
      typeof pw === 'string'
        ? await keyFor(pw, head.slice(8, 24))
        : await crypto.subtle.deriveKey(
            {
              name: 'HKDF',
              hash: 'SHA-256',
              salt: head.slice(8, 24),
              info: head.slice(0, 8),
            },
            pw,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt'],
          ),
    stride = chunk + (dec ? 16 : 0)
  const parts: Blob[] = []
  for (let pos = 0, i = 0; pos < input.size; pos += stride, i++) {
    const iv = new Uint8Array(12)
    iv.set(head.subarray(24, 32))
    iv.set(number(i), 8)
    const raw = await input.slice(pos, pos + stride).arrayBuffer()
    const algo = { name: 'AES-GCM', iv, additionalData: head }
    parts.push(
      new Blob([
        dec
          ? await crypto.subtle.decrypt(algo, key, raw)
          : await crypto.subtle.encrypt(algo, key, raw),
      ]),
    )
  }
  return new Blob(parts)
}
type Data = {
  vaults?: { name: string; vault: Vault }[]
  batches: { name: string; project: Project }[]
  reports: { info: Report; file: Blob }[]
  templates: Layout[]
  rules: string
}
type Raw = {
  catalog: Entry[]
  projects: Map<string, Omit<Project, 'rows'> & { ids: number[] }>
  parts: Map<string, TaskRow>
  reports: Report[]
  files: Map<string, Blob>
  templates: Layout[]
}
async function collect(): Promise<Data> {
  const lib = await currentLibrary()
  const raw = await transaction<Raw>(stores, false, (get, done) => {
    const entries = get('catalog').getAll(),
      templates = get('templates').getAll(),
      reports = get('reports').getAll()
    const keys = ['projects', 'parts', 'files'].map((n) => get(n).getAllKeys())
    const vals = ['projects', 'parts', 'files'].map((n) => get(n).getAll())
    vals[2].onsuccess = () => {
      const map = (i: number) =>
        new Map(keys[i].result.map((k, j) => [String(k), vals[i].result[j]]))
      done({
        catalog: entries.result,
        templates: templates.result,
        reports: reports.result,
        projects: map(0),
        parts: map(1),
        files: map(2),
      })
    }
  })
  return {
    rules:
      lib.inventory.length || lib.general.length
        ? packRules(lib.inventory, lib.general)
        : '',
    templates: raw.templates,
    vaults: raw.catalog
      .filter((e) => e.encrypted)
      .map((e) => ({
        name: e.name,
        vault: raw.projects.get(e.id) as unknown as Vault,
      })),
    batches: raw.catalog
      .filter((e) => !e.encrypted)
      .map((e) => {
        const h = raw.projects.get(e.id)!
        const { ids, ...config } = h
        return {
          name: e.name,
          project: {
            ...config,
            rows: ids.map((id) => raw.parts.get(e.id + ',' + id)!),
          },
        }
      }),
    reports: raw.reports.map((info) => ({
      info,
      file: raw.files.get(info.id)!,
    })),
  }
}
function validLayout(l: Layout) {
  check(
    l &&
      [l.name, l.title, l.company, l.reviewer, l.author, l.note ?? ''].every(
        (v) => typeof v === 'string' && v.length <= 200,
      ) &&
      Object.hasOwn(colors, l.color) &&
      Object.hasOwn(formats, l.format),
  )
  if (l.omit !== undefined)
    check(
      Array.isArray(l.omit) &&
        l.omit.every((v) => Number.isInteger(v) && v > 0 && v <= 18),
    )
  if (l.logo)
    check(
      l.logo.length < 600000 &&
        /^data:image\/png;base64,[a-z0-9+/=]+$/i.test(l.logo),
    )
}
function validate(d: Data) {
  check(
    Array.isArray(d.templates) &&
      Array.isArray(d.reports) &&
      Array.isArray(d.batches) &&
      typeof d.rules === 'string',
  )
  for (const t of d.templates) {
    validLayout(t)
    check(t.name)
  }
  for (const { info, file } of d.reports) {
    check(
      file instanceof Blob &&
        info.size === file.size &&
        typeof info.name === 'string' &&
        (info.locked !== undefined
          ? !info.single &&
            ['库存', '通用'].includes(info.locked) &&
            info.name === '加密任务.rrtask'
          : /^[^\\/:*?"<>|]+\.(pdf|xlsx|csv)$/i.test(info.name)) &&
        typeof info.batch === 'string' &&
        typeof info.title === 'string',
    )
    if (info.auto !== undefined)
      check(info.locked && Number.isSafeInteger(info.auto) && info.auto > 0)
    if (info.single)
      check(
        ['库存', '通用'].includes(info.single.kind) &&
          Array.isArray(info.single.sources) &&
          info.single.counts,
      )
  }
  if (d.vaults !== undefined) {
    check(Array.isArray(d.vaults))
    for (const { name, vault } of d.vaults) {
      check(
        typeof name === 'string' &&
          name.length > 0 &&
          (vault.salt === undefined ||
            (vault.salt instanceof Blob && vault.salt.size === 32)) &&
          vault.manifest instanceof Blob &&
          Array.isArray(vault.items) &&
          vault.items.length > 0 &&
          vault.items.length <= 100 &&
          vault.items.every((x) => x instanceof Blob),
      )
    }
  }
  for (const { project, name } of d.batches) {
    check(typeof name === 'string' && name.length > 0)
    validateProject(project)
  }
}
export function validateProject(p: Project) {
  check(p.rows.length > 0 && p.rows.length <= 100 && Array.isArray(p.temporary))
  validLayout(p.layout)
  const ids = new Set<number>()
  for (const r of p.rows) {
    check(
      r &&
        Number.isInteger(r.id) &&
        r.id > 0 &&
        r.mode &&
        r.setup &&
        (r.a || r.b || r.unknown),
    )
    for (const f of [r.a, r.b, r.unknown])
      if (f) {
        check(
          f.file instanceof File &&
            f.file.size <= 5242880 &&
            !ids.has(f.id) &&
            Number.isSafeInteger(f.id) &&
            f.id > 0,
        )
        ids.add(f.id)
      }
    if (r.out)
      check(
        r.out.detail instanceof Blob &&
          r.out.counts &&
          Array.isArray(r.out.preview) &&
          r.out.lines >= 0,
      )
  }
  check(
    ids.size <= 100 && new Set(p.rows.map((r) => r.id)).size === p.rows.length,
  )
  rollup(p.rows)
}
export async function backup(password: string) {
  if (password.length < 10) throw Error(tx('请设置至少 10 个字符的备份口令。'))
  const data = await collect()
  validate(data)
  return seal(
    data,
    password,
    data.vaults?.some((x) => x.vault.salt)
      ? currentVault
      : data.vaults?.length
        ? withVault
        : magic,
  )
}
export async function seal(
  data: unknown,
  password: string | CryptoKey,
  magic: Uint8Array,
) {
  if (typeof password === 'string' && password.length < 10)
    throw Error(tx('口令至少 10 个字符。'))
  const blobs: Blob[] = []
  let total = 0
  const meta = JSON.stringify(data, (_, v) => {
    if (!(v instanceof Blob)) return v
    const ref = {
      __binary23: total,
      size: v.size,
      type: v.type,
      ...(v instanceof File ? { name: v.name, modified: v.lastModified } : {}),
    }
    total += v.size
    blobs.push(v)
    return ref
  })
  const json = new TextEncoder().encode(meta)
  const body = new Blob([number(json.length), json, ...blobs])
  if (body.size > limit || json.length > 32 * 1024 * 1024)
    throw Error(tx('备份超过 1 GiB 或索引超过 32 MiB，请先清理不需要的历史。'))
  const header = crypto.getRandomValues(new Uint8Array(36))
  header.set(magic)
  header.set(number(body.size), 32)
  return new Blob([header, await crypt(body, header, password, false)], {
    type: 'application/octet-stream',
  })
}
export async function inspectBackup(
  file: Blob,
  password: string,
): Promise<Data> {
  try {
    const id = await file.slice(0, 8).text()
    const version =
      id === 'RRCBK003' ? currentVault : id === 'RRCBK002' ? withVault : magic
    const data = (await unseal(file, password, version)) as Data
    if (version !== magic) check(data.vaults?.length)
    validate(data)
    if (data.rules) prepare(data.rules, [], [])
    return data
  } catch {
    throw Error(tx(invalid))
  }
}
export async function unseal(
  file: Blob,
  password: string | CryptoKey,
  magic: Uint8Array,
): Promise<unknown> {
  try {
    const h = new Uint8Array(await file.slice(0, 36).arrayBuffer())
    check(h.length === 36 && magic.every((x, i) => h[i] === x))
    const size = new DataView(h.buffer).getUint32(32)
    check(
      size > 4 &&
        size <= limit &&
        file.size === size + 36 + 16 * Math.ceil(size / chunk),
    )
    const plain = await crypt(file.slice(36), h, password, true)
    const len = new DataView(await plain.slice(0, 4).arrayBuffer()).getUint32(0)
    check(len <= 32 * 1024 * 1024 && len + 4 <= size)
    let cursor = 0
    const data: Data = JSON.parse(
      await plain.slice(4, 4 + len).text(),
      (k, v) => {
        check(!['__proto__', 'prototype', 'constructor'].includes(k))
        if (
          v === null ||
          typeof v !== 'object' ||
          !Object.hasOwn(v, '__binary23')
        )
          return v
        check(
          v.__binary23 === cursor &&
            Number.isInteger(v.size) &&
            v.size >= 0 &&
            cursor + v.size <= size - len - 4,
        )
        const offset = 4 + len + cursor
        cursor += v.size
        const blob = plain.slice(offset, offset + v.size, v.type)
        return typeof v.name === 'string'
          ? new File([blob], v.name, { type: v.type, lastModified: v.modified })
          : blob
      },
    )
    check(cursor === size - len - 4)
    return data
  } catch {
    throw Error(tx(invalid))
  }
}
export async function applyBackup(d: Data) {
  validate(d)
  const lib = await currentLibrary()
  const plan = d.rules
    ? prepare(d.rules, lib.inventory, lib.general)
    : undefined
  await transaction<void>(stores, true, (get, done) => {
    const names = get('templates').getAllKeys()
    names.onsuccess = () => {
      const used = new Set(names.result)
      for (const l of d.templates) {
        let name = l.name,
          i = 1
        while (used.has(name))
          name = l.name.slice(0, 26) + tx(' (恢复 ') + i++ + ')'
        used.add(name)
        get('templates').add({ ...l, name }, name)
      }
      for (const { name, vault } of d.vaults ?? []) {
        const id = crypto.randomUUID()
        get('catalog').add(
          {
            id,
            name: name.slice(0, 52) + tx('（恢复）'),
            rev: 1,
            updated: Date.now(),
            encrypted: true,
            stats: rollup([]),
          },
          id,
        )
        get('projects').add(vault, id)
      }
      for (const { name, project } of d.batches) {
        const id = crypto.randomUUID(),
          { rows, ...config } = project
        get('catalog').add(
          {
            name: name.slice(0, 52) + tx('（恢复）'),
            id,
            updated: Date.now(),
            rev: 1,
            stats: rollup(rows),
          },
          id,
        )
        get('projects').add({ ...config, ids: rows.map((r) => r.id) }, id)
        for (const r of rows) get('parts').add(r, [id, r.id])
      }
      for (const { info, file } of d.reports) {
        const id = crypto.randomUUID()
        get('reports').add(
          { ...info, batch: info.batch + tx('（恢复）'), id },
          id,
        )
        get('files').add(file, id)
      }
      done()
    }
  })
  if (plan && (plan.inventory.length || plan.general.length)) {
    try {
      return { rules: await importPlan(lib, plan) }
    } catch {
      return {
        warning: tx(
          '历史与模板已恢复，规则未导入。请检查规则库容量和存储权限。',
        ),
      }
    }
  }
  return { rules: lib.inventory }
}
export function clearHistory() {
  return transaction<void>(
    stores.filter((n) => n !== 'templates'),
    true,
    (get, done) => {
      for (const n of stores) if (n !== 'templates') get(n).clear()
      done()
    },
  )
}

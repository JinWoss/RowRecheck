import { msg as tx } from './i18n'
import { decodeLibrary, storeKey, type Rule } from './library'
import { decodeRules, encodeRules, templates, type Template } from './storage'
const schema = 'rowrecheck/transfer-1'
export type Library = { inventory: Template[]; general: Rule[] }
export function packRules(inventory: Template[], general: Rule[]) {
  const raw = JSON.stringify({ schema, inventory, general })
  if (inventory.length) decodeRules(encodeRules(inventory), [])
  decodeLibrary(JSON.stringify(general))
  return raw
}
function canonical(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(canonical)
  if (x && typeof x === 'object')
    return Object.fromEntries(
      Object.entries(x)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonical(v)]),
    )
  return x
}
export function prepare(raw: string, inventory: Template[], general: Rule[]) {
  if (new Blob([raw]).size > 1048576) throw Error(tx('迁移文件超过 1 MiB。'))
  const obj = JSON.parse(raw.replace(/^\uFEFF/, ''))
  let legacy: Library
  if (Array.isArray(obj))
    legacy = { inventory: [], general: decodeLibrary(raw) }
  else if (
    obj?.schema === schema &&
    Object.keys(obj).length === 3 &&
    Array.isArray(obj.inventory) &&
    Array.isArray(obj.general)
  ) {
    legacy = {
      inventory: obj.inventory.length
        ? decodeRules(encodeRules(obj.inventory), [])
        : [],
      general: decodeLibrary(JSON.stringify(obj.general)),
    }
  } else legacy = { inventory: decodeRules(raw, []), general: [] }
  if (!legacy.general.length && !legacy.inventory.length)
    throw Error(tx('文件中没有可迁移的规则。'))
  let skipped = 0,
    renamed = 0
  function merge<T extends Rule | Template>(current: T[], incoming: T[]) {
    const signature = (r: T) =>
      JSON.stringify(canonical('fields' in r ? r.fields : r.columns))
    const used = new Map(current.map((x) => [x.name, signature(x)]))
    const added: T[] = []
    for (const item of incoming) {
      const sig = signature(item)
      let name = item.name,
        n = 1
      while (used.has(name) && used.get(name) !== sig) {
        const suffix = tx(' (迁移 ') + n++ + ')'
        name = item.name.slice(0, 48 - suffix.length) + suffix
      }
      if (used.has(name)) {
        skipped++
        continue
      }
      if (name !== item.name) renamed++
      added.push({ ...item, name })
      used.set(name, sig)
    }
    return added
  }
  const a = merge(inventory, legacy.inventory),
    b = merge(general, legacy.general)
  if (b.length) decodeLibrary(JSON.stringify([...general, ...b]))
  if (a.length) decodeRules(encodeRules([...inventory, ...a]), [])
  return { inventory: a, general: b, skipped, renamed }
}
export async function currentLibrary(): Promise<Library> {
  return {
    inventory: await templates(),
    general: decodeLibrary(localStorage.getItem(storeKey) ?? '[]'),
  }
}
export async function importPlan(before: Library, plan: Library) {
  const previous = localStorage.getItem(storeKey)
  const next = JSON.stringify([...before.general, ...plan.general])
  let wrote = false
  try {
    return await templates({
      batch: plan.inventory,
      beforeCommit: (all) => {
        const existing = all.filter(
          (item) => !plan.inventory.some((x) => x.name === item.name),
        )
        if (
          JSON.stringify(existing) !== JSON.stringify(before.inventory) ||
          JSON.stringify(
            decodeLibrary(localStorage.getItem(storeKey) ?? '[]'),
          ) !== JSON.stringify(before.general)
        )
          throw Error(tx('规则已变更，请重新选择备份。'))
        if (plan.general.length) {
          localStorage.setItem(storeKey, next)
          wrote = true
        }
      },
    })
  } catch (error) {
    if (wrote && localStorage.getItem(storeKey) === next) {
      if (previous === null) localStorage.removeItem(storeKey)
      else localStorage.setItem(storeKey, previous)
    }
    throw error
  }
}

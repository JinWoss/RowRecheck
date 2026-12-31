import { msg as tx } from './i18n'
import { checkPlan, type Pair, type Plan } from './general'
import { validateOptions, type Options } from './policy'
type Field = {
  left: string
  right: string
  role: 'key' | 'value'
  options?: Options
}
export type Rule = { name: string; fields: Field[] }
export const storeKey = 'rowrecheck-general-v1'
export function makeRule(name: string, grids: Pair, plan: Plan): Rule {
  const issue = checkPlan(grids, plan)
  if (issue) throw Error(issue)
  const fields = plan.flatMap((p, i) =>
    p.role === 'skip'
      ? []
      : [
          {
            left: grids[0].headers[i],
            right: grids[1].headers[p.to],
            role: p.role,
            options: p.options,
          },
        ],
  )
  return decodeLibrary(JSON.stringify([{ name: name.trim(), fields }]))[0]
}
export function applyRule(grids: Pair, r: Rule): Plan {
  const p: Plan = grids[0].headers.map(() => ({ role: 'skip', to: -1 }))
  for (const f of r.fields) {
    const i = grids[0].headers.indexOf(f.left),
      to = grids[1].headers.indexOf(f.right)
    if (i < 0 || to < 0)
      throw Error(
        (i < 0 ? tx('上期缺少「') + f.left : tx('本期缺少「') + f.right) +
          tx('」，未套用规则。请核对表头。'),
      )
    p[i] = { to, role: f.role, options: f.options }
  }
  const err = checkPlan(grids, p)
  if (err) throw Error(err)
  return p
}
function keys(o: object, allowed: string[]) {
  return (
    o &&
    typeof o === 'object' &&
    !Array.isArray(o) &&
    Object.keys(o).every((k) => allowed.includes(k))
  )
}
function text(s: string, n: number) {
  return typeof s === 'string' && !!s.trim() && s === s.trim() && s.length <= n
}
export function decodeLibrary(raw: string): Rule[] {
  const bad = () => {
    throw Error(tx('规则格式无效。请使用通用规则备份，最多 100 条、500 KiB。'))
  }
  if (new Blob([raw]).size > 512000) bad()
  let entries: Rule[]
  try {
    entries = JSON.parse(raw)
  } catch {
    return bad()
  }
  if (!Array.isArray(entries) || entries.length > 100) bad()
  const names = new Set<string>()
  for (const r of entries) {
    if (
      !keys(r, ['name', 'fields']) ||
      !text(r.name, 48) ||
      names.has(r.name) ||
      !Array.isArray(r.fields) ||
      r.fields.length > 30
    )
      bad()
    names.add(r.name)
    const a = new Set(),
      b = new Set()
    for (const f of r.fields) {
      if (
        !keys(f, ['left', 'right', 'role', 'options']) ||
        !text(f.left, 256) ||
        !text(f.right, 256) ||
        a.has(f.left) ||
        b.has(f.right) ||
        !['key', 'value'].includes(f.role) ||
        (f.options !== undefined &&
          validateOptions(f.options, f.role === 'key'))
      )
        bad()
      a.add(f.left)
      b.add(f.right)
    }
    if (
      !r.fields.some((f) => f.role === 'key') ||
      !r.fields.some((f) => f.role === 'value')
    )
      bad()
  }
  return entries
}

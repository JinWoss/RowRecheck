import { msg as tx } from './i18n'
import {
  unsafeKey,
  type Options,
  validateOptions,
  clean,
  judge,
} from './policy'
import type { Grid, Row, Status } from './engine'

export type Pair = [Grid, Grid]
export type Plan = {
  role: 'key' | 'value' | 'skip'
  to: number
  options?: Options
}[]
export type Result = {
  key: string[]
  a: number[]
  b: number[]
  diff: number[]
  accepted?: number[]
  status: Status
  issue: string
}
export const names = {
  get changed() {
    return tx('变化')
  },
  get pending() {
    return tx('待确认')
  },
  get added() {
    return tx('新增')
  },
  get removed() {
    return tx('移除')
  },
  get same() {
    return tx('一致')
  },
}
import { correspond, identifier, concept } from './recognition'
export const isIdentifier = identifier
export function guess([a, b]: Pair): Plan {
  const to = correspond(a.headers, b.headers)
  const types = a.headers.map(concept)
  const has = (type: string) => types.some((x, i) => x === type && to[i] >= 0)
  const order = has('order') || has('po')
  const keys = to.map((n, i) => {
    if (n < 0 || !isIdentifier(a.headers[i])) return false
    if (order && has('line') && ['material', 'sku'].includes(types[i] ?? ''))
      return false
    return true
  })
  if (
    !keys.includes(true) ||
    keys.filter(Boolean).length === to.filter((n) => n >= 0).length
  ) {
    keys.fill(false)
    const first = to.findIndex((n) => n >= 0)
    if (first >= 0) keys[first] = true
  }
  return to.map((n, i) => ({
    to: n,
    role: n < 0 ? 'skip' : keys[i] ? 'key' : 'value',
  }))
}
export function indices(plan: Plan, role: 'key' | 'value') {
  return plan.flatMap((p, i) => (p.role === role ? [i] : []))
}
export function checkPlan(grids: Pair, plan: Plan) {
  for (const [i, g] of grids.entries()) {
    const headers = g.headers.map((x) => x.toLowerCase())
    const dup = headers.find((s, j) => s && headers.indexOf(s) !== j)
    if (dup)
      return (
        (i ? tx('本期') : tx('上期')) +
        tx('表头重名「') +
        dup +
        tx('」，请先改为唯一列名。')
      )
  }
  const used = new Set<number>()
  for (const [i, p] of plan.entries()) {
    if (p.role === 'skip') continue
    if (p.options) {
      const error = validateOptions(p.options, p.role === 'key')
      if (error) return grids[0].headers[i] + ' · ' + error
    }
    if (!grids[0].headers[i] || !grids[1].headers[p.to])
      return (
        tx('请为「') +
        (grids[0].headers[i] || tx('未命名列')) +
        tx('」选择对应列，或忽略该列。')
      )
    if (used.has(p.to))
      return (
        tx('重复使用了本期的「') + grids[1].headers[p.to] + tx('」列，请调整。')
      )
    used.add(p.to)
  }
  if (!indices(plan, 'key').length || !indices(plan, 'value').length)
    return tx('至少指定一个匹配字段和一个对比字段。')
  return ''
}
export function valueIssue(r: Row, i: number) {
  const issue = r.issues?.[i]
  if (issue === '日期格式' && /^\d{4}-\d\d-\d\d/.test(r.values[i])) return ''
  if (issue === '非整数或长编号' && Math.abs(Number(r.values[i])) < 1e15) {
    const significant = r.values[i]
      .split(/[eE]/)[0]
      .replace(/[-+.]/g, '')
      .replace(/^0+/, '')
    return significant.length > 15
      ? tx('Excel 数字精度需核实，请按文本导入原值')
      : ''
  }
  return tx(issue || '')
}
export const noOverlap =
  '两期没有匹配记录。请检查期别、匹配列及编号前导零，再判断新增和移除。'
export type KeyProblem = {
  side: number
  line: number
  column: number
  raw: string
  reason: string
}
export type KeyIssues = { count: number; sample: KeyProblem[]; trim: number[] }
export class BadKeys extends Error {
  constructor(
    message: string,
    readonly issues: KeyIssues,
  ) {
    super(message)
  }
}
export function scope(grids: Pair, plan: Plan, rows: Result[]) {
  const used = new Set(plan.filter((p) => p.role !== 'skip').map((p) => p.to))
  return {
    shared: rows.reduce(
      (count, r) => count + Number(!!r.a.length && !!r.b.length),
      0,
    ),
    unused: grids[1].headers.flatMap((v, i) =>
      used.has(i) ? [] : [v || tx('未命名列 ') + (i + 1)],
    ),
  }
}
export function matchRows(grids: Pair, plan: Plan): Result[] {
  return Array.from(iterateRows(grids, plan))
}
// A zero slot is empty. Keep one-based row numbers and allocate arrays only for duplicate keys.
export function* iterateRows(
  grids: Pair,
  plan: Plan,
  countSame?: () => void,
): Generator<Result> {
  const err = checkPlan(grids, plan)
  if (err) throw Error(err)
  const keys = indices(plan, 'key'),
    vals = indices(plan, 'value')
  const groups = new Map<string, number>()
  const keyParts = new Array<string>(keys.length)
  const offsets = new Uint32Array(
    2 * (grids[0].rows.length + grids[1].rows.length),
  )
  const repeated = new Map<number, number[]>()
  const sideRows = (slot: number) =>
    repeated.get(slot) ?? (offsets[slot] ? [offsets[slot] - 1] : [])
  const issues: KeyIssues = { count: 0, sample: [], trim: [] }
  const trim = new Set<number>()
  for (const [side, g] of grids.entries()) {
    for (const [idx, r] of g.rows.entries()) {
      for (let pos = 0; pos < keys.length; pos++) {
        const left = keys[pos]
        const n = side ? plan[left].to : left
        const v = clean(r.values[n] ?? '', plan[left].options)
        const reason =
          r.issues?.[n] ||
          (!v.trim()
            ? tx('为空')
            : v.trim() !== v
              ? tx('有首尾空格')
              : unsafeKey.test(v)
                ? tx('含不可见字符')
                : '')
        if (reason) {
          issues.count++
          if (reason === tx('有首尾空格')) trim.add(left)
          if (issues.sample.length < 50)
            issues.sample.push({
              side,
              line: r.line,
              column: n,
              raw: r.values[n] ?? '',
              reason,
            })
        }
        keyParts[pos] = v
      }
      if (issues.count) continue
      const token =
        keyParts.length === 1 ? keyParts[0] : JSON.stringify(keyParts)
      let id = groups.get(token)
      if (id === undefined) {
        id = groups.size * 2
        groups.set(token, id)
      }
      const slot = id + side
      if (!offsets[slot]) offsets[slot] = idx + 1
      else if (repeated.has(slot)) repeated.get(slot)!.push(idx)
      else repeated.set(slot, [offsets[slot] - 1, idx])
    }
  }
  if (issues.count) {
    issues.trim = [...trim]
    const { side, line, column, reason } = issues.sample[0]
    throw new BadKeys(
      (side ? tx('本期') : tx('上期')) +
        tx('第 ') +
        line +
        tx(' 行「') +
        grids[side].headers[column] +
        '」' +
        reason +
        tx('，请修复或另选匹配字段。'),
      issues,
    )
  }
  const count = groups.size
  groups.clear()
  for (let slot = 0; slot < count * 2; slot += 2) {
    // The batch summary needs a count only. Do not allocate a Result or key/row
    // arrays for one-to-one matches. Preserve validation even for identical input.
    if (
      countSame &&
      offsets[slot] &&
      offsets[slot + 1] &&
      !repeated.has(slot) &&
      !repeated.has(slot + 1)
    ) {
      const before = grids[0].rows[offsets[slot] - 1],
        after = grids[1].rows[offsets[slot + 1] - 1]
      let same = true
      for (const i of vals) {
        const { to: j, options } = plan[i]
        const x = before.values[i] ?? '',
          y = after.values[j] ?? ''
        if (
          valueIssue(before, i) ||
          valueIssue(after, j) ||
          !(options ? judge(x, y, options).equal : x === y)
        ) {
          same = false
          break
        }
      }
      if (same) {
        countSame()
        continue
      }
    }
    const a = sideRows(slot),
      b = sideRows(slot + 1)
    const row = a.length ? grids[0].rows[a[0]] : grids[1].rows[b[0]]
    const key = keys.map((i) =>
      clean(row.values[a.length ? i : plan[i].to] ?? '', plan[i].options),
    )
    const group: Result = { key, a, b, diff: [], issue: '', status: 'same' }
    if (a.length > 1 || b.length > 1) {
      group.status = 'pending'
      group.issue =
        tx('匹配字段重复（上期 ') +
        a.length +
        tx(' 行，本期 ') +
        b.length +
        tx(' 行），请增加匹配字段或核实源数据。')
      yield group
      continue
    }
    const old = grids[0].rows[a[0]],
      current = grids[1].rows[b[0]]
    if (old && current)
      for (const k of keys) {
        if (old.values[k] !== current.values[plan[k].to])
          (group.accepted ??= []).push(k)
      }
    const issues: string[] = []
    for (const i of vals) {
      const j = plan[i].to
      const before = old && valueIssue(old, i),
        after = current && valueIssue(current, j)
      if (before || after) {
        issues.push(
          grids[0].headers[i] +
            ' ' +
            [before && tx('上期') + before, after && tx('本期') + after]
              .filter(Boolean)
              .join(tx('、')),
        )
      } else {
        const x = old?.values[i] ?? '',
          y = current?.values[j] ?? ''
        const verdict = plan[i].options
          ? judge(
              x,
              y,
              old && current
                ? plan[i].options
                : { ...plan[i].options, required: false },
            )
          : { equal: x === y }
        if (verdict.issue)
          issues.push(grids[0].headers[i] + ' ' + verdict.issue)
        else if (old && current) {
          if (!verdict.equal) group.diff.push(i)
          else if (x !== y) (group.accepted ??= []).push(i)
        }
      }
    }
    group.issue = issues.join(tx('；'))
    group.status = issues.length
      ? 'pending'
      : !old
        ? 'added'
        : !current
          ? 'removed'
          : group.diff.length
            ? 'changed'
            : 'same'
    yield group
  }
}

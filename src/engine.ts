import { msg as tx, systemMessage } from './i18n'
import { unsafeKey } from './policy'
import { concept, fold } from './recognition'
export type Row = {
  line: number
  values: string[]
  issues?: Record<number, string>
  numeric?: readonly number[]
}
export type Sheet = {
  name: string
  rows: Row[]
  restricted?: boolean
  notices?: string[]
  merges?: string[]
  format?: string
}
export type Book = { file: string; sheets: Sheet[] }
export type Grid = { headers: string[]; rows: Row[]; blanks: number }
export const roles = {
  get id() {
    return tx('物料号')
  },
  get store() {
    return tx('门店')
  },
  get bin() {
    return tx('仓位')
  },
  get qty() {
    return tx('数量')
  },
  get unit() {
    return tx('单位')
  },
}
export type Role = keyof typeof roles
export const fields = Object.keys(roles) as Role[]
export type Mapping = Record<Role, number>
export const labels = {
  get pending() {
    return tx('待确认')
  },
  get changed() {
    return tx('数量变化')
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
export type Status = keyof typeof labels
export function unitKind(unit: string) {
  return /^(pcs?|pieces?|ea|each)$/i.test(unit)
    ? '件'
    : /^(cases?|ctns?|cartons?)$/i.test(unit)
      ? '箱'
      : unit
}
export type Entry = {
  line: number
  bin: string
  qty: string
  unit: string
  issue?: string
}
export type Decision = { reason: string; factor?: number }
export type Group = {
  id: string
  store: string
  old: Entry[]
  current: Entry[]
  before?: number
  after?: number
  status: Status
  issue?: string
  category?: string
  action?: 'sum' | 'convert'
  decision?: Decision & { at: string }
}
const aliases: Record<Role, string[]> = {
  id: [
    'id',
    'itemid',
    'item id',
    'sku',
    '物料号',
    '物料编码',
    '商品编码',
    '商品编号',
    '编码',
    '货号',
  ],
  store: ['store', '门店', '门店名称', '店铺', '门店编码'],
  bin: ['bin', '仓位', '仓库', '库位'],
  qty: ['qty', '数量', '库存数量', '结存数量', 'quantity', 'stock', '库存'],
  unit: ['unit', '单位', '计量单位'],
}
export function suggest(headers: string[]): Mapping {
  return Object.fromEntries(
    fields.map((f) => {
      const found = headers
        .map((s, i) => {
          const kinds = {
            id: ['material', 'sku', 'id'],
            store: ['shop', 'store'],
            unit: ['unit'],
            qty: ['qty', 'stock'],
            bin: ['bin'],
          }
          return aliases[f].includes(fold(s)) ||
            kinds[f].includes(concept(s) ?? '')
            ? i
            : -1
        })
        .filter((i) => i >= 0)
      return [f, found.length === 1 ? found[0] : -1]
    }),
  ) as Mapping
}
// Only advance past title-like rows. Don't skip a populated table to find another header.
export function detectHeader(sheet: Sheet) {
  const initial = sheet.rows
    .slice(0, 50)
    .filter((r) => r.values.some((v) => v.trim()))
  for (const r of initial) {
    const mergedTitle = sheet.merges?.some((range) =>
      range.startsWith('A' + r.line + ':'),
    )
    const distinct = new Set(r.values.map((v) => v.trim()).filter(Boolean))
    if (mergedTitle && distinct.size === 1) continue
    if (
      distinct.size >= 2 &&
      [...distinct].filter((v) => concept(v)).length >= 2
    )
      return r.line
    if (
      distinct.size >= 2 &&
      sheet.merges?.some((x) => new RegExp('^[A-Z]+' + r.line + ':').test(x))
    )
      return r.line
    if (
      distinct.size >= 2 &&
      [...distinct].every((x) => /^[^:：]{1,10}[:：]/.test(x))
    )
      continue
    if (distinct.size >= 2 && r === initial[0]) return r.line
    if (
      r !== initial[0] &&
      distinct.size >= 2 &&
      initial
        .slice(0, initial.indexOf(r))
        .every((t) =>
          sheet.merges?.some((range) => range.startsWith('A' + t.line + ':')),
        )
    )
      return r.line
    const m = suggest(r.values.map((s) => s.trim()))
    if (fields.filter((f) => f !== 'bin' && m[f] >= 0).length >= 3)
      return r.line
    if (new Set(r.values.map((v) => v.trim()).filter(Boolean)).size >= 3) break
  }
  return initial[0]?.line ?? 1
}
export function detectDepth(sheet: Sheet, line: number) {
  const ranges = (sheet.merges ?? []).map((x) =>
    x.split(':').map((c) => Number(c.replace(/[A-Z]/g, ''))),
  )
  if (!ranges.some(([a]) => a === line)) return 1
  let depth = 1
  for (let j = 0; j < 3; j++) {
    const row = line + j
    const at = ranges.filter(([a]) => a === row)
    if (!at.length) break
    const next = sheet.rows.find((r) => r.line === row + 1)
    if (!next || next.numeric?.length || next.issues) break
    const labels = next.values.filter((v) => v.trim())
    const structured = ranges.some(
      ([a, b]) => a === row + 1 || (a <= row && b >= row + 1),
    )
    if (
      !structured &&
      (labels.length < 2 || labels.filter((v) => concept(v)).length < 2)
    )
      break
    if (!labels.length) break
    depth = j + 2
  }
  try {
    const names = headersAt(sheet, line, depth)
    return names.filter((s) => concept(s)).length >= 2 ? depth : 1
  } catch {
    return 1
  }
}
export function headersAt(sheet: Sheet, line: number, depth = 1) {
  if (!Number.isInteger(depth) || depth < 1 || depth > 4)
    throw Error(tx('表头应为 1 至 4 行。'))
  const bottom = line + depth - 1
  for (const addr of sheet.merges ?? []) {
    const [a, b] = addr.split(':').map((x) => Number(x.replace(/[A-Z]/g, '')))
    if (a <= bottom && b >= line && (a < line || b > bottom || depth === 1))
      throw Error(
        tx('合并区域 ') +
          addr +
          tx(' 涉及表头或明细。请调整表头行数或取消跨区合并。'),
      )
  }
  const parts = sheet.rows.filter((r) => r.line >= line && r.line <= bottom)
  if (
    parts.length !== depth ||
    parts.some(
      (r) =>
        !r.values.some((v) => v.trim()) ||
        (r.issues && Object.keys(r.issues).length),
    )
  )
    throw Error(tx('请选择有效的纯文本表头行。'))
  return Array.from(
    { length: Math.max(...parts.map((r) => r.values.length)) },
    (_, i) => {
      const path: string[] = []
      for (const r of parts) {
        const label = r.values[i]?.trim()
        if (label && label !== path.at(-1)) path.push(label)
      }
      return path.join(' / ')
    },
  )
}
export function grid(
  sheet: Sheet,
  line: number,
  general = false,
  depth = 1,
  end?: number,
  largeCsv = false,
): Grid {
  const bottom = line + depth - 1
  const last = end ?? sheet.rows.at(-1)?.line ?? 0
  if (
    end !== undefined &&
    (!Number.isSafeInteger(end) ||
      end <= bottom ||
      end > (sheet.rows.at(-1)?.line ?? 0))
  )
    throw Error(tx('截止行应在表头下方，不能超过原表最后一行。'))
  const headers = headersAt(sheet, line, depth)
  for (const addr of sheet.merges ?? []) {
    const [a, b] = addr.split(':').map((x) => Number(x.replace(/[A-Z]/g, '')))
    if (a <= last && b > bottom)
      throw Error(
        tx('合并区域 ') +
          addr +
          tx(' 涉及明细。请设置截止行排除表尾，或取消合并并补齐各行。'),
      )
  }
  const rows: Row[] = []
  let blanks = 0
  for (const r of sheet.rows) {
    if (r.line <= bottom || r.line > last) continue
    if (r.values.some((v) => v !== '')) rows.push(r)
    else blanks++
  }
  if (!rows.length) throw Error(tx('表头下没有数据记录。'))
  if (
    rows.length > (general ? (largeCsv ? 100000 : 50000) : 10000) ||
    headers.length > 30
  )
    throw Error(
      general
        ? largeCsv
          ? tx('批量通用 CSV 每份最多 100,000 行数据、30 列。')
          : tx('每份表最多 50,000 行数据、30 列。')
        : tx('每份表最多 10,000 行数据、30 列。'),
    )
  const wrong = rows.find(
    (r) =>
      r.values.length > headers.length &&
      r.values.slice(headers.length).some((v) => v !== ''),
  )
  if (wrong)
    throw Error(
      tx('第 ') + wrong.line + tx(' 行超出表头范围。请检查分隔符和表头行。'),
    )
  const repeated = rows.find(
    (r) =>
      headers.length > 1 &&
      headers.every((h, i) => h === (r.values[i] ?? '').trim()),
  )
  if (repeated)
    throw Error(
      tx('第 ') +
        repeated.line +
        tx(' 行再次出现表头。请清除重复标题或拆分不同区段。'),
    )
  return { headers, rows, blanks }
}
export function validate(g: Grid, m: Mapping) {
  const header = g.headers.map((h) => h.toLowerCase())
  const dupe = header.find((s, i) => s && header.indexOf(s) !== i)
  if (dupe)
    throw Error(
      tx('表头重名「') + dupe + tx('」。请先确认含义并改成唯一列名。'),
    )
  const used = new Set<number>()
  for (const key of fields) {
    if (key === 'bin' && m[key] === -1) continue
    if (!header[m[key]]) throw Error(tx('请指定') + roles[key] + tx('列。'))
    if (used.has(m[key])) throw Error(tx('列映射重复。每列只能承担一种用途。'))
    used.add(m[key])
  }
  for (const r of g.rows) {
    for (const k of ['id', 'store'] as const) {
      const v = r.values[m[k]],
        pos = tx('第 ') + r.line + tx(' 行的') + roles[k]
      if (!v?.trim()) throw Error(pos + tx('为空，无法安全判断新增或移除。'))
      if (r.issues?.[m[k]])
        throw Error(pos + tx('不是可靠文本。请核实原始编号并按文本重新导出。'))
      if (unsafeKey.test(v))
        throw Error(pos + tx('含不可见字符。请核实后删除隐藏字符并重新导出。'))
      if (v !== v.trim())
        throw Error(pos + tx('含首尾空格，请核实后重新导入。'))
    }
  }
}
function valid(value: string) {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value))
}
function sum(rows: Entry[]) {
  if (!rows.length) return undefined
  const n = rows.reduce((a, r) => a + Number(r.qty), 0)
  if (!Number.isSafeInteger(n)) throw Error(tx('合计或换算超出安全范围。'))
  return n
}
function finish(g: Group, before?: number, after?: number): Group {
  const status =
    before === undefined
      ? 'added'
      : after === undefined
        ? 'removed'
        : before === after
          ? 'same'
          : 'changed'
  return { ...g, before, after, status }
}
function normalized(s: string) {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/^0+(?=\d+$)/, '')
}
export function issueLabel(g: Group) {
  if (g.status !== 'pending')
    return g.decision ? tx('已人工确认') : labels[g.status]
  if (g.action === 'sum') return tx('多仓合计')
  if (g.action === 'convert') return tx('箱规未知')
  return systemMessage(g.category ?? '数据异常')
}
function inspect(g: Group): Group {
  const rows = [...g.old, ...g.current]
  const errors = rows.filter((r) => r.issue)
  if (errors.length)
    return {
      ...g,
      category: tx('原值异常'),
      issue:
        errors[0].issue +
        (errors.length > 1
          ? tx(' 另有 ') + (errors.length - 1) + tx(' 行异常，详见原行。')
          : ''),
    }
  const many = g.old.length > 1 || g.current.length > 1
  if (many) {
    if (rows.some((r) => unitKind(r.unit) !== '件'))
      return {
        ...g,
        category: tx('单位冲突'),
        issue: tx('重复记录含非件单位，请先统一单位。'),
      }
    for (const side of [g.old, g.current]) {
      if (
        side.length > 1 &&
        (side.some(
          (r) =>
            !r.bin.trim() || r.bin !== r.bin.trim() || unsafeKey.test(r.bin),
        ) ||
          new Set(side.map((r) => normalized(r.bin))).size !== side.length)
      )
        return {
          ...g,
          category: tx('仓位冲突'),
          issue: tx(
            '仓位为空、重复或写法相近。请检查是否重复导出，不要直接相加。',
          ),
        }
    }
    return {
      ...g,
      action: 'sum',
      issue: tx('同一门店有多个仓位，需要确认是否为独立库存。'),
    }
  }
  if (rows.some((r) => unitKind(r.unit) !== '件')) {
    if (
      rows.filter((r) => unitKind(r.unit) === '箱').length === 1 &&
      rows.every((r) => ['件', '箱'].includes(unitKind(r.unit)))
    )
      return {
        ...g,
        action: 'convert',
        issue: tx('需要包装依据才能将箱换算成件。'),
      }
    return {
      ...g,
      category: tx('单位冲突'),
      issue: tx('单位未识别或两期均需换算，请按件重新导出。'),
    }
  }
  return finish(g, sum(g.old), sum(g.current))
}
export function decide(g: Group, d: Decision): Group {
  if (!g.action || !d.reason.trim()) throw Error(tx('请填写确认依据。'))
  if (
    g.action === 'convert' &&
    (!Number.isSafeInteger(d.factor) || !d.factor || d.factor <= 0)
  )
    throw Error(tx('换算系数须为正整数。'))
  const convert = (side: Entry[]) =>
    sum(
      side.map((r) =>
        unitKind(r.unit) === '箱'
          ? { ...r, qty: String(Number(r.qty) * d.factor!) }
          : r,
      ),
    )
  return finish(
    { ...g, decision: { ...d, at: new Date().toISOString() } },
    convert(g.old),
    convert(g.current),
  )
}
export function checkSize(a: Grid, b: Grid, general = false) {
  if (
    a.rows.length * a.headers.length + b.rows.length * b.headers.length >
    (general ? 600000 : 400000)
  )
    throw Error(
      general
        ? tx('通用核对两表合计最多 60 万个单元格。')
        : tx('两份表合计不能超过 40 万个单元格。'),
    )
}
export function compare(a: Grid, b: Grid, ma: Mapping, mb: Mapping): Group[] {
  checkSize(a, b)
  const groups = new Map<string, Group>()
  function collect(grid: Grid, m: Mapping, side: 'old' | 'current') {
    try {
      validate(grid, m)
    } catch (e) {
      throw Error(
        (side === 'old' ? tx('上期') : tx('本期')) +
          ' · ' +
          (e as Error).message,
      )
    }
    for (const r of grid.rows) {
      const get = (k: Role) => r.values[m[k]] ?? ''
      const id = get('id'),
        store = get('store'),
        key = JSON.stringify([id, store])
      const group: Group = groups.get(key) ?? {
        id,
        store,
        old: [],
        current: [],
        status: 'pending',
      }
      const qty = get('qty'),
        unit = get('unit')
      const prefix =
        (side === 'old' ? tx('上期') : tx('本期')) +
        tx('期别分隔') +
        tx('第 ') +
        r.line +
        (tx('行号后缀') || '. ')
      const problem = (['qty', 'unit', 'bin'] as const).find(
        (k) => r.issues?.[m[k]],
      )
      const cause = problem
        ? roles[problem] +
          tx('含') +
          tx(r.issues![m[problem]]) +
          tx('，请核实并粘贴为纯值。')
        : !qty.trim()
          ? tx('缺少数量，不能按零库存处理。请补全原值。')
          : qty.startsWith('-')
            ? tx('数量为负数。请核实退货或调整记录。')
            : !valid(qty)
              ? tx('数量需为非负安全整数，请核实小数、空格和千分位。')
              : !unit.trim()
                ? tx('单位为空，请核实计量口径。')
                : undefined
      const issue = cause ? prefix + cause : undefined
      group[side].push({ line: r.line, qty, unit, bin: get('bin'), issue })
      groups.set(key, group)
    }
  }
  collect(a, ma, 'old')
  collect(b, mb, 'current')
  // Exact keys stay distinct. Similar unmatched keys are withheld, never automatically joined.
  const aliases = new Map<string, Group[]>()
  for (const g of groups.values()) {
    if (g.old.length && g.current.length) continue
    const key = JSON.stringify([normalized(g.id), normalized(g.store)])
    if (!aliases.has(key)) aliases.set(key, [])
    aliases.get(key)!.push(g)
  }
  for (const list of aliases.values()) {
    const left = list.find((g) => g.old.length),
      right = list.find((g) => g.current.length)
    if (!left || !right) continue
    for (const g of list) {
      const other = g.old.length ? right : left
      g.category = tx('编码疑似变化')
      g.issue =
        '「' +
        g.id +
        ' / ' +
        g.store +
        tx('」与另一期的「') +
        other.id +
        ' / ' +
        other.store +
        tx('」写法相近。请核实前导零、大小写或全半角，再统一源数据。')
    }
  }
  return Array.from(groups.values(), (g) => (g.issue ? g : inspect(g)))
}
export function totals(groups: Group[]) {
  const counts = { pending: 0, added: 0, removed: 0, changed: 0, same: 0 }
  for (const g of groups) counts[g.status]++
  return counts
}
export function original(entries: Entry[]) {
  return (
    entries
      .map((r) => (r.qty || tx('空')) + ' ' + (r.unit || tx('未知单位')))
      .join(' + ') || '—'
  )
}

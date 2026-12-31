import { msg as tx, locale, withLocale } from './i18n'
import {
  checkSize,
  compare,
  detectHeader,
  detectDepth,
  fields,
  grid,
  roles,
  suggest,
  type Book,
  type Mapping,
  type Status,
  original,
} from './engine'
import { readBook, escaped } from './files'
import {
  emptyCounts,
  type TaskRow,
  type Summary,
  type RangeSpec,
} from './batch'
import { findFooter } from './footer'
import { applyRule } from './library'
import {
  guess,
  isIdentifier,
  iterateRows,
  indices,
  names,
  noOverlap,
  scope,
  type Pair,
} from './general'
import { restore, missing } from './storage'
import { describe } from './policy'

import { industryPlan } from './industry'
const periods = ['上期', '本期']
function prepare(book: Book, c: RangeSpec, general: boolean) {
  const s = c.sheet
    ? book.sheets.find((x) => x.name === c.sheet)
    : book.sheets.length === 1
      ? book.sheets[0]
      : undefined
  if (!s)
    throw Error(
      tx('请在任务设置中指定工作表。可选 ') +
        book.sheets.map((s) => s.name).join(tx('、')),
    )
  if (s.restricted && !c.ack)
    throw Error(
      (s.notices?.join(tx('。')) || s.format || tx('含隐藏或筛选区域')) +
        tx('。请检查源文件后在设置中确认。'),
    )
  const line = c.line ?? detectHeader(s),
    depth = c.depth ?? detectDepth(s, line)
  const tail = findFooter(s.rows, line + depth)
  if (tail && c.end === undefined)
    throw Error(
      tx('第 ') +
        tail.line +
        tx(' 行疑似') +
        tail.label +
        tx('。请核实后在设置中填写截止行，例如 ') +
        (tail.line - 1) +
        '。',
    )
  const g = grid(
    s,
    line,
    general,
    depth,
    c.end,
    general && /\.csv$/i.test(book.file),
  )
  return {
    g,
    info: () =>
      s.name +
      tx(' · 表头 ') +
      line +
      (depth > 1 ? '–' + (line + depth - 1) : '') +
      tx(' · 截止 ') +
      (c.end ?? s.rows.at(-1)?.line) +
      ' · ' +
      g.rows.length +
      tx(' 行') +
      (c.ack ? tx(' · 已核实') : ''),
  }
}
function direction(i: number, e: unknown) {
  return Error(
    tx(periods[i]) +
      ' · ' +
      (e instanceof Error ? e.message : tx('无法读取文件，请替换。')),
  )
}
export async function processPair(
  r: TaskRow,
  meta: [string[], string[]] = [[], []],
): Promise<Summary> {
  if (!r.a || !r.b) throw Error(tx('请先完成配对。'))
  const refs = [r.a, r.b],
    ranges = [r.setup.a, r.setup.b]
  const compareBytes = refs[0].file.size === refs[1].file.size
  const buffers: Uint8Array[] = []
  const books: Book[] = []
  for (const [i, { file }] of refs.entries()) {
    try {
      if (!file.size || file.size > 5242880)
        throw Error(tx('文件为空或超过 5 MiB，请替换。'))
      const raw = await file.arrayBuffer()
      if (compareBytes) buffers.push(new Uint8Array(raw))
      const book = await readBook(file.name, raw, r.mode.kind === 'general')
      meta[i] = book.sheets.map((s) => s.name)
      books.push(book)
    } catch (e) {
      throw direction(i, e)
    }
  }
  const general = r.mode.kind === 'general'
  const parts = books.map((b, i) => {
    try {
      return prepare(b, ranges[i], general)
    } catch (e) {
      throw direction(i, e)
    }
  })
  const grids = parts.map((x) => x.g) as Pair
  checkSize(...grids, general)
  const sameFile =
    compareBytes &&
    buffers[0].length === buffers[1].length &&
    buffers[0].every((v, i) => v === buffers[1][i])
  if (
    sameFile &&
    (ranges[0].sheet ?? books[0].sheets[0].name) ===
      (ranges[1].sheet ?? books[1].sheets[0].name) &&
    !r.setup.identical
  )
    throw Error(tx('两份文件内容相同。请更换文件，或核实期别后在设置中确认。'))
  // Only the selected grids are needed during comparison and export.
  buffers.length = 0
  books.length = 0
  const counts = emptyCounts(),
    preview: string[][] = [],
    chunks: Blob[] = []
  let chunk = '',
    lines = 0,
    bytes = 0,
    shared = 0,
    total = 0,
    formatMapping: () => string = () => ''
  const warn: Array<() => string> = []
  const flush = () => {
    if (!chunk) return
    const block = new Blob([chunk])
    bytes += block.size
    if (bytes > 64 * 1024 * 1024)
      throw Error(tx('单对差异明细超过 64 MiB，请拆分处理。'))
    chunks.push(block)
    chunk = ''
  }
  function record(status: Status) {
    counts[status]++
    total++
  }
  function emit(
    status: Status,
    key: string,
    field: string,
    before: string,
    after: string,
    a: string,
    b: string,
    issue: string,
  ) {
    const values = [names[status], key, field, before, after, a, b, issue]
    for (const v of values) {
      if (v.length > 32767)
        throw Error(tx('单条差异超过 Excel 单元格长度，请拆分字段。'))
      escaped(v)
    }
    if (preview.length < 30) preview.push(values)
    chunk += JSON.stringify(values) + '\n'
    lines++
    if (chunk.length > 65536) flush()
  }
  if (r.mode.kind === 'general') {
    const plan = r.mode.rule
      ? applyRule(grids, r.mode.rule)
      : r.mode.industry
        ? industryPlan(grids, r.mode.industry)
        : guess(grids)
    const keys = indices(plan, 'key'),
      vals = indices(plan, 'value')
    if (!r.mode.rule && !keys.some((i) => isIdentifier(grids[0].headers[i])))
      throw Error(
        tx(
          '没有可识别的匹配字段。请先在通用核对中保存匹配规则，再选择该规则。',
        ),
      )
    if (!r.mode.rule && !r.mode.industry) {
      if (
        grids.some((g, i) =>
          g.headers.some(
            (h, k) =>
              isIdentifier(h) &&
              (i === 0 ? plan[k].to < 0 : !plan.some((p) => p.to === k)),
          ),
        )
      )
        throw Error(
          tx(
            '两期编号列不一致。请核实列名，或在通用核对中保存映射规则后重试。',
          ),
        )
    }
    if (
      grids.some((g, side) =>
        g.rows.some((r) =>
          r.numeric?.some((n) =>
            keys.some((i) => (side ? plan[i].to : i) === n),
          ),
        ),
      )
    )
      warn.push(() =>
        tx('匹配列含 Excel 数字，前导零可能已丢失。请用原始文本核实编号。'),
      )
    const result = iterateRows(grids, plan, () => {
      shared++
      record('same')
    })
    const info = scope(grids, plan, [])
    const unused = grids[0].headers.filter((_, i) => plan[i].role === 'skip')
    if (unused.length || info.unused.length)
      warn.push(
        () =>
          tx('未比较列 · 上期 ') +
          (unused.join(tx('、')) || tx('无')) +
          tx(' / 本期 ') +
          (info.unused.join(tx('、')) || tx('无')),
      )
    const label = (k: number) =>
      grids[0].headers[k] === grids[1].headers[plan[k].to]
        ? grids[0].headers[k]
        : grids[0].headers[k] + ' → ' + grids[1].headers[plan[k].to]
    formatMapping = () =>
      tx('匹配 ') +
      keys
        .map((k) => label(k) + tx('（') + describe(plan[k].options) + tx('）'))
        .join(tx('、')) +
      tx('；对比 ') +
      vals
        .map((k) => label(k) + tx('（') + describe(plan[k].options) + tx('）'))
        .join(tx('、'))
    for (const x of result) {
      if (x.a.length && x.b.length) shared++
      record(x.status)
      if (x.status === 'same') continue
      const duplicate = x.a.length > 1 || x.b.length > 1
      // A repeated key may cover both files. Emit one row at a time.
      const count = duplicate ? x.a.length + x.b.length : 1
      for (let pos = 0; pos < count; pos++) {
        const ia = duplicate ? x.a[pos] : x.a[0],
          ib = duplicate ? x.b[pos - x.a.length] : x.b[0]
        const a = grids[0].rows[ia],
          b = grids[1].rows[ib]
        const raw = keys
          .map((i) => {
            const v = a?.values[i],
              w = b?.values[plan[i].to]
            return v != null && w != null && v !== w
              ? v + ' → ' + w
              : (v ?? w ?? '')
          })
          .join(' / ')
        for (const k of x.status === 'changed' ? x.diff : vals)
          emit(
            x.status,
            raw,
            label(k),
            a?.values[k] ?? '',
            b?.values[plan[k].to] ?? '',
            String(a?.line ?? ''),
            String(b?.line ?? ''),
            x.issue,
          )
      }
    }
  } else {
    const rule = r.mode.rule
    const maps = grids.map((g, i) => {
      if (rule) {
        const miss = missing(g.headers, rule.columns[i])
        if (miss.length)
          throw direction(i, Error(tx('缺少规则列 ') + miss.join(tx('、'))))
      }
      const m = rule ? restore(g.headers, rule.columns[i]) : suggest(g.headers)
      if (
        !ranges[i].ack &&
        g.rows.some((row) =>
          row.numeric?.some((n) => n === m.id || n === m.store),
        )
      )
        throw direction(
          i,
          Error(tx('编号或门店为数字。核实前导零后在设置中确认。')),
        )
      return m
    }) as [Mapping, Mapping]
    const groups = compare(...grids, ...maps)
    formatMapping = () =>
      fields
        .map(
          (k) =>
            roles[k] +
            ' = ' +
            maps.map((m, i) => grids[i].headers[m[k]] ?? tx('无')).join(' → '),
        )
        .join(tx('；'))
    for (const g of groups) {
      record(g.status)
      if (g.old.length && g.current.length) shared++
      if (g.status === 'same') continue
      const key = g.id + ' / ' + g.store
      if (g.status === 'pending') {
        for (const [i, entries] of [g.old, g.current].entries())
          for (const entry of entries)
            emit(
              g.status,
              key,
              tx('数量') + (entry.bin ? ' · ' + entry.bin : ''),
              i ? '' : original([entry]),
              i ? original([entry]) : '',
              i ? '' : String(entry.line),
              i ? String(entry.line) : '',
              g.issue || entry.issue || tx('请在库存核对中复核'),
            )
      } else
        emit(
          g.status,
          key,
          tx('数量（件）'),
          g.old.length ? String(g.before ?? '') : '',
          g.current.length ? String(g.after ?? '') : '',
          g.old.map((e) => e.line).join(tx('、')),
          g.current.map((e) => e.line).join(tx('、')),
          '',
        )
    }
  }
  flush()
  if (shared === 0) warn.unshift(() => tx(noOverlap))
  if (sameFile) warn.push(() => tx('源文件内容相同'))
  // Keep only small generated annotations in both languages, never a second copy of cells or detail rows.
  const notes = () => ({
    mapping: formatMapping(),
    warning: warn.map((make) => make()).join(tx('。')),
    sources: [parts[0].info(), parts[1].info()] as [string, string],
  })
  const local = notes(),
    lang = locale() === 'en' ? 'zh' : 'en',
    alternate = withLocale(lang, notes)
  if (
    [local, alternate].some(
      (n) => n.mapping.length > 32767 || n.warning.length > 32767,
    )
  )
    throw Error(tx('字段说明过长，请缩短列名。'))
  return {
    total,
    shared,
    counts,
    ...local,
    alternate: { lang, ...alternate },
    preview,
    lines,
    detail: new Blob(chunks),
  }
}

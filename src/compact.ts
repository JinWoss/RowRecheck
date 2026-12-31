import { msg as tx } from './i18n'
import { indices, type Pair, type Plan, type Result } from './general'
import { clean } from './policy'
// At most 30 columns. Keep unusual rows intact and transfer the common cases in 16 bytes per group.
export function packResults(rows: Iterable<Result>, capacity?: number) {
  const words = new Uint32Array(
    (capacity ?? (Array.isArray(rows) ? rows.length : 0)) * 4,
  )
  let used = 0
  const special: Result[] = []
  const mask = (columns: number[]) =>
    columns.reduce((bits, i) => bits | (1 << i), 0)
  for (const r of rows) {
    const p = used
    used += 4
    if (used > words.length) throw Error(tx('核对结果超出输入范围。'))
    if (r.status === 'pending') {
      special.push(r)
      continue
    }
    words[p] = r.a.length ? r.a[0] + 1 : 0
    words[p + 1] = r.b.length ? r.b[0] + 1 : 0
    words[p + 2] = mask(r.diff)
    if (r.accepted) words[p + 3] = mask(r.accepted)
  }
  return {
    buffer:
      used === words.length ? words.buffer : words.buffer.slice(0, used * 4),
    special,
  }
}
export function readResults(
  wire: ReturnType<typeof packResults>,
  g: Pair,
  plan: Plan,
) {
  const rows: Result[] = new Array(wire.buffer.byteLength / 16)
  let i = 0
  for (const row of unpack(wire, g, plan)) rows[i++] = row
  return rows
}
export function* unpack(
  wire: ReturnType<typeof packResults>,
  g: Pair,
  plan: Plan,
) {
  const words = new Uint32Array(wire.buffer),
    keys = indices(plan, 'key')
  const columns = (bits: number) => {
    const out: number[] = []
    for (let i = 0; bits; i++, bits >>>= 1) if (bits & 1) out.push(i)
    return out
  }
  let special = 0
  for (let i = 0; i < words.length; i += 4) {
    const l = words[i],
      r = words[i + 1]
    if (!l && !r) {
      yield wire.special[special++]
      continue
    }
    const source = l ? g[0].rows[l - 1] : g[1].rows[r - 1]
    const row: Result = {
      key: keys.map((k) =>
        clean(source.values[l ? k : plan[k].to] ?? '', plan[k].options),
      ),
      a: l ? [l - 1] : [],
      b: r ? [r - 1] : [],
      diff: columns(words[i + 2]),
      issue: '',
      status: !l ? 'added' : !r ? 'removed' : words[i + 2] ? 'changed' : 'same',
    }
    if (words[i + 3]) row.accepted = columns(words[i + 3])
    yield row
  }
}

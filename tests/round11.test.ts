import { it, expect } from 'vitest'
import batches from './round11.json'
import { parseCSV } from '../src/csv'
import { compare, grid, suggest, decide, totals } from '../src/engine'
import { restore, selectColumns, missing } from '../src/storage'

function prepare(data: string[]) {
  // The 11th-round CSV data had no units for the first five cases.
  // Use explicit 件 for those fixtures. Keep box/pc as 箱/件 for the sixth.
  const explicit = data[0].includes('unit')
  const rows = data.map((r, i) =>
    explicit
      ? r.replace(/,pc$/, ',件').replace(/,box$/, ',箱')
      : r + (i ? ',件' : ',unit'),
  )
  return grid(parseCSV(rows.join('\n')), 1)
}
for (const [batch, cases] of Object.entries(batches)) {
  cases.forEach(([previous, current], i) => {
    it(
      '第 11 轮 ' +
        batch +
        (i + 1) +
        ' ' +
        ['同价与调序', '拆仓', '前导零', '同名数量', '字段改变', '包装改变'][i],
      () => {
        const a = prepare(previous),
          b = prepare(current)
        const ma = suggest(a.headers),
          mb = suggest(b.headers)
        const run = () => compare(a, b, ma, mb)
        if (i === 3) {
          expect(run).toThrow(/重名/)
          return
        }
        if (i === 4) {
          const old = selectColumns(a.headers, ma)
          expect(missing(b.headers, old)).toEqual(['数量'])
          expect(restore(b.headers, old).qty).toBe(-1)
        }
        const groups = run()
        if ([1, 5].includes(i)) expect(totals(groups).pending).toBe(1)
        if (i === 5 && batch === 'B') {
          // M2 has no verified packaging rule. It stays unresolved.
          expect(groups.find((g) => g.id === 'M2')?.status).toBe('pending')
          expect(totals(groups).changed).toBe(1)
          return
        }
        const fixed = groups.map((g) =>
          g.action ? decide(g, { factor: 12, reason: '已核实样本' }) : g,
        )
        const expected = (
          batch === 'A'
            ? [
                [1, 1, 2, 1],
                [0, 0, 0, 2],
                [0, 0, 1, 1],
                [],
                [0, 0, 1, 1],
                [0, 0, 1, 1],
              ]
            : [[0, 0, 2, 2], [0, 0, 1, 1], [0, 0, 0, 2], [], [0, 0, 2, 0]]
        )[i]
        const { added, removed, changed, same, pending } = totals(fixed)
        expect([added, removed, changed, same]).toEqual(expected)
        expect(pending).toBe(0)
      },
    )
  })
}

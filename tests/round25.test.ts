import { it, expect } from 'vitest'
import { industryPlan, industries, sampleIndustry } from '../src/industry'
import { grid, checkSize } from '../src/engine'
import { type Pair, matchRows, guess } from '../src/general'
import { processPair } from '../src/batchEngine'
import { fresh } from '../src/batch'
function demo(name: (typeof industries)[number]) {
  return sampleIndustry(name).map((b) => grid(b.sheets[0], 1, true)) as Pair
}
it.each(industries)('行业模板实际匹配与差异 · %s', (name) => {
  const p = demo(name),
    plan = industryPlan(p, name)
  expect(plan.slice(0, 2).every((k) => k.role === 'key')).toBe(true)
  const r = matchRows(p, plan)
  expect(r.filter((x) => x.status === 'changed')).toHaveLength(
    name === '采购报价' ? 1 : 2,
  )
  expect(r.filter((x) => x.status === 'same')).toHaveLength(1)
})
it('缺关键列、同类列歧义和币种缺失不能静默通过', () => {
  const p = demo('采购报价')
  p[1].headers[4] = '行备注'
  expect(() => industryPlan(p, '采购报价')).toThrow(/币种/)
  const q = demo('财务对账')
  q[0].headers.push('单据号')
  expect(() => industryPlan(q, '财务对账')).toThrow(/发票号/)
  expect(() => industryPlan(p, '订单核对')).toThrow(/订单号/)
})
it('行号重复时保留顺序，联合键含分隔符保持独立', () => {
  const p: Pair = [
    ['A,B', 'A', 'A,B', 'A,B'],
    ['A', 'A', 'X', 'A,B', 'X'],
  ].map((ids) => ({
    headers: ['订单号', '行号', '数量'],
    blanks: 0,
    rows: ids.map((v, i) => ({
      line: i + 2,
      values: [v, v === 'A,B' ? 'C' : v === 'A' ? 'B,C' : 'D', '1'],
    })),
  })) as Pair
  const rows = matchRows(p, guess(p))
  expect(rows.map((r) => [r.a, r.b])).toEqual([
    [[0, 2, 3], [3]],
    [[1], [0, 1]],
    [[], [2, 4]],
  ])
  expect(rows.every((r) => r.status === 'pending')).toBe(true)
})
it('批量财务模板执行，金额规范化但不使用价格容差', async () => {
  const files = ['1.00', '1.005'].map((n, i) => ({
    id: i + 1,
    file: new File(
      ['供应商编码,发票号,金额\nA,F1,' + n + '\nB,F2,' + (i ? '2.00' : '2')],
      i ? '新.csv' : '旧.csv',
    ),
  }))
  const task = {
    id: 1,
    attempts: 0,
    origin: '手动指定' as const,
    mode: { kind: 'general' as const, industry: '财务对账' as const },
    a: files[0],
    b: files[1],
    setup: fresh(),
  }
  const out = await processPair(task)
  expect(out.counts.changed).toBe(1)
  expect(out.counts.same).toBe(1)
})
it('扩容只对批量通用 CSV 生效，仍限 10 万行和 60 万格', () => {
  const s = {
    name: 'CSV',
    rows: Array.from({ length: 100002 }, (_, i) => ({
      line: i + 1,
      values: i ? ['a', '1', '2', '3'] : ['ID', 'A', 'B', 'C'],
    })),
  }
  expect(() => grid(s, 1, true, 1, undefined, true)).toThrow(/100,000/)
  s.rows.pop()
  expect(() => grid(s, 1, true)).toThrow(/50,000/)
  const g = grid(s, 1, true, 1, undefined, true)
  expect(g.rows.length).toBe(100000)
  expect(() => checkSize(g, g, true)).toThrow(/60 万/)
})

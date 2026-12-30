import { expect, it } from 'vitest'
import { grid } from '../src/engine'
import { industryPlan, sampleIndustry } from '../src/industry'
import { matchRows, type Pair, type Plan } from '../src/general'
import { judge } from '../src/policy'
import { packResults, readResults } from '../src/compact'
import { lockBatch, unlockBatch } from '../src/vault'
import { fresh } from '../src/batch'
import { standard } from '../src/layout'
import type { Project } from '../src/archive'
it.each(['财务对账', '采购报价'] as const)(
  '%s 两期金额空白不能静默一致',
  (name) => {
    const g = sampleIndustry(name).map((b) =>
      grid(b.sheets[0], 1, true),
    ) as Pair
    for (const t of g) {
      t.rows = t.rows.filter((r) => r.values[0] === 'S01')
      t.rows[0].values[2] = ''
    }
    const r = matchRows(g, industryPlan(g, name))[0]
    expect(r.status).toBe('pending')
    expect(r.issue).toContain('为空')
  },
)
it('金额容差边界、负数、闰年与缺失值', () => {
  for (let i = -500; i < 500; i++) {
    const a = (i / 100).toFixed(2)
    for (const n of [-11, -10, 0, 10, 11])
      expect(
        judge(a, ((i * 10 + n) / 1000).toFixed(3), {
          kind: 'number',
          tolerance: '0.01',
        }).equal,
      ).toBe(Math.abs(n) <= 10)
  }
  expect(judge('20240229', '2024年2月29日', { kind: 'date' }).equal).toBe(true)
  expect(judge('21000229', '21000229', { kind: 'date' }).issue).toBeTruthy()
  expect(judge('', '0', { kind: 'number' }).equal).toBe(false)
})
it('紧凑传输保持全部字段、重排、复合键、重复和异常', () => {
  const headers = Array.from({ length: 30 }, (_, i) => '列' + i)
  const plan: Plan = headers.map((_, i) => ({
    role: i < 2 ? 'key' : 'value',
    to: i,
    options:
      i === 0 ? { trim: true } : i === 2 ? { kind: 'number' } : undefined,
  }))
  const g = [0, 1].map((s) => ({
    headers,
    blanks: 0,
    rows: Array.from({ length: 12000 }, (_, i) => {
      const n = s ? 11999 - i : i
      const values = headers.map((_, k) =>
        k === 0
          ? (s ? ' ' : '') +
            '物料,|' +
            (n % 17 === 0 ? 0 : n < 8 ? n + s * 20000 : n)
          : k === 1
            ? 'a'
            : k === 2
              ? n % 19 === 0
                ? '?'
                : s
                  ? '1.00'
                  : '1'
              : k === 29
                ? String(s * n)
                : 'x',
      )
      return { line: i + 2, values }
    }),
  })) as Pair
  const rows = matchRows(g, plan),
    wire = packResults(rows)
  const after = readResults(
    structuredClone(wire, { transfer: [wire.buffer] }),
    g,
    plan,
  )
  expect(after).toEqual(rows)
  expect(after.flatMap((r) => r.a).sort((a, b) => a - b)).toEqual(
    g[0].rows.map((_, i) => i),
  )
  expect(after.flatMap((r) => r.b).sort((a, b) => a - b)).toEqual(
    g[1].rows.map((_, i) => i),
  )
})
it('加密批次保留源文件和规则，拒绝错口令和不完整记录', async () => {
  const p: Project = {
    mode: { kind: 'general' },
    layout: standard,
    temporary: [],
    rows: [1, 2].map((id) => ({
      id,
      attempts: 0,
      origin: '手动指定',
      mode: { kind: 'general' },
      setup: fresh(),
      a: { id, file: new File(['123'], '内部.csv') },
    })),
  }
  const pass = crypto.randomUUID()
  const locked = await lockBatch(p, pass)
  const restored = await unlockBatch(locked, pass)
  expect(await restored.rows[0].a!.file.text()).toBe('123')
  expect(restored.rows[1].a!.file.name).toBe('内部.csv')
  await expect(unlockBatch(locked, pass + 'x')).rejects.toThrow(/口令/)
  await expect(
    unlockBatch({ ...locked, items: locked.items.slice(1) }, pass),
  ).rejects.toThrow()
  await expect(
    unlockBatch({ ...locked, items: locked.items.slice().reverse() }, pass),
  ).rejects.toThrow()
}, 20000)

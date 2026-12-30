import ExcelJS from 'exceljs'
import { processPair } from '../src/batchEngine'
import { readBook } from '../src/files'
import { readFlat } from '../src/flat'
import { it, expect, vi } from 'vitest'
import { batchSession, lockBatch, unlockBatch } from '../src/vault'
import {
  type Pair,
  matchRows,
  guess,
  valueIssue,
  iterateRows,
} from '../src/general'
import { packResults, readResults } from '../src/compact'
import { standard } from '../src/layout'
import { fresh } from '../src/batch'
import { judge } from '../src/policy'
import { type Project } from '../src/archive'
import { compare } from '../src/engine'
it('同一批次派生一次，未变化项复用，重开后可保存', async () => {
  const password = crypto.randomUUID()
  const project: Project = {
    mode: { kind: 'general' },
    layout: standard,
    temporary: [],
    rows: [1, 2, 3].map((id) => ({
      id,
      attempts: 0,
      origin: '手动指定',
      mode: { kind: 'general' },
      setup: fresh(),
      a: { id, file: new File(['123'], '内部.csv') },
    })),
  }
  const k = batchSession(password)
  const spy = vi.spyOn(crypto.subtle, 'deriveBits')
  try {
    const a = await lockBatch(project, k)
    const b = await lockBatch(
      {
        ...project,
        rows: project.rows.map((r, i) => (i ? r : { ...r, attempts: 1 })),
      },
      k,
    )
    expect(b.items[0]).not.toBe(a.items[0])
    expect(b.items[1]).toBe(a.items[1])
    expect(
      spy.mock.calls.filter(
        (c) => typeof c[0] !== 'string' && c[0].name === 'PBKDF2',
      ),
    ).toHaveLength(1)
    expect(Object.values(k)).not.toContain(password)
    const session = batchSession(password)
    const back = await unlockBatch(b, session)
    expect(back.rows[0].attempts).toBe(1)
    const c = await lockBatch(back, session)
    expect(c.items[0]).toBe(b.items[0])
    expect((await unlockBatch(c, password)).rows).toHaveLength(3)
    await expect(
      unlockBatch({ ...b, items: a.items }, password),
    ).rejects.toThrow()
    await expect(lockBatch(project, '123')).rejects.toThrow()
  } finally {
    spy.mockRestore()
  }
}, 15000)
it('超长精度的 Excel 数字不能自动判相同，文本数字可精确比较', () => {
  const raw = '12345678901234.56'
  expect(
    valueIssue({ line: 1, values: [raw], issues: { 0: '非整数或长编号' } }, 0),
  ).toContain('精度')
  expect(
    judge(raw, '12345678901234.57', { kind: 'number', tolerance: '0.01' })
      .equal,
  ).toBe(true)
  expect(
    judge(
      '-999999999999999999999999.000000000000000001',
      '-999999999999999999999999',
      { kind: 'number' },
    ).equal,
  ).toBe(false)
  expect(judge('1,23,456', '123456', { kind: 'number' }).issue).toBeTruthy()
})
it.each(['\u061c', '\u2063', '\u0085', '\u180e'])(
  '通用和库存拒绝不可见主键 %s',
  (bad) => {
    const g = {
      headers: ['物料号', '数量', '门店', '单位'],
      blanks: 0,
      rows: [{ line: 2, values: ['NO' + bad + '1', '1', 'A', '件'] }],
    }
    const p: Pair = [g, g],
      m = { id: 0, qty: 1, store: 2, unit: 3, bin: -1 }
    expect(() => matchRows(p, guess(p))).toThrow(/不可见/)
    expect(() => compare(g, g, m, m)).toThrow(/不可见/)
  },
)
it('单次生成器传输完整保留异常、重复和不同侧新增记录', () => {
  const g = [0, 1].map((s) => ({
    headers: ['订单号', '数量'],
    blanks: 0,
    rows: Array.from({ length: 5000 }, (_, i) => ({
      line: i + 2,
      values: [String(i % 31 === 0 ? 0 : i + s), String(i % 7)],
    })),
  })) as Pair
  const p = guess(g)
  expect(readResults(packResults(iterateRows(g, p), 10000), g, p)).toEqual(
    matchRows(g, p),
  )
})
it('XLSX 中极小的数按十进制比较，并提示数字型匹配编号', async () => {
  const files = await Promise.all(
    [0, 1].map(async (n) => {
      const book = new ExcelJS.Workbook()
      const sheet = book.addWorksheet('对账')
      sheet.addRow(['供应商编码', '发票号', '金额'])
      sheet.addRow([101, '001', n ? 0.00000002 : 0.00000001])
      const bytes = await book.xlsx.writeBuffer()
      const parsed = await readBook('x.xlsx', bytes as ArrayBuffer)
      expect(parsed.sheets[0].rows[1].values[2]).toBe(
        n ? '0.00000002' : '0.00000001',
      )
      return {
        id: n + 1,
        file: new File([bytes as ArrayBuffer], '财务' + n + '.xlsx'),
      }
    }),
  )
  const out = await processPair({
    id: 1,
    mode: { kind: 'general', industry: '财务对账' },
    attempts: 0,
    origin: '手动指定',
    setup: fresh(),
    a: files[0],
    b: files[1],
  })
  expect(out.warning).toContain('前导零')
  expect(out.counts.changed).toBe(1)
})
it('大表快速路径小数与常规路径相同，重复数字列共享只读位置', () => {
  const rows = readFlat(
    '<worksheet><sheetData><row r="1"><c r="A1"><v>1E-7</v></c></row><row r="2"><c r="A2"><v>-2E-7</v></c></row></sheetData></worksheet>',
    '',
  )!
  expect(rows.map((r) => r.values[0])).toEqual(['0.0000001', '-0.0000002'])
  expect(rows[0].numeric).toBe(rows[1].numeric)
})
it('极端重复键保留全部行号且不自动汇总', () => {
  const g = [0, 1].map(() => ({
    headers: ['订单号', '数量'],
    blanks: 0,
    rows: Array.from({ length: 50000 }, (_, i) => ({
      line: i + 2,
      values: ['00000000000000000001', '0'],
    })),
  })) as Pair
  const r = matchRows(g, guess(g))
  expect(r).toHaveLength(1)
  expect(r[0].status).toBe('pending')
  expect(r[0].a.at(-1)).toBe(49999)
  expect(r[0].b).toHaveLength(50000)
})

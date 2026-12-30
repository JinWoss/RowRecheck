import { expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { grid, checkSize } from '../src/engine'
import { parseCSV } from '../src/csv'
import { guess, matchRows, type Pair, type Plan } from '../src/general'
import { makeRule, applyRule, decodeLibrary } from '../src/library'
import { markBook } from '../src/mark'
import { generalReport, readBook } from '../src/files'
import type { Options } from '../src/policy'
const make = (r: string) => grid(parseCSV('ID,报价\n' + r), 1)
const grids: Pair = [make('a,3'), make('a,2')]
const plan = guess(grids)
function compare(a: string, b: string, options: Options) {
  return matchRows(
    [make('1,"' + a + '"'), make('1,"' + b + '"')],
    [plan[0], { ...plan[1], options }],
  )[0]
}
it.each([
  ['0.29', '0.30', '0.01', 'same'],
  ['0.29', '0.30000001', '0.01', 'changed'],
  ['-0.01', '0.01', '0.01', 'changed'],
  ['9007199254740993', '9007199254740992', '0', 'changed'],
  ['', '0', '0', 'changed'],
  ['1,250.00', '1250', '0', 'same'],
  ['12,34', '1234', '0', 'pending'],
  ['2', '2.0', '0', 'same'],
])('十进制与容差 %s → %s', (a, b, tolerance, status) => {
  expect(compare(a, b, { kind: 'number', tolerance }).status).toBe(status)
})
it('正负中点均远离零，先取整再判断容差', () => {
  for (const sign of ['', '-'])
    expect(
      compare(sign + '1.005', sign + '1.01', { kind: 'number', digits: 2 })
        .status,
    ).toBe('same')
  expect(
    compare('1.005', '1.024', { kind: 'number', digits: 2, tolerance: '0.01' })
      .accepted,
  ).toEqual([1])
  expect(() => compare('2', '3', { kind: 'number', tolerance: '-1' })).toThrow(
    /容差/,
  )
})
it.each([
  ['2024年2月29日', '2024/02/29', 'same'],
  ['20240229', '2024-2-29', 'same'],
  ['2023-02-29', '2023.2.29', 'pending'],
  ['03/04/2025', '2025-04-03', 'pending'],
  ['2025-05-01T22:14:00.000Z', '2025-05-01', 'same'],
  ['2025-02-01', '2025-02-02', 'changed'],
])('日期 %s', (a, b, status) => {
  expect(compare(a, b, { kind: 'date' }).status).toBe(status)
})
it('列级清洗，重复键不自动合并，保留原文及前导零', () => {
  const p: Plan = [
    { ...plan[0], options: { trim: true, fold: true, width: true } },
    plan[1],
  ]
  const a = make(' Ａ１ ,x\na1,y\n001,4')
  const r = matchRows([a, make('A1,x\n1,4')], p)
  expect(r.map((x) => x.status)).toEqual(['pending', 'removed', 'added'])
  expect(a.rows[0].values[0]).toBe(' Ａ１ ')
  expect(
    compare(' Ａb ', 'ab', { trim: true, fold: true, width: true }).accepted,
  ).toEqual([1])
})
it('通用规则按表头恢复，与数据隔离，缺失列与恶意结构拦截', () => {
  const p: Plan = [
    plan[0],
    { ...plan[1], options: { kind: 'number', digits: 3, tolerance: '0.02' } },
  ]
  const rule = makeRule('采购', grids, p)
  const raw = JSON.stringify([rule])
  expect(raw).not.toContain('rows')
  const reordered = grid(parseCSV('报价,ID,新列\n4,a,x'), 1)
  expect(
    applyRule([reordered, reordered], decodeLibrary(raw)[0])[0],
  ).toMatchObject({ to: 0, role: 'value', options: p[1].options })
  expect(() =>
    applyRule([grids[0], { ...grids[1], headers: ['ID', '其他'] }], rule),
  ).toThrow(/报价/)
  expect(() =>
    decodeLibrary(JSON.stringify([{ ...rule, rows: ['x'] }])),
  ).toThrow()
})
it('标记副本按工作表、原行和对应列，保留公式、数字格式与原件', async () => {
  const w = new ExcelJS.Workbook()
  w.addWorksheet('摘要').getCell('A1').value = '保持不变'
  const s = w.addWorksheet('报价')
  s.addRows([
    ['ID', '报价', '备注'],
    ['a', 2, { formula: 'B2*2', result: 4 }],
    ['b', 7, ''],
  ])
  s.getCell('B2').numFmt = '0.00'
  const raw = (await w.xlsx.writeBuffer()) as ArrayBuffer
  const g: Pair = [grids[0], grid((await readBook('x.xlsx', raw)).sheets[1], 1)]
  const out = await markBook(raw, '报价', 1, g, plan, matchRows(g, plan))
  const v = new ExcelJS.Workbook()
  await v.xlsx.load(out)
  const sheet = v.getWorksheet('报价')!
  expect(sheet.getCell('B2').numFmt).toBe('0.00')
  expect(sheet.getCell('B2').fill).toMatchObject({ pattern: 'solid' })
  expect(sheet.getCell('A3').fill).toMatchObject({ pattern: 'solid' })
  expect(sheet.getCell('C2').formula).toBe('B2*2')
  expect(v.worksheets[0].getCell('A1').value).toBe('保持不变')
  await v.xlsx.load(raw)
  expect(v.getWorksheet('报价')!.getCell('B2').fill).not.toMatchObject({
    pattern: 'solid',
  })
})
it('通用 5 万行边界与大报告完整复读', async () => {
  const a = grid(
    parseCSV(
      'ID,报价\n' +
        Array.from({ length: 50000 }, (_, i) => i + ',10').join('\n'),
    ),
    1,
    true,
  )
  expect(() => checkSize(a, a, true)).not.toThrow()
  expect(() =>
    grid(
      {
        name: 'x',
        rows: [
          { line: 1, values: a.headers },
          ...a.rows,
          { line: 50002, values: ['end', '9'] },
        ],
      },
      1,
      true,
    ),
  ).toThrow(/50,000/)
  const g: Pair = [
    { ...a, rows: a.rows.slice(0, 3200) },
    { ...a, rows: a.rows.slice(0, 3200).reverse() },
  ]
  const w = new ExcelJS.Workbook()
  await w.xlsx.load(
    await generalReport(g, plan, matchRows(g, plan), ['a', 'b']),
  )
  expect(w.getWorksheet('新旧对照')!.getCell('E3201').value).toBe('3199')
}, 15000)
it('Excel 报告不使用未知长度的 ZIP64 局部头', async () => {
  const { ZipReader, Uint8ArrayReader } = await import('@zip.js/zip.js')
  const buf = await generalReport(grids, plan, matchRows(grids, plan), [
    'a',
    'b',
  ])
  const zip = new ZipReader(new Uint8ArrayReader(new Uint8Array(buf)))
  try {
    for (const part of await zip.getEntries())
      expect(part.version).toBeLessThan(45)
  } finally {
    await zip.close()
  }
})

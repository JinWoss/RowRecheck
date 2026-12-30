import { it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { grid, type Grid } from '../src/engine'
import { parseCSV } from '../src/csv'
import { matchRows, guess, checkPlan, type Plan } from '../src/general'
import { generalReport, readBook } from '../src/files'
const make = (raw: string) => grid(parseCSV('订单号,行号,金额,备注\n' + raw), 1)
const plan: Plan = [
  { role: 'key', to: 0 },
  { role: 'key', to: 1 },
  { role: 'value', to: 2 },
  { role: 'value', to: 3 },
]
const grids: [Grid, Grid] = [
  make('001,1,30,x\n001,2,40,y\n1,1,30,z'),
  make('001,2,40,y\n001,1,0,=A2\n2,1,80,'),
]
it('复合键、乱序、前导零，保留原行与变化列', () => {
  expect(guess(grids).map((x) => x.role)).toEqual([
    'key',
    'key',
    'value',
    'value',
  ])
  const rows = matchRows(grids, plan)
  expect(rows.map((x) => x.status)).toEqual([
    'changed',
    'same',
    'removed',
    'added',
  ])
  expect(rows[0]).toMatchObject({ a: [0], b: [1], diff: [2, 3] })
})
it('带分隔符的多字段不串组', () => {
  const a = make('a|b,c,1,x\na,b|c,2,y')
  expect(matchRows([a, a], plan).map((x) => x.status)).toEqual(['same', 'same'])
})
it('重复键保留所有候选，不按行号猜配', () => {
  const rows = matchRows(
    grids,
    plan.map((p, i) => (i === 1 ? { role: 'skip', to: 1 } : p)),
  )
  expect(rows[0]).toMatchObject({
    status: 'pending',
    a: [0, 1],
    b: [0, 1],
    diff: [],
  })
})
it.each(['', ' a', 'a\u200b'])('不安全的匹配字段 %s 要标明文件和行号', (v) => {
  expect(() => matchRows([grids[0], make(v + ',1,1,x')], plan)).toThrow(
    /本期.*第 2 行.*订单号/,
  )
})
it('异名列重排、空值与零、忽略列', () => {
  const b = grid(parseCSV('钱,单,备注,行\n0,A,新,1'), 1)
  const p: Plan = [
    { role: 'key', to: 1 },
    { role: 'key', to: 3 },
    { role: 'value', to: 0 },
    { role: 'skip', to: -1 },
  ]
  expect(matchRows([make('A,1,,旧'), b], p)[0].diff).toEqual([2])
  expect(matchRows([make('A,1,0,旧'), b], p)[0].status).toBe('same')
})
it('映射不能复用，不能无匹配列或无对比列', () => {
  expect(
    checkPlan(
      grids,
      plan.map((p) => ({ ...p, to: 0 })),
    ),
  ).toContain('重复')
  for (const role of ['value', 'key'] as const)
    expect(
      checkPlan(
        grids,
        plan.map((p) => ({ ...p, role })),
      ),
    ).toBeTruthy()
  expect(
    checkPlan(
      [make('a,1,2,3'), { ...grids[1], headers: ['x', 'x', 'a', 'b'] }],
      plan,
    ),
  ).toContain('重名')
})
it('普通数值小数和日期可比较，公式不得判一致', async () => {
  const w = new ExcelJS.Workbook(),
    s = w.addWorksheet('表')
  s.addRow(grids[0].headers)
  s.addRow(['a', '1', 4.25, new Date('2026-09-01T00:00:00Z')])
  s.addRow(['a', '2', { formula: '2+2', result: 4 }, ''])
  const g = grid(
    (await readBook('x.xlsx', (await w.xlsx.writeBuffer()) as ArrayBuffer))
      .sheets[0],
    1,
  )
  expect(matchRows([g, g], plan).map((r) => r.status)).toEqual([
    'same',
    'pending',
  ])
  expect(g.rows[0].values[3]).toBe('2026-09-01')
})
it('完整报告含源行号，高亮前后值，公式形文本作为字符串', async () => {
  const rows = matchRows(grids, plan)
  const buf = await generalReport(grids, plan, rows, ['源A', '源B'])
  const w = new ExcelJS.Workbook()
  await w.xlsx.load(buf)
  const s = w.getWorksheet('新旧对照')!
  expect(s.rowCount).toBe(5)
  expect(s.getCell('B2').value).toBe(2)
  expect(s.getCell('C2').value).toBe(3)
  expect(s.getCell('J2').value).toBe('=A2')
  expect(s.getCell('J2').fill.type).toBe('pattern')
  expect(w.getWorksheet('摘要')!.getCell('B2').value).toBe('源A')
})
it('CSV 混合换行符不造成末列伪差异', () => {
  const g = make('A,1,2,同\nB,1,2,同\r\n')
  expect(g.rows.map((r) => r.values[3])).toEqual(['同', '同'])
})
it('带百分号的特殊小数不能按一般小数判一致', async () => {
  const w = new ExcelJS.Workbook(),
    s = w.addWorksheet('表')
  s.addRow(grids[0].headers)
  s.addRow(['a', '1', 0.25, '']).getCell(3).numFmt = '0%'
  const g = grid(
    (await readBook('x.xlsx', (await w.xlsx.writeBuffer()) as ArrayBuffer))
      .sheets[0],
    1,
  )
  expect(matchRows([g, g], plan)[0].status).toBe('pending')
})
it('重复键的报告拆行保留，不能误配', async () => {
  const p: Plan = plan.map((v, i) => (i === 1 ? { ...v, role: 'skip' } : v))
  const rows = matchRows(grids, p)
  const w = new ExcelJS.Workbook()
  await w.xlsx.load(await generalReport(grids, p, rows, ['旧', '新']))
  const s = w.getWorksheet('新旧对照')!
  expect(s.rowCount).toBe(7)
  expect(
    [2, 3, 4, 5].map((i) => [
      s.getCell('B' + i).value,
      s.getCell('C' + i).value,
    ]),
  ).toEqual([
    [2, null],
    [3, null],
    [null, 2],
    [null, 3],
  ])
})
it('两表合计 40 万个单元格为界', async () => {
  const engine = await import('../src/engine')
  const g = {
    headers: Array.from({ length: 20 }, (_, i) => String(i)),
    rows: new Array(10000),
    blanks: 0,
  }
  expect(() => engine.checkSize(g, g)).not.toThrow()
  expect(() =>
    engine.checkSize(g, { ...g, headers: [...g.headers, '末列'] }),
  ).toThrow(/40 万/)
})

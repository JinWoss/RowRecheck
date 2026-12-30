import { it, expect } from 'vitest'
import { parseCSV } from '../src/csv'
import { grid, compare, suggest } from '../src/engine'
import { BadKeys, matchRows, guess, scope, type Pair } from '../src/general'
import { readFile } from 'node:fs/promises'
import { report } from '../src/files'
import ExcelJS from 'exceljs'
const csv = (text: string) => grid(parseCSV(text), 1, true)
it('Excel sep 分号指令和行内换行保留原行，真实数据从第 3 行起', () => {
  const s = parseCSV(
    '\ufeffsep=;\r\n订单号;备注\r\n001;"多行;逗号,\r\n第二行"\r\n002;普通',
  )
  expect(s.rows.map((r) => r.line)).toEqual([2, 3, 5])
  expect(grid(s, 2, true).rows[0].values).toEqual(['001', '多行;逗号,\n第二行'])
})
it('两表累计 123 处异常只返回前 50 个样例，不能放过后面的空编号', () => {
  const sheet = csv(
    '订单号,金额\n' +
      Array.from({ length: 122 }, (_, i) => ' K' + i + ',10').join('\n'),
  )
  const grids: Pair = [sheet, csv('订单号,金额\n,8')]
  const plan = guess(grids)
  try {
    matchRows(grids, plan)
    throw Error('missing diagnostics')
  } catch (e) {
    expect(e).toBeInstanceOf(BadKeys)
    expect((e as BadKeys).issues.count).toBe(123)
    expect((e as BadKeys).issues.sample.length).toBe(50)
  }
  plan[0].options = { trim: true }
  expect(() => matchRows(grids, plan)).toThrow(/本期第 2 行.*为空/)
})
it('只清洗已确认的匹配列，重复候选保留原始行，不折叠为一致', () => {
  const grids: Pair = [
    csv('订单号,单价\n A ,12\nA,13'),
    csv('订单号,单价,税率\nA,12,13%'),
  ]
  const p = guess(grids)
  p[0].options = { trim: true }
  const rows = matchRows(grids, p)
  expect(rows[0].status).toBe('pending')
  expect(rows[0].a).toEqual([0, 1])
  expect(scope(grids, p, rows)).toEqual({ shared: 1, unused: ['税率'] })
  expect(grids[0].rows[0].values[0]).toBe(' A ')
})
it('仓位存在不可见字符时不允许人工相加', () => {
  const a = csv('物料号,门店,仓位,数量,单位\nM1,北京,A,3,件')
  const b = csv(
    '物料号,门店,仓位,数量,单位\nM1,北京,A,3,件\nM1,北京,A\u200b,3,件',
  )
  const g = compare(a, b, suggest(a.headers), suggest(b.headers))[0]
  expect(g.status).toBe('pending')
  expect(g.category).toBe('仓位冲突')
  expect(g.action).toBeUndefined()
})
it('零匹配库存也必须在导出报告中提醒', async () => {
  const a = csv('物料号,门店,数量,单位\nP1,甲,1,件')
  const b = csv('物料号,门店,数量,单位\nP1,乙,1,件')
  const groups = compare(a, b, suggest(a.headers), suggest(b.headers))
  const w = new ExcelJS.Workbook()
  await w.xlsx.load(await report(groups, ['库存A', '库存B']))
  expect(JSON.stringify(w.getWorksheet('摘要')!.getSheetValues())).toContain(
    '两期没有匹配记录',
  )
})
it('办公室订单样本，乱序、空格、重复、前导零与新增字段', async () => {
  const data = (await Promise.all(
    ['before', 'after'].map(async (id) =>
      grid(
        parseCSV(await readFile('samples/office19-' + id + '.csv', 'utf8')),
        2,
        true,
      ),
    ),
  )) as Pair
  const p = guess(data)
  expect(() => matchRows(data, p)).toThrow(/首尾空格/)
  p[0].options = { trim: true }
  const r = matchRows(data, p)
  expect(r.map((g) => g.status)).toEqual([
    'changed',
    'same',
    'pending',
    'removed',
    'added',
  ])
  expect(scope(data, p, r)).toEqual({ shared: 3, unused: ['发票号'] })
})

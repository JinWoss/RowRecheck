import { it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { parseCSV } from '../src/csv'
import { grid, compare, suggest } from '../src/engine'
import { readBook, report } from '../src/files'

it('CSV 保留原始行号、双引号、空行与文本编号', () => {
  const g = grid(
    parseCSV('\ufeff标题\r\nid,store,qty,unit\r\n\r\n001,"北,京",0,件\r\n'),
    2,
  )
  expect(g.rows[0]).toMatchObject({
    line: 4,
    values: ['001', '北,京', '0', '件'],
  })
  expect(g.blanks).toBe(1)
  expect(() => parseCSV('a,b\n1,"异常')).toThrow()
  expect(() => grid(parseCSV('a,b\n1,2,3'), 1)).toThrow()
})
it('限制格式、体积与无效内容', async () => {
  await expect(readBook('macro.xlsm', new ArrayBuffer(10))).rejects.toThrow()
  await expect(readBook('book.xlsx', new ArrayBuffer(200))).rejects.toThrow()
  await expect(readBook('big.csv', new ArrayBuffer(5242881))).rejects.toThrow()
  await expect(
    readBook('bad.csv', new Uint8Array([0xff, 0xfe, 0x80]).buffer),
  ).rejects.toThrow(/UTF-8/)
})
it('Excel 真正读写，公式数量不得用缓存值，文本不可转为公式', async () => {
  const wb = new ExcelJS.Workbook()
  const s = wb.addWorksheet('盘点')
  s.addRows([
    ['物料号', '门店', '数量', '单位'],
    ['001', 'A', 5, '件'],
    ['=1+1', 'A', { formula: '1+1', result: 2 }, '件'],
  ])
  s.getRow(2).hidden = true
  const book = await readBook(
    'input.xlsx',
    (await wb.xlsx.writeBuffer()) as ArrayBuffer,
  )
  expect(book.sheets[0].restricted).toBe(true)
  const g = grid(book.sheets[0], 1)
  const map = suggest(g.headers)
  const groups = compare(g, g, map, map)
  expect(groups[0].id).toBe('001')
  expect(groups[1].status).toBe('pending')
  const out = new ExcelJS.Workbook()
  await out.xlsx.load(await report(groups, ['a', 'b']))
  expect(out.worksheets.map((s) => s.name)).toEqual([
    '摘要',
    '复核明细',
    '人工确认记录',
    '分组结果',
    '待确认清单',
  ])
  const sheet = out.worksheets[1]
  // Each group has a source row and a destination row, in that order.
  expect(sheet.rowCount).toBe(5)
  expect(sheet.getCell('A3').value).toBe('001')
  expect(sheet.getCell('A4').value).toBe('=1+1')
  expect(sheet.getCell('A4').formula).toBeUndefined()
  expect(sheet.getCell('A2').value).toBe('001')
})
it('数字编码格式不能丢零后自动匹配', async () => {
  const wb = new ExcelJS.Workbook()
  const s = wb.addWorksheet('库存')
  s.addRows([
    ['id', 'store', 'qty', 'unit'],
    [1, '北京', 5, '件'],
  ])
  s.getCell('A2').numFmt = '000'
  const g = grid(
    (await readBook('a.xlsx', (await wb.xlsx.writeBuffer()) as ArrayBuffer))
      .sheets[0],
    1,
  )
  expect(() => compare(g, g, suggest(g.headers), suggest(g.headers))).toThrow(
    /文本/,
  )
})

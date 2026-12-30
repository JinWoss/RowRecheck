import { it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { report } from '../src/files'
import { type Group, decide } from '../src/engine'
it('已确认报告保留作出决定的时刻与来源口径', async () => {
  const item: Group = {
    id: '001',
    store: '上海',
    old: [{ line: 2, bin: '', qty: '12', unit: '件' }],
    current: [{ line: 5, bin: '', qty: '1', unit: '箱' }],
    action: 'convert',
    status: 'pending',
  }
  const result = decide(item, { factor: 12, reason: '本次清单' })
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(await report([result], ['A', 'B', '测试规则']))
  expect(book.worksheets[2].getCell('H2').value).toMatch(/^\d{4}-\d\d-\d\dT/)
  expect(book.worksheets[0].getCell('B4').value).toBe('测试规则')
  expect(book.worksheets[1].getCell('J2').value).toBe('12')
})

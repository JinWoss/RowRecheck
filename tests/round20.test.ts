import { expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { readBook } from '../src/files'
import { findFooter } from '../src/footer'
const bytes = (s: string) => new TextEncoder().encode(s).buffer
it.each([
  ['~$报价.xlsx', 'abc', '临时文件'],
  [
    '加密.xlsx',
    new Uint8Array([208, 207, 17, 224, 161, 177, 26, 225]).buffer,
    '加密',
  ],
  ['文件.csv', 'PK\x03\x04test', '工作簿'],
  ['报表.csv', '   <!DOCTYPE html><html><body>请登录,</body></html>', '网页'],
  ['报表.xlsx', '<table><tr><td>物料</td></tr></table>', '网页'],
  ['报表.csv', '订单号,价格\nA\0B,33', '空字符'],
] as const)('提示文件问题 %s %s', async (name, raw, problem) => {
  await expect(
    readBook(name, typeof raw === 'string' ? bytes(raw) : raw),
  ).rejects.toThrow(problem)
})
it('保留包含 HTML 字面量的有效 CSV', async () => {
  const b = await readBook('item.csv', bytes('订单号,备注\nA,<table>'))
  expect(b.sheets[0].rows[1].values[1]).toBe('<table>')
})
const scan = (...names: string[]) =>
  findFooter(
    names.map((v, i) => ({
      line: i + 3,
      values: [v, v.startsWith('备注') ? '' : '10'],
    })),
    3,
  )
it('仅提示表尾合计，不能误删中间小计之后的明细或类似商品名', () => {
  expect(scan('A', '总 计：', '备注：仅供核对')).toEqual({
    line: 4,
    label: '总 计：',
  })
  expect(scan('A', '小计', 'B')).toBeUndefined()
  expect(
    findFooter(
      [
        { line: 3, values: ['A'] },
        { line: 4, values: ['合计'] },
        { line: 5, values: ['备注：', '10'] },
      ],
      3,
    ),
  ).toBeUndefined()
  expect(scan('A', '合计器')).toBeUndefined()
  expect(scan('A', 'Grand Total')?.line).toBe(4)
  expect(scan('合计')).toBeUndefined()
})
it('复合报价表保留富文本、隐藏明细、合计公式与合并备注', async () => {
  const w = new ExcelJS.Workbook(),
    s = w.addWorksheet('报价')
  s.addRows([
    ['报价'],
    ['订单号', '含税价'],
    [{ richText: [{ text: 'PO-' }, { text: '001' }] }, 30],
    ['合计', { formula: 'SUM(B3:B3)', result: 30 }],
    ['备注：仅供核对'],
  ])
  s.mergeCells('A1:B1')
  s.mergeCells('A5:B5')
  s.getRow(3).hidden = true
  const sheet = (
    await readBook('报价.xlsx', (await w.xlsx.writeBuffer()) as ArrayBuffer)
  ).sheets[0]
  expect(sheet.restricted).toBe(true)
  expect(sheet.rows[2].values[0]).toBe('PO-001')
  expect(sheet.rows[3].issues?.[1]).toContain('公式')
  expect(findFooter(sheet.rows, 3)?.line).toBe(4)
})

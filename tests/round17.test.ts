import { it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { readBook } from '../src/files'
import { detectHeader, grid } from '../src/engine'
import { matchRows, guess } from '../src/general'
async function load(w: ExcelJS.Workbook) {
  return readBook('业务明细.xlsx', (await w.xlsx.writeBuffer()) as ArrayBuffer)
}
it('通用标题和两列表头，跨列合并标题不会被当作字段', async () => {
  const w = new ExcelJS.Workbook(),
    s = w.addWorksheet('交易')
  s.addRows([['订单'], [], ['订单号', '客户'], ['A', '广源']])
  s.mergeCells('A1:B1')
  const sheet = (await load(w)).sheets[0]
  expect(detectHeader(sheet)).toBe(3)
  expect(grid(sheet, 3, true).headers).toEqual(['订单号', '客户'])
})
it('读 Excel 布尔值、链接显示文字、1904 日期和错误名称', async () => {
  const w = new ExcelJS.Workbook(),
    s = w.addWorksheet('名单')
  w.properties.date1904 = true
  s.addRows([
    ['ID', '入职日', '在岗', '主页'],
    [
      'A',
      new Date('2026-03-01T00:00:00Z'),
      true,
      { text: '公司', hyperlink: 'https://example.org/' },
    ],
    ['B', { error: '#N/A' }, false, '无'],
  ])
  const sheet = (await load(w)).sheets[0]
  const g = grid(sheet, 1, true)
  expect(g.rows[0].values).toEqual(['A', '2026-03-01', 'TRUE', '公司'])
  expect(g.rows[1].values[1]).toContain('#N/A')
  const r = matchRows([g, g], guess([g, g]))
  expect(r.map((x) => x.status)).toEqual(['same', 'pending'])
  expect(r[1].issue).toContain('#N/A')
  expect(sheet.restricted).toBe(true)
})
it('明细区外的纯格式空格可以忽略，真实超列数据必须拦截', async () => {
  const w = new ExcelJS.Workbook(),
    s = w.addWorksheet('订单')
  s.addRows([
    ['ID', '客户'],
    ['A', '新林'],
  ])
  s.getCell('AZ2').numFmt = '0.00'
  s.getCell('A52001').numFmt = '0.00'
  const sheet = (await load(w)).sheets[0]
  expect(sheet.rows.length).toBe(2)
  expect(sheet.rows[1].values).toEqual(['A', '新林'])
  s.getCell('AZ2').value = '有值'
  await expect(load(w)).rejects.toThrow(/30 列/)
})
it('一列有效数据不能被推断成可跳过的标题', async () => {
  const w = new ExcelJS.Workbook(),
    s = w.addWorksheet('名单')
  s.addRows([['备注'], ['一个人', '另一列'], ['另一个人', '还有一列']])
  expect(detectHeader((await load(w)).sheets[0])).toBe(1)
})

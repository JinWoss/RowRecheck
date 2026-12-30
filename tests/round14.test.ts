import { it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { readBook, report } from '../src/files'
import { parseCSV } from '../src/csv'
import {
  grid,
  compare,
  suggest,
  detectHeader,
  issueLabel,
  totals,
} from '../src/engine'
import { encodeRules, decodeRules } from '../src/storage'
const headers = ['物料号', '门店', '仓位', '数量', '单位']
async function book(setup: (s: ExcelJS.Worksheet) => void) {
  const wb = new ExcelJS.Workbook(),
    s = wb.addWorksheet('仓库')
  setup(s)
  return (
    await readBook('库存.xlsx', (await wb.xlsx.writeBuffer()) as ArrayBuffer)
  ).sheets[0]
}
function run(a: string, b: string) {
  const make = (data: string) =>
    grid(parseCSV(headers.join(',') + '\n' + data), 1)
  const map = suggest(headers)
  return compare(make(a), make(b), map, map)
}
it('合并标题、空行、普通整数显示两位小数', async () => {
  const s = await book((s) => {
    s.mergeCells('A1:E1')
    s.getCell('A1').value = '大区库存'
    s.addRow([])
    s.addRow(headers)
    s.addRow(['001', '上海', 'A', 12, '件'])
    s.getCell('D4').numFmt = '#,##0.00'
  })
  expect(detectHeader(s)).toBe(3)
  const g = grid(s, 3),
    m = suggest(g.headers)
  expect(compare(g, g, m, m)[0].before).toBe(12)
  expect(g.rows[0].line).toBe(4)
})
it('合并明细仍需阻断，指出区域', async () => {
  const s = await book((s) => {
    s.addRows([
      headers,
      ['a', '北京', 'A', 4, '件'],
      ['b', '北京', 'B', 8, '件'],
    ])
    s.mergeCells('B2:B3')
  })
  expect(() => grid(s, 1)).toThrow(/B2:B3/)
})
it('标题识别不能跳过第一组数据，重复表头应报错', () => {
  const s = parseCSV(
    'id,store,qty,unit\nA,上海,1,件\nid,store,qty,unit\nB,上海,2,件',
  )
  expect(detectHeader(s)).toBe(1)
  expect(() => grid(s, 1)).toThrow(/第 3 行.*表头/)
})
it.each([';', '\t', ','])('识别分隔符 %s，保留引号中的逗号', (sep) => {
  const s = parseCSV(
    ['SKU', 'store', 'qty', 'unit'].join(sep) +
      '\n' +
      ['001', '"东,区"', '5', '件'].join(sep),
  )
  expect(grid(s, 1).rows[0].values).toEqual(['001', '东,区', '5', '件'])
})
it('Excel 导出的 UTF-16LE 制表符明细', async () => {
  const b = Buffer.from(
    '\ufeff物料号\t门店\t数量\t单位\r\nA\t北京\t7\t件',
    'utf16le',
  )
  const s = (await readBook('仓库.csv', Uint8Array.from(b).buffer)).sheets[0]
  expect(grid(s, 1).rows[0].values[1]).toBe('北京')
})
it('CSV 文件中的不可见字符和缺失身份列指向源行', () => {
  expect(() => run('M1,上海,A,1,件', 'M\u200b1,上海,A,1,件')).toThrow(
    /第 2 行.*不可见/,
  )
})
it('跨期编号相似时不猜成新增、移除，也不合并身份', () => {
  const gs = run('001,北京,A,2,件', '1,北京,A,3,件')
  expect(totals(gs).pending).toBe(2)
  expect(gs[0].issue).toContain('001')
  expect(issueLabel(gs[0])).toBe('编码疑似变化')
  expect(run('a,北京,A,2,件', 'Ａ,北京,A,3,件')[0].status).toBe('pending')
})
it('多次出现的同一仓位不会触发自动合计', () => {
  const gs = run('M1,北京,A,7,件', 'M1,北京,A,3,件\nM1,北京,Ａ,4,件')
  expect(gs[0].action).toBeUndefined()
  expect(issueLabel(gs[0])).toBe('仓位冲突')
})
it('异常数量说明具体位置和原因', () => {
  const [g] = run('M1,北京,A,7,件', 'M1,北京,A,-2,件')
  expect(g.issue).toMatch(/本期.*第 2 行.*负数/)
})
it('新报告按组列出净变化与待确认，不重复计数', async () => {
  const g = run('M1,北京,A,7,件\nA,北京,A,5,件', 'M1,北京,A,8,件\nA,北京,A,,件')
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await report(g, ['a', 'b']))
  const tab = wb.getWorksheet('分组结果')!,
    pending = wb.getWorksheet('待确认清单')!
  expect(tab.rowCount).toBe(3)
  expect(tab.getCell('E2').value).toBe(1)
  expect(pending.rowCount).toBe(2)
  expect(pending.getCell('D2').value).toContain('本期')
  expect(tab.autoFilter).toBeTruthy()
})
const cols = {
  id: 'id',
  store: 'store',
  unit: 'unit',
  bin: '',
  qty: 'quantity',
}
const t = {
  name: '盘点',
  columns: [cols, cols] as [typeof cols, typeof cols],
  saved: '2026/12/27',
}
it('规则备份可移植，同名导入不改写既有规则', () => {
  const data = encodeRules([t])
  const rules = decodeRules(data, [t])
  expect(rules[0].name).not.toBe(t.name)
  expect(rules[0].columns).toEqual(t.columns)
  expect(decodeRules(data, [])[0].name).toBe(t.name)
})
it('拒绝无效备份、重复映射、超限与额外业务内容', () => {
  const bad = {
    ...t,
    columns: [cols, { ...cols, qty: 'id' }] as typeof t.columns,
  }
  for (const text of [
    'bad',
    encodeRules([bad]),
    encodeRules([t]).replace('"store":', '"rows":[],"store":'),
    'x'.repeat(512001),
  ])
    expect(() => decodeRules(text, [])).toThrow()
})

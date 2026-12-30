import { it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { readBook } from '../src/files'
import { grid } from '../src/engine'
import { guess, matchRows } from '../src/general'
import { packRules, prepare } from '../src/migration'
import { markBook } from '../src/mark'
import { readFlat } from '../src/flat'
import type { Rule } from '../src/library'
async function complex() {
  const w = new ExcelJS.Workbook()
  for (const name of ['上期', '本期']) {
    const s = w.addWorksheet(name)
    s.addRows([
      ['报价单'],
      ['订单号', '采购', null, '销售', null],
      [null, '数量', '单价', '数量', '单价'],
      ['001', 10, name === '本期' ? 15 : 12, 8, 26],
      ['002', 5, 6, 3, 8],
      ['合计', null, null, 11],
      ['备注'],
    ])
    for (const area of ['A1:E1', 'A2:A3', 'B2:C2', 'D2:E2', 'A7:E7'])
      s.mergeCells(area)
  }
  const raw = (await w.xlsx.writeBuffer()) as ArrayBuffer
  return { raw, book: await readBook('报价.xlsx', raw) }
}
it('组合表头并排除尾部合计和合并备注，差异回写原行原列', async () => {
  const { raw, book } = await complex()
  const [a, b] = book.sheets.map((s) => grid(s, 2, true, 2, 5))
  expect(a.headers).toEqual([
    '订单号',
    '采购 / 数量',
    '采购 / 单价',
    '销售 / 数量',
    '销售 / 单价',
  ])
  const p = guess([a, b]),
    rows = matchRows([a, b], p)
  expect(rows.map((x) => x.diff)).toEqual([[2], []])
  const w = new ExcelJS.Workbook()
  await w.xlsx.load(await markBook(raw, '本期', 1, [a, b], p, rows))
  const s = w.getWorksheet('本期')!
  expect((s.getCell('C4').fill as ExcelJS.FillPattern).fgColor?.argb).toBe(
    'FFFFF0A8',
  )
  expect(s.getCell('A6').text).toBe('合计')
  expect(s.getCell('E7').text).toBe('备注')
})
it('拦截跨区合并、错误截止行、超出表头的明细和数据区合并', async () => {
  const { book } = await complex()
  const s = book.sheets[0]
  expect(() => grid(s, 2, true, 1, 5)).toThrow(/合并/)
  expect(() => grid(s, 3, true, 1, 5)).toThrow(/合并/)
  expect(() => grid(s, 2, true, 2, 3)).toThrow(/截止/)
  expect(() => grid(s, 2, true, 2, 9)).toThrow(/截止/)
  expect(() => grid(s, 2, true, 2)).toThrow(/合并/)
  expect(() => grid({ ...s, merges: ['A4:A5'] }, 2, true, 2, 5)).toThrow(/合并/)
})
it('三行表头和连续空行，保留原始行号', () => {
  const sheet = {
    name: 'A',
    rows: [['ID', '境内'], ['', '报价'], ['', '单价'], [], ['X', '1']].map(
      (values, i) => ({ line: i + 1, values }),
    ),
  }
  const result = grid(sheet, 1, true, 3)
  expect(result.headers).toEqual(['ID', '境内 / 报价 / 单价'])
  expect(result.rows[0].line).toBe(5)
})
const items: Rule[] = [
  {
    name: '采购',
    fields: [
      { left: '号', right: '编号', role: 'key' },
      {
        left: '单价',
        right: '含税价',
        role: 'value',
        options: { kind: 'number', tolerance: '0.01' },
      },
    ],
  },
]
it('迁移兼容旧版，重复跳过，同名异内容保留副本', () => {
  const raw = packRules([], items)
  expect(prepare(raw, [], items).skipped).toBe(1)
  expect(prepare(JSON.stringify(items), [], []).general).toEqual(items)
  const copy = structuredClone(items)
  copy[0].fields[1].options!.tolerance = '0.03'
  const plan = prepare(raw, [], copy)
  expect(plan.renamed).toBe(1)
  expect(plan.general[0].name).not.toBe('采购')
  expect(prepare(raw, [], [...copy, ...plan.general]).skipped).toBe(1)
})
it('非法或空迁移包拒绝全部导入', () => {
  expect(() => prepare('[]', [], [])).toThrow()
  expect(() =>
    prepare(
      JSON.stringify({ ...JSON.parse(packRules([], items)), rows: [] }),
      [],
      [],
    ),
  ).toThrow()
  expect(() =>
    prepare(JSON.stringify([{ ...items[0], fields: [] }]), [], []),
  ).toThrow()
})
it('快速路径完整解析实体、稀疏值、布尔、长数字和前导零，特殊结构返回常规解析器', () => {
  const xml =
    '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3" t="b"><v>1</v></c><c r="C3"><v>1234567890123456</v></c></row></sheetData></worksheet>'
  const ss =
    '<sst><si><t>A&amp;B</t></si><si><t>金额</t></si><si><t>001</t></si></sst>'
  const rows = readFlat(xml, ss)!
  expect(rows[0].values).toEqual(['A&B', '', '金额'])
  expect(rows[1].values).toEqual([])
  expect(rows[2].values).toEqual(['001', 'TRUE', '1234567890123456'])
  expect(rows[2].issues?.[2]).toBe('非整数或长编号')
  for (const alt of [' s="3"', ' t="e"', ' t="inlineStr"'])
    expect(readFlat(xml.replace('r="C3"', 'r="C3"' + alt), ss)).toBeUndefined()
  expect(readFlat(xml.replace('<v>1', '<f>2+2</f><v>1'), ss)).toBeUndefined()
  expect(
    readFlat(xml.replace('<row r', '<row hidden="1" r'), ss),
  ).toBeUndefined()
})
it('大工作表读取特性回退，样式、公式、筛选行不丢失', async () => {
  const w = new ExcelJS.Workbook(),
    s = w.addWorksheet('月报')
  s.addRow(['订单号', '数量', '状态', '备注'])
  for (let i = 1; i <= 8500; i++)
    s.addRow(['货&号' + i, i, i % 2 === 0, '文本'])
  const bytes = (await w.xlsx.writeBuffer()) as ArrayBuffer
  const book = (await readBook('明细.xlsx', bytes)).sheets[0]
  expect(book.rows[8500].values).toEqual(['货&号8500', '8500', 'TRUE', '文本'])
  expect(book.rows[1].numeric).toEqual([1])
  s.getCell('B8500').value = { formula: '10+2', result: 12 }
  s.getCell('B8499').numFmt = '000000'
  s.getRow(8501).hidden = true
  const changed = (
    await readBook('样式.xlsx', (await w.xlsx.writeBuffer()) as ArrayBuffer)
  ).sheets[0]
  expect(changed.restricted).toBe(true)
  expect(changed.rows[8498].issues?.[1]).toContain('特殊数字格式')
  expect(changed.rows[8499].issues?.[1]).toContain('公式')
  expect(changed.rows[8500]).toEqual(book.rows[8500])
}, 15000)
it('旧版库存备份可单独迁入，超出表头明细不能消失', () => {
  const columns = {
    id: '物料号',
    store: '门店',
    qty: '数量',
    unit: '单位',
    bin: '',
  }
  const rule = {
    name: '盘点',
    saved: '2026-12-27',
    columns: [columns, columns],
  }
  const raw = JSON.stringify({ schema: 'rowrecheck/rules-1', rules: [rule] })
  expect(prepare(raw, [], []).inventory).toEqual([rule])
  expect(() =>
    grid(
      {
        name: 'A',
        rows: [
          { line: 1, values: ['列一', '列二'] },
          { line: 2, values: ['编号', '金额'] },
          { line: 3, values: ['A', '1', '2'] },
        ],
      },
      1,
      true,
      2,
    ),
  ).toThrow(/第 3 行超出表头范围/)
})

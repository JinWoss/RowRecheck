import { it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { readBook } from '../src/files'
import { rewrite } from '../src/zipEdit'
import { csvCell } from '../src/layout'
import { denseRows, readFlat, checkNumericTokens } from '../src/flat'
import { judge } from '../src/policy'

it('拒绝在解析时被舍成整数的 Excel 小数，保留同值文本编号', async () => {
  const wb = new ExcelJS.Workbook()
  const s = wb.addWorksheet('金额')
  s.addRow(['编号', '单价'])
  s.addRow(['12345678901234567890', 1])
  const bytes = await wb.xlsx.writeBuffer()
  const path = 'xl/worksheets/sheet1.xml'
  const withNumber = async (value: string) =>
    rewrite(
      bytes as ArrayBuffer,
      async (get) =>
        new Map([
          [
            path,
            (await get(path)).replace(
              '<c r="B2"><v>1</v>',
              '<c r="B2"><v>' + value + '</v>',
            ),
          ],
        ]),
    )
  for (const raw of [
    '1.00000000000000001',
    '1e-400',
    '1.00000000000000001E+1',
  ]) {
    await expect(readBook('账单.xlsx', await withNumber(raw))).rejects.toThrow(
      /B2.*精度/,
    )
  }
  const ok = await readBook(
    '账单.xlsx',
    await withNumber('1.00000000000000000'),
  )
  expect(ok.sheets[0].rows[1].values).toEqual(['12345678901234567890', '1'])
})
it('密集行与常规解析一致，异常结构一律交回完整解析', () => {
  const body =
    '<row r="1" spans="1:3" x14ac:dyDescent="0.25"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>25</v></c><c r="C1"><v>-12</v></c></row>'
  const shared = '<sst><si><t>0008</t></si></sst>'
  expect(denseRows(body, ['0008'])).toEqual(
    readFlat(
      '<worksheet><sheetData>' + body + '</sheetData></worksheet>',
      shared,
    ),
  )
  for (const bad of [
    body.replace('25</v>', '2.5</v>'),
    body.replace('A1', 'C1'),
    body.replace('r="1"', 'hidden="1" r="1"'),
    body.replace('C1', 'C2'),
    body.replace('t="s"', 's="1"'),
    body.replace('>25<', '>9007199254740993<'),
    body.replace('>0<', '>9<'),
    body + body,
    body + '<mergeCell/>',
    body.replace('B1', 'Z1'),
    body.replace('<v>25', '<f>1+1</f><v>25'),
  ]) {
    expect(denseRows(bad, ['0008'])).toBeUndefined()
  }
})
it('任务清单防止不可见控制字符掩盖公式前缀', () => {
  for (const s of ['\u200b=3', '\u2060 +1', '\u202e＠a', '\u0085-2', ' \t普通'])
    expect(csvCell(s)).toBe('"\'' + s + '"')
  expect(csvCell('报价-01')).toBe('"报价-01"')
})
it('长公式缓存不当作金额，保留人工确认流程', () => {
  const xml =
    '<worksheet><sheetData><row r="1"><c r="B1"><f>1+1</f><v>2.000000000000000001</v></c></row></sheetData></worksheet>'
  expect(() => checkNumericTokens(xml)).not.toThrow()
  expect(() =>
    checkNumericTokens(xml.replace('<f>1+1</f>', '').replace('<v>', '<v >')),
  ).toThrow(/B1/)
})
it('大表首尾、空白间隔和末行公式回退与逐行解析一致', () => {
  const body = Array.from(
    { length: 2400 },
    (_, p) =>
      '<row r="' +
      (p + 1) +
      '"><c r="A' +
      (p + 1) +
      '" t="s"><v>0</v></c><c r="B' +
      (p + 1) +
      '"><v>' +
      p +
      '</v></c></row>',
  ).join('')
  const shared = '<sst><si><t>零件 &amp; 1</t></si></sst>'
  const xml = '<worksheet><sheetData>' + body + '</sheetData></worksheet>'
  expect(xml.length).toBeGreaterThan(180000)
  const r = readFlat(xml, shared)!
  expect(r).toHaveLength(2400)
  expect(r).toEqual(
    readFlat(xml.replace('<sheetData>', '<sheetData >'), shared),
  )
  expect(
    readFlat(xml.replace('r="B2400"', 'r="B2400" s="3"'), shared),
  ).toBeUndefined()
  expect(
    readFlat(xml.replace('<v>2399', '<f>1+1</f><v>2399'), shared),
  ).toBeUndefined()
  expect(
    readFlat(xml.replace('r="2400"', 'r="2400" hidden="1"'), shared),
  ).toBeUndefined()
})
it('小数容差按整数刻度交叉验证 2000 组正负值', () => {
  for (let i = 0; i < 2000; i++) {
    const a = ((i * 71) % 2001) - 1000,
      b = a + (i % 23) - 11
    const render = (n: number) =>
      (n < 0 ? '-' : '') +
      Math.floor(Math.abs(n) / 1000) +
      '.' +
      String(Math.abs(n) % 1000).padStart(3, '0')
    expect(
      judge(render(a), render(b), { kind: 'number', tolerance: '0.010' }).equal,
    ).toBe(Math.abs(a - b) <= 10)
  }
})

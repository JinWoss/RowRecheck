import { expect, it } from 'vitest'

import { denseRows } from '../src/flat'
import { emptyCounts, reportRows, type TaskRow } from '../src/batch'
import { batchReport } from '../src/batchReport'
import ExcelJS from 'exceljs'
function fixture(id = 1): TaskRow {
  const file = new File(['private data'], 'a.xlsx')
  return {
    id,
    mode: { kind: 'general' },
    origin: '自动',
    attempts: 1,
    setup: { a: {}, b: {} },
    a: { file, id: 1, path: '库房/a.xlsx' },
    b: { file, id: 2 },
    out: {
      total: 1,
      counts: { ...emptyCounts(), changed: 1 },
      shared: 1,
      mapping: '测试',
      sources: ['a', 'b'],
      warning: '',
      preview: [['private preview']],
      lines: 1,
      detail: new Blob([
        JSON.stringify([
          '变化',
          '001',
          '名称',
          'a',
          '测试 & <1>',
          '2',
          '2',
          '',
        ]) + '\n',
      ]),
    },
  }
}
it('导出只传文件标签和所需的明细，原任务保持完整', () => {
  const task = fixture()
  const [row] = reportRows([task])
  expect(row.a).toEqual({ path: '库房/a.xlsx', file: { name: 'a.xlsx' } })
  expect(row.out).not.toHaveProperty('preview')
  expect(row.out!.detail).toBe(task.out!.detail)
  expect(reportRows([task], false)[0].out!.detail.size).toBe(0)
  expect(task.out!.detail.size).toBeGreaterThan(0)
  expect(task.a!.file.size).toBeGreaterThan(0)
})
it('高低列数交替时保留每行原长度及数字列', () => {
  const xml = [1, 4, 2, 0, 3, 1]
    .map(
      (n, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        Array.from(
          { length: n },
          (_, k) =>
            '<c r="' +
            String.fromCharCode(65 + k) +
            (i + 1) +
            '"><v>' +
            k +
            '</v></c>',
        ).join('') +
        '</row>',
    )
    .join('')
  expect(denseRows(xml, [])!.map((r) => r.values)).toEqual([
    ['0'],
    ['0', '1', '2', '3'],
    ['0', '1'],
    [],
    ['0', '1', '2'],
    ['0'],
  ])
})
it('流式导出跨块中文和特殊字符可回读', async () => {
  const task = fixture()
  const s = '中文🌱&<1>'.repeat(2000)
  task.out!.detail = new Blob([
    JSON.stringify(['变化', '0008', '名称', s, s, '2', '3', '']) + '\n',
  ])
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(await batchReport(reportRows([task])))
  const sheet = book.getWorksheet('差异明细')!
  expect(sheet.getCell('B2').value).toBe('库房/a.xlsx')
  expect(sheet.getCell('G2').value).toBe(s)
  expect(sheet.getCell('H2').value).toBe(s)
})
it('拒绝两项明细行数相互抵消的损坏批次', async () => {
  const a = fixture(),
    b = fixture(2)
  a.out!.detail = new Blob([a.out!.detail, a.out!.detail])
  b.out!.detail = new Blob()
  await expect(batchReport(reportRows([a, b]))).rejects.toThrow()
})

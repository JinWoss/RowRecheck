import { expect, test } from 'vitest'
import { addFiles, folderFiles, rollup, type FileRef } from '../src/batch'
import { csvCell } from '../src/layout'
function refs(...paths: string[]): FileRef[] {
  return paths.map((path, id) => ({
    id: id + 1,
    path,
    file: new File(['a'], path.split('/').at(-1)!),
  }))
}
const pairs = (...paths: string[]) =>
  addFiles([], refs(...paths), 'unknown', { kind: 'general' })
test('按门店和年月跨子目录配对', () => {
  const r = pairs(
    '账单/2026-11/沪/订单.xlsx',
    '账单/2026-10/杭/订单.xlsx',
    '账单/2026-10/沪/订单.xlsx',
    '账单/2026-11/杭/订单.xlsx',
  )
  expect(rollup(r).waiting).toBe(2)
  for (const x of r) expect(x.a!.path!.replace('-10', '-11')).toBe(x.b!.path)
})
test('冲突日期、跨店和相反期别均保留人工确认', () => {
  for (const path of [
    '账单/本期/杭州/订单.csv',
    '账单/上期/上海/订单.csv',
    '账单/上期/杭州/订单_本期.csv',
    '账单/上期/杭州/订单_2026-11.csv',
  ]) {
    expect(
      rollup(pairs('账单/本期/杭州/订单_2026-10.csv', path)).unpaired,
    ).toBe(2)
  }
  expect(
    rollup(
      pairs('门店/上期/订单.csv', '门店/本期/订单.csv', '门店/本期/订单.xlsx'),
    ).unpaired,
  ).toBe(3)
})
test('过滤系统和临时文件，不截断超限导入', () => {
  expect(
    folderFiles(
      ['.x.csv', '~$样例.xlsx', 'x.xls', '样例.XLSX', 'x.CSV'].map(
        (n) => new File([], n),
      ),
    ).map((f) => f.name),
  ).toEqual(['样例.XLSX', 'x.CSV'])
  expect(() => pairs(...Array(101).fill('目录/订单.csv'))).toThrow(/100/)
})
test('CSV 保护公式样式字段，保留分隔符和引号', () => {
  for (const s of ['=SUM(A1)', ' -1', '+2', '@abc', '\t12', ' ＝1'])
    expect(csvCell(s)).toBe('"\'' + s + '"')
  expect(csvCell('a,"b"')).toBe('"a,""b"""')
})

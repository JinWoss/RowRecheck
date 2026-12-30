import { expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import { readBook } from '../src/files'
import { compare, detectHeader, grid, suggest, totals } from '../src/engine'
async function input(file: string) {
  const data = await readFile('samples/' + file)
  return (await readBook(file, Uint8Array.from(data).buffer)).sheets[0]
}
it.each([
  '11-title.xlsx',
  '11-semicolon.csv',
  '11-utf16.csv',
  '11-filtered.xlsx',
])('%s 与 11 月基础样本口径一致', async (file) => {
  const b = await input(file),
    a = await input('10.xlsx')
  const ga = grid(a, 1),
    gb = grid(b, detectHeader(b))
  expect(
    totals(compare(ga, gb, suggest(ga.headers), suggest(gb.headers))),
  ).toEqual({ changed: 1, pending: 2, same: 2, added: 0, removed: 0 })
  if (file === '11-filtered.xlsx') expect(b.restricted).toBe(true)
})
it('异常交接工作簿保留正确原行、公式与全部异常', async () => {
  const a = grid(await input('10.csv'), 1),
    b = grid(await input('11-review.xlsx'), 3)
  const result = compare(a, b, suggest(a.headers), suggest(b.headers))
  expect(totals(result)).toEqual({
    added: 1,
    removed: 0,
    changed: 1,
    same: 2,
    pending: 7,
  })
  expect(result.find((g) => g.id === 'X3')?.issue).toContain('公式')
})
it('旧式 GBK 表格只在提示确认编码后使用', async () => {
  const buf = Uint8Array.from([
    0xce, 0xef, 0xc1, 0xcf, 0xba, 0xc5, 44, 0xc3, 0xc5, 0xb5, 0xea, 44, 0xca,
    0xfd, 0xc1, 0xbf, 44, 0xb5, 0xa5, 0xce, 0xbb, 10, 65, 44, 66, 44, 49, 44,
    0xbc, 0xfe,
  ])
  const s = (await readBook('表.csv', buf.buffer)).sheets[0]
  expect(s.rows[0].values).toEqual(['物料号', '门店', '数量', '单位'])
  expect(s.format).toContain('GB')
  expect(s.restricted).toBe(true)
})

import { it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { readFile } from 'node:fs/promises'
import {
  arrange,
  addFiles,
  manual,
  paired,
  rollup,
  signature,
  fresh,
  type Mode,
  type TaskRow,
} from '../src/batch'
import { processPair } from '../src/batchEngine'
import { batchReport } from '../src/batchReport'
import { decodeLibrary } from '../src/library'
const general: Mode = { kind: 'general' }
const refs = (...names: string[]) =>
  names.map((name, i) => ({ id: i + 1, file: new File(['fake'], name) }))
function row(a: string, b: string): TaskRow {
  return {
    id: 1,
    a: { id: 1, file: new File([a], '旧.csv') },
    b: { id: 2, file: new File([b], '新.csv') },
    attempts: 0,
    origin: '手动指定',
    mode: general,
    setup: fresh(),
  }
}
const mixed = (...files: string[]) =>
  addFiles([], refs(...files), 'unknown', general)
it.each([
  ['苏州_上期.xlsx', '苏州_本期.csv'],
  ['2026年09月出货.xlsx', '2026年10月出货.xlsx'],
  ['汇总-2025-12-31.xlsx', '汇总-2026-01-01.xlsx'],
  ['旧版-库存.xlsx', '新版-库存.xlsx'],
  ['Store_A_Before.csv', 'store_a_after.csv'],
  ['A_202609.csv', 'A_202610.csv'],
  ['上期.xlsx', '本期.xlsx'],
])('打乱顺序仍配对 %s 与 %s', (a, b) => {
  const rows = mixed(b, a)
  expect(rows).toHaveLength(1)
  expect(rows[0].a?.file.name).toBe(a)
  expect(rows[0].b?.file.name).toBe(b)
})
it('支持无前导零的年月、纯年月文件名，缺少订单号时不降级为按行号匹配', async () => {
  for (const [a, b] of [
    ['店_2026年9月.xlsx', '店_2026年10月.xlsx'],
    ['202606.xlsx', '202607.xlsx'],
  ]) {
    const jobs = mixed(b, a)
    expect(jobs[0].a?.file.name).toBe(a)
    expect(jobs[0].b?.file.name).toBe(b)
  }
  await expect(
    processPair(row('订单号,行号,值\nA,1,3', '行号,值\n1,4')),
  ).rejects.toThrow('编号列不一致')
})
it('同名文件分期导入，不能自动配对同侧或同日期', () => {
  const [a, b] = refs('采购.xlsx', '采购.xlsx')
  expect(
    addFiles(addFiles([], [a], 'a', general), [b], 'b', general),
  ).toHaveLength(1)
  expect(mixed('仓库上期.csv', '仓库上期.xlsx').some(paired)).toBe(false)
  expect(mixed('上海202610.xlsx', '上海202610.csv').some(paired)).toBe(false)
  expect(mixed('门店20260230.xlsx', '门店20260301.xlsx').some(paired)).toBe(
    false,
  )
  expect(signature('上期_本期.xlsx').key).toBe('')
})
it('多候选冲突不猜测，不重复使用同一份文件', () => {
  const rows = mixed('采购上期.csv', '采购本期.csv', '采购本期.xlsx')
  expect(rows.some(paired)).toBe(false)
  const next = manual(rows, 1, 3)
  expect(next[0].b?.id).toBe(3)
  expect(next).toHaveLength(2)
  const restored = manual(next, 1, 0)
  expect(restored).toHaveLength(3)
  expect(new Set(restored.map((x) => x.id)).size).toBe(3)
})
it('增量导入的冲突拆分未复核的自动候选，手动配对保持不变', () => {
  const rows = mixed('A_上期.csv', 'A_本期.csv')
  const [, , c] = refs('a', 'b', 'A_本期.xlsx')
  const changed = addFiles(rows, [c], 'unknown', general)
  expect(changed).toHaveLength(3)
  expect(arrange(manual(changed, 1, 2)).filter(paired)).toHaveLength(1)
  expect(() => mixed(...Array(101).fill('x.csv'))).toThrow('100')
})
it('日期方向与显式期别冲突时停止推荐', () => {
  expect(
    mixed('上海_上期_202610.xlsx', '上海_本期_202609.xlsx').some(paired),
  ).toBe(false)
})
it('通用规则按字段映射，容差与忽略列生效', async () => {
  const r = row(
    '订单号,商品,单价,数量\nA,阀,2,4',
    '数量,订单号,单价,商品,新列\n4,A,2.01,阀,0',
  )
  const raw = await readFile('samples/batch21/订单规则.json', 'utf8')
  r.mode = { kind: 'general', rule: decodeLibrary(raw)[0] }
  const out = await processPair(r)
  expect(out.counts.same).toBe(1)
  expect(out.warning).toContain('新列')
  r.b!.file = new File(['ID,数量\nA,1'], '错误.csv')
  await expect(processPair(r)).rejects.toThrow('缺少')
})
it('库存已保存映射支持异名列，保留零数量与拆仓明细', async () => {
  const r = row(
    '编号,城市,分仓,存货,包装\nA,杭州,一,0,件\nB,上海,一,2,件',
    '编号,城市,分仓,存货,包装\nA,杭州,一,7,件\nB,上海,一,5,件\nB,上海,二,4,件',
  )
  const col = {
    id: '编号',
    store: '城市',
    bin: '分仓',
    qty: '存货',
    unit: '包装',
  }
  r.mode = {
    kind: 'inventory',
    rule: { name: '仓库', saved: '今日', columns: [col, col] },
  }
  const out = await processPair(r)
  expect(out.counts).toMatchObject({ changed: 1, pending: 1 })
  expect(out.preview[0].slice(3, 5)).toEqual(['0', '7'])
  expect(out.lines).toBe(4)
})
it('同内容、无匹配、重复键、坏文件和未知键各有处理', async () => {
  const x = '订单号,商品\nA,阀'
  const r = row(x, x)
  await expect(processPair(r)).rejects.toThrow('内容相同')
  r.setup.identical = true
  expect((await processPair(r)).counts.same).toBe(1)
  expect((await processPair(row(x, '订单号,商品\nB,阀'))).warning).toContain(
    '没有匹配',
  )
  expect((await processPair(row(x, x + '\nA,阀'))).lines).toBe(3)
  await expect(processPair(row(x, ''))).rejects.toThrow('本期')
  await expect(
    processPair(row('产品,商品\nA,阀', '产品,商品\nA,新')),
  ).rejects.toThrow('匹配字段')
})
it('多工作表、双行表头、表尾截止、同簿不同表', async () => {
  const r = row('', ''),
    data = await readFile('samples/closing20.xlsx')
  r.a!.file = r.b!.file = new File([new Uint8Array(data)], '月结表.xlsx')
  const meta: [string[], string[]] = [[], []]
  await expect(processPair(r, meta)).rejects.toThrow('指定工作表')
  expect(meta[1]).toEqual(['上期', '本期'])
  r.setup = {
    a: { sheet: '上期', line: 2, depth: 2 },
    b: { sheet: '本期', line: 2, depth: 2, end: 6 },
  }
  await expect(processPair(r)).rejects.toThrow('截止行')
  r.setup.a.end = 6
  expect((await processPair(r)).counts.changed).toBe(2)
})
it('汇总按任务统计，失败和未配对不计入，跨文件明细按文本回读', async () => {
  const a = row('ID,品名,金额\nA,甲,10', 'ID,品名,金额\nA,=1+1,20')
  const b = row('ID,品名\nA,甲', 'ID,品名\nA,乙')
  b.id = 2
  for (const r of [a, b]) r.out = await processPair(r)
  const tasks = [
    a,
    b,
    { ...a, id: 3, out: undefined, error: '未读取' },
    { ...b, id: 4, out: undefined, b: undefined },
  ]
  expect(rollup(tasks)).toMatchObject({
    failed: 1,
    completed: 2,
    total: 2,
    lines: 3,
    unpaired: 1,
  })
  const w = new ExcelJS.Workbook()
  await w.xlsx.load(await batchReport(tasks))
  expect(w.worksheets).toHaveLength(4)
  expect(w.worksheets[2].getCell('H2').value).toBe('=1+1')
  expect(w.worksheets[2].getCell('H2').type).toBe(ExcelJS.ValueType.String)
  expect(w.worksheets[2].getCell('A4').value).toBe('#2')
  expect(w.worksheets[3].rowCount).toBe(3)
})
it('空明细报告仍包含清单与列标题', async () => {
  const r = row('ID,价格\n1,2', 'ID,价格\n1,2')
  r.setup.identical = true
  r.out = await processPair(r)
  const w = new ExcelJS.Workbook()
  await w.xlsx.load(await batchReport([r]))
  expect(w.worksheets[2].rowCount).toBe(1)
})

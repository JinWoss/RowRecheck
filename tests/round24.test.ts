import { it, expect } from 'vitest'
import { readFile } from 'node:fs/promises'
import { readBook } from '../src/files'
import {
  suggest,
  detectHeader,
  detectDepth,
  grid,
  compare,
  decide,
} from '../src/engine'
import { guess, matchRows, type Pair, indices } from '../src/general'
import { correspond } from '../src/recognition'
import { fresh } from '../src/batch'
import { processPair } from '../src/batchEngine'
async function load(name: string, side: string) {
  const filename = name + '_' + side + '.xlsx'
  const raw = new Uint8Array(await readFile('samples/business24/' + filename))
  return new File([raw], filename)
}
async function pair(name: string) {
  return Promise.all(
    ['上期', '本期'].map(async (side) => {
      const f = await load(name, side)
      const sheet = (await readBook(f.name, await f.arrayBuffer())).sheets[0]
      const line = detectHeader(sheet),
        depth = detectDepth(sheet, line)
      expect(line).toBe(3)
      expect(depth).toBe(name === '采购报价' && side === '上期' ? 4 : 1)
      return grid(
        sheet,
        line,
        name !== '库存',
        depth,
        name === '供应商对账' ? 6 : undefined,
      )
    }),
  ) as Promise<Pair>
}
it('采购报价按供方和料号联合匹配，含税价使用一分容差，新增与移除分列', async () => {
  const p = await pair('采购报价'),
    plan = guess(p)
  expect(plan.map((x) => x.to)).toEqual([4, 3, 1, 2, 0])
  expect(indices(plan, 'key')).toEqual([0, 1])
  plan[2].options = { kind: 'number', tolerance: '0.01' }
  const out = matchRows(p, plan)
  expect(out.map((x) => x.status).sort()).toEqual([
    'added',
    'changed',
    'removed',
    'same',
  ])
  expect(out.find((x) => x.status === 'changed')?.diff).toEqual([2, 3])
  expect(out.find((x) => x.status === 'same')?.accepted).toEqual([2])
})
it('库存跨门店，箱件差异经确认后换算', async () => {
  const [a, b] = await pair('库存')
  const groups = compare(a, b, suggest(a.headers), suggest(b.headers))
  expect(groups.map((g) => g.status).sort()).toEqual([
    'changed',
    'pending',
    'same',
  ])
  expect(
    decide(
      groups.find((x) => x.action === 'convert')!,
      { factor: 12, reason: '包装清单验收' },
    ).status,
  ).toBe('same')
})
it('供应商对账按供方和票号，负数、币种和余额，排除公式合计和合并签名', async () => {
  const p = await pair('供应商对账')
  const plan = guess(p)
  expect(indices(plan, 'key')).toEqual([0, 1])
  const r = matchRows(p, plan)
  expect(r).toHaveLength(3)
  expect(
    r
      .filter((x) => x.status === 'changed')
      .flatMap((x) => x.diff)
      .sort(),
  ).toEqual([3, 4])
  expect(r.filter((x) => x.status === 'same')).toHaveLength(1)
})
it('订单行号匹配，替换商品保留为变化，Excel 日期与文本交期可统一', async () => {
  const p = await pair('订单'),
    plan = guess(p)
  expect(indices(plan, 'key')).toEqual([0, 1])
  plan[4].options = { kind: 'date' }
  const r = matchRows(p, plan)
  expect(r.map((x) => x.status).sort()).toEqual(['changed', 'changed', 'same'])
  expect(r.flatMap((x) => x.diff).sort()).toEqual([2, 3])
})
it('多候选、税别、币种和同名不同语境不自动合并', () => {
  expect(
    correspond(
      ['物料号', '含税价', 'USD / 金额', '采购 / 单价'],
      ['Part No', 'Material ID', '未税单价', '金额', '销售 / 单价'],
    ),
  ).toEqual([-1, -1, -1, -1])
  expect(
    correspond(
      [' ＯＲＤＥＲ＿ＩＤ ', '门店编码', '计量单位'],
      ['订单编号', 'Store Code', 'UOM'],
    ),
  ).toEqual([0, 1, 2])
  expect(suggest(['数量', '库存量']).qty).toBe(-1)
})
it('纯文字明细含单个业务术语时不多吞一行', () => {
  expect(
    detectDepth(
      {
        name: 'x',
        merges: ['A1:B1'],
        rows: [
          { line: 1, values: ['订单号', '订单号', '数量'] },
          { line: 2, values: ['备注', '延后', '待发'] },
        ],
      },
      1,
    ),
  ).toBe(1)
})
it.each(['采购报价', '库存', '供应商对账', '订单'])(
  '批量导入实物样表 %s',
  async (name) => {
    const setup = fresh()
    const task = {
      id: 1,
      a: { id: 1, file: await load(name, '上期') },
      b: { id: 2, file: await load(name, '本期') },
      attempts: 0,
      origin: '手动指定' as const,
      mode:
        name === '库存'
          ? { kind: 'inventory' as const }
          : { kind: 'general' as const },
      setup,
    }
    if (name === '供应商对账') {
      await expect(processPair(task)).rejects.toThrow(/合计/)
      setup.a.end = setup.b.end = 6
    }
    const out = await processPair(task)
    expect(out.counts.changed).toBe(
      name === '库存' ? 1 : name === '订单' ? 3 : 2,
    )
    expect(out.counts.pending).toBe(name === '库存' ? 1 : 0)
  },
)

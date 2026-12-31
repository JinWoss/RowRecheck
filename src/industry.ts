import { msg as tx, locale } from './i18n'
import type { Book } from './engine'
import { guess, checkPlan, type Plan, type Pair } from './general'
import { concept } from './recognition'

export const industries = ['采购报价', '财务对账', '订单核对'] as const
export type Industry = (typeof industries)[number]
type Spec = {
  keys: [string, string[]][]
  values: string[]
  description: string
  tip: string
  columns: string[]
  examples: string[][][]
}
const sku = ['material', 'sku']
export const specs: Record<Industry, Spec> = {
  采购报价: {
    keys: [
      ['供应商编号', ['supplier']],
      ['物料编号', sku],
    ],
    values: ['price', 'net', 'gross'],
    description: '供应商 + 物料',
    tip: '空单价待确认。单价采用绝对容差 0.01。含税和未税分别比较，币种按原文核对，不自动换汇。',
    columns: ['供应商编码', '物料编号', '含税单价', '未税单价', '币种'],
    examples: [
      [
        ['S01', '0008', '11.30', '10', 'CNY'],
        ['S02', '0008', '22.60', '20', 'CNY'],
        ['S03', '0010', '9.04', '8', 'CNY'],
      ],
      [
        ['S02', '0008', '22.605', '20', 'CNY'],
        ['S01', '0008', '12.43', '11', 'CNY'],
        ['S04', '0010', '9.04', '8', 'CNY'],
      ],
    ],
  },
  财务对账: {
    keys: [
      ['供应商编号', ['supplier']],
      ['发票号或单据号', ['invoice', 'document']],
    ],
    values: ['amount', 'balance'],
    description: '供应商 + 票据',
    tip: '空金额或余额待确认。金额、余额按数字精确比较，保留负数。币种按原文核对。请排除合计行，多行同票需增加匹配列。',
    columns: ['供应商编码', '发票号码', '金额', '余额', '币种'],
    examples: [
      [
        ['S01', '000001', '1,200.00', '1200', 'CNY'],
        ['S02', '000001', '-25', '75', 'CNY'],
        ['S02', '000002', '80', '80', 'USD'],
      ],
      [
        ['S02', '000001', '-25.00', '75', 'CNY'],
        ['S01', '000001', '1200', '0', 'CNY'],
        ['S02', '000002', '80', '80', 'CNY'],
      ],
    ],
  },
  订单核对: {
    keys: [
      ['订单号', ['order', 'po']],
      ['行号', ['line']],
    ],
    values: [
      'sku',
      'material',
      'qty',
      'date',
      'status',
      'product',
      'price',
      'amount',
    ],
    description: '订单号 + 行号',
    tip: '数量按数字、交期按日期核对。商品编码作为对比列，换货会显示新旧值。日期含时间时请单独检查。',
    columns: ['订单号', '行号', '商品编码', '数量', '交期'],
    examples: [
      [
        ['PO01', '01', 'K01', '30', '2026-01-02'],
        ['PO01', '02', 'K02', '2', '2026-02-01'],
        ['PO02', '01', 'K03', '4', '2026-02-02'],
      ],
      [
        ['PO01', '02', 'K09', '2', '2026-02-01'],
        ['PO01', '01', 'K01', '30', '2026/1/2'],
        ['PO02', '01', 'K03', '5', '2026-02-02'],
      ],
    ],
  },
}
export function sampleIndustry(name: Industry): Book[] {
  const s = specs[name]
  const en = locale() === 'en'
  return s.examples.map((rows, i) => ({
    file: tx('示例_') + tx(name) + (i ? tx('_本期') : tx('_上期')) + '.csv',
    sheets: [
      {
        name: tx('明细'),
        rows: [
          s.columns.map(tx),
          ...rows.map((r) => r.map((v) => (en && v === 'CNY' ? 'EUR' : v))),
        ].map((values, j) => ({
          line: j + 1,
          values: [...values],
        })),
      },
    ],
  }))
}
export function industryPlan(grids: Pair, name: Industry): Plan {
  if (!industries.includes(name)) throw Error(tx('行业模板无效。'))
  const spec = specs[name],
    plan = guess(grids),
    kinds = grids.map((g) => g.headers.map(concept))
  const keys = spec.keys.map(([label, aliases]) => {
    const hits = kinds.map((types) =>
      types.flatMap((t, i) => (t && aliases.includes(t) ? [i] : [])),
    )
    if (hits.some((a) => a.length !== 1) || plan[hits[0][0]].to !== hits[1][0])
      throw Error(
        tx(name) +
          tx('需要两表各有一列可对应的「') +
          tx(label) +
          tx('」。请核对表头或改用自定义规则。'),
      )
    return hits[0][0]
  })
  let compared = false
  const result: Plan = plan.map(({ to }, i) => {
    const kind = kinds[0][i] ?? ''
    if (to < 0) {
      if ([...spec.values, 'currency'].includes(kind))
        throw Error(
          tx('无法对应关键列「') +
            grids[0].headers[i] +
            tx('」，请核实列名、税别和币种。'),
        )
      return { to, role: 'skip' }
    }
    if (keys.includes(i)) return { to, role: 'key' }
    const x: Plan[number] = { to, role: 'value' }
    if (spec.values.includes(kind)) compared = true
    if (kind === 'date') x.options = { kind: 'date' }
    if (['price', 'net', 'gross', 'amount', 'balance', 'qty'].includes(kind))
      x.options = {
        kind: 'number',
        ...((name === '财务对账' && ['amount', 'balance'].includes(kind)) ||
        (name === '采购报价' && ['price', 'net', 'gross'].includes(kind))
          ? { required: true }
          : {}),
        tolerance:
          name === '采购报价' && ['price', 'net', 'gross'].includes(kind)
            ? '0.01'
            : '0',
      }
    return x
  })
  kinds[1].forEach((k, i) => {
    if (
      k &&
      [...spec.values, 'currency'].includes(k) &&
      !result.some((x) => x.to === i)
    )
      throw Error(
        tx('本期关键列「') +
          grids[1].headers[i] +
          tx('」无法对应。请核对表头。'),
      )
  })
  if (!compared)
    throw Error(
      tx('缺少可对应的业务对比列。请检查') +
        spec.columns.slice(2, -1).map(tx).join(tx('、')) +
        tx('等字段。'),
    )
  const error = checkPlan(grids, result)
  if (error) throw Error(error)
  return result
}

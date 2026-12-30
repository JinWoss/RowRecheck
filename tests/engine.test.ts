import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseCSV } from '../src/csv'
import {
  grid,
  suggest,
  compare,
  decide,
  totals,
  type Grid,
} from '../src/engine'

function from(csv: string) {
  return grid(parseCSV(csv), 1)
}
function sample(id: string) {
  return from(readFileSync('samples/' + id + '.csv', 'utf8'))
}
const sep = sample('09'),
  oct = sample('10'),
  nov = sample('11')
function run(a: Grid, b: Grid) {
  return compare(a, b, suggest(a.headers), suggest(b.headers))
}
const custom = (data: string) => from('id,store,bin,qty,unit\n' + data)
describe('两期库存核对', () => {
  it('同物料跨店与行顺序无关，合并 6 组', () => {
    const groups = run(sep, oct)
    expect(totals(groups)).toEqual({
      added: 1,
      removed: 1,
      changed: 1,
      same: 3,
      pending: 0,
    })
    expect(
      groups.find((g) => g.id === 'M1' && g.store === '北京'),
    ).toMatchObject({
      before: 10,
      after: 11,
      old: [{ line: 2 }],
      current: [{ line: 3 }],
    })
    expect(groups.filter((g) => ['001', '1'].includes(g.id))).toHaveLength(2)
  })
  it('换月拆仓和未知箱规先隔离，合计换算仅本次有效', () => {
    const groups = run(oct, nov)
    expect(totals(groups)).toEqual({
      added: 0,
      removed: 0,
      changed: 1,
      same: 2,
      pending: 2,
    })
    const result = groups.map((g) =>
      g.action === 'sum'
        ? decide(g, { reason: '分仓清单' })
        : g.action === 'convert'
          ? decide(g, { factor: 12, reason: '包装清单' })
          : g,
    )
    expect(totals(result)).toEqual({
      added: 0,
      removed: 0,
      changed: 1,
      same: 4,
      pending: 0,
    })
    expect(result.find((g) => g.id === '001')).toMatchObject({
      before: 12,
      after: 12,
    })
    expect(totals(groups).pending).toBe(2)
  })
  it('拒绝无依据或不合法的系数', () => {
    const g = run(oct, nov).find((g) => g.id === '001')!
    for (const factor of [
      0,
      -1,
      1.5,
      NaN,
      Infinity,
      Number.MAX_SAFE_INTEGER + 1,
    ])
      expect(() => decide(g, { factor, reason: '单据' })).toThrow()
    expect(() => decide(g, { factor: 12, reason: ' ' })).toThrow()
  })
  it('同名表头、缺身份与错误映射不得生成假结果', () => {
    expect(() => run(oct, sample('duplicate-header'))).toThrow(/重名/)
    expect(() => run(oct, custom(',上海,A,4,件'))).toThrow(/第 2 行/)
    expect(() => run(oct, custom(' A,上海,A,4,件'))).toThrow(/空格/)
    const map = suggest(oct.headers)
    expect(() => compare(oct, nov, map, { ...map, id: map.qty })).toThrow(
      /重复/,
    )
  })
  it('零数量和缺少记录含义不同，异常不能当零', () => {
    const result = run(oct, sample('unknown'))
    expect(result.find((g) => g.id === '1')).toMatchObject({
      after: 0,
      status: 'changed',
    })
    expect(result.find((g) => g.id === '001')?.status).toBe('pending')
    expect(
      result.find((g) => g.id === 'M1' && g.store === '北京')?.status,
    ).toBe('pending')
    expect(
      run(custom('AA,北京,A,0,件'), custom('BB,北京,A,0,件')).map(
        (g) => g.status,
      ),
    ).toEqual(['removed', 'added'])
  })
  it('重复导出、混合单位和多行异常不可直接相加', () => {
    for (const row of [
      'M1,北京,A,1,件',
      'M1,北京,B,1,箱',
      'M1,北京,,1,件',
      'M1,北京,B,-1,件',
    ]) {
      const g = run(
        custom('M1,北京,A,1,件'),
        custom('M1,北京,A,2,件\n' + row),
      )[0]
      expect(g.status).toBe('pending')
      expect(g.action).toBeUndefined()
    }
  })
  it('不以分隔符直接拼接组合键；不漏算原行', () => {
    const a = custom('A|B,C,X,1,件\nA,B|C,X,1,件')
    expect(run(a, a)).toHaveLength(2)
    expect(run(oct, nov).flatMap((g) => g.current)).toHaveLength(6)
  })
  it('不把负数、小数、空值当作整数', () => {
    for (const q of ['-1', '2.2', '', '1e2', '9007199254740992']) {
      expect(
        run(custom('x,A,B,1,件'), custom('x,A,B,' + q + ',件'))[0].status,
      ).toBe('pending')
    }
  })
})

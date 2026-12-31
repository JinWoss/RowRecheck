import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { iterateRows, type Pair, type Plan } from '../src/general'
import { grid } from '../src/engine'
import { parseCSV } from '../src/csv'
const testGrid = (raw: string) =>
  grid(parseCSV('订单号,行号,金额,日期\n' + raw), 1, true)
const plan: Plan = [
  { role: 'key', to: 0 },
  { role: 'key', to: 1 },
  {
    role: 'value',
    to: 2,
    options: { kind: 'number', required: true, tolerance: '0.01' },
  },
  { role: 'value', to: 3, options: { kind: 'date' } },
]
it('批量仅统计一致组，金额和日期即使原值相同也要先检查有效性', () => {
  const a = testGrid(
    'A,1,12,2024-01-01\nB,2,非数字,2024-01-01\nC,3,1,2024-02-30\nD,4,,2024-01-02\nE,5,10,2024-01-02\nF,6,10,2024-01-02\nF,6,10,2024-01-02',
  )
  const b = testGrid(
    'A,1,12,2024-01-01\nB,2,非数字,2024-01-01\nC,3,1,2024-02-30\nD,4,,2024-01-02\nE,5,10.01,2024-01-02\nF,6,10,2024-01-02',
  )
  const pair: Pair = [a, b]
  const full = Array.from(iterateRows(pair, plan))
  let same = 0
  const changed = Array.from(iterateRows(pair, plan, () => same++))
  expect(same).toBe(2)
  expect(changed).toEqual(full.filter((r) => r.status !== 'same'))
  expect(changed.map((r) => r.status)).toEqual(Array(4).fill('pending'))
})
it('数万行乱序、联合键与前导零保持原匹配结果', () => {
  const make = (side: boolean) => ({
    headers: ['订单号', '行号', '金额', '日期'],
    blanks: 0,
    rows: Array.from({ length: 15000 }, (_, i) => {
      const k = side ? 14999 - i : i
      return {
        line: i + 2,
        values: [
          '单"号|' + Math.floor(k / 2),
          k % 2 ? '01' : '1',
          side && k % 10 === 0 ? '11' : '10',
          '2024-01-01',
        ],
      }
    }),
  })
  const pair: Pair = [make(false), make(true)]
  let same = 0
  const result = Array.from(iterateRows(pair, plan, () => same++))
  expect(same).toBe(13500)
  expect(result.length).toBe(1500)
  expect(
    result.every(
      (r, i) =>
        r.status === 'changed' &&
        r.a[0] === 10 * i &&
        r.b[0] === 14999 - 10 * i,
    ),
  ).toBe(true)
})
it('发行物保留项目 MIT 许可和第三方声明',()=>{
  expect(JSON.parse(readFileSync('package.json','utf8')).license).toBe('MIT')
  expect(readFileSync('LICENSE','utf8')).toContain('Copyright (c) 2026 RowRecheck contributors')
  expect(readFileSync('THIRD-PARTY-NOTICES.txt','utf8')).toContain('RowRecheck 0.13.0-rc.7')
})
it('内测反馈使用本地空白表，明确禁止提供客户资料和口令', () => {
  const s = getFeedback()
  expect(s).toContain('未上传')
  expect(s).toContain('不填写姓名')
  expect(s).not.toContain('安装位置选择')
})
function getFeedback() {
  return readFileSync('src/Help.tsx', 'utf8')
}

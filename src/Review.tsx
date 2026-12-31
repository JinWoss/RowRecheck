import { msg as tx } from './i18n'
import { useState, useMemo } from 'react'
import { ClipboardCheck, AlertTriangle } from 'lucide-react'
import { Dialog } from './Results'
import {
  noOverlap,
  scope,
  type KeyIssues,
  type Pair,
  type Plan,
  type Result,
} from './general'
import { describe } from './policy'
import { column } from './column'

function visible(value: string) {
  return value
    ? value.replace(
        /[\u0000-\u0020\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u3000\s]/gu,
        (c) =>
          c === ' '
            ? '␣'
            : '[U+' +
              c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') +
              ']',
      )
    : tx('（空白）')
}
export function KeyReview({
  issues,
  grids,
  close,
  retry,
}: {
  issues: KeyIssues
  grids: Pair
  close: () => void
  retry: () => void
}) {
  return (
    <Dialog title={tx('检查匹配字段')} close={close}>
      <div className="check19">
        <p className="issue19">
          <AlertTriangle size={18} />
          {tx('共')} {issues.count.toLocaleString()} {tx('处问题')}
          {issues.count > issues.sample.length ? tx('，仅列出前 50 处') : ''}
          {tx('。修复前不会生成核对结果。')}
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{tx('原表位置')}</th>
                <th>{tx('字段')}</th>
                <th>{tx('原值')}</th>
                <th>{tx('问题')}</th>
              </tr>
            </thead>
            <tbody>
              {issues.sample.map((x, i) => (
                <tr key={i}>
                  <td>
                    {x.side ? tx('本期') : tx('上期')}
                    {tx('第')} {x.line} {tx('行')}
                  </td>
                  <td>
                    {column(x.column)} · {grids[x.side].headers[x.column]}
                  </td>
                  <td className="raw19">{visible(x.raw)}</td>
                  <td>{x.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>
          {tx(
            '␣ 表示空格，方括号内的 U+ 编码表示特殊字符。空白编号请在源文件中核实后重新导入。',
          )}
        </small>
        {issues.trim.length > 0 && (
          <p>
            {tx('可为两期的「')}
            {issues.trim.map((i) => grids[0].headers[i]).join(tx('、'))}
            {tx(
              '」启用去首尾空格。原文件保持不变，清洗后重复的记录会列为待确认。',
            )}
          </p>
        )}
        <div className="buttons">
          <button onClick={close}>{tx('返回字段设置')}</button>
          {!!issues.trim.length && (
            <button className="primary" onClick={retry}>
              {tx('去掉首尾空格并重试')}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
export function Coverage({
  grids,
  plan,
  rows,
}: {
  grids: Pair
  plan: Plan
  rows: Result[]
}) {
  const [open, set] = useState(false)
  const { shared, unused } = useMemo(
    () => scope(grids, plan, rows),
    [grids, plan, rows],
  )
  const skipped = plan.filter((o) => o.role === 'skip').length
  return (
    <>
      <div className={'coverage19' + (!shared ? ' warn19' : '')}>
        {!shared ? (
          <span>
            <AlertTriangle size={16} />
            {tx(noOverlap)}
          </span>
        ) : (
          <span>
            {tx('两期均有记录')} <b>{shared.toLocaleString()}</b> {tx('组')}
          </span>
        )}
        {!!(skipped + unused.length) && (
          <span>
            {tx('未参与核对 上期')} {skipped} {tx('列 · 本期')} {unused.length}{' '}
            {tx('列')}
          </span>
        )}
        <button className="bare" onClick={() => set(true)}>
          <ClipboardCheck size={15} />
          {tx('核对范围')}
        </button>
      </div>
      {open && (
        <Dialog title={tx('核对范围')} close={() => set(false)}>
          <div className="check19">
            <p>
              {tx('上期')} {grids[0].rows.length.toLocaleString()}{' '}
              {tx('行 · 本期')} {grids[1].rows.length.toLocaleString()}{' '}
              {tx('行。两期均有记录的分组包含尚待确认的重复项。')}
            </p>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>{tx('用途')}</th>
                    <th>{tx('上期')}</th>
                    <th>{tx('本期')}</th>
                    <th>{tx('比较方式')}</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.map((p, i) => (
                    <tr key={i}>
                      <td>
                        {p.role === 'key'
                          ? tx('匹配')
                          : p.role === 'value'
                            ? tx('对比')
                            : tx('忽略')}
                      </td>
                      <td>{grids[0].headers[i] || tx('未命名列')}</td>
                      <td>
                        {p.role === 'skip' ? '—' : grids[1].headers[p.to]}
                      </td>
                      <td>{p.role === 'skip' ? '—' : describe(p.options)}</td>
                    </tr>
                  ))}
                  {unused.map((h, i) => (
                    <tr key={'u' + i}>
                      <td>{tx('忽略')}</td>
                      <td>—</td>
                      <td>{h}</td>
                      <td>{tx('本期未参与核对')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <small>
              {tx('筛选只影响当前列表。报告包含所有分组和这里列出的规则。')}
            </small>
            <div className="buttons">
              <button onClick={() => set(false)}>{tx('返回结果')}</button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  )
}

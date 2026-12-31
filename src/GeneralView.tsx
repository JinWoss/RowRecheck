import { msg as tx, systemMessage } from './i18n'
import { ApplyIndustry } from './IndustryView'
import { Coverage } from './Review'
import { Jump, FocusChanges, ReviewControls } from './Workspace'
import { useState, useMemo } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  KeyRound,
  RotateCcw,
} from 'lucide-react'
import { GeneralRules, FieldRules } from './GeneralRules'
import { describe } from './policy'
import { Action, Banner } from './views'
import { Dialog } from './Results'
import {
  indices,
  guess,
  names,
  checkPlan,
  type Plan,
  type Result,
  type Pair,
} from './general'
import type { Status } from './engine'
type Setup = { grids: Pair; plan: Plan; sources: string[]; back: () => void }
export function SelectFields({
  grids,
  plan,
  sources,
  back,
  change,
  start,
  guided,
}: Setup & { guided: boolean; change: (p: Plan) => void; start: () => void }) {
  const [ack, setAck] = useState(false)
  const keys = indices(plan, 'key'),
    vals = indices(plan, 'value')
  const issue = checkPlan(grids, plan)
  const suggested = useMemo(() => guess(grids), [grids])
  const renamed = suggested.flatMap((p, i) =>
    p.to >= 0 && grids[0].headers[i] !== grids[1].headers[p.to]
      ? [{ from: grids[0].headers[i], to: grids[1].headers[p.to] }]
      : [],
  )
  const duplicates = useMemo(
    () =>
      grids.map((grid, side) => {
        const seen = new Set<string>()
        let n = 0
        if (keys.length)
          for (const row of grid.rows.slice(0, 1000)) {
            const key = JSON.stringify(
              keys.map((i) => row.values[side ? plan[i].to : i]),
            )
            if (seen.has(key)) n++
            seen.add(key)
          }
        return n
      }),
    [grids, plan],
  )
  const numeric = grids.some((g, side) =>
    g.rows.some((r) =>
      r.numeric?.some((n) => keys.some((i) => (side ? plan[i].to : i) === n)),
    ),
  )
  const unused = grids[1].headers.filter(
    (_, j) => !plan.some((p) => p.role !== 'skip' && p.to === j),
  )
  function set(i: number, p: Plan[number]) {
    setAck(false)
    change(plan.map((prev, j) => (j === i ? p : prev)))
  }
  const rules = (
    <>
      <ApplyIndustry grids={grids} change={apply} />
      <GeneralRules grids={grids} plan={plan} apply={apply} invalid={!!issue} />
    </>
  )
  function apply(p: Plan) {
    setAck(false)
    change(p)
  }
  return (
    <>
      <div className="sources">
        <b>{tx('请核实字段用途')}</b>
        {sources.map((s, i) => (
          <span key={i}>
            {i ? tx('本期') : tx('上期')} · {s}
          </span>
        ))}
      </div>
      {guided ? (
        <details className="advice24">
          <summary>{tx('更多模板与规则')}</summary>
          {rules}
        </details>
      ) : (
        rules
      )}
      <div className="mapping-intro">
        <KeyRound size={17} />
        <b>
          {keys.map((i) => grids[0].headers[i]).join(' ＋ ') ||
            tx('请选择匹配字段')}
        </b>
        <span>
          {tx('匹配')} {keys.length} {tx('列 对比')} {vals.length}{' '}
          {tx('列 忽略')} {plan.length - keys.length - vals.length} {tx('列')}
        </span>
      </div>
      <details
        className="advice24"
        open={renamed.length > 0 || duplicates.some(Boolean)}
      >
        <summary>
          {tx('字段建议 ·')} {renamed.length} {tx('组异名对应')}　
          <span>
            {duplicates.some(Boolean)
              ? tx('匹配值有重复，请检查联合匹配')
              : tx('按列名和常用别名推荐')}
          </span>
        </summary>
        {!!renamed.length && (
          <div className="links24">
            {renamed.map(({ from, to }) => (
              <span key={from} title={from + ' → ' + to}>
                {from.split(' / ').at(-1)} <ArrowRight size={14} />{' '}
                {to.split(' / ').at(-1)}
              </span>
            ))}
          </div>
        )}
        <div className="hints24">
          <div>
            <p>
              {tx('上期')} {suggested.filter((x) => x.to < 0).length}{' '}
              {tx('列未自动对应，请核实单位、税口径和忽略列。')}
            </p>
            <p>
              {tx('按当前匹配字段预查每表前 1,000 行原值，上期重复')}{' '}
              {duplicates[0]} {tx('行，本期重复')} {duplicates[1]}{' '}
              {tx('行。完整核对将应用清洗规则。')}
            </p>
          </div>
          <button
            onClick={() => {
              setAck(false)
              change(suggested)
            }}
          >
            {tx('恢复推荐字段')}
          </button>
        </div>
      </details>
      <div className="pairmap">
        <div className="maphead">
          <b>{tx('上期字段')}</b>
          <b>{tx('本期对应列')}</b>
          <b>{tx('字段用途')}</b>
          <b>{tx('列规则')}</b>
          <b>{tx('两表各自首行')}</b>
        </div>
        {plan.map((p, i) => {
          const h = grids[0].headers[i]
          return (
            <div key={i} className={'mapline role-' + p.role}>
              <strong>{h || tx('未命名列')}</strong>
              <select
                aria-label={h + tx('的对应列')}
                value={p.to}
                onChange={(e) =>
                  set(i, {
                    ...p,
                    to: +e.target.value,
                    role:
                      p.role === 'skip' && +e.target.value >= 0
                        ? 'value'
                        : p.role,
                  })
                }
              >
                <option value={-1}>{tx('请选择本期列')}</option>
                {grids[1].headers.map((x, j) => (
                  <option key={j} value={j}>
                    {x || tx('未命名列')}
                  </option>
                ))}
              </select>
              <select
                aria-label={h + tx('的用途')}
                value={p.role}
                onChange={(e) =>
                  set(i, {
                    ...p,
                    options: undefined,
                    role: e.target.value as Plan[number]['role'],
                  })
                }
              >
                <option value="key">{tx('匹配字段')}</option>
                <option value="value">{tx('对比字段')}</option>
                <option value="skip">{tx('忽略')}</option>
              </select>
              <FieldRules
                p={p}
                field={h}
                examples={[
                  grids[0].rows[0].values[i] ?? '',
                  grids[1].rows[0].values[p.to] ?? '',
                ]}
                apply={(options) => set(i, { ...p, options })}
              />
              <div className="pairpreview">
                <span>{grids[0].rows[0].values[i] || tx('空白')}</span>
                <span>
                  {p.to < 0
                    ? tx('未指定')
                    : grids[1].rows[0].values[p.to] || tx('空白')}
                </span>
              </div>
            </div>
          )
        })}
      </div>
      {unused.length > 0 && (
        <p className="notused">
          {tx('本期未参与核对的列')}　{unused.join(tx('、'))}
        </p>
      )}
      {issue && <Banner>{issue}</Banner>}
      {numeric && (
        <Banner>
          <label>
            <input
              type="checkbox"
              checked={ack}
              onChange={(e) => setAck(e.target.checked)}
            />{' '}
            {tx('Excel 匹配列含数字，已核实编号未丢失前导零。')}
          </label>
        </Banner>
      )}
      <div className="actions">
        <button onClick={back}>
          <ArrowLeft />
          {tx('返回选表')}
        </button>
        <Action onClick={start} disabled={!!issue || (numeric && !ack)}>
          {tx('开始核对')}
        </Action>
      </div>
    </>
  )
}
function show(v?: string) {
  return v === undefined ? '—' : v === '' ? tx('（空白）') : v
}
function Inspect({
  r,
  index,
  total,
  go,
  plan,
  grids,
  sources,
  close,
}: {
  r: Result
  index: number
  total: number
  go: (n: number) => void
  close: () => void
} & Omit<Setup, 'back'>) {
  const [page, setPage] = useState(0)
  const vals = [...indices(plan, 'key'), ...indices(plan, 'value')]
  const multi = r.a.length > 1 || r.b.length > 1
  const limit = 10
  const count = Math.max(r.a.length, r.b.length)
  return (
    <Dialog title={tx('逐项对照')} close={close}>
      <ReviewControls index={index} total={total} go={go} />
      <h3 className="keyname">{r.key.join(' / ')}</h3>
      {r.issue && <Banner>{systemMessage(r.issue)}</Banner>}
      {r.accepted?.map((i) => (
        <p className="accepted" key={i}>
          {grids[0].headers[i]} {tx('· 规则内一致 ·')}{' '}
          {describe(plan[i].options)}
        </p>
      ))}
      {sources.map((s, i) => (
        <p key={i}>
          {i ? tx('本期') : tx('上期')} · {s}
        </p>
      ))}
      {multi ? (
        <>
          {[r.a, r.b].map((arr, i) => (
            <div key={i} className="candidates">
              <h3>
                {i ? tx('本期') : tx('上期')} · {arr.length} {tx('行')}
              </h3>
              {arr.slice(page * limit, page * limit + limit).map((n) => {
                const row = grids[i].rows[n]
                return (
                  <p key={n}>
                    <b>
                      {tx('第')} {row.line} {tx('行号后缀')}
                    </b>
                    　
                    {vals
                      .map((k) => {
                        const col = i ? plan[k].to : k
                        return (
                          grids[i].headers[col] +
                          ' ' +
                          show(row.values[col] ?? '')
                        )
                      })
                      .join('　')}
                  </p>
                )
              })}
            </div>
          ))}
          <Pager page={page} count={count} limit={limit} set={setPage} />
        </>
      ) : (
        <div className="scroll">
          <table className="inspect">
            <thead>
              <tr>
                <th>{tx('字段')}</th>
                <th>
                  {tx('上期')}
                  {r.a.length
                    ? tx(' · 第 ') + grids[0].rows[r.a[0]].line + tx(' 行')
                    : ''}
                </th>
                <th>
                  {tx('本期')}
                  {r.b.length
                    ? tx(' · 第 ') + grids[1].rows[r.b[0]].line + tx(' 行')
                    : ''}
                </th>
              </tr>
            </thead>
            <tbody>
              {plan.map(
                (p, i) =>
                  p.role !== 'skip' && (
                    <tr key={i}>
                      <td>
                        {grids[0].headers[i]}
                        {grids[0].headers[i] !== grids[1].headers[p.to] &&
                          ' → ' + grids[1].headers[p.to]}
                      </td>
                      {[r.a, r.b].map((arr, j) => (
                        <td
                          key={j}
                          className={
                            r.diff.includes(i) ? (j ? 'newval' : 'oldval') : ''
                          }
                        >
                          {show(
                            arr.length
                              ? (grids[j].rows[arr[0]].values[j ? p.to : i] ??
                                  '')
                              : undefined,
                          )}
                        </td>
                      ))}
                    </tr>
                  ),
              )}
            </tbody>
          </table>
        </div>
      )}
    </Dialog>
  )
}
function Pager({
  page,
  count,
  limit,
  set,
}: {
  page: number
  count: number
  limit: number
  set: (p: number) => void
}) {
  return count > limit ? (
    <div className="turn">
      <button disabled={!page} onClick={() => set(page - 1)}>
        <ChevronLeft />
        {tx('上一页')}
      </button>
      <Jump page={page} total={Math.ceil(count / limit)} go={set} />
      <button
        disabled={(page + 1) * limit >= count}
        onClick={() => set(page + 1)}
      >
        {tx('下一页')}
        <ChevronRight />
      </button>
    </div>
  ) : null
}
export function Differences({
  grids,
  plan,
  rows,
  sources,
  back,
  clear,
  download,
  mark,
  available,
}: Setup & {
  rows: Result[]
  clear: () => void
  download: () => void
  mark: (i: 0 | 1) => void
  available: boolean[]
}) {
  const [only, toggle] = useState(false),
    [tab, setTab] = useState(''),
    [field, setField] = useState(-1),
    [q, search] = useState(''),
    [page, setPage] = useState(0),
    [detail, inspect] = useState<Result>()
  const keys = indices(plan, 'key'),
    vals = indices(plan, 'value')
  const counts = useMemo(() => {
    const totals = { added: 0, removed: 0, pending: 0, changed: 0, same: 0 }
    for (const r of rows) totals[r.status]++
    return Object.keys(names).map((k) => ({ k, n: totals[k as Status] }))
  }, [rows])
  const term = q.toLowerCase()
  const filtered = useMemo(
    () =>
      !only && !tab && field < 0 && !term
        ? rows
        : rows.filter(
            (r) =>
              (!only || r.status !== 'same') &&
              (!tab || r.status === tab) &&
              (field < 0 || r.diff.includes(field)) &&
              (!term || r.key.some((x) => x.toLowerCase().includes(term))),
          ),
    [rows, term, field, tab, only],
  )
  const limit = 30
  function reset() {
    toggle(false)
    search('')
    setField(-1)
    setPage(0)
    setTab('')
  }
  return (
    <>
      <div className="sources">
        <b>{keys.map((i) => grids[0].headers[i]).join(' ＋ ')}</b>
        {sources.map((s, i) => (
          <span key={i}>
            {i ? tx('本期') : tx('上期')} · {s}
          </span>
        ))}
      </div>
      <Coverage grids={grids} plan={plan} rows={rows} />
      <div className="gtabs">
        {[{ k: '', n: rows.length }, ...counts].map(({ k, n }) => (
          <button
            key={k}
            data-kind={k}
            aria-pressed={tab === k}
            onClick={() => {
              setTab(k)
              toggle(false)
              setPage(0)
            }}
          >
            {k ? names[k as Status] : tx('全部')} <b>{n}</b>
          </button>
        ))}
      </div>
      <div className="gtools">
        <FocusChanges
          active={only}
          change={() => {
            setPage(0)
            toggle(!only)
            setTab('')
          }}
        />
        <input
          type="search"
          aria-label={tx('搜索匹配值')}
          placeholder={tx('搜索匹配值…')}
          value={q}
          onChange={(e) => {
            search(e.target.value)
            setPage(0)
          }}
        />
        <select
          aria-label={tx('筛选变化字段')}
          value={field}
          onChange={(e) => {
            setField(+e.target.value)
            setPage(0)
          }}
        >
          <option value={-1}>{tx('全部字段')}</option>
          {vals.map((i) => (
            <option key={i} value={i}>
              {grids[0].headers[i]}
            </option>
          ))}
        </select>
        <button className="bare" onClick={reset}>
          {tx('重置筛选')}
        </button>
        <span>
          {tx('显示')} {filtered.length} {tx('组')}
        </span>
      </div>
      <div
        className="scroll diff-list"
        key={page + '-' + tab + '-' + field + '-' + q + only}
      >
        <table>
          <thead>
            <tr>
              <th>{tx('状态')}</th>
              <th>{keys.map((i) => grids[0].headers[i]).join(' / ')}</th>
              <th>{tx('字段 · 旧值 → 新值')}</th>
              <th>{tx('源行 上期 / 本期')}</th>
              <th>{tx('操作')}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(page * limit, (page + 1) * limit).map((r, idx) => {
              const old = grids[0].rows[r.a[0]],
                now = grids[1].rows[r.b[0]]
              return (
                <tr key={idx}>
                  <td>
                    <span className={'gstatus ' + r.status}>
                      {names[r.status]}
                    </span>
                  </td>
                  <td>
                    <b>{r.key.join(' / ')}</b>
                  </td>
                  <td>
                    {r.issue && <p>{systemMessage(r.issue)}</p>}
                    {r.accepted?.length ? (
                      <p className="accepted">
                        {tx('规则内一致 ·')}{' '}
                        {r.accepted
                          .map((i) => grids[0].headers[i])
                          .join(tx('、'))}
                      </p>
                    ) : null}
                    {r.diff.map((i) => (
                      <div key={i} className="delta">
                        <span>{grids[0].headers[i]}</span>
                        <span className="oldval">
                          {show(old.values[i] ?? '')}
                        </span>
                        <ArrowRight size={14} />
                        <span className="newval">
                          {show(now.values[plan[i].to] ?? '')}
                        </span>
                      </div>
                    ))}
                    {!r.issue &&
                      !r.diff.length &&
                      (r.status === 'same'
                        ? r.accepted?.length
                          ? ''
                          : vals.length + tx(' 项一致')
                        : r.status === 'added'
                          ? tx('仅本期有记录')
                          : tx('仅上期有记录'))}
                  </td>
                  <td>
                    {[r.a, r.b]
                      .map((arr, i) =>
                        arr.length > 1
                          ? arr.length + tx(' 行')
                          : arr.length
                            ? grids[i].rows[arr[0]].line
                            : '—',
                      )
                      .join(' / ')}
                  </td>
                  <td>
                    <button className="bare" onClick={() => inspect(r)}>
                      {tx('查看对照')}
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!filtered.length && (
          <p className="notused">{tx('没有符合条件的记录，请调整筛选。')}</p>
        )}
      </div>
      <Pager page={page} limit={limit} count={filtered.length} set={setPage} />
      <div className="actions">
        <div className="buttons">
          <button onClick={back}>
            <ArrowLeft />
            {tx('调整字段')}
          </button>
          <button className="bare" onClick={clear}>
            <RotateCcw />
            {tx('重新选表')}
          </button>
        </div>
        <div className="buttons">
          {([0, 1] as const).map((i) =>
            available[i] ? (
              <button key={i} onClick={() => mark(i)}>
                {tx('标记')}
                {i ? tx('本期') : tx('上期')}
                {tx('副本')}
              </button>
            ) : null,
          )}
          <button className="primary" onClick={download}>
            <Download />
            {tx('导出报告')}
          </button>
        </div>
      </div>
      {available.some(Boolean) && (
        <p className="legend16">
          {tx('XLSX 副本仅标记当前工作表')}　
          <i /> {tx('变化')}　
          <i /> {tx('新增')}　
          <i /> {tx('移除')}　
          <i /> {tx('待确认 · 仅在原有记录上着色，保留原文件')}
        </p>
      )}
      {detail && (
        <Inspect
          key={filtered.indexOf(detail)}
          r={detail}
          index={filtered.indexOf(detail)}
          total={filtered.length}
          go={(i) => {
            inspect(filtered[i])
            setPage(Math.floor(i / limit))
          }}
          plan={plan}
          grids={grids}
          sources={sources}
          close={() => inspect(undefined)}
        />
      )}
    </>
  )
}

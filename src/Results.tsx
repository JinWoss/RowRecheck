import { msg as tx, systemMessage } from './i18n'
import { unitKind } from './engine'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import {
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Undo2,
} from 'lucide-react'
import {
  type Group,
  type Status,
  labels,
  issueLabel,
  totals,
  decide,
  original,
} from './engine'
import { Jump, FocusChanges, ReviewControls } from './Workspace'
import { Banner } from './views'
import { noOverlap } from './general'

export function Dialog({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const e = dialog.current!
    e.showModal()
    return () => e.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="dialoghead">
        <h2>{title}</h2>
        <button className="bare" aria-label={tx('关闭')} onClick={close}>
          <X size={19} />
        </button>
      </div>
      <div className="inner">{children}</div>
    </dialog>
  )
}
type Draft = { reason: string; factor: string }
function Detail({
  g,
  drafts,
  countDrafts,
  controls,
  source,
  sources,
  onChange,
  close,
}: {
  g: Group
  drafts: Map<Group, Draft>
  countDrafts: (n: number) => void
  controls: ReactNode
  source: Group
  sources: string[]
  onChange: (next: Group) => void
  close: () => void
}) {
  const [{ reason, factor }, setDraft] = useState(
    () => drafts.get(g) ?? { reason: '', factor: '' },
  )
  const [error, setError] = useState('')
  function edit(next: Draft) {
    if (next.factor || next.reason.trim()) drafts.set(g, next)
    else drafts.delete(g)
    countDrafts(drafts.size)
    setDraft(next)
    setError('')
  }
  function accept() {
    try {
      const next = decide(source, {
        reason: reason.trim(),
        factor: /^[1-9]\d*$/.test(factor) ? Number(factor) : undefined,
      })
      drafts.delete(g)
      countDrafts(drafts.size)
      onChange(next)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const isSum = g.action === 'sum'
  return (
    <Dialog title={g.id + ' · ' + g.store} close={close}>
      {controls}
      <div className="origin">
        {sources.map((s) => (
          <p key={s}>{s}</p>
        ))}
      </div>
      <div className="scroll detail">
        <table>
          <thead>
            <tr>
              <th>{tx('来源')}</th>
              <th>{tx('原行')}</th>
              <th>{tx('仓位')}</th>
              <th>{tx('数量原值')}</th>
              <th>{tx('单位')}</th>
            </tr>
          </thead>
          <tbody>
            {[g.old, g.current].map((rows, i) =>
              rows.map((r) => (
                <tr key={i + '-' + r.line}>
                  <td>{i ? tx('本期') : tx('上期')}</td>
                  <td>{r.line}</td>
                  <td>{r.bin || '—'}</td>
                  <td>{r.qty || tx('空')}</td>
                  <td>
                    {r.unit || tx('空')}
                    {r.issue && (
                      <small className="bad">{systemMessage(r.issue)}</small>
                    )}
                  </td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      {g.before !== undefined && g.after !== undefined && (
        <div className="equation">
          <span>
            {tx('上期')} <b>{g.before}</b> {tx('件')}
          </span>
          <span>
            {tx('本期')} <b>{g.after}</b> {tx('件')}
          </span>
          <span>
            {tx('变化')}{' '}
            <b>
              {g.after > g.before ? '+' : ''}
              {g.after - g.before}
            </b>{' '}
            {tx('件')}
          </span>
        </div>
      )}
      {g.decision ? (
        <>
          <Banner ok>
            {tx('已按')}
            {isSum
              ? tx('独立仓位合计')
              : tx('每箱 ') + g.decision.factor + tx(' 件换算')}
            {tx('。依据为')}
            {g.decision.reason}
          </Banner>
          <button onClick={() => onChange(source)}>
            <Undo2 />
            {tx('撤销本次确认')}
          </button>
        </>
      ) : g.issue ? (
        <Banner>{systemMessage(g.issue)}</Banner>
      ) : (
        <p>{tx('已按物料号与门店对应原始记录。— 表示没有该项数据。')}</p>
      )}
      {g.action && !g.decision && (
        <div className="decision">
          {isSum ? (
            <p>
              {tx('请核实各仓位互不重叠。')}
              {[g.old, g.current].map((rows, i) =>
                rows.length > 1 ? (
                  <b key={i}>
                    {i ? tx('本期') : tx('上期')}
                    {tx('合计')}{' '}
                    {rows.reduce((s, r) => s + BigInt(r.qty), 0n).toString()}{' '}
                    {tx('件。')}
                  </b>
                ) : null,
              )}
            </p>
          ) : (
            <>
              <p>{tx('根据包装资料填写。请勿根据另一期间的数量倒推箱规。')}</p>
              <label>
                {tx('每箱件数')}
                <input
                  inputMode="numeric"
                  value={factor}
                  onChange={(e) => edit({ factor: e.target.value, reason })}
                  placeholder={tx('仅填正整数')}
                  maxLength={16}
                />
              </label>
              {/^[1-9]\d*$/.test(factor) && (
                <p>
                  {tx('折算后为')}{' '}
                  {(
                    BigInt(
                      [...g.old, ...g.current].find(
                        (r) => unitKind(r.unit) === '箱',
                      )!.qty,
                    ) * BigInt(factor)
                  ).toString()}{' '}
                  {tx('件')}
                </p>
              )}
            </>
          )}
          <label>
            {tx('确认依据')}
            <input
              value={reason}
              onChange={(e) => edit({ reason: e.target.value, factor })}
              maxLength={200}
              placeholder={
                isSum
                  ? tx('例如，已核实 A、B 为独立仓位')
                  : tx('例如，本期供应商包装清单')
              }
            />
          </label>
          {error && <Banner>{error}</Banner>}
          <small>
            {tx('填写内容仅在本次结果页暂存，确认后才会计入报告。')}
          </small>
          <div className="buttons">
            <button onClick={close}>{tx('保留待确认')}</button>
            <button className="primary" onClick={accept}>
              {isSum ? tx('确认合计') : tx('确认换算')}
            </button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
type Item = { group: Group; index: number }
export function Results({
  groups,
  countDrafts,
  sources,
  base,
  update,
}: {
  groups: Group[]
  countDrafts: (n: number) => void
  sources: string[]
  base: Group[]
  update: (index: number, next: Group) => void
}) {
  const [only, toggle] = useState(false),
    [filter, setFilter] = useState<Status | 'all'>('all'),
    [kind, setKind] = useState(''),
    [query, setQuery] = useState(''),
    [page, setPage] = useState(0),
    [detail, setDetail] = useState<number>()
  const [drafts] = useState(() => new Map<Group, Draft>())
  const counts = totals(groups)
  const progress = Math.floor(
    (100 * (groups.length - counts.pending)) / Math.max(1, groups.length),
  )
  const causes = [
    ...new Set(groups.filter((g) => g.status === 'pending').map(issueLabel)),
  ]
  const kindActive = causes.includes(kind) ? kind : ''
  const kinds = Object.keys(labels) as Status[]
  const items: Item[] = groups
    .map((group, index) => ({ group, index }))
    .filter(
      ({ group: g }) =>
        (!kindActive ||
          (g.status === 'pending' && issueLabel(g) === kindActive)) &&
        (!only || g.status !== 'same') &&
        (filter === 'all' || g.status === filter) &&
        (g.id + ' ' + g.store)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
  items.sort(
    (a, b) => kinds.indexOf(a.group.status) - kinds.indexOf(b.group.status),
  )
  const max = Math.max(0, Math.ceil(items.length / 40) - 1),
    shown = Math.min(page, max)
  return (
    <>
      <div className="sources">
        {sources.map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
      {!groups.some((g) => g.old.length && g.current.length) && (
        <Banner>{tx(noOverlap)}</Banner>
      )}
      {drafts.size > 0 && (
        <Banner>
          {tx('有')} {drafts.size}{' '}
          {tx('组确认依据尚未提交，导出时仍按待确认处理。')}
        </Banner>
      )}
      <div className="resultsTop">
        <div>
          <h2>
            {counts.pending
              ? counts.pending + tx(' 组待确认')
              : tx('已全部核对')}
          </h2>
          <p>
            {tx('共')} {groups.length} {tx('组 · 人工确认')}{' '}
            {groups.filter((g) => g.decision).length} {tx('组 · 数量按件比较')}
          </p>
        </div>
        <div className="meter">
          <small>
            {tx('已判定')} {groups.length - counts.pending} / {groups.length}{' '}
            {tx('组')}
          </small>
          <progress max={100} value={progress} />
        </div>
        <FocusChanges
          active={only}
          change={() => {
            setPage(0)
            setKind('')
            setFilter('all')
            toggle(!only)
          }}
        />
        <label className="search">
          <Search size={17} />
          <input
            aria-label={tx('搜索物料号或门店')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(0)
            }}
            placeholder={tx('搜索物料号或门店')}
          />
        </label>
      </div>
      <div className="tabs">
        {(['all', ...kinds] as const).map((k) => (
          <button
            data-kind={k}
            aria-pressed={filter === k}
            key={k}
            onClick={() => {
              setFilter(k)
              toggle(false)
              setKind('')
              setPage(0)
            }}
          >
            {k === 'all' ? tx('全部') : labels[k]}{' '}
            <b>{k === 'all' ? groups.length : counts[k]}</b>
          </button>
        ))}
        {causes.length > 0 && (
          <select
            aria-label={tx('异常类型')}
            value={kindActive}
            onChange={(e) => {
              toggle(false)
              setKind(e.target.value)
              setFilter(e.target.value ? 'pending' : 'all')
              setPage(0)
            }}
          >
            <option value="">{tx('按异常类型筛选')}</option>
            {causes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
      </div>
      {(only || query || kindActive || filter !== 'all') && (
        <div className="filterInfo">
          {tx('当前显示')} {items.length} {tx('组')}
          <button
            className="bare"
            onClick={() => {
              setFilter('all')
              toggle(false)
              setQuery('')
              setPage(0)
              setKind('')
            }}
          >
            {tx('重置筛选')}
          </button>
        </div>
      )}
      <div
        className="scroll resultScroll"
        key={[shown, filter, kindActive, query, only].join()}
      >
        <table className="results">
          <thead>
            <tr>
              <th>{tx('物料号')}</th>
              <th>{tx('门店')}</th>
              <th>{tx('上期原值')}</th>
              <th>{tx('本期原值')}</th>
              <th>{tx('差值（件）')}</th>
              <th>{tx('状态与原因')}</th>
              <th>{tx('原行与依据')}</th>
            </tr>
          </thead>
          <tbody>
            {items
              .slice(shown * 40, shown * 40 + 40)
              .map(({ group: g, index }) => {
                const diff =
                  g.before !== undefined && g.after !== undefined
                    ? g.after - g.before
                    : null
                const action = g.decision
                  ? tx('确认记录')
                  : g.action === 'sum'
                    ? tx('查看拆仓')
                    : g.action === 'convert'
                      ? tx('核实单位')
                      : tx('查看原行')
                return (
                  <tr
                    key={index}
                    className={g.status === 'pending' ? 'needs' : ''}
                  >
                    <td>
                      <b>{g.id}</b>
                    </td>
                    <td>{g.store}</td>
                    <td title={original(g.old)}>{original(g.old)}</td>
                    <td title={original(g.current)}>{original(g.current)}</td>
                    <td className={diff ? 'delta' : ''}>
                      {diff === null
                        ? '—'
                        : (diff > 0 ? '+' : '') + String(diff)}
                    </td>
                    <td>
                      <span className={'pill ' + g.status}>
                        {g.status === 'pending'
                          ? issueLabel(g)
                          : labels[g.status]}
                      </span>
                      {g.status === 'pending' && (
                        <small className="cause" title={systemMessage(g.issue)}>
                          {systemMessage(g.issue)}
                        </small>
                      )}
                      {g.decision && (
                        <small className="cause">
                          {g.action === 'sum'
                            ? tx('独立仓位合计')
                            : tx('按 ') +
                              g.decision.factor +
                              tx(' 件 / 箱换算')}
                        </small>
                      )}
                    </td>
                    <td>
                      <button className="bare" onClick={() => setDetail(index)}>
                        {action}
                        <ArrowUpRight size={15} />
                      </button>
                      {drafts.has(g) && (
                        <small className="draft19">{tx('有草稿')}</small>
                      )}
                    </td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>
      {!items.length && (
        <div className="inner">
          {tx('当前筛选无记录。可清空搜索或切换到全部。')}
        </div>
      )}
      {max > 0 && (
        <div className="buttons">
          <button disabled={!shown} onClick={() => setPage(shown - 1)}>
            <ChevronLeft />
            {tx('上一页')}
          </button>
          <Jump page={shown} total={max + 1} go={setPage} />
          <button disabled={shown === max} onClick={() => setPage(shown + 1)}>
            {tx('下一页')}
            <ChevronRight />
          </button>
        </div>
      )}
      <p className="legend">
        {tx(
          '— 表示缺少对应记录或尚未判定。报告包含全部分组，不受当前筛选影响。',
        )}
      </p>
      {detail !== undefined && (
        <Detail
          key={detail}
          drafts={drafts}
          countDrafts={countDrafts}
          controls={
            <ReviewControls
              index={items.findIndex((i) => i.index === detail)}
              total={items.length}
              go={(i) => {
                setDetail(items[i].index)
                setPage(Math.floor(i / 40))
              }}
            />
          }
          g={groups[detail]}
          source={base[detail]}
          sources={sources}
          close={() => setDetail(undefined)}
          onChange={(next) => {
            update(detail, next)
            setDetail(undefined)
          }}
        />
      )}
    </>
  )
}

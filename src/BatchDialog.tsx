import { msg as tx, systemMessage } from './i18n'
import { useState } from 'react'
import { Dialog } from './Results'
import {
  modeLabel,
  notesFor,
  paired,
  revise,
  fresh,
  type Mode,
  type TaskRow,
  type RangeSpec,
  type Setup,
} from './batch'
import { fileLabel } from './batch'

export function Modes({
  value,
  modes,
  set,
  label,
  disabled,
}: {
  disabled?: boolean
  value: Mode
  modes: Mode[]
  set: (x: Mode) => void
  label: string
}) {
  const index = modes.findIndex(
    (m) => JSON.stringify(m) === JSON.stringify(value),
  )
  return (
    <select
      disabled={disabled}
      aria-label={label}
      value={index}
      onChange={(e) => set(modes[+e.target.value])}
    >
      {index < 0 && (
        <option value={-1}>
          {modeLabel(value)}
          {tx('（本批快照）')}
        </option>
      )}
      {modes.map((m, i) => (
        <option key={i} value={i}>
          {modeLabel(m)}
          {modes.slice(0, i).some((x) => modeLabel(x) === modeLabel(m))
            ? tx('（临时）')
            : ''}
        </option>
      ))}
    </select>
  )
}
function Range({
  name,
  value,
  save,
  sheets,
}: {
  name: string
  value: RangeSpec
  save: (x: RangeSpec) => void
  sheets?: string[]
}) {
  return (
    <fieldset>
      <legend>{name}</legend>
      <label>
        {tx('工作表')}
        {sheets?.length ? (
          <select
            aria-label={name + tx('工作表')}
            value={value.sheet ?? ''}
            onChange={(e) => save({ sheet: e.target.value || undefined })}
          >
            <option value="">
              {sheets.length === 1
                ? tx('唯一工作表 · ') + sheets[0]
                : tx('请选择工作表')}
            </option>
            {sheets.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ) : (
          <input
            aria-label={name + tx('工作表')}
            placeholder={tx('单表自动，或输入表名')}
            value={value.sheet ?? ''}
            onChange={(e) =>
              save({ ...value, sheet: e.target.value || undefined, ack: false })
            }
          />
        )}
      </label>
      <div className="range21">
        {(
          [
            ['line', tx('起始行'), 50],
            ['depth', tx('表头行数'), 4],
            ['end', tx('截止行'), 100050],
          ] as const
        ).map(([k, title, max]) => (
          <label key={k}>
            {title}
            <input
              type="number"
              min={1}
              max={max}
              aria-label={name + title}
              value={value[k] ?? ''}
              placeholder={k === 'end' ? tx('末行') : tx('自动')}
              onChange={(e) =>
                save({
                  ...value,
                  [k]: e.target.value ? Number(e.target.value) : undefined,
                  ack: false,
                })
              }
            />
          </label>
        ))}
      </div>
      <label className="ack21">
        <input
          type="checkbox"
          checked={!!value.ack}
          onChange={(e) => save({ ...value, ack: e.target.checked })}
        />
        {tx('已核实')}
        {name}
        {tx('原表的隐藏行、编号和编码')}
      </label>
    </fieldset>
  )
}
export function BatchDialog({
  row: r,
  modes,
  close,
  update,
  inspect,
}: {
  row: TaskRow
  modes: Mode[]
  close: () => void
  update: (r: TaskRow) => void
  inspect: boolean
}) {
  const [mode, select] = useState(r.mode),
    [config, configure] = useState<Setup>(r.setup)
  const [a, setA] = useState(r.a),
    [b, setB] = useState(r.b)
  const out = r.out ? { ...r.out, ...notesFor(r.out) } : undefined
  if (inspect && out)
    return (
      <Dialog title={tx('任务 #') + r.id + tx(' · 复核结果')} close={close}>
        <div className="task21">
          <h3>
            {modeLabel(r.mode)} · {out.total} {tx('组')}
          </h3>
          <p>
            {fileLabel(a)}　{out.sources[0]}
            <br />
            {fileLabel(b)}　{out.sources[1]}
          </p>
          <p>{out.mapping}</p>
          {out.warning && <p className="warn21">{out.warning}</p>}
          <h3>
            {tx('差异明细 ·')} {out.lines} {tx('行')}
          </h3>
          {out.lines > 0 ? (
            <>
              <p>
                {tx(
                  '预览前 30 行，完整记录可导出。上期和本期的源行号分列显示。',
                )}
              </p>
              <div className="detail21">
                <table>
                  <thead>
                    <tr>
                      {[
                        tx('状态'),
                        tx('匹配值'),
                        tx('字段'),
                        tx('上期原值'),
                        tx('本期原值'),
                        tx('上期行'),
                        tx('本期行'),
                        tx('说明'),
                      ].map((k) => (
                        <th key={k}>{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {out.preview.map((v, i) => (
                      <tr key={i}>
                        {v.map((s, j) => (
                          <td key={j}>
                            {(j === 0 || j === 7 ? systemMessage(s) : s) || '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p>{tx('核对范围内没有发现差异。')}</p>
          )}
        </div>
      </Dialog>
    )
  return (
    <Dialog title={tx('任务 #') + r.id + tx(' · 设置与替换')} close={close}>
      <form
        className="task21"
        onSubmit={(e) => {
          e.preventDefault()
          const replaced = a !== r.a || b !== r.b
          if (
            replaced ||
            JSON.stringify([mode, config]) !== JSON.stringify([r.mode, r.setup])
          )
            update(
              revise(r, {
                mode,
                a,
                b,
                setup: config,
                origin: replaced ? '手动指定' : r.origin,
              }),
            )
          close()
        }}
      >
        {r.error && <p className="warn21">{r.error}</p>}
        <label>
          {tx('任务规则')}
          <Modes
            label={tx('任务规则')}
            value={mode}
            modes={modes}
            set={select}
          />
        </label>
        {([a, b] as const).map((ref, i) => {
          const name = i ? tx('本期') : tx('上期')
          return (
            ref && (
              <div className="change21" key={i}>
                <strong>{name}</strong>
                <span>{fileLabel(ref)}</span>
                <label className="replace21">
                  {tx('替换')}
                  <input
                    type="file"
                    accept=".csv,.xlsx"
                    aria-label={
                      tx('替换') +
                      tx('期别分隔') +
                      name +
                      tx('期别分隔') +
                      tx('文件')
                    }
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      const data = { id: ref.id, file }
                      if (i) setB(data)
                      else setA(data)
                      configure({
                        ...config,
                        [i ? 'b' : 'a']: {},
                        identical: false,
                      })
                    }}
                  />
                </label>
              </div>
            )
          )
        })}
        {paired(r) && (
          <>
            <button
              type="button"
              className="bare flip21"
              onClick={() => {
                setA({ ...b!, id: a!.id })
                setB({ ...a!, id: b!.id })
                configure(fresh())
              }}
            >
              {tx('互换期别并重置范围')}
            </button>
            <div className="ranges21">
              {(['a', 'b'] as const).map((side, i) => (
                <Range
                  key={side}
                  name={i ? tx('本期') : tx('上期')}
                  value={config[side]}
                  save={(v) =>
                    configure({ ...config, [side]: v, identical: false })
                  }
                  sheets={(i ? b === r.b : a === r.a) ? r.meta?.[i] : undefined}
                />
              ))}
            </div>
            <label className="ack21">
              <input
                type="checkbox"
                checked={!!config.identical}
                onChange={(e) =>
                  configure({ ...config, identical: e.target.checked })
                }
              />
              {tx('若内容相同，我已确认它们属于不同期别')}
            </label>
          </>
        )}
        {r.out && <p>{tx('修改设置会清除此任务的旧结果，其他任务保留。')}</p>}
        <div className="buttons">
          <button type="button" onClick={close}>
            {tx('取消')}
          </button>
          <button className="primary" type="submit">
            {tx('保存设置')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

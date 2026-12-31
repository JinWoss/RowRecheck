import { msg as tx } from './i18n'
import { findFooter } from './footer'
import { valueIssue } from './general'
import { Dialog } from './Results'
import { detectDepth, detectHeader, headersAt } from './engine'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import {
  UploadCloud,
  Maximize2,
  Files as FilesIcon,
  ChevronRight,
  ArrowLeftRight,
  X,
  TriangleAlert,
  FileCheck2,
  ScanLine,
  CheckCircle2,
} from 'lucide-react'
import {
  fields,
  roles,
  grid,
  validate,
  type Book,
  type Mapping,
  type Role,
  type Grid,
} from './engine'

export function Action({
  children,
  onClick,
  disabled = false,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button className="primary" disabled={disabled} onClick={onClick}>
      {children}
      <ChevronRight size={17} />
    </button>
  )
}
export function Banner({
  children,
  ok = false,
}: {
  children: ReactNode
  ok?: boolean
}) {
  return (
    <div role="status" className={'banner ' + (ok ? 'success' : '')}>
      {ok ? <CheckCircle2 /> : <TriangleAlert />}
      <div>{children}</div>
    </div>
  )
}
export type Input = {
  digest?: string
  uploaded?: boolean
  source?: File
  book: Book
  index: number
  line: number
  depth?: number
  end?: number
  ack: boolean
}
export function defaultSheet(book: Book, except = -1) {
  const candidate = book.sheets.findIndex((s, i) => {
    if (i === except) return false
    const line = detectHeader(s)
    return (
      (s.rows.find((r) => r.line === line)?.values.filter((v) => v.trim())
        .length ?? 0) > 1 &&
      s.rows.some((r) => r.line > line && r.values.some((v) => v.trim()))
    )
  })
  return candidate >= 0
    ? candidate
    : except === 0 && book.sheets.length > 1
      ? 1
      : 0
}
export function makeInput(book: Book): Input {
  const index = defaultSheet(book),
    line = detectHeader(book.sheets[index])
  return {
    book,
    index,
    line,
    depth: detectDepth(book.sheets[index], line),
    ack: false,
  }
}
export function toGrid(input: Input, general = false) {
  return grid(
    input.book.sheets[input.index],
    input.line,
    general,
    input.depth,
    input.end,
  )
}
export function rangeLabel(input: Input) {
  const last = input.line + (input.depth ?? 1) - 1
  return (
    tx('表头第 ') +
    input.line +
    (last > input.line ? '–' + last : '') +
    tx('行号后缀') +
    (input.end !== undefined
      ? tx(' · 截止第 ') + input.end + tx('行号后缀')
      : '')
  )
}
function visibleRows(input: Input) {
  const sheet = input.book.sheets[input.index]
  const first = input.line + (input.depth ?? 1)
  return sheet.rows.filter(
    (r) =>
      r.line >= first &&
      (input.end === undefined || r.line <= input.end) &&
      r.values.some(Boolean),
  )
}

function WorkbookPreview({
  input,
  close,
}: {
  input: Input
  close: () => void
}) {
  const [q, search] = useState(''),
    [page, turn] = useState(0)
  const sheet = input.book.sheets[input.index]
  let labels: string[]
  try {
    labels = headersAt(sheet, input.line, input.depth)
  } catch {
    labels = sheet.rows.find((r) => r.line === input.line)?.values ?? []
  }
  const rows = useMemo(() => visibleRows(input), [input])
  const term = q.trim().toLowerCase()
  const matches = useMemo(
    () =>
      term
        ? rows.filter((r) =>
            r.values.some((v) => v.toLowerCase().includes(term)),
          )
        : rows,
    [rows, term],
  )
  const size = 50
  return (
    <Dialog title={tx('工作表预览 · ') + sheet.name} close={close}>
      <div className="preview17">
        <div className="previewBar">
          <input
            aria-label={tx('搜索预览')}
            type="search"
            placeholder={tx('搜索任意单元格')}
            value={q}
            onChange={(e) => {
              search(e.target.value)
              turn(0)
            }}
          />
          <span>
            {rangeLabel(input)} · {matches.length} {tx('行数据')}
          </span>
        </div>
        <div className="scroll" key={page + '-' + q}>
          <table>
            <thead>
              <tr>
                <th>{tx('原行')}</th>
                {labels.map((x, j) => (
                  <th key={j}>{x || tx('空白列')}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matches.slice(page * size, (page + 1) * size).map((r) => (
                <tr key={r.line}>
                  <td>{r.line}</td>
                  {r.values.map((v, i) => (
                    <td
                      key={i}
                      title={r.issues?.[i] || v}
                      className={valueIssue(r, i) ? 'bad' : ''}
                    >
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!matches.length && <p>{tx('没有符合条件的数据。')}</p>}
        </div>
        {matches.length > size && (
          <div className="turn">
            <button disabled={!page} onClick={() => turn(page - 1)}>
              {tx('上一页')}
            </button>
            {page + 1} / {Math.ceil(matches.length / size)}
            <button
              disabled={(page + 1) * size >= matches.length}
              onClick={() => turn(page + 1)}
            >
              {tx('下一页')}
            </button>
          </div>
        )}
      </div>
    </Dialog>
  )
}
function SheetPreview({ input }: { input: Input }) {
  const { book, index, line } = input
  const sheet = book.sheets[index],
    selected = sheet.rows.findIndex((r) => r.line === line)
  const preview = sheet.rows.slice(
    Math.max(0, selected),
    Math.max(0, selected) + 6,
  )
  return (
    <div className="scroll preview">
      <table>
        <tbody>
          {preview.map((r) => (
            <tr
              key={r.line}
              className={
                r.line < input.line + (input.depth ?? 1)
                  ? 'head18'
                  : input.end !== undefined && r.line > input.end
                    ? 'excluded18'
                    : ''
              }
            >
              <td>{r.line}</td>
              {r.values.map((v, i) => (
                <td
                  key={i}
                  className={valueIssue(r, i) ? 'bad' : ''}
                  title={r.issues?.[i] || v}
                >
                  {v || '　'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function SheetArt({ side }: { side: number }) {
  const palette = side
    ? ['#087967', '#16A78C', '#BBE9DE', '#E1F6F0']
    : ['#285BAA', '#548BE0', '#C4D9F8', '#E5F0FF']
  return (
    <svg
      className="sheetArt"
      viewBox="0 0 108 86"
      aria-hidden="true"
      fill="none"
    >
      <defs>
        <linearGradient id={'sheet' + side} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={palette[1]} />
          <stop offset="1" stopColor={palette[0]} />
        </linearGradient>
      </defs>
      <g transform="rotate(10 58 40)">
        <rect x="34" y="7" width="53" height="64" rx="7" fill={palette[2]} />
        <rect x="35" y="8" width="51" height="62" rx="6" fill={palette[3]} />
      </g>
      <g className="sheetPaper">
        <rect
          x="22"
          y="12"
          width="56"
          height="64"
          rx="7"
          fill="white"
          stroke={palette[2]}
        />
        <path
          d="M22 19q0-7 7-7h42q7 0 7 7v9H22Z"
          fill={'url(#sheet' + side + ')'}
        />
        <path
          d="M30 20h14"
          stroke="white"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="69" cy="20" r="2" fill="white" opacity=".8" />
        <rect x="30" y="36" width="40" height="32" rx="2" fill={palette[3]} />
        <path d="M30 44h40v8H30z" fill={palette[2]} />
        <path
          d="M30 44h40M30 52h40M30 60h40M42 36v32M58 36v32"
          stroke="white"
          strokeWidth="2"
        />
      </g>
      <circle
        cx="77"
        cy="65"
        r="13.5"
        fill={'url(#sheet' + side + ')'}
        stroke="#fff"
        strokeWidth="3"
      />
      <path
        d="M77 60v10m-5-5h10"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  )
}
function FileSlot({
  input,
  side,
  other,
  general,
  update,
  load,
}: {
  input?: Input
  general?: boolean
  side: number
  other?: Input
  update: (input?: Input) => void
  load: (file: File) => void
}) {
  const [preview, expand] = useState(false)
  const [drag, setDrag] = useState(false)
  const [many, multiple] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  const which = side ? tx('本期') : tx('上期')
  const sheet = input?.book.sheets[input.index]
  const selectedCount = useMemo(
    () => (input ? visibleRows(input).length : 0),
    [input],
  )
  const last = sheet?.rows.at(-1)?.line
  const tail = useMemo(
    () =>
      input && sheet
        ? findFooter(sheet.rows, input.line + (input.depth ?? 1))
        : undefined,
    [input, sheet],
  )
  return (
    <div className="slot">
      <div className="slotTitle">
        <span className={'letter l' + side}>{side ? 'B' : 'A'}</span>
        <h2>
          {which}
          {general ? tx('表格') : tx('库存')}
        </h2>
        <span className="light">{side ? tx('待核对') : tx('作为基准')}</span>
        {input && (
          <button
            className="bare push"
            aria-label={tx('移除') + which}
            onClick={() => update()}
          >
            <X size={18} />
          </button>
        )}
      </div>
      <input
        ref={ref}
        type="file"
        aria-label={which + tx('期别分隔') + tx('文件')}
        hidden
        accept=".xlsx,.csv"
        onChange={(e) => {
          multiple(false)
          if (e.target.files?.[0]) load(e.target.files[0])
          e.target.value = ''
        }}
      />
      {!input || !sheet ? (
        <>
          <button
            className={'drop zone' + (drag ? ' over' : '')}
            onClick={() => ref.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              multiple(e.dataTransfer.files.length > 1)
              if (e.dataTransfer.files.length === 1)
                load(e.dataTransfer.files[0])
            }}
          >
            <SheetArt side={side} />
            <strong>
              {tx('拖入')}
              {which}
              {tx('文件，或')}
              <span>{tx('选择文件')}</span>
            </strong>
            <small>{tx('支持 XLSX、CSV · 每份最多 5 MiB')}</small>
          </button>
          {many && (
            <Banner>
              {tx('每个位置只能放一份文件。请把上期拖到左侧，本期拖到右侧。')}
            </Banner>
          )}
          {other && other.book.sheets.length > 1 && (
            <button
              className="bare reuse17"
              onClick={() => {
                const index = defaultSheet(other.book, other.index)
                update({
                  ...other,
                  index,
                  depth: detectDepth(
                    other.book.sheets[index],
                    detectHeader(other.book.sheets[index]),
                  ),
                  end: undefined,
                  line: detectHeader(other.book.sheets[index]),
                  ack: false,
                })
              }}
            >
              <FilesIcon />
              {tx('从')}
              {side ? tx('上期') : tx('本期')}
              {tx('工作簿选择')}
            </button>
          )}
        </>
      ) : (
        <>
          <div className="fileline">
            <FileCheck2 size={19} />
            <b title={input.book.file}>{input.book.file}</b>
            <button
              className="bare enlarge17"
              aria-label={tx('展开') + which + tx('预览')}
              title={tx('展开预览')}
              onClick={() => expand(true)}
            >
              <Maximize2 />
            </button>
            <button className="bare push" onClick={() => ref.current?.click()}>
              <UploadCloud size={16} />
              {tx('替换')}
            </button>
          </div>
          <div className="formrow">
            <label>
              {tx('工作表')}
              <select
                aria-label={which + tx('期别分隔') + tx('工作表')}
                value={input.index}
                onChange={(e) => {
                  const index = +e.target.value
                  update({
                    ...input,
                    index,
                    depth: detectDepth(
                      input.book.sheets[index],
                      detectHeader(input.book.sheets[index]),
                    ),
                    end: undefined,
                    line: detectHeader(input.book.sheets[index]),
                    ack: false,
                  })
                }}
              >
                {input.book.sheets.map((s, i) => (
                  <option key={i} value={i}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tx('表头起始行')}
              <select
                aria-label={which + tx('期别分隔') + tx('表头起始行')}
                value={input.line}
                onChange={(e) =>
                  update({ ...input, line: +e.target.value, ack: false })
                }
              >
                {sheet.rows.slice(0, 50).map((r) => (
                  <option key={r.line} value={r.line}>
                    {r.line}
                  </option>
                ))}
              </select>
            </label>
            <small>
              {selectedCount.toLocaleString()} {tx('行数据')}
            </small>
          </div>
          <div className="range18">
            <label>
              {tx('表头行数')}
              <select
                aria-label={which + tx('期别分隔') + tx('表头行数')}
                value={input.depth ?? 1}
                onChange={(e) =>
                  update({
                    ...input,
                    depth: Number(e.target.value),
                    ack: false,
                  })
                }
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} {tx('行')}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tx('截止行')}
              <input
                type="number"
                min={input.line + (input.depth ?? 1)}
                max={last}
                step={1}
                placeholder={tx('末行 ') + last}
                value={input.end ?? ''}
                aria-label={which + tx('期别分隔') + tx('截止行')}
                onChange={(e) =>
                  update({
                    ...input,
                    end:
                      e.target.value === ''
                        ? undefined
                        : Number(e.target.value),
                    ack: false,
                  })
                }
              />
            </label>
            {(input.end !== undefined || Number(input.depth) > 1) && (
              <button
                className="bare"
                onClick={() =>
                  update({ ...input, depth: 1, end: undefined, ack: false })
                }
              >
                {tx('重置')}
              </button>
            )}
          </div>
          {tail && (input.end === undefined || input.end === tail.line - 1) && (
            <div className="tailHint">
              <span>
                {tx('第')} {tail.line} {tx('行疑似')}
                {tail.label}。
                {input.end === undefined
                  ? tx('确认后可排除此行及后续内容。')
                  : tx('已排除此行及后续内容。')}
              </span>
              <button
                type="button"
                aria-label={
                  (input.end === undefined ? tx('排除') : tx('恢复')) +
                  which +
                  tx('表尾')
                }
                onClick={() =>
                  update({
                    ...input,
                    end: input.end === undefined ? tail.line - 1 : undefined,
                    ack: false,
                  })
                }
              >
                {input.end === undefined ? tx('排除表尾') : tx('恢复表尾')}
              </button>
            </div>
          )}
          {(sheet.format ||
            input.line > 1 ||
            input.end !== undefined ||
            Number(input.depth) > 1) && (
            <small className="format section18">
              {sheet.format && <span>{sheet.format}</span>}
              {input.end !== undefined &&
              (!Number.isInteger(input.end) ||
                input.end < input.line + (input.depth ?? 1) ||
                input.end > (last ?? 0)) ? (
                <span className="bad">
                  {tx('截止行须在表头之后，且不超过末行。')}
                </span>
              ) : (
                <span>
                  {tx('核对第')} {input.line + (input.depth ?? 1)}–
                  {input.end ?? last} {tx('行')}
                  {input.end !== undefined && last && last > input.end
                    ? tx('，排除末尾 ') + (last - input.end) + tx(' 行')
                    : ''}
                </span>
              )}
            </small>
          )}
          <SheetPreview input={input} />
          {preview && (
            <WorkbookPreview input={input} close={() => expand(false)} />
          )}
          {sheet.restricted && (
            <label className="ack">
              <input
                type="checkbox"
                checked={input.ack}
                onChange={(e) => update({ ...input, ack: e.target.checked })}
              />
              {sheet.format
                ? tx('已检查预览，中文编码正确，无乱码')
                : sheet.notices?.join(tx('。')) ||
                  tx('含隐藏或筛选区域，确认读取所有数据行')}
            </label>
          )}
        </>
      )}
    </div>
  )
}
export function Files({
  general,
  inputs,
  update,
  load,
  swap,
}: {
  general?: boolean
  inputs: (Input | undefined)[]
  update: (i: number, input?: Input) => void
  load: (i: number, file: File) => void
  swap: () => void
}) {
  return (
    <div className="pair">
      {[0, 1].map((i) => (
        <FileSlot
          general={general}
          key={i}
          input={inputs[i]}
          other={inputs[1 - i]}
          side={i}
          update={(v) => update(i, v)}
          load={(file) => load(i, file)}
        />
      ))}
      <button
        className="swap"
        title={tx('互换期别')}
        aria-label={tx('互换期别')}
        onClick={swap}
      >
        <ArrowLeftRight size={18} />
      </button>
    </div>
  )
}

export function mappingError(grids: Grid[], maps: Mapping[]) {
  for (const i of [0, 1]) {
    try {
      validate(grids[i], maps[i])
    } catch (e) {
      return (i ? tx('本期') : tx('上期')) + ' · ' + (e as Error).message
    }
  }
  return ''
}
export function MappingView({
  grids,
  maps,
  update,
  warning,
}: {
  grids: Grid[]
  maps: Mapping[]
  update: (i: number, k: Role, n: number) => void
  warning: string
}) {
  const error = mappingError(grids, maps)
  const tips = {
    id: tx('保留原文与前导零'),
    store: tx('和物料号一起匹配'),
    bin: tx('可选，核对拆仓明细'),
    qty: tx('非负整数，空白不补零'),
    unit: tx('基准为件，其他单位待确认'),
  }
  return (
    <div className="layout">
      <div className="wide">
        <div className="inner">
          <h2>{tx('确认两份表的列')}</h2>
          <p>
            {tx(
              '自动推荐仅依据列名。请结合原值确认，不要将价格或数量用作物料号。',
            )}
          </p>
        </div>
        <div className="scroll">
          <table className="mapping">
            <thead>
              <tr>
                <th>{tx('字段')}</th>
                <th>{tx('上期列')}</th>
                <th>{tx('本期列')}</th>
                <th>{tx('处理方式')}</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((k) => (
                <tr key={k}>
                  <td>
                    <b>{roles[k]}</b>
                  </td>
                  {[0, 1].map((i) => {
                    const n = maps[i][k]
                    return (
                      <td key={i}>
                        <select
                          aria-label={(i ? tx('本期') : tx('上期')) + roles[k]}
                          value={n}
                          onChange={(e) => update(i, k, Number(e.target.value))}
                        >
                          <option value={-1}>
                            {k === 'bin' ? tx('不使用') : tx('请选择')}
                          </option>
                          {grids[i].headers.map((h, j) => (
                            <option key={j} value={j} disabled={!h}>
                              {j + 1} · {h || tx('空白列')}
                            </option>
                          ))}
                        </select>
                        {n >= 0 && (
                          <small className="sample">
                            {grids[i].rows
                              .slice(0, 2)
                              .map((r) => r.values[n] || tx('空'))
                              .join(' / ')}
                          </small>
                        )}
                      </td>
                    )
                  })}
                  <td>{tips[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {error ? (
          <Banner>{error}</Banner>
        ) : (
          <Banner ok>
            {tx('匹配列可用。上期')} {grids[0].rows.length} {tx('行，本期')}{' '}
            {grids[1].rows.length} {tx('行，忽略')}{' '}
            {grids[0].blanks + grids[1].blanks} {tx('个空行。')}
          </Banner>
        )}
      </div>
      <aside>
        <ScanLine />
        <h2>{tx('按物料号和门店核对')}</h2>
        <p>
          {tx('两期按这两列组合寻找同一组库存。行号和仓位顺序改变不影响匹配。')}
        </p>
        {warning && <Banner>{warning}</Banner>}
        {grids.map((g, i) => {
          const m = maps[i],
            ids = new Set<string>(),
            keys = new Set<string>()
          for (const r of g.rows) {
            ids.add(r.values[m.id])
            keys.add(JSON.stringify([r.values[m.id], r.values[m.store]]))
          }
          return (
            <div key={i} className="summary">
              <b>
                {i ? tx('本期') : tx('上期')} · {g.rows.length} {tx('行')}
              </b>
              <p>
                {error
                  ? tx('请先处理列映射和身份问题')
                  : ids.size +
                    tx(' 种物料，') +
                    keys.size +
                    tx(' 个门店物料组合') +
                    (g.rows.length > keys.size
                      ? tx('。有重复组合，稍后单独确认。')
                      : '。')}
              </p>
            </div>
          )
        })}
        <p>{tx('纯数字编码可能已被 Excel 去掉前导零。请先核实原始编号。')}</p>
      </aside>
    </div>
  )
}

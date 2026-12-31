import { msg as tx, systemMessage, defaultTitle, locale } from './i18n'
import { memo, useEffect, useRef, useState } from 'react'
import {
  Search,
  FilePlus2,
  FolderInput,
  Files,
  Play,
  RefreshCw,
  Download,
  Settings2,
  Trash2,
  CheckCircle2,
  ArrowRight,
  ChevronRight,
  LoaderCircle,
  Square,
  TriangleAlert,
} from 'lucide-react'
import {
  Archive,
  History,
  PanelsTopLeft,
  FolderOpen,
  HardDrive,
} from 'lucide-react'
import {
  checkpoint,
  restore,
  archiveReport,
  storageMessage,
  type Entry,
} from './archive'
import { batchSession, type BatchSession } from './vault'
import { HistoryView, Templates, SaveBatch, localTime } from './ArchiveView'
import { standard, formats } from './layout'
import { fileLabel, folderFiles } from './batch'
import { pdfReport } from './pdf'
import Runner from './worker?worker&inline'
import { PrintPreview } from './PrintPreview'
import { Dialog } from './Results'
import { saveBlob } from './Rules'
import { decodeLibrary, storeKey, type Rule } from './library'
import { decodeRules, type Template } from './storage'
import { BatchDialog, Modes } from './BatchDialog'
import {
  recycleBatch,
  reportRows,
  arrange,
  addFiles,
  left,
  manual,
  modeLabel,
  notesFor,
  paired,
  revise,
  rollup,
  rowState,
  type Mode,
  type Side,
  type Summary,
  type TaskRow,
} from './batch'
import type { BatchRequest } from './batchWorker'
type Reply = {
  out?: Summary
  error?: string
  meta?: [string[], string[]]
  file?: ArrayBuffer
  cancelled?: boolean
}
import { industries } from './industry'
const basic: Mode = { kind: 'general' }
const needsRetry = (r: TaskRow) => paired(r) && !r.out && r.retry
function sampleFiles() {
  const csv = (name: string, records: string) =>
    new File([tx('订单号,商品,单价,数量\n') + records], name + '.csv', {
      type: 'text/csv',
    })
  return [
    csv(tx('杭州_本期'), tx('A1,轴承,29,10\nA2,垫片,3,15')),
    csv(tx('南京_2026-09'), tx('B1,齿轮,12,8\nB2,铜管,16,4')),
    csv(tx('上海_上期'), tx('C1,止动环,5,6')),
    csv(tx('杭州_上期'), tx('A1,轴承,28.5,10\nA3,螺丝,1,9')),
    csv(tx('南京_2026-10'), tx('B1,齿轮,12,9\nB2,铜管,16,4')),
    csv(tx('上海_本期'), tx('C1,止动环,5,8\nC1,止动环,5,2')),
  ]
}
// Avoid recreating inactive selects and action handlers for every progress tick.
const RunningRow = memo(function RunningRow({
  r,
  active,
}: {
  r: TaskRow
  active: boolean
}) {
  const state = active ? tx('处理中') : rowState(r)
  const n = r.out?.counts
  const first = fileLabel(left(r)) || tx('缺少上期'),
    second = fileLabel(r.b) || tx('缺少本期')
  return (
    <article aria-label={tx('任务 ') + r.id} className="entry21">
      <div className="grid21">
        <div>
          <strong title={first}>
            #{r.id}　{first}
          </strong>
          <small>
            {r.unknown
              ? tx('待指定期别')
              : r.origin.split(' · ').map(tx).join(' · ')}
            {r.attempts
              ? tx(' · 已运行 ') + r.attempts + tx('尝试次数后缀')
              : ''}
          </small>
        </div>
        <div>
          <strong title={second}>{second}</strong>
        </div>
        <span title={modeLabel(r.mode)}>{modeLabel(r.mode)}</span>
        <div>
          <b className="state21" data-state={state}>
            {state}
          </b>
          {n && (
            <small>
              {n.changed + n.added + n.removed} {tx('差异 ·')} {n.pending}{' '}
              {tx('待确认')}
            </small>
          )}
        </div>
        <div className="tools21">{active ? tx('核对中') : '—'}</div>
      </div>
      {(r.error || r.out?.warning) && (
        <p className="warn21">
          <TriangleAlert />
          {systemMessage(r.error) || notesFor(r.out)?.warning}
        </p>
      )}
    </article>
  )
})
export function Batch({
  edit,
  command,
  active,
  inventory,
  activity,
  desktop,
}: {
  edit: (x: import('./archive').Report) => void
  command?: { resume?: Entry; detach?: string }
  active: boolean
  inventory: Template[]
  activity: (b: boolean) => void
  desktop: boolean
}) {
  const [lowMemory, low] = useState(
    () =>
      ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ??
        8) <= 4,
  )
  const secret = useRef<BatchSession | undefined>(undefined)
  const [locked, unlock] = useState<Entry>(),
    [password, enter] = useState(''),
    [lockError, lockWarn] = useState('')
  const [rows, set] = useState<TaskRow[]>([]),
    [mode, setMode] = useState<Mode>(basic)
  const [temporary, temp] = useState<Mode[]>([])
  const [rules, library] = useState<Rule[]>([]),
    [note, say] = useState(''),
    [storageError, storage] = useState(false)
  const [open, show] = useState<{ id: number; inspect: boolean }>(),
    [ask, confirm] = useState<{ text: string; go: () => void }>()
  const [query, search] = useState('')
  const [runMeter, meter] = useState<{
    done: number
    total: number
    ms: number
  }>()
  const [filter, view] = useState('全部'),
    [progress, mark] = useState(''),
    [current, highlight] = useState(0)
  const [drag, hover] = useState(false)
  const counter = useRef(0),
    cancel = useRef(() => {}),
    download = useRef(''),
    picker = useRef<HTMLInputElement>(null)
  const [panel, pane] = useState(''),
    [entry, linkEntry] = useState<Entry>(),
    [layout, design] = useState(standard),
    [problem, warn] = useState('')
  function link(item: Entry | undefined, key = secret.current) {
    secret.current = item?.encrypted ? key : undefined
    linkEntry(item)
  }
  const folder = useRef<HTMLInputElement>(null),
    workerRef = useRef<Worker | undefined>(undefined),
    stop = useRef(false)
  const busy = !!progress
  const cancellable =
    progress.startsWith(tx('正在核对')) || progress === tx('正在生成汇总报告')
  const dirty = rows.length > 0 && !entry
  const stats = rollup(rows)
  const modes: Mode[] = [
    basic,
    { kind: 'inventory' },
    ...rules.map((rule) => ({ kind: 'general' as const, rule })),
    ...inventory.map((rule) => ({ kind: 'inventory' as const, rule })),
    ...temporary,
    ...industries.map((industry) => ({ kind: 'general' as const, industry })),
  ]
  const modal = rows.find((r) => r.id === open?.id)
  function refresh() {
    try {
      library(decodeLibrary(localStorage.getItem(storeKey) ?? '[]'))
      storage(false)
    } catch {
      library([])
      storage(true)
    }
  }
  useEffect(() => {
    if (!active) return
    refresh()
    window.addEventListener('rowrecheck-transfer', refresh)
    return () => window.removeEventListener('rowrecheck-transfer', refresh)
  }, [active])
  useEffect(() => {
    if ((!dirty && !busy) || desktop) return
    const unload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', unload)
    return () => window.removeEventListener('beforeunload', unload)
  }, [dirty, busy, desktop])
  useEffect(() => {
    const save = (e: Event) => {
      const { id, state } = (e as CustomEvent).detail
      if (!download.current || id !== download.current) return
      download.current = ''
      say(
        state === 'saved'
          ? tx('汇总报告已保存。')
          : state === 'cancel'
            ? tx('已取消保存，可再次导出。')
            : tx('保存失败，请检查文件名与目录权限。'),
      )
    }
    window.addEventListener('rr-download', save)
    return () => {
      window.removeEventListener('rr-download', save)
      stop.current = true
      cancel.current()
      workerRef.current?.terminate()
      workerRef.current = undefined
    }
  }, [])
  const opCounter = useRef(0)
  function savingError(e: unknown) {
    link(undefined)
    warn(
      tx('自动保存已暂停，本次改动仅在当前窗口。') +
        storageMessage(e) +
        tx(' 可重新保存为新批次。'),
    )
  }
  async function persist(
    next: TaskRow[],
    name: string,
    prior?: Entry,
    m = mode,
    l = layout,
    t = temporary,
    key = prior?.encrypted ? secret.current : undefined,
  ) {
    ++opCounter.current
    activity(true)
    mark(tx('正在写入本机…'))
    try {
      const saved = await checkpoint(
        { rows: next, mode: m, temporary: t, layout: l },
        name,
        prior,
        rows,
        key,
      )
      set(saved.rows)
      link(saved.entry, key)
      warn('')
    } catch (e) {
      savingError(e)
    } finally {
      mark('')
      activity(false)
    }
  }
  function reopen(item: Entry, pass?: string) {
    pane('')
    if (item.encrypted && !pass) {
      enter('')
      lockWarn('')
      unlock(item)
      return
    }
    const go = async () => {
      ++opCounter.current
      activity(true)
      mark(tx('正在恢复…'))
      try {
        const key = pass ? batchSession(pass) : undefined
        const p = await restore(item, key)
        unlock(undefined)
        enter('')
        lockWarn('')
        counter.current = Math.max(
          ...p.rows.flatMap((r) => [
            r.id,
            r.a?.id ?? 0,
            r.b?.id ?? 0,
            r.unknown?.id ?? 0,
          ]),
        )
        link(item, key)
        search('')
        meter(undefined)
        set(p.rows)
        temp(p.temporary)
        design(p.layout)
        setMode(p.mode)
        view('全部')
        warn('')
        download.current = ''
        say(tx('已恢复保存时的文件副本和进度。完成项无需重复运行。'))
      } catch (e) {
        if (item.encrypted) {
          unlock(item)
          lockWarn(storageMessage(e))
        } else warn(tx('恢复失败。') + storageMessage(e))
      } finally {
        mark('')
        activity(false)
      }
    }
    if (dirty) {
      if (pass) {
        unlock(undefined)
        enter('')
      }
      confirm({ text: tx('恢复将替换当前未保存的临时批次。继续吗？'), go })
    } else void go()
  }
  useEffect(() => {
    if (command?.resume) reopen(command.resume)
    if (
      command?.detach &&
      (command.detach === '*' || entry?.id === command.detach)
    )
      link(undefined)
  }, [command])
  function deliver(blob: Blob, name: string) {
    const href = saveBlob(blob, name)
    download.current = href.slice(href.lastIndexOf('/') + 1)
    say(
      desktop
        ? tx('正在保存，请选择文件名。')
        : tx('已请求下载，请查看浏览器下载记录。'),
    )
  }
  function update(next: TaskRow[], m = mode, l = layout, t = temporary) {
    meter(undefined)
    search('')
    if (!next.length) {
      link(undefined)
      warn('')
      design(standard)
    } else if (entry) void persist(next, entry.name, entry, m, l, t)
    ++opCounter.current
    set(next)
    view('全部')
    say('')
    download.current = ''
  }
  function add(files: File[], side: Side, example = false, skipped = 0) {
    if (busy || !files.length) return
    if (files.some((f) => !/\.(xlsx|csv)$/i.test(f.name))) {
      say(tx('此次未添加文件。请选择 XLSX 或 CSV。'))
      return
    }
    try {
      const incoming = files.map((file) => ({
        file,
        path: file.webkitRelativePath || undefined,
        id: ++counter.current,
      }))
      const next = addFiles(rows, incoming, side, example ? basic : mode)
      if (example) setMode(basic)
      update(next, example ? basic : mode)
      say(
        (skipped
          ? tx('已跳过 ') + skipped + tx(' 份临时、隐藏或不支持的文件。')
          : '') +
          (rollup(next).unpaired
            ? tx(
                '有文件尚未配对，请指定期别或手动选择另一份文件。未配对文件不会参与核对。',
              )
            : tx('请检查两侧文件和核对规则，确认后开始批量核对。')),
      )
    } catch (e) {
      say((e as Error).message)
    }
  }
  function request(data: BatchRequest) {
    return new Promise<Reply>((resolve) => {
      let worker: Worker
      try {
        worker = workerRef.current ?? new Runner()
        workerRef.current = worker
      } catch {
        resolve({ error: tx('无法启动后台处理，请检查运行环境。') })
        return
      }
      let settled = false
      const done = (reply: Reply) => {
        if (settled) return
        settled = true
        clearTimeout(timeout)
        worker.onmessage = null
        worker.onerror = null
        worker.onmessageerror = null
        if (!reply.out) {
          worker.terminate()
          workerRef.current = undefined
        }
        cancel.current = () => {}
        resolve(reply)
      }
      const timeout = setTimeout(
        () => done({ error: tx('处理超时，请拆分文件后重试。') }),
        120000,
      )
      worker.onmessage = (e) => done(e.data)
      worker.onerror = () =>
        done({ error: tx('处理失败，请检查文件或可用内存。') })
      worker.onmessageerror = () =>
        done({ error: tx('无法读取后台结果，请重试。') })
      cancel.current = () => done({ cancelled: true })
      try {
        worker.postMessage({ ...data, lang: locale() })
      } catch {
        done({ error: tx('无法读取文件，请替换后重试。') })
      }
    })
  }
  async function run(queue: TaskRow[]) {
    if (!queue.length || busy) return
    ++opCounter.current
    activity(true)
    view('全部')
    say('')
    download.current = ''
    let next = rows,
      prior = entry
    stop.current = false
    search('')
    const started = performance.now()
    let processed = 0,
      bytes = 0,
      excel = false
    meter({ done: 0, total: queue.length, ms: 0 })
    try {
      for (const [i, r] of queue.entries()) {
        mark(tx('正在核对 ') + (i + 1) + ' / ' + queue.length)
        highlight(r.id)
        const reply = await request({
          row: { ...r, out: undefined, meta: undefined },
        })
        if (reply.cancelled) {
          say(tx('已停止，已完成的结果保留。可继续剩余任务。'))
          return
        }
        const used = rollup(next)
        if (
          reply.out &&
          (reply.out.lines + used.lines > 1048575 ||
            reply.out.detail.size + used.bytes > 192 * 1024 * 1024)
        ) {
          reply.error = tx(
            '超出本批明细容量。请先导出当前结果，将本对文件另起一批。',
          )
          reply.out = undefined
        }
        processed++
        bytes += r.a!.file.size + r.b!.file.size
        excel ||=
          /\.xlsx$/i.test(r.a!.file.name) || /\.xlsx$/i.test(r.b!.file.name)
        if (
          !reply.out ||
          i === queue.length - 1 ||
          recycleBatch(lowMemory, processed, bytes, excel)
        ) {
          processed = bytes = 0
          excel = false
          workerRef.current?.terminate()
          workerRef.current = undefined
        }
        const before = next
        next = next.map((x) =>
          x.id !== r.id
            ? x
            : {
                ...x,
                attempts: x.attempts + 1,
                out: reply.out,
                meta: reply.meta,
                error: reply.error,
                retry: !!reply.error,
              },
        )
        set(next)
        meter({
          done: i + 1,
          total: queue.length,
          ms: performance.now() - started,
        })
        if (prior) {
          try {
            const saved = await checkpoint(
              { rows: next, mode, temporary, layout },
              prior.name,
              prior,
              before,
              secret.current,
            )
            prior = saved.entry
            link(prior)
          } catch (e) {
            savingError(e)
            say(tx('保存失败，任务已暂停。'))
            return
          }
        }
        if (stop.current) {
          say(tx('已停止，已完成的结果保留。可继续剩余任务。'))
          return
        }
      }
      meter({
        done: queue.length,
        total: queue.length,
        ms: performance.now() - started,
      })
      const s = rollup(next)
      say(
        tx('已完成 ') +
          s.completed +
          tx(' 对，失败 ') +
          s.failed +
          tx(' 对，未配对 ') +
          s.unpaired +
          tx(' 份。') +
          (s.failed
            ? tx('请检查失败原因，修改设置或替换文件后重试。')
            : tx('可导出汇总报告。')),
      )
    } finally {
      mark('')
      workerRef.current?.terminate()
      workerRef.current = undefined
      highlight(0)
      activity(false)
    }
  }
  async function print(prepared?: Blob) {
    activity(true)
    mark(tx('正在生成 PDF…'))
    try {
      const blob = prepared ?? (await pdfReport(layout, rows))
      const name =
        tx('核表记_批量简报') +
        (stats.completed !== rows.length ? tx('_未全部完成') : '') +
        '_' +
        new Date().toLocaleDateString('sv-SE') +
        '.pdf'
      if (entry && !entry.encrypted)
        try {
          await archiveReport(
            entry.name,
            name,
            defaultTitle(layout.title),
            blob,
          )
        } catch (e) {
          warn(tx('报告未归档。') + storageMessage(e))
        }
      deliver(blob, name)
    } catch {
      say(tx('PDF 生成失败，请检查标识和内存。'))
    } finally {
      mark('')
      activity(false)
    }
  }
  async function report() {
    ++opCounter.current
    activity(true)
    mark(tx('正在生成汇总报告'))
    say('')
    try {
      const { file, cancelled, error } = await request({
        rows: reportRows(
          rows,
          layout.format !== 'csv' && layout.format !== 'brief',
        ),
        layout,
      })
      if (!file) {
        say(cancelled ? tx('已取消导出。') : error || tx('导出失败。'))
        return
      }
      const csv = layout.format === 'csv'
      const blob = new Blob([file], {
        type: csv
          ? 'text/csv;charset=utf-8'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      const name =
        tx('核表记_批量汇总') +
        (entry
          ? '_' +
            entry.name.replace(/[\\/:*?"<>|\u0000-\u001F]/g, '_').slice(0, 36)
          : '') +
        (layout.format === 'brief' ? tx('_简报') : csv ? tx('_任务清单') : '') +
        (stats.completed !== rows.length ? tx('_未全部完成') : '') +
        '_' +
        new Date().toLocaleDateString('sv-SE') +
        (csv ? '.csv' : '.xlsx')
      if (entry && !entry.encrypted) {
        mark(tx('正在归档报告…'))
        try {
          await archiveReport(
            entry.name,
            name,
            defaultTitle(layout.title),
            blob,
          )
        } catch (e) {
          warn(tx('报告未归档，请保留下载文件。') + storageMessage(e))
        }
      }
      deliver(blob, name)
    } catch {
      say(tx('导出失败，请检查磁盘空间。'))
    } finally {
      activity(false)
      mark('')
    }
  }
  if (!active) return dirty ? <main hidden data-review="dirty" /> : null
  const retries = rows.filter(needsRetry)
  const options = ['全部', '待核对', '已完成', '失败', '未配对']
  const needle = query.trim().toLowerCase()
  const list = rows.filter(
    (r) =>
      (filter === '全部' || rowState(r) === tx(filter)) &&
      (!needle ||
        [
          '#' + r.id,
          fileLabel(r.a),
          fileLabel(r.b),
          fileLabel(r.unknown),
          modeLabel(r.mode),
          r.error,
          r.out?.warning,
        ].some((s) => s?.toLowerCase().includes(needle))),
  )
  const changeMode = (m: Mode, t = temporary) => {
    const go = () => {
      setMode(m)
      update(
        rows.map((r) =>
          JSON.stringify(r.mode) === JSON.stringify(m)
            ? r
            : revise(r, { mode: m }),
        ),
        m,
        layout,
        t,
      )
    }
    if (rows.some((r) => r.out && JSON.stringify(r.mode) !== JSON.stringify(m)))
      confirm({
        text: tx(
          '统一套用将覆盖各任务的单独规则。规则有变化的任务需要重新核对。',
        ),
        go,
      })
    else go()
  }
  async function importMode(file: File) {
    try {
      if (file.size > 512000) throw Error(tx('规则文件超过 500 KiB。'))
      const ticket = ++opCounter.current
      const raw = await file.text()
      if (ticket !== opCounter.current) return
      const choices: Mode[] = raw.trimStart().startsWith('[')
        ? decodeLibrary(raw).map((rule) => ({ kind: 'general', rule }))
        : decodeRules(raw, []).map((rule) => ({ kind: 'inventory', rule }))
      if (!choices.length) throw Error(tx('规则文件为空。'))
      temp(choices)
      if (choices.length === 1) changeMode(choices[0], choices)
      else if (entry)
        void persist(rows, entry.name, entry, mode, layout, choices)
      say(
        tx('已临时载入 ') +
          choices.length +
          tx(' 条规则。请核实统一规则，未改写本地规则库。'),
      )
    } catch (e) {
      say(e instanceof Error ? e.message : tx('规则读取失败。'))
    }
  }
  const count = rows.length - stats.unpaired
  return (
    <main
      className="shell batch21"
      data-review={busy ? 'busy' : dirty ? 'dirty' : undefined}
    >
      <header>
        <div>
          <h1>{tx('批量核对')}</h1>
          <p>{tx('先检查上期与本期的配对，再统一核对并导出差异。')}</p>
        </div>
        {rows.length ? (
          <button
            disabled={busy}
            onClick={() =>
              confirm({
                text: entry
                  ? tx('关闭当前批次？已保存的进度可在历史中恢复。')
                  : tx('清空本次文件与结果？请先导出需要保留的报告。'),
                go: () => {
                  setMode(basic)
                  temp([])
                  update([])
                },
              })
            }
          >
            <Trash2 />
            {entry ? tx('关闭批次') : tx('清空批次')}
          </button>
        ) : (
          <button
            disabled={busy}
            onClick={() => add(sampleFiles(), 'unknown', true)}
          >
            <Files />
            {tx('载入批量示例')}
          </button>
        )}
      </header>
      <div className="bar22">
        <div className="badge22">
          <HardDrive />
          <div>
            <strong title={entry?.name}>{entry?.name || tx('临时批次')}</strong>
            <small>
              {entry
                ? (entry.encrypted ? tx('已加密 · ') : tx('已保存 · ')) +
                  localTime(entry.updated)
                : tx('关闭后清除')}
              　·　{formats[layout.format]}
            </small>
          </div>
        </div>
        <div>
          <label
            className="low26"
            title={tx('最多处理两对文件后释放解析进程，可能增加耗时')}
          >
            <input
              type="checkbox"
              checked={lowMemory}
              disabled={busy}
              onChange={(e) => low(e.target.checked)}
            />
            {tx('低内存模式')}
          </label>
          <button disabled={busy || !rows.length} onClick={() => pane('save')}>
            <Archive />
            {entry ? tx('另存批次') : tx('保存批次')}
          </button>
          <button disabled={busy} onClick={() => pane('history')}>
            <History />
            {tx('历史与报告')}
          </button>
          <button disabled={busy} onClick={() => pane('layout')}>
            <PanelsTopLeft />
            {tx('报告模板')}
          </button>
        </div>
      </div>
      {problem && (
        <p className="warn21" role="alert">
          {problem}
        </p>
      )}
      <section className="card batchboard">
        <div
          className={
            'import21' + (drag ? ' drag' : '') + (rows.length ? ' short' : '')
          }
          onDragOver={(e) => {
            e.preventDefault()
            hover(true)
          }}
          onDragLeave={() => hover(false)}
          onDrop={(e) => {
            e.preventDefault()
            hover(false)
            add(Array.from(e.dataTransfer.files), 'unknown')
          }}
        >
          <FolderInput className="folder21" />
          <div>
            <h2>
              {rows.length
                ? tx('继续添加文件')
                : tx('拖入多份 Excel 或 CSV 文件')}
            </h2>
            <p>
              {tx(
                '按文件名或子目录的期别、年月配对。每批最多 100 份，每份 5 MiB。通用 CSV 每份最多 10 万行，两表合计 60 万格。',
              )}
            </p>
          </div>
          <input
            hidden
            ref={picker}
            type="file"
            multiple
            accept=".csv,.xlsx"
            aria-label={tx('自动配对文件')}
            onChange={(e) => {
              add(Array.from(e.target.files ?? []), 'unknown')
              e.target.value = ''
            }}
          />
          <button
            className={rows.length ? '' : 'primary'}
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            <FilePlus2 />
            {tx('选择多份文件')}
          </button>
          <input
            type="file"
            multiple
            hidden
            aria-label={tx('导入文件夹')}
            ref={(el) => {
              folder.current = el
              el?.setAttribute('webkitdirectory', '')
            }}
            onChange={(e) => {
              const all = Array.from(e.target.files ?? []),
                files = folderFiles(all)
              if (all.length && !files.length)
                say(tx('文件夹中没有可导入的 XLSX 或 CSV 文件。'))
              else add(files, 'unknown', false, all.length - files.length)
              e.target.value = ''
            }}
          />
          <button disabled={busy} onClick={() => folder.current?.click()}>
            <FolderOpen />
            {tx('选择文件夹')}
          </button>
        </div>
        <div className="config21">
          <div>
            <span>{tx('同名文件分期添加')}</span>
            {(['a', 'b'] as const).map((k) => (
              <label key={k} className="replace21">
                {tx('添加')}
                {k === 'a' ? tx('上期') : tx('本期')}
                <input
                  disabled={busy}
                  multiple
                  type="file"
                  aria-label={
                    tx('添加') + (k === 'a' ? tx('上期') : tx('本期'))
                  }
                  accept=".xlsx,.csv"
                  onChange={(e) => {
                    add(Array.from(e.target.files ?? []), k)
                    e.target.value = ''
                  }}
                />
              </label>
            ))}
          </div>
          <div>
            <span>{tx('统一规则')}</span>
            <Modes
              label={tx('统一规则')}
              disabled={busy}
              value={mode}
              modes={modes}
              set={(m) => {
                if (!busy) changeMode(m)
              }}
            />
            <button disabled={busy} onClick={() => changeMode(mode)}>
              {tx('套用全部')}
            </button>
            <label
              title={tx('载入单类规则 JSON，仅本次使用')}
              className="replace21"
            >
              {tx('载入规则')}
              <input
                type="file"
                aria-label={tx('载入批量规则')}
                disabled={busy}
                accept=".json"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void importMode(file)
                }}
              />
            </label>
          </div>
        </div>
        {storageError && (
          <p className="warn21">
            {tx('通用规则读取失败，请检查本机存储权限。')}
          </p>
        )}
        {!rows.length ? (
          <div className="example21">
            <h3>{tx('文件如何配对')}</h3>
            {[tx('杭州仓_上期.xlsx'), tx('南京仓_2026-09.xlsx')].map(
              (name, i) => (
                <div key={i}>
                  <span>{name}</span>
                  <ArrowRight />
                  <span>
                    {i ? tx('南京仓_2026-10.xlsx') : tx('杭州仓_本期.xlsx')}
                  </span>
                  <small>
                    <CheckCircle2 />
                    {i ? tx('日期匹配') : tx('名称匹配')}
                  </small>
                </div>
              ),
            )}
            <p>
              {tx(
                '缺少期别或名称冲突时可手动指定。通用规则按常见编号匹配，已保存的通用、库存规则均可选。',
              )}
            </p>
          </div>
        ) : (
          <>
            <div className="metrics21">
              {[
                [tx('已配对'), count + tx(' 对')],
                [tx('已完成'), stats.completed + tx(' 对')],
                [tx('失败'), stats.failed + tx(' 对')],
                [tx('未配对'), stats.unpaired + tx(' 份')],
                [
                  tx('差异'),
                  stats.counts.changed +
                    stats.counts.added +
                    stats.counts.removed +
                    tx(' 组'),
                ],
                [tx('待确认'), stats.counts.pending + tx(' 组')],
              ].map(([k, n]) => (
                <div key={k}>
                  {k}
                  <b>{n}</b>
                </div>
              ))}
            </div>
            <div className="filters21">
              {options.map((k, i) => (
                <button
                  key={k}
                  aria-pressed={filter === k}
                  onClick={() => view(k)}
                >
                  {tx(k)}{' '}
                  {
                    [
                      rows.length,
                      stats.waiting,
                      stats.completed,
                      stats.failed,
                      stats.unpaired,
                    ][i]
                  }
                </button>
              ))}
              <label className="find28">
                <Search size={16} />
                <input
                  aria-label={tx('搜索批量任务')}
                  type="search"
                  placeholder={tx('搜索文件、规则或错误')}
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
            </div>
            {(needle || filter !== '全部') && (
              <div className="narrow28">
                <span>
                  {list.length
                    ? tx('显示 ') +
                      list.length +
                      ' / ' +
                      rows.length +
                      tx(' 项')
                    : tx('没有匹配的任务')}
                </span>
                <small>{tx('筛选只影响显示，核对与导出范围不变')}</small>
                <button
                  className="bare"
                  onClick={() => {
                    search('')
                    view('全部')
                  }}
                >
                  {tx('重置筛选')}
                </button>
              </div>
            )}
            <div className="queue21">
              <div className="grid21 head21">
                <span>{tx('任务 / 上期')}</span>
                <span>{tx('本期')}</span>
                <span>{tx('规则')}</span>
                <span>{tx('状态')}</span>
                <span>{tx('操作')}</span>
              </div>

              {list.map((r) => {
                if (cancellable && rows.length >= 8)
                  return (
                    <RunningRow key={r.id} r={r} active={current === r.id} />
                  )
                const choices = rows.filter((x) => x !== r && !x.a)
                const state = current === r.id ? tx('处理中') : rowState(r)
                const n = r.out?.counts
                return (
                  <article
                    key={r.id}
                    aria-label={tx('任务 ') + r.id}
                    className="entry21"
                  >
                    <div className="grid21">
                      <div>
                        <strong title={fileLabel(left(r))}>
                          #{r.id}　{fileLabel(left(r)) || tx('缺少上期')}
                        </strong>
                        <small>
                          {r.unknown
                            ? tx('待指定期别')
                            : paired(r)
                              ? r.origin.split(' · ').map(tx).join(' · ')
                              : r.a
                                ? tx('上期待配对')
                                : tx('本期待配对')}
                          {r.attempts
                            ? tx(' · 已运行 ') + r.attempts + tx('尝试次数后缀')
                            : ''}
                        </small>
                      </div>
                      <div>
                        {left(r) ? (
                          <select
                            value={r.b?.id ?? 0}
                            aria-label={tx('任务 ') + r.id + tx(' 本期文件')}
                            disabled={busy}
                            title={fileLabel(r.b)}
                            onChange={(e) => {
                              const other = Number(e.target.value),
                                go = () => update(manual(rows, r.id, other))
                              if (r.out)
                                confirm({
                                  text: tx(
                                    '更换文件将清除本对结果与范围设置。',
                                  ),
                                  go,
                                })
                              else go()
                            }}
                          >
                            <option value={0}>
                              {r.b ? tx('取消配对') : tx('手动选择本期')}
                            </option>
                            {r.b && (
                              <option value={r.b.id}>{fileLabel(r.b)}</option>
                            )}
                            {choices.map((x) => (
                              <option key={x.id} value={x.id}>
                                #{x.id} · {fileLabel(x.b ?? x.unknown)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <strong>{fileLabel(r.b)}</strong>
                        )}
                        {r.unknown && (
                          <button
                            disabled={busy}
                            className="bare period21"
                            onClick={() =>
                              update(
                                arrange(
                                  rows.map((t) =>
                                    t === r
                                      ? {
                                          ...r,
                                          a: r.unknown,
                                          unknown: undefined,
                                        }
                                      : t,
                                  ),
                                ),
                              )
                            }
                          >
                            {tx('设为上期')}
                          </button>
                        )}
                        {!paired(r) && (
                          <button
                            className="bare period21"
                            disabled={busy}
                            onClick={() => {
                              const item = (left(r) ?? r.b)!
                              const side = r.b ? 'a' : 'b'
                              const next = {
                                ...r,
                                a: undefined,
                                b: undefined,
                                unknown: undefined,
                                [side]: item,
                                origin: '待指定',
                              }
                              update(
                                arrange(rows.map((t) => (t === r ? next : t))),
                              )
                            }}
                          >
                            {r.b
                              ? tx('改为上期')
                              : r.unknown
                                ? tx('设为本期')
                                : tx('改为本期')}
                          </button>
                        )}
                      </div>
                      <span title={modeLabel(r.mode)}>{modeLabel(r.mode)}</span>
                      <div>
                        <b className="state21" data-state={state}>
                          {state}
                        </b>
                        {n && (
                          <small>
                            {n.changed + n.added + n.removed} {tx('差异 ·')}{' '}
                            {n.pending} {tx('待确认')}
                          </small>
                        )}
                      </div>
                      <div className="tools21">
                        {r.out && (
                          <button
                            className="bare"
                            disabled={busy}
                            onClick={() => show({ id: r.id, inspect: true })}
                          >
                            {tx('详情')}
                            <ChevronRight />
                          </button>
                        )}
                        {needsRetry(r) && (
                          <button disabled={busy} onClick={() => run([r])}>
                            {tx('重试')}
                          </button>
                        )}
                        {!r.unknown && (
                          <button
                            className="icon21"
                            disabled={busy}
                            title={tx('设置与替换')}
                            aria-label={tx('设置任务 ') + r.id}
                            onClick={() => show({ id: r.id, inspect: false })}
                          >
                            <Settings2 />
                          </button>
                        )}
                        <button
                          className="icon21"
                          disabled={busy}
                          title={tx('移除任务')}
                          aria-label={tx('移除任务 ') + r.id}
                          onClick={() =>
                            confirm({
                              text:
                                entry && rows.length === 1
                                  ? tx(
                                      '这是最后一个任务。关闭当前批次并保留历史副本？如需彻底删除，请前往历史与报告。',
                                    )
                                  : tx('从本批次移除任务 #') +
                                    r.id +
                                    tx(' 及其文件？原文件不会被修改。'),
                              go: () => update(rows.filter((x) => x !== r)),
                            })
                          }
                        >
                          <Trash2 />
                        </button>
                      </div>
                    </div>
                    {(r.error || r.out?.warning) && (
                      <p className="warn21">
                        <TriangleAlert />
                        {systemMessage(r.error) || notesFor(r.out)?.warning}
                      </p>
                    )}
                  </article>
                )
              })}
            </div>
          </>
        )}
        {note && !rows.length && <p className="warn21">{note}</p>}
      </section>
      {!!rows.length && (
        <div className="dock21">
          <span role="status">
            {runMeter && (
              <span className="meter28">
                <progress
                  aria-label={tx('批量核对进度')}
                  max={runMeter.total}
                  value={runMeter.done}
                />
                <strong>
                  {tx('本轮')} {runMeter.done} / {runMeter.total} {tx('对')}
                </strong>
                {runMeter.done > 0 && (
                  <small>
                    {(runMeter.ms / 1000).toFixed(1)} {tx('秒')}
                  </small>
                )}
              </span>
            )}
            {progress ||
              note ||
              (entry
                ? entry.encrypted
                  ? tx('已开启加密 · 导出文件为明文，不另存报告历史。')
                  : tx('进度自动保存，可在历史中恢复。')
                : tx('仅运行已配对的任务，关闭前请导出报告。'))}
          </span>
          {busy ? (
            <button
              disabled={!cancellable}
              onClick={() => {
                stop.current = true
                cancel.current()
              }}
            >
              <LoaderCircle className="loading" />
              {cancellable ? tx('停止') : tx('请稍候')}
              {cancellable && <Square />}
            </button>
          ) : (
            <div>
              {!!retries.length && (
                <button onClick={() => run(retries)}>
                  <RefreshCw />
                  {tx('重试失败项')}
                </button>
              )}
              {(stats.waiting > 0 || (!stats.completed && !stats.failed)) && (
                <button
                  className="primary"
                  disabled={!stats.waiting}
                  onClick={() =>
                    run(rows.filter((x) => paired(x) && !x.error && !x.out))
                  }
                >
                  <Play />
                  {stats.completed ? tx('继续核对') : tx('开始批量核对')}
                </button>
              )}
              {stats.completed + stats.failed > 0 && (
                <>
                  <button onClick={() => pane('preview')}>
                    {tx('打印预览')}
                  </button>
                  <button onClick={() => print()}>{tx('导出 PDF')}</button>
                </>
              )}
              {stats.completed + stats.failed > 0 && (
                <button
                  className={stats.waiting ? '' : 'primary'}
                  onClick={report}
                >
                  <Download />
                  {tx('导出汇总报告')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {locked && (
        <Dialog
          title={tx('恢复加密批次')}
          close={() => {
            if (!busy) {
              unlock(undefined)
              enter('')
            }
          }}
        >
          <form
            className="archive22"
            onSubmit={(e) => {
              e.preventDefault()
              if (!busy && password) reopen(locked, password)
            }}
          >
            <strong>{locked.name}</strong>
            <label>
              {tx('批次口令')}
              <input
                autoFocus
                type="password"
                autoComplete="off"
                value={password}
                disabled={busy}
                onChange={(e) => enter(e.target.value)}
              />
            </label>
            {lockError && <p role="alert">{lockError}</p>}
            <div className="buttons">
              <button
                disabled={busy}
                type="button"
                onClick={() => {
                  unlock(undefined)
                  enter('')
                }}
              >
                {tx('取消')}
              </button>
              <button disabled={!password || busy} className="primary">
                {busy ? tx('正在解锁…') : tx('解锁批次')}
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {panel === 'save' && (
        <SaveBatch
          count={rows.length + count}
          close={() => pane('')}
          protect={entry?.encrypted}
          save={(name, pass) => {
            pane('')
            void persist(
              rows,
              name,
              undefined,
              mode,
              layout,
              temporary,
              pass ? batchSession(pass) : undefined,
            )
          }}
        />
      )}
      {panel === 'history' && (
        <HistoryView
          edit={(x) => {
            pane('')
            edit(x)
          }}
          close={() => pane('')}
          resume={reopen}
          download={deliver}
          detach={(id) => {
            if (id === entry?.id) {
              link(undefined)
              say(tx('已删除保存副本。当前窗口保留临时批次。'))
            }
          }}
        />
      )}
      {panel === 'preview' && (
        <PrintPreview
          layout={layout}
          input={rows}
          close={() => pane('')}
          save={(b) => {
            pane('')
            void print(b)
          }}
        />
      )}
      {panel === 'layout' && (
        <Templates
          current={{ ...layout, title: defaultTitle(layout.title) }}
          close={() => pane('')}
          apply={(l) => {
            design(l)
            pane('')
            if (entry) void persist(rows, entry.name, entry, mode, l)
            say(tx('已应用 ') + formats[l.format])
          }}
        />
      )}
      {modal && open && (
        <BatchDialog
          row={modal}
          modes={modes}
          inspect={open.inspect}
          close={() => show(undefined)}
          update={(v) => update(rows.map((x) => (x === modal ? v : x)))}
        />
      )}
      {ask && (
        <Dialog title={tx('确认操作')} close={() => confirm(undefined)}>
          <p>{ask.text}</p>
          <div className="buttons">
            <button onClick={() => confirm(undefined)}>{tx('取消')}</button>
            <button
              className="primary"
              onClick={() => {
                ask.go()
                confirm(undefined)
              }}
            >
              {tx('确认')}
            </button>
          </div>
        </Dialog>
      )}
    </main>
  )
}

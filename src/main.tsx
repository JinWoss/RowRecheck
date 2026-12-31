import {
  msg as tx,
  systemMessage,
  locale,
  languageSnapshot,
  subscribeLanguage,
} from './i18n'
import { useSyncExternalStore } from 'react'
import './language.css'
import { AutoBar, useAutoSave } from './AutoSave'
import { useMemo, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ChevronRight,
  ArrowLeft,
  Check,
  Download,
  Save,
  RotateCcw,
  FileStack,
  ArrowRightLeft,
  Layers3,
  X,
  LoaderCircle,
  Rows3,
  Rows4,
} from 'lucide-react'
import {
  checkSize,
  type Grid,
  type Mapping,
  type Group,
  type Book,
  fields,
  roles,
  suggest,
  totals,
} from './engine'
import {
  templates,
  restore,
  selectColumns,
  missing,
  type Template,
} from './storage'
import {
  type Input,
  Files,
  Action,
  Banner,
  MappingView,
  makeInput,
  toGrid,
  rangeLabel,
  mappingError,
} from './views'
import { Results, Dialog } from './Results'
import { SelectFields, Differences } from './GeneralView'
import { KeyReview } from './Review'
import { guess, type KeyIssues, type Plan, type Result } from './general'
import { demo, orders } from './demo'
import { readResults } from './compact'
import Runner from './worker?worker&inline'
import type { Task } from './worker'
import { RuleLibrary, saveBlob } from './Rules'
import './style.css'
import './refine.css'
import './general.css'
import './display.css'
import { Desk, BackupPanel } from './Desk'
import { HistoryView, Templates } from './ArchiveView'
import { Editable } from './Editable'
import {
  archiveReport,
  type Report,
  type Entry as SavedEntry,
  type Single,
} from './archive'
import { standard, type Layout } from './layout'
import { emptyCounts } from './batch'
import { pdfReport } from './pdf'
import { Batch } from './BatchView'
import { Workspace } from './Workspace'
import './workspace.css'
import './polish.css'
import './review.css'
import './start.css'
import './batch.css'
import { Coach, Preview, Version, About } from './Start'

import { PrintPreview } from './PrintPreview'
import './round24.css'
import { industryPlan, sampleIndustry, specs, type Industry } from './industry'
import { IndustryDialog } from './IndustryView'
import { Help } from './Help'
import './round25.css'
const desktop = location.origin === 'https://rowrecheck.invalid'
const steps = ['选择文件', '确认字段', '复核结果']
function App() {
  useSyncExternalStore(subscribeLanguage, languageSnapshot)
  const [compact, density] = useState(() => {
    try {
      return localStorage.getItem('rr.density') === 'compact'
    } catch {
      return false
    }
  })
  const [tour, guideQuote] = useState(false)
  const [industry, preset] = useState<Industry>()
  const [choice, pick] = useState<Industry>()
  const [home, landing] = useState(true),
    [hub, panel] = useState(''),
    [revision, refreshDesk] = useState(0)
  const [command, send] = useState<{ resume?: SavedEntry; detach?: string }>()
  const [session, newSession] = useState(0)
  const [locked, lockItem] = useState<Report>()
  function edit(x: Report) {
    lockItem(x)
    panel('unlock')
  }
  const [singleLayout, styleReport] = useState<Layout>()
  const [batch, openBatch] = useState(false)
  const [batchBusy, markBatchBusy] = useState(false)
  const [general, mode] = useState(false),
    [plan, setPlan] = useState<Plan>([]),
    [rows, setRows] = useState<Result[]>([])

  const [inputs, setInputs] = useState<(Input | undefined)[]>([
    undefined,
    undefined,
  ])
  const [step, setStep] = useState(0),
    [error, setError] = useState(''),
    [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')
  const [keyIssues, setKeyIssues] = useState<KeyIssues>()
  const [sameConfirmed, confirmSame] = useState(false)
  const [draftCount, countDrafts] = useState(0)
  const previous = useRef<
    | {
        general: boolean
        plan: Plan
        maps?: [Mapping, Mapping]
        active: string
        warning: string
      }
    | undefined
  >(undefined)
  const [verified, setVerified] = useState(false)
  const [grids, setGrids] = useState<[Grid, Grid]>()
  const [maps, setMaps] = useState<[Mapping, Mapping]>()
  const [base, setBase] = useState<Group[]>([]),
    [groups, setGroups] = useState<Group[]>([])
  const [rules, setRules] = useState<Template[]>([]),
    [active, setActive] = useState(''),
    [warning, setWarning] = useState('')
  const [modal, setModal] = useState<
      'rules' | 'save' | 'clear' | 'back' | 'roll' | 'switch' | 'demo' | 'about'
    >(),
    [name, setName] = useState(''),
    [rename, setRename] = useState('')
  const [saveError, setSaveError] = useState('')
  const cache = useRef<Worker | undefined>(undefined)
  const [progress, reportProgress] = useState<{ done: number; total: number }>()
  useEffect(() => () => cache.current?.terminate(), [])
  const cancel = useRef<() => void>(() => {})
  const activeTemplate = rules.find((t) => t.name === active)
  useEffect(() => {
    templates()
      .then(setRules)
      .catch(() => setError(tx('当前浏览器不支持本地模板存储，仍可核对文件。')))
  }, [])
  const [exercise, practice] = useState<'orders' | 'stock' | 'month'>()
  const [coaching, showCoach] = useState(true)
  const [sample, selectSample] = useState(false)
  function loadSample(month = false, confirmed = false) {
    landing(false)
    if (!confirmed && inputs.some((item) => item?.source || item?.uploaded)) {
      selectSample(month)
      setModal('demo')
      return
    }
    if (!general && !month) setActive('')
    preset(undefined)
    replaceBoth((general ? orders() : demo(month)).map(makeInput))
    practice(general ? 'orders' : month ? 'month' : 'stock')
    showCoach(true)
  }
  const checkpoint = useMemo(
    () =>
      step > 0 && grids
        ? {
            stage: step === 1 ? ('fields' as const) : ('results' as const),
            inputs: inputs as Input[],
            general,
            active,
            plan: general ? plan : [],
            maps: general ? undefined : maps,
            verified,
            sameConfirmed,
            decisions: general
              ? []
              : groups
                  .filter((g) => g.decision)
                  .map(({ id, store, decision }) => ({ id, store, decision })),
          }
        : undefined,
    [
      step,
      grids,
      inputs,
      general,
      active,
      plan,
      maps,
      verified,
      sameConfirmed,
      groups,
    ],
  )
  const auto = useAutoSave(checkpoint, () => refreshDesk((n) => n + 1))
  const dirty = draftCount > 0 || groups.some((g) => g.decision)
  useEffect(() => {
    if (desktop || (!dirty && !busy && !auto.pending)) return
    function preventClose(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', preventClose)
    return () => window.removeEventListener('beforeunload', preventClose)
  }, [dirty, busy, auto.pending])
  const pendingDownload = useRef('')
  useEffect(() => {
    function status(event: Event) {
      const { id, state } = (event as CustomEvent).detail
      if (!pendingDownload.current || pendingDownload.current !== id) return
      pendingDownload.current = ''
      if (state === 'error') {
        setMessage('')
        setError(tx('保存未完成，请检查磁盘空间与写入权限，然后重试。'))
      } else
        setMessage(
          state === 'saved'
            ? tx('文件已保存。')
            : tx('已取消保存，核对结果仍在，可以重新导出。'),
        )
    }
    if (desktop) window.addEventListener('rr-download', status)
    return () => window.removeEventListener('rr-download', status)
  }, [])
  function exportFile(data: ArrayBuffer, name: string) {
    const href = saveBlob(
      new Blob([data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      name,
    )
    if (desktop) pendingDownload.current = href.slice(href.lastIndexOf('/') + 1)
    setMessage(
      desktop
        ? tx('正在保存文件，请选择新的文件名。')
        : tx('已请求下载，请在浏览器下载记录中确认保存。'),
    )
  }
  function resetNote() {
    pendingDownload.current = ''
    setError('')
    setMessage('')
  }
  function navigate(n: number) {
    resetNote()
    setStep(n)
    window.scrollTo(0, 0)
    if (n < 2) {
      countDrafts(0)
      cache.current?.terminate()
      cache.current = undefined
      setBase([])
      setGroups([])
      setRows([])
    }
    if (n === 0) {
      auto.stop()
      setGrids(undefined)
      setMaps(undefined)
    }
  }
  function replaceBoth(next: (Input | undefined)[]) {
    guideQuote(false)
    if (
      next.some(
        (x, i) =>
          x?.book !== inputs[i]?.book ||
          x?.index !== inputs[i]?.index ||
          x?.line !== inputs[i]?.line ||
          (x?.depth ?? 1) !== (inputs[i]?.depth ?? 1),
      )
    ) {
      previous.current = undefined
      confirmSame(false)
    }
    navigate(0)
    if (next.some((v, i) => v?.book !== inputs[i]?.book)) practice(undefined)
    setInputs(next)
  }
  function run<T>(task: Task, title: string, done: (value: T) => void) {
    resetNote()
    setBusy(title)
    reportProgress(undefined)
    const reuse =
      (task.op === 'generalReport' || task.op === 'mark') && cache.current
    let worker: Worker
    try {
      if (!reuse) cache.current?.terminate()
      worker = reuse || new Runner()
      cache.current = undefined
    } catch {
      setBusy('')
      setError(tx('无法启动后台处理，请使用新版 Chrome 或 Edge。'))
      return
    }
    const stop = (keep = false) => {
      clearTimeout(timeout)
      cancel.current = () => {}
      worker.onmessage = null
      worker.onerror = null
      if (keep) {
        cache.current = worker
        // Release the worker's second copy after the immediate export window.
        setTimeout(() => {
          if (cache.current === worker) {
            worker.terminate()
            cache.current = undefined
          }
        }, 10000)
      } else worker.terminate()
      reportProgress(undefined)
      setBusy('')
    }
    const timeout = setTimeout(() => {
      stop()
      setError(tx('处理超时，请尝试拆分工作表。'))
    }, 90000)
    cancel.current = () => {
      stop()
      setMessage(tx('本次操作已取消。'))
    }
    worker.onerror = () => {
      stop()
      setError(tx('后台读取失败，请检查文件、浏览器内存或本地运行环境。'))
    }
    worker.onmessage = (e) => {
      if (e.data.progress) {
        reportProgress(e.data.progress)
        return
      }
      stop(
        !e.data.error &&
          task.op === 'match' &&
          task.grids[0].rows.length + task.grids[1].rows.length >= 10000,
      )
      if (e.data.issues) {
        setKeyIssues(e.data.issues)
        return
      }
      if (e.data.error)
        setError(
          (task.op === 'read'
            ? title.replace(tx('正在检查'), '') + '「' + task.file + '」 · '
            : '') + e.data.error,
        )
      else if (task.op === 'match' && e.data.compact)
        done(readResults(e.data.compact, task.grids, task.plan) as T)
      else done(e.data.value)
    }
    if (reuse && (task.op === 'mark' || task.op === 'generalReport')) {
      const { grids, plan, rows, ...args } = task
      worker.postMessage({ ...args, cached: true, lang: locale() })
    } else
      worker.postMessage(
        { ...task, lang: locale() },
        task.op === 'read' ? [task.buffer] : [],
      )
  }
  function setSlot(i: number, input?: Input) {
    const next = [...inputs]
    next[i] = input
    replaceBoth(next)
  }
  async function load(i: number, file: File) {
    landing(false)
    setSlot(i)
    if (!file.size) {
      setError(
        (i ? tx('本期') : tx('上期')) +
          tx('期别分隔') +
          tx('文件为空，请从原系统重新导出。'),
      )
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(tx('单份文件上限 5 MiB，请先拆分。'))
      return
    }
    reportProgress(undefined)
    setBusy(tx('正在读取文件'))
    let cancelled = false
    cancel.current = () => {
      cancelled = true
      setBusy('')
    }
    try {
      const buffer = await file.arrayBuffer()
      const digest = window.crypto?.subtle
        ? Array.from(
            new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)),
          ).join('.')
        : undefined
      const original = /\.xlsx$/i.test(file.name)
        ? new File([buffer], file.name)
        : undefined
      if (cancelled) return
      run<Book>(
        { op: 'read', file: file.name, buffer },
        tx('正在检查') +
          (i ? tx('本期') : tx('上期')) +
          tx('期别分隔') +
          tx('文件'),
        (v) =>
          setSlot(i, {
            ...makeInput(v),
            digest,
            uploaded: true,
            source: original,
          }),
      )
    } catch {
      setBusy('')
      setError(tx('不能读取该文件，请重新选择。'))
    }
  }
  function revisit() {
    previous.current = { general, plan, maps, active, warning }
    navigate(0)
  }
  function match(nextPlan: Plan) {
    if (!grids) return
    setKeyIssues(undefined)
    setPlan(nextPlan)
    run<Result[]>(
      { op: 'match', grids, plan: nextPlan },
      tx('正在按匹配字段核对'),
      (data) => {
        setRows(data)
        navigate(2)
      },
    )
  }
  function next() {
    setVerified(false)
    try {
      const data = inputs.map((item, i) => {
        if (!item) throw Error(tx('请选择两份文件。'))
        try {
          return toGrid(item, general)
        } catch (e) {
          throw Error(
            (i ? tx('本期') : tx('上期')) + ' · ' + (e as Error).message,
          )
        }
      }) as [Grid, Grid]
      checkSize(...data, general)
      const saved = previous.current
      if (
        saved &&
        saved.general === general &&
        (general || saved.active === active)
      ) {
        previous.current = undefined
        setPlan(saved.plan)
        setMaps(saved.maps)
        setWarning(saved.warning)
        setGrids(data)
        navigate(1)
        setMessage(tx('已保留刚才的字段设置，请核实新的数据范围。'))
        return
      }
      previous.current = undefined
      if (general) {
        let note = ''
        try {
          setPlan(industry ? industryPlan(data, industry) : guess(data))
        } catch (e) {
          setPlan(guess(data))
          note = tx('未套用行业模板，已恢复列名推荐。') + (e as Error).message
        }
        setGrids(data)
        navigate(1)
        if (note) {
          preset(undefined)
          setError(note)
        } else if (industry && !tour)
          setMessage(
            tx('已套用') + tx(industry) + tx('。') + tx(specs[industry].tip),
          )
        return
      }
      const warnings: string[] = []
      const mappings = data.map((g, i) => {
        if (!activeTemplate) return suggest(g.headers)
        const cols = activeTemplate.columns[i]
        const diff = missing(g.headers, cols)
        if (diff.length)
          warnings.push(
            (i ? tx('本期') : tx('上期')) +
              tx('缺少原先的') +
              diff.join(tx('、')) +
              tx('列，请重新确认。'),
          )
        return restore(g.headers, cols)
      }) as [Mapping, Mapping]
      setWarning(warnings.join(' '))
      setMaps(mappings)
      setGrids(data)
      navigate(1)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  function compareFiles() {
    if (!grids || !maps) return
    run<Group[]>(
      { op: 'compare', grids, maps },
      tx('正在按门店核对库存'),
      (data) => {
        setGroups(data)
        setBase(data)
        navigate(2)
      },
    )
  }
  function details(): Single {
    const counts = emptyCounts()
    for (const r of general ? rows : groups) counts[r.status]++
    return { kind: general ? '通用' : '库存', counts, sources }
  }
  async function saveSingle(data: ArrayBuffer) {
    setBusy(tx('正在保存核对历史'))
    try {
      const info = details(),
        label = tx(info.kind) + tx('核对')
      const title = inputs.map((x) => x!.book.file).join(' → ')
      await archiveReport(
        label,
        label + '_' + new Date().toLocaleDateString('sv-SE') + '.xlsx',
        title,
        new Blob([data], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        info,
      )
      setMessage(tx('已保存摘要和完整 Excel 报告，可在核对历史中下载。'))
    } catch {
      setError(tx('历史保存失败。请检查本机存储或直接导出。'))
    } finally {
      setBusy('')
    }
  }
  async function singlePdf(l: Layout, prepared?: Blob) {
    panel('')
    styleReport(l)
    resetNote()
    setBusy(tx('正在排版 PDF'))
    try {
      const href = saveBlob(
        prepared ?? (await pdfReport(l, details())),
        (general ? tx('通用') : tx('库存')) +
          tx('核对简报_') +
          new Date().toLocaleDateString('sv-SE') +
          '.pdf',
      )
      pendingDownload.current = href.slice(href.lastIndexOf('/') + 1)
      setMessage(
        desktop
          ? tx('请选择 PDF 保存位置。')
          : tx('PDF 已生成，请检查下载记录。'),
      )
    } catch {
      setError(tx('PDF 生成失败，请检查企业标识和可用内存。'))
    } finally {
      setBusy('')
    }
  }
  function download(history = false) {
    const sources = inputs.map((s, i) => {
      const info =
        s!.book.file +
        ' / ' +
        s!.book.sheets[s!.index].name +
        ' / ' +
        rangeLabel(s!)
      return (
        info +
        ' / ' +
        fields
          .filter((k) => maps![i][k] >= 0)
          .map((k) => roles[k] + ' = ' + grids![i].headers[maps![i][k]])
          .join(tx('、'))
      )
    })
    sources.push(
      (activeTemplate
        ? activeTemplate.name + '（' + activeTemplate.saved + '）'
        : tx('本次设置')) + tx(' · 按物料号和门店核对件数，以本次列映射为准'),
    )
    run<ArrayBuffer>(
      { op: 'export', groups, sources },
      tx('正在生成复核报告'),
      (data) => {
        if (history) return void saveSingle(data)
        exportFile(
          data,
          tx('库存复核_') +
            (totals(groups).pending ? tx('含待确认_') : '') +
            new Date().toISOString().slice(0, 10) +
            '.xlsx',
        )
      },
    )
  }
  function openSave(old = '') {
    setSaveError('')
    setRename(old)
    setName(old || (active ? active + tx(' 副本') : tx('门店月末盘点')))
    setModal('save')
  }
  async function save() {
    const key = name.trim()
    if (!key || rules.some((t) => t.name === key)) {
      setSaveError(tx('请使用未被占用的规则名称。'))
      return
    }
    try {
      const columns = rename
        ? rules.find((t) => t.name === rename)!.columns
        : (grids!.map((g, i) =>
            selectColumns(g.headers, maps![i]),
          ) as Template['columns'])
      setRules(
        await templates({
          save: { name: key, columns, saved: new Date().toLocaleDateString() },
          remove: rename,
        }),
      )
      if (!rename || active === rename) setActive(key)
      setModal(rename ? 'rules' : undefined)
      setMessage(
        desktop
          ? tx('规则已保存到当前 Windows 账户。')
          : tx('规则已保存到当前浏览器。'),
      )
    } catch {
      setSaveError(tx('保存失败，请检查浏览器的本地存储权限。'))
    }
  }
  const sameSheet =
    !!inputs[0] &&
    inputs[0].book === inputs[1]?.book &&
    inputs[0].index === inputs[1].index
  const duplicate =
    !!inputs[0]?.digest &&
    inputs[0].digest === inputs[1]?.digest &&
    inputs[0].index === inputs[1].index
  const ready =
    !sameSheet &&
    (!duplicate || sameConfirmed) &&
    inputs.every(
      (item) => item && (!item.book.sheets[item.index].restricted || item.ack),
    )
  const needsCheck = grids?.some(
    (g, i) =>
      maps &&
      g.rows.some((r) =>
        r.numeric?.some((n) => n === maps[i].id || n === maps[i].store),
      ),
  )
  const sources = inputs.map((s) =>
    s
      ? s.book.file +
        ' / ' +
        s.book.sheets[s.index].name +
        ' / ' +
        rangeLabel(s)
      : '',
  )
  function mark(side: 0 | 1) {
    const s = inputs[side]
    if (!s?.source || !grids) return
    run<ArrayBuffer>(
      {
        op: 'mark',
        side,
        sheet: s.book.sheets[s.index].name,
        raw: s.source,
        grids,
        plan,
        rows,
      },
      tx('正在生成标记副本'),
      (data) => {
        exportFile(
          data,
          s.book.file.replace(/\.xlsx$/i, '') +
            '_' +
            (side ? tx('本期') : tx('上期')) +
            tx('_差异标记.xlsx'),
        )
      },
    )
  }
  function exportGeneral(history = false) {
    if (!grids) return
    run<ArrayBuffer>(
      { op: 'generalReport', grids, plan, rows, sources },
      tx('正在生成新旧对照表'),
      (data) => {
        if (history) return void saveSingle(data)
        exportFile(
          data,
          tx('通用核对_') +
            (rows.some((r) => r.status === 'pending') ? tx('含待确认_') : '') +
            new Date().toISOString().slice(0, 10) +
            '.xlsx',
        )
      },
    )
  }
  function go(i: number) {
    if (busy || batchBusy) return
    landing(false)
    openBatch(i === 2)
    window.scrollTo(0, 0)
    if (i >= 2 || general === (i === 1)) return
    if (step > 0) {
      setModal('switch')
      return
    }
    previous.current = undefined
    practice(undefined)
    mode(i === 1)
    resetNote()
  }
  function resume(e: SavedEntry) {
    panel('')
    go(2)
    send({ resume: e })
  }
  function dismiss() {
    panel('')
    refreshDesk((n) => n + 1)
  }
  const title = general
    ? [tx('核对两份表格'), tx('设置匹配与对比字段'), tx('新旧值对照')][step]
    : [tx('核对两期库存'), tx('确认匹配规则'), tx('库存复核结果')][step]
  const summary = general
    ? [
        tx('适用于订单、报价和人员名单。按一个或多个字段找到同一条记录。'),
        tx(
          '匹配字段共同确定一条记录。默认精确比较，可按列设置清洗、数字容差和日期。',
        ),
        tx('变化项并排显示，重复匹配单独待确认。导出始终包含全部分组。'),
      ][step]
    : [
        tx('按物料号和门店匹配，找出新增、移除和数量变化。'),
        tx('核实列的含义，避免把不同门店的同一物料配在一起。'),
        tx('先核实待确认项，或将清单交给仓库。导出始终包含全部记录。'),
      ][step]
  return (
    <>
      <Workspace
        home={home}
        dashboard={() => {
          openBatch(false)
          landing(true)
          window.scrollTo(0, 0)
        }}
        history={() => panel('history')}
        batch={batch}
        openBatch={() => {
          if (!busy && !batch) {
            landing(false)
            openBatch(true)
            window.scrollTo(0, 0)
          }
        }}
        step={batch || home ? 0 : step}
        general={general}
        busy={!!busy || batchBusy}
        resume={exercise && !coaching ? () => showCoach(true) : undefined}
        change={setRules}
        count={rules.length}
        rules={() => setModal('rules')}
        switchTo={(value) => {
          if (batchBusy) return
          landing(false)
          if (batch) {
            openBatch(false)
            window.scrollTo(0, 0)
          }
          if (general === value) return
          if (step === 0) preset(undefined)
          if (step > 0) {
            setModal('switch')
            return
          }
          previous.current = undefined
          practice(undefined)
          mode(value)
          resetNote()
        }}
      />
      {home && (
        <Desk
          tryQuote={() => {
            if (inputs.some(Boolean) || busy || batchBusy) return
            replaceBoth(sampleIndustry('采购报价').map(makeInput))
            preset('采购报价')
            practice(undefined)
            previous.current = undefined
            mode(true)
            landing(false)
            openBatch(false)
            guideQuote(true)
            window.scrollTo(0, 0)
          }}
          help={() => panel('manual')}
          pick={(name) => {
            pick(name)
            panel('industry')
          }}
          edit={edit}
          go={go}
          history={() => panel('history')}
          security={() => panel('security')}
          resume={resume}
          revision={revision}
          rules={rules}
          active={active}
          select={setActive}
          ongoing={inputs.some(Boolean)}
          practice={(month) => {
            mode(false)
            landing(false)
            if (!month) setActive('')
            replaceBoth(demo(month).map(makeInput))
            practice(month ? 'month' : 'stock')
            showCoach(true)
          }}
          about={() => setModal('about')}
        />
      )}
      {hub === 'manual' && <Help close={dismiss} />}
      {hub === 'industry' && choice && (
        <IndustryDialog
          name={choice}
          close={dismiss}
          occupied={inputs.some(Boolean)}
          start={(sample) => {
            replaceBoth(
              sample
                ? sampleIndustry(choice).map(makeInput)
                : [undefined, undefined],
            )
            preset(choice)
            practice(undefined)
            previous.current = undefined
            mode(true)
            landing(false)
            openBatch(false)
            dismiss()
            window.scrollTo(0, 0)
          }}
        />
      )}
      {hub === 'history' && (
        <HistoryView
          edit={edit}
          close={dismiss}
          detach={(id) => send({ detach: id })}
          resume={resume}
          download={saveBlob}
        />
      )}
      {hub === 'security' && (
        <BackupPanel
          close={dismiss}
          cleared={() => {
            auto.stop()
            send({ detach: '*' })
          }}
          update={(r) => {
            setRules(r)
            window.dispatchEvent(new Event('rowrecheck-transfer'))
          }}
        />
      )}
      {hub === 'preview' && singleLayout && (
        <PrintPreview
          layout={singleLayout}
          input={details()}
          close={() => panel('pdf')}
          save={(b) => singlePdf(singleLayout, b)}
        />
      )}
      {hub === 'pdf' && (
        <Templates
          single
          current={
            singleLayout ?? {
              ...standard,
              title: (general ? tx('通用') : tx('库存')) + tx('核对报告'),
            }
          }
          close={dismiss}
          preview={(l) => {
            styleReport(l)
            panel('preview')
          }}
          apply={singlePdf}
        />
      )}
      {(hub === 'unlock' || hub === 'lock') && (
        <Editable
          item={hub === 'unlock' ? locked : undefined}
          close={dismiss}
          replace={inputs.some(Boolean)}
          capture={() => checkpoint!}
          stored={() => {
            dismiss()
            setMessage(tx('已加密保存。可在核对历史中解锁编辑。'))
          }}
          restored={(s) => {
            preset(undefined)
            newSession((n) => n + 1)
            styleReport(undefined)
            replaceBoth(s.inputs)
            mode(s.general)
            setActive(s.active)
            setPlan(s.plan)
            setMaps(s.maps)
            setGrids(s.grids)
            setVerified(s.verified)
            confirmSame(s.sameConfirmed)
            setBase(s.base)
            setGroups(s.groups)
            setRows(s.rows)
            setWarning('')
            setKeyIssues(undefined)
            openBatch(false)
            landing(false)
            navigate(s.stage === 'fields' ? 1 : 2)
            dismiss()
            setMessage(
              s.stage === 'fields'
                ? tx('已恢复字段设置。请核实后继续，自动保存需重新开启。')
                : tx('已解锁并重新核对。修改后可另存为新任务。'),
            )
          }}
        />
      )}
      {hub === 'save' && (
        <Dialog title={tx('保存到历史')} close={dismiss}>
          <p>
            {tx(
              '在本机保存核对摘要、来源信息和完整 Excel 报告。报告含业务明细，未额外加密。以后可从“核对历史”下载或删除。不会保存原始工作簿。',
            )}
          </p>
          <div className="buttons">
            <button onClick={dismiss}>{tx('取消')}</button>
            <button
              className="primary"
              onClick={() => {
                dismiss()
                if (general) exportGeneral(true)
                else download(true)
              }}
            >
              {tx('保存核对结果')}
            </button>
          </div>
        </Dialog>
      )}
      <Batch
        edit={edit}
        command={command}
        active={batch}
        inventory={rules}
        activity={markBatchBusy}
        desktop={desktop}
      />
      <main
        hidden={batch || home}
        className="shell"
        data-phase={step}
        data-compact={compact}
        data-review={
          dirty || auto.pending ? 'dirty' : busy ? 'busy' : undefined
        }
      >
        <div className="title">
          <div>
            <div className="heading18">
              <h1>
                {general && industry && step === 0 ? tx(industry) : title}
              </h1>
              {general && industry && step === 0 && (
                <button className="density18" onClick={() => preset(undefined)}>
                  {tx('取消模板')}
                </button>
              )}
              {step > 0 && (
                <button
                  className="density18"
                  aria-pressed={compact}
                  title={tx('切换表格行距')}
                  onClick={() => {
                    density(!compact)
                    try {
                      localStorage.setItem(
                        'rr.density',
                        compact ? 'normal' : 'compact',
                      )
                    } catch {
                      /* session only */
                    }
                  }}
                >
                  {compact ? <Rows3 /> : <Rows4 />}
                  {compact ? tx('标准行距') : tx('紧凑行距')}
                </button>
              )}
            </div>
            {!(exercise && coaching) && (
              <p>
                {general && industry && step === 0
                  ? tx(specs[industry].description) +
                    ' · ' +
                    tx(specs[industry].tip)
                  : summary}
              </p>
            )}
          </div>
          <ol>
            {steps.map(tx).map((s, i) => (
              <li
                key={s}
                aria-current={step === i ? 'step' : undefined}
                className={step === i ? 'on' : i < step ? 'done' : ''}
              >
                <i>{i < step ? <Check size={16} /> : i + 1}</i>
                {s}
              </li>
            ))}
          </ol>
        </div>
        {tour && general && industry === '采购报价' && (
          <aside className="coach27" aria-label={tx('采购练习')}>
            <strong>
              {tx('示例练习')}　{step + 1} / 3
            </strong>
            <span>
              {step === 0
                ? tx('左侧是上期报价，右侧是本期报价。点击“确认字段”。')
                : step === 1
                  ? tx(
                      '核实供应商编码和物料编号为匹配列，单价容差为 0.01。点击“开始核对”。',
                    )
                  : tx(
                      '试试筛选“变化”。按默认规则，S01 的含税单价从 11.30 调至 12.43。',
                    )}
            </span>
            <button className="bare" onClick={() => guideQuote(false)}>
              {tx('结束引导')}
            </button>
          </aside>
        )}
        {exercise && coaching && (
          <Coach
            general={general}
            month={exercise === 'month'}
            step={step}
            total={general ? rows.length : groups.length}
            pending={
              (general ? rows : groups).filter((g) => g.status === 'pending')
                .length
            }
            hide={() => showCoach(false)}
          />
        )}
        {(error || message) && (
          <div className="feedback">
            <Banner ok={!error}>
              {systemMessage(error || message)}
              <button
                className="bare"
                aria-label={tx('关闭提示')}
                onClick={resetNote}
              >
                <X size={17} />
              </button>
            </Banner>
          </div>
        )}
        {step > 0 && <AutoBar auto={auto} drafts={draftCount} />}
        {step === 2 && (
          <div className="out23">
            <span>
              {draftCount
                ? tx('请先提交复核草稿')
                : tx('可将完整 Excel 结果保留在本机')}
            </span>
            <button disabled={!!draftCount} onClick={() => panel('save')}>
              <Save />
              {tx('保存到历史')}
            </button>
            <button disabled={!!draftCount} onClick={() => panel('lock')}>
              {tx('保存可编辑任务')}
            </button>
            <button disabled={!!draftCount} onClick={() => panel('pdf')}>
              <Download />
              {tx('导出 PDF')}
            </button>
          </div>
        )}
        <section className="card" key={session}>
          {step === 0 && (
            <>
              <Files
                general={general}
                inputs={inputs}
                update={setSlot}
                load={load}
                swap={() => replaceBoth([inputs[1], inputs[0]])}
              />
              {sameSheet ? (
                <Banner>
                  {tx('两侧选择了同一工作表。请更换一侧的工作表后再核对。')}
                </Banner>
              ) : duplicate ? (
                <Banner>
                  <label className="same19">
                    <input
                      type="checkbox"
                      checked={sameConfirmed}
                      onChange={(e) => confirmSame(e.target.checked)}
                    />
                    {tx(
                      '两份文件内容完全相同，且选择了相同的工作表。我已核实两份文件确实属于不同期别。',
                    )}
                  </label>
                </Banner>
              ) : (
                inputs.every(Boolean) &&
                inputs[0]!.book.file === inputs[1]!.book.file &&
                inputs[0]!.book !== inputs[1]!.book && (
                  <Banner>
                    {tx(
                      '两份文件同名。请确认选取了不同期别的导出文件或工作表。',
                    )}
                  </Banner>
                )
              )}
              <div className="actions">
                {general ? (
                  <span className="localtip">
                    {tx('按列名推荐映射，可手动指定不同名称的列')}
                  </span>
                ) : (
                  <label className="rule">
                    <Layers3 size={18} />
                    {tx('核对规则')}
                    <select
                      aria-label={home ? tx('当前库存规则') : tx('核对规则')}
                      value={active}
                      onChange={(e) => setActive(e.target.value)}
                    >
                      <option value="">{tx('根据列名推荐')}</option>
                      {rules.map((t) => (
                        <option key={t.name}>{t.name}</option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="buttons">
                  {inputs.some(Boolean) && (
                    <button
                      className="bare"
                      onClick={() => replaceBoth([undefined, undefined])}
                    >
                      {tx('清空文件')}
                    </button>
                  )}
                  <Action disabled={!ready} onClick={next}>
                    {tx('确认字段')}
                  </Action>
                </div>
              </div>
            </>
          )}
          {general && grids && step === 1 && (
            <SelectFields
              guided={tour}
              grids={grids}
              plan={plan}
              sources={sources}
              change={(p) => {
                setPlan(p)
                resetNote()
              }}
              back={revisit}
              start={() => match(plan)}
            />
          )}
          {general && grids && step === 2 && (
            <Differences
              grids={grids}
              plan={plan}
              rows={rows}
              sources={sources}
              clear={() => setModal('clear')}
              back={() => navigate(1)}
              download={() => exportGeneral()}
              mark={mark}
              available={inputs.map((i) => !!i?.source)}
            />
          )}
          {!general && step === 1 && grids && maps && (
            <>
              <div className="sources">
                <b>{active || tx('根据列名推荐')}</b>
                <span>
                  {tx('上期')}　{inputs[0]!.book.file}
                </span>
                <span>
                  {tx('本期')}　{inputs[1]!.book.file}
                </span>
              </div>
              <MappingView
                grids={grids}
                maps={maps}
                warning={warning}
                update={(i, k, n) => {
                  setVerified(false)
                  const next: [Mapping, Mapping] = [
                    { ...maps[0] },
                    { ...maps[1] },
                  ]
                  next[i][k] = n
                  setMaps(next)
                  resetNote()
                }}
              />
              {needsCheck && (
                <Banner>
                  <label>
                    <input
                      type="checkbox"
                      checked={verified}
                      onChange={(e) => setVerified(e.target.checked)}
                    />{' '}
                    {tx(
                      'Excel 的物料号或门店列含数字编号。我已核实原始编码，没有丢失前导零。',
                    )}
                  </label>
                </Banner>
              )}
              <div className="actions">
                <button onClick={revisit}>
                  <ArrowLeft />
                  {tx('返回选表')}
                </button>
                <Action
                  onClick={compareFiles}
                  disabled={
                    !!mappingError(grids, maps) || (!!needsCheck && !verified)
                  }
                >
                  {tx('开始核对')}
                </Action>
              </div>
            </>
          )}
          {!general && step === 2 && (
            <>
              <Results
                countDrafts={countDrafts}
                sources={inputs.map(
                  (x, i) =>
                    (i ? tx('本期') : tx('上期')) +
                    ' · ' +
                    x!.book.file +
                    ' / ' +
                    x!.book.sheets[x!.index].name,
                )}
                groups={groups}
                base={base}
                update={(index, next) => {
                  setGroups(groups.map((g, i) => (i === index ? next : g)))
                  resetNote()
                }}
              />
              <div className="actions">
                <div className="buttons">
                  <button
                    onClick={() => (dirty ? setModal('back') : navigate(1))}
                  >
                    <ArrowLeft />
                    {tx('调整字段')}
                  </button>
                  <button onClick={() => setModal('roll')}>
                    <ArrowRightLeft />
                    {tx('沿用本期')}
                  </button>
                  <button className="bare" onClick={() => setModal('clear')}>
                    <RotateCcw />
                    {tx('重新选表')}
                  </button>
                </div>
                <div className="buttons">
                  <button onClick={() => openSave()}>
                    <Save />
                    {tx('保存规则')}
                  </button>
                  <button className="primary" onClick={() => download()}>
                    <Download />
                    {tx('导出报告')}
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
        {step === 0 && (
          <section className="demo">
            <span className="tile">
              <FileStack size={25} />
            </span>
            <div>
              {general ? (
                <>
                  <h2>{tx('用订单示例练习')}</h2>
                  <p>{tx('跟随提示，找出单价和交付状态的变化。')}</p>
                </>
              ) : (
                <>
                  <h2>{tx('第一次使用？用库存示例练习')}</h2>
                  <p>{tx('跟随提示，找出新增、移除和数量变化。')}</p>
                </>
              )}
            </div>
            <Preview general={general} />
            <div className="buttons">
              {general ? (
                <button onClick={() => loadSample()}>
                  {tx('载入订单示例')}
                </button>
              ) : (
                <>
                  <button onClick={() => loadSample()}>{tx('载入示例')}</button>
                  <button className="bare" onClick={() => loadSample(true)}>
                    {tx('试试下个月')}
                    <ChevronRight />
                  </button>
                </>
              )}
            </div>
          </section>
        )}
        <footer>
          <Version open={() => setModal('about')} />
          <span>
            {step === 0
              ? general
                ? tx('每表最多 50,000 行、30 列 · 两表合计 60 万个数据单元格')
                : tx('每表最多 10,000 行、30 列 · 支持多行表头')
              : general
                ? tx('按本次规则比较 · 关闭页面前请导出需要保留的结果')
                : tx('两期按件核对 · 关闭页面前请导出需要保留的结果')}
          </span>
        </footer>
      </main>
      {modal === 'about' && (
        <About close={() => setModal(undefined)} desktop={desktop} />
      )}
      {modal === 'switch' && (
        <Dialog
          title={
            tx('切换到') + (general ? tx('库存核对') : tx('通用核对')) + '？'
          }
          close={() => setModal(undefined)}
        >
          <p>
            {tx(
              '将保留两份文件及工作表，清除当前字段设置和复核结果。已保存的规则不会改变。需要保留结果时请先导出。',
            )}
            {draftCount > 0 ? tx('尚未提交的草稿也会清除。') : ''}
          </p>
          <div className="buttons">
            <button onClick={() => setModal(undefined)}>{tx('取消')}</button>
            <button
              className="primary"
              onClick={() => {
                navigate(0)
                practice(undefined)
                preset(undefined)
                mode(!general)
                setModal(undefined)
              }}
            >
              {tx('保留文件并切换')}
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'demo' && (
        <Dialog
          title={tx('用示例替换已选文件？')}
          close={() => setModal(undefined)}
        >
          <p>{tx('这会替换工作区中已选的文件。你的原文件不会被修改。')}</p>
          <div className="buttons">
            <button onClick={() => setModal(undefined)}>{tx('取消')}</button>
            <button
              className="primary"
              onClick={() => {
                loadSample(sample, true)
                setModal(undefined)
              }}
            >
              {tx('载入示例文件')}
            </button>
          </div>
        </Dialog>
      )}
      {keyIssues && grids && (
        <KeyReview
          issues={keyIssues}
          grids={grids}
          close={() => setKeyIssues(undefined)}
          retry={() => {
            match(
              plan.map((p, i) =>
                keyIssues.trim.includes(i)
                  ? { ...p, options: { ...p.options, trim: true } }
                  : p,
              ),
            )
          }}
        />
      )}
      {busy && (
        <Dialog title={busy} close={() => cancel.current()}>
          <div className="job18" role="status">
            <progress max={progress?.total} value={progress?.done} />
            <div className="buttons">
              <LoaderCircle className="loading" />
              {progress
                ? progress.done === progress.total
                  ? tx('正在封装工作簿')
                  : tx('已写入 ') +
                    progress.done.toLocaleString() +
                    ' / ' +
                    progress.total.toLocaleString() +
                    tx(' 行')
                : tx('正在本机处理，请稍候')}
              <button
                hidden={
                  busy === tx('正在保存核对历史') || busy === tx('正在排版 PDF')
                }
                className="push"
                onClick={() => cancel.current()}
              >
                {tx('取消')}
              </button>
            </div>
          </div>
        </Dialog>
      )}
      {modal === 'rules' && (
        <RuleLibrary
          rules={rules}
          rename={openSave}
          close={() => setModal(undefined)}
          onUse={
            step === 0
              ? (key) => {
                  setActive(key)
                  setModal(undefined)
                  resetNote()
                }
              : undefined
          }
          change={(data) => {
            setRules(data)
            if (!data.some((t) => t.name === active)) setActive('')
          }}
        />
      )}
      {modal === 'roll' && (
        <Dialog
          title={tx('将本期文件作为下次的上期？')}
          close={() => setModal(undefined)}
        >
          <p>
            {tx('将保留「')}
            {inputs[1]?.book.file}
            {tx(
              '」及当前选择的工作表。未导出的核对结果和本次人工确认会清除，请先保存所需报告。',
            )}
            {draftCount > 0 ? tx('尚未提交的草稿也会清除。') : ''}
          </p>
          <div className="buttons">
            <button onClick={() => setModal(undefined)}>{tx('取消')}</button>
            <button
              className="primary"
              onClick={() => {
                replaceBoth([{ ...inputs[1]!, ack: false }, undefined])
                setModal(undefined)
                setMessage(
                  tx('已沿用上期基准。请添加新的本期文件并核对列映射。'),
                )
              }}
            >
              {tx('确认换期')}
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'save' && (
        <Dialog
          title={rename ? tx('重命名规则') : tx('保存本次规则')}
          close={() => setModal(undefined)}
        >
          <label className="ruleName">
            {tx('规则名称')}
            <input
              value={name}
              maxLength={48}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <p>
            {tx(
              '只保留列映射，不保存本次合计和箱规。使用新名称可以保留旧版本。',
            )}
          </p>
          {saveError && <Banner>{saveError}</Banner>}
          <div className="buttons">
            <button onClick={() => setModal(undefined)}>{tx('取消')}</button>
            <button className="primary" onClick={save}>
              {tx('确认保存')}
            </button>
          </div>
        </Dialog>
      )}
      {(modal === 'clear' || modal === 'back') && (
        <Dialog title={tx('离开本次核对？')} close={() => setModal(undefined)}>
          <p>{tx('本次结果和人工确认会被清除。需要保留时，请先导出报告。')}</p>
          {draftCount > 0 && (
            <Banner>
              {tx('还有')} {draftCount}{' '}
              {tx('组未提交的草稿，离开后会丢失。草稿不会写入报告。')}
            </Banner>
          )}
          <div className="buttons">
            <button onClick={() => setModal(undefined)}>{tx('取消')}</button>
            <button
              className="primary"
              onClick={() => {
                if (modal === 'back') navigate(1)
                else {
                  preset(undefined)
                  replaceBoth([undefined, undefined])
                }
                setModal(undefined)
              }}
            >
              {tx('确认离开')}
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

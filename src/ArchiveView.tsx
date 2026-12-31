import { msg as tx, dateLocale } from './i18n'
import { useState, useEffect } from 'react'
import {
  Download,
  Trash2,
  Archive,
  FileSpreadsheet,
  History,
  ArrowUpRight,
  Search,
} from 'lucide-react'
import { Dialog } from './Results'
import {
  catalog,
  eraseBatch,
  eraseReport,
  reportFile,
  saveLayout,
  storageMessage,
  type Entry,
  type Report,
} from './archive'
import { extraColumns, colors, formats, standard, type Layout } from './layout'
import './archive.css'
type Close = { close: () => void }
export const localTime = (timestamp: number) =>
  new Date(timestamp).toLocaleString(dateLocale(), { hour12: false })
export function SaveBatch({
  close,
  save,
  count,
  protect = false,
}: {
  save: (name: string, password?: string) => void
  count: number
  protect?: boolean
} & Close) {
  const [secure, toggle] = useState(protect),
    [password, enter] = useState(''),
    [again, repeat] = useState('')
  const valid = !secure || (password.length >= 10 && password === again)
  const [name, set] = useState(tx('核对 ') + localTime(Date.now()))
  return (
    <Dialog title={tx('保存批次')} close={close}>
      <form
        className="archive22"
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim() && valid)
            save(name.trim(), secure ? password : undefined)
        }}
      >
        <label>
          {tx('批次名称')}
          <input
            autoFocus
            onFocus={(e) => e.target.select()}
            value={name}
            maxLength={60}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <div className="hint22">
          {tx('将在本机保存')} {count}{' '}
          {tx(
            '份源文件副本、规则、进度和结果。每完成一对自动保存。另存不会删除之前的副本。',
          )}
        </div>
        <label className="secure26">
          <input
            type="checkbox"
            checked={secure}
            onChange={(e) => toggle(e.target.checked)}
          />
          {tx('加密保存批次')}
        </label>
        {secure ? (
          <>
            <label>
              {tx('批次口令')}
              <input
                type="password"
                autoComplete="new-password"
                placeholder={tx('至少 10 个字符')}
                value={password}
                onChange={(e) => enter(e.target.value)}
              />
            </label>
            <label>
              {tx('再次输入口令')}
              <input
                type="password"
                autoComplete="new-password"
                value={again}
                onChange={(e) => repeat(e.target.value)}
              />
            </label>
            {again && again !== password && (
              <p role="alert">{tx('两次输入不一致。')}</p>
            )}
            <p>
              {tx(
                '名称、保存时间及任务数量可见。口令丢失无法找回。导出文件为明文，不会另存到报告历史。关闭批次即可锁定。',
              )}
            </p>
          </>
        ) : (
          <p>
            {tx(
              '未加密的批次及导出报告会留在本机，取消下载也会保留归档。共享电脑建议开启加密。',
            )}
          </p>
        )}
        <div className="buttons">
          <button type="button" onClick={close}>
            {tx('取消')}
          </button>
          <button disabled={!name.trim() || !valid} className="primary">
            <Archive />
            {tx('保存到本机')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
import { normalizeLogo } from './pdf'
export function HistoryView({
  edit,
  close,
  resume,
  detach,
  download,
}: {
  edit: (item: Report) => void
  resume: (entry: Entry) => void
  detach: (id: string) => void
  download: (file: Blob, name: string) => void
} & Close) {
  const [entries, set] = useState<Entry[]>([]),
    [reports, files] = useState<Report[]>([])
  const [query, search] = useState(''),
    [tab, switchTo] = useState(false),
    [message, say] = useState(tx('正在读取…')),
    [remove, ask] = useState<string>()
  async function refresh() {
    try {
      const [a, b] = await Promise.all([catalog('catalog'), catalog('reports')])
      set(a.sort((x, y) => y.updated - x.updated))
      files(b.sort((x, y) => y.updated - x.updated))
      say('')
    } catch (e) {
      say(storageMessage(e))
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  const [category, filter] = useState('全部')
  const list = (
    tab
      ? reports.filter((r) => !r.locked)
      : [...entries, ...reports.filter((r) => r.single || r.locked)].sort(
          (a, b) => b.updated - a.updated,
        )
  )
    .filter(
      (x) =>
        category === '全部' ||
        ('batch' in x ? (x.locked ?? x.single?.kind ?? '批量') : '批量') ===
          category,
    )
    .filter((x) =>
      [
        x.name,
        ...('batch' in x
          ? [x.batch, x.title, ...(x.single?.sources ?? [])]
          : []),
      ]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
    )
  return (
    <Dialog title={tx('历史与报告')} close={close}>
      <div className="archive22">
        <div className="tabs22">
          <button
            aria-pressed={!tab}
            onClick={() => {
              switchTo(false)
              ask(undefined)
            }}
          >
            <History />
            {tx('已存批次 ·')} {entries.length} {tx('/ 单次 ·')}{' '}
            {reports.filter((r) => r.single || r.locked).length}
          </button>
          <button
            aria-pressed={tab}
            onClick={() => {
              switchTo(true)
              ask(undefined)
            }}
          >
            <FileSpreadsheet />
            {tx('生成报告 ·')} {reports.filter((x) => !x.locked).length}
          </button>
        </div>
        <div className="histFilter23">
          {['全部', '库存', '通用', '批量'].map((k) => (
            <button
              key={k}
              aria-pressed={category === k}
              onClick={() => filter(k)}
            >
              {tx(k)}
            </button>
          ))}
        </div>
        <div className="search22">
          <Search />
          <input
            aria-label={tx('搜索历史')}
            placeholder={tx('搜索批次、报告标题或文件名')}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div className="list22">
          {list.map((x) => {
            const isFile = 'batch' in x
            return (
              <div key={x.id} className="record22">
                <div>
                  <strong>{isFile ? x.batch + ' · ' + x.title : x.name}</strong>
                  <p>
                    {isFile
                      ? x.name + ' · ' + Math.ceil(x.size / 1024) + ' KiB'
                      : x.encrypted
                        ? tx('加密批次 · 恢复时需输入批次口令')
                        : tx('已完成 ') +
                          x.stats.completed +
                          tx('　待核对 ') +
                          x.stats.waiting +
                          tx('　失败 ') +
                          x.stats.failed +
                          tx('　未配对 ') +
                          x.stats.unpaired}
                  </p>
                  <small>{localTime(x.updated)}</small>
                </div>
                {isFile && x.single && (
                  <details className="summary23">
                    <summary>{tx('核对摘要')}</summary>
                    <p>
                      {tx('变化')} {x.single.counts.changed}　{tx('新增')}{' '}
                      {x.single.counts.added}　{tx('移除')}{' '}
                      {x.single.counts.removed}　{tx('一致')}{' '}
                      {x.single.counts.same}　{tx('待确认')}{' '}
                      {x.single.counts.pending}
                    </p>
                    {x.single.sources.map((s, i) => (
                      <p key={i}>
                        {i ? tx('本期') : tx('上期')}　{s}
                      </p>
                    ))}
                  </details>
                )}
                {remove === x.id ? (
                  <div className="confirm22">
                    <span>
                      {isFile
                        ? x.locked
                          ? tx('永久删除加密任务和表格副本？')
                          : tx('永久删除报告？')
                        : tx('删除批次及源文件副本？报告单独保留。')}
                    </span>
                    <button onClick={() => ask(undefined)}>{tx('取消')}</button>
                    <button
                      onClick={async () => {
                        try {
                          if (isFile) {
                            await eraseReport(x.id)
                            window.dispatchEvent(
                              new CustomEvent('rr-erased', { detail: x.id }),
                            )
                          } else {
                            await eraseBatch(x)
                            detach(x.id)
                          }
                          ask(undefined)
                          await refresh()
                        } catch (e) {
                          say(storageMessage(e))
                        }
                      }}
                    >
                      {tx('确认删除')}
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={async () => {
                        if (!isFile) return resume(x)
                        if (x.locked) return edit(x)
                        try {
                          download(await reportFile(x.id), x.name)
                          close()
                        } catch (e) {
                          say(storageMessage(e))
                        }
                      }}
                    >
                      {isFile && x.locked ? (
                        tx('解锁编辑')
                      ) : isFile ? (
                        <>
                          <Download />
                          {tx('下载')}
                        </>
                      ) : (
                        <>
                          <ArrowUpRight />
                          {tx('恢复')}
                        </>
                      )}
                    </button>
                    <button
                      aria-label={
                        isFile && x.locked
                          ? tx('删除加密任务')
                          : isFile
                            ? tx('删除报告')
                            : tx('删除批次')
                      }
                      onClick={() => ask(x.id)}
                      className="bare"
                    >
                      <Trash2 />
                    </button>
                  </>
                )}
              </div>
            )
          })}
          {!list.length && !message && (
            <div className="blank22">
              {query
                ? tx('未找到匹配记录')
                : tab
                  ? tx('已保存批次导出后，可在这里重新下载报告。')
                  : tx('还没有记录。导入文件后，点“保存批次”即可保留进度。')}
            </div>
          )}
        </div>
        {message && <p role="alert">{message}</p>}
        <p>
          {tx(
            '仅显示主动保存的核对与报告。单次记录可查看摘要并下载完整结果。删除批次会保留独立报告，已下载的文件不受影响。',
          )}
        </p>
      </div>
    </Dialog>
  )
}
export function Templates({
  close,
  current,
  apply,
  preview,
  single = false,
}: {
  preview?: (v: Layout) => void
  single?: boolean
  current: Layout
  apply: (v: Layout) => void
} & Close) {
  const [draft, set] = useState(current),
    [items, list] = useState<Layout[]>([]),
    [note, say] = useState(''),
    [confirm, ask] = useState('')
  const clean = { ...draft, name: draft.name.trim(), title: draft.title.trim() }
  const existing = items.find((i) => i.name === clean.name)
  const change = (next: Partial<Layout>) => {
    set({ ...draft, ...next })
    say('')
    ask('')
  }
  const refresh = () =>
    catalog('templates')
      .then(list)
      .catch((e) => say(storageMessage(e)))
  useEffect(() => {
    void refresh()
  }, [])
  async function commit(remove: boolean) {
    const action = remove ? tx('确认删除') : tx('确认覆盖')
    if (existing && confirm !== action) {
      ask(action)
      return
    }
    try {
      await saveLayout(clean, remove)
      await refresh()
      ask('')
      say(
        remove
          ? tx('已删除本机模板，已保存批次仍保留原设置。')
          : tx('模板已保存在本机。'),
      )
    } catch (e) {
      say(storageMessage(e))
    }
  }
  return (
    <Dialog title={tx('报告模板')} close={close}>
      <div className="archive22">
        <label>
          {tx('套用本机模板')}
          <select
            aria-label={tx('套用本机模板')}
            value={existing?.name ?? ''}
            onChange={(e) =>
              change({
                ...standard,
                logo: undefined,
                note: '',
                ...(items.find((i) => i.name === e.target.value) ?? {}),
              })
            }
          >
            <option value="">{tx('默认样式 / 自定义')}</option>
            {items.map((i) => (
              <option key={i.name}>{i.name}</option>
            ))}
          </select>
        </label>
        <div className="fields22">
          {(
            [
              ['title', tx('报告标题')],
              ['company', tx('企业名称')],
              ['author', tx('制表人')],
              ['reviewer', tx('复核人')],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                maxLength={key === 'title' ? 40 : 60}
                value={draft[key]}
                onChange={(e) => change({ [key]: e.target.value })}
              />
            </label>
          ))}
          <label
            hidden={single}
            style={single ? { display: 'none' } : undefined}
          >
            {tx('导出格式')}
            <select
              value={draft.format}
              onChange={(e) =>
                change({ format: e.target.value as Layout['format'] })
              }
            >
              {Object.entries(formats).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tx('表头配色')}
            <select
              disabled={!single && draft.format === 'csv'}
              value={draft.color}
              onChange={(e) =>
                change({ color: e.target.value as Layout['color'] })
              }
            >
              {Object.entries(colors).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!single && (
          <details className="columns23">
            <summary>
              {tx('任务清单可选列 · 已选')}{' '}
              {Object.keys(extraColumns).length - (draft.omit?.length ?? 0)}{' '}
              {tx('项')}
            </summary>
            <div>
              {Object.entries(extraColumns).map(([k, name]) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={!draft.omit?.includes(+k)}
                    onChange={(e) =>
                      change({
                        omit: e.target.checked
                          ? draft.omit?.filter((v) => v !== +k)
                          : [...(draft.omit ?? []), +k],
                      })
                    }
                  />
                  {name}
                </label>
              ))}
            </div>
            <p>
              {tx(
                '应用于批量 Excel 与 CSV。任务、文件、异常和差异统计始终保留。',
              )}
            </p>
          </details>
        )}
        <div className="brand23">
          <label>
            {tx('企业标识')}
            <input
              aria-label={tx('企业标识')}
              type="file"
              accept="image/png,image/jpeg"
              onChange={async (e) => {
                const f = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (!f) return
                try {
                  const logo = await normalizeLogo(f)
                  set((d) => ({ ...d, logo }))
                  say('')
                } catch {
                  say(tx('请选择 1 MiB 以内的 PNG 或 JPEG 图片。'))
                }
              }}
            />
          </label>
          {draft.logo && (
            <>
              <img alt={tx('企业标识预览')} src={draft.logo} />
              <button onClick={() => change({ logo: undefined })}>
                {tx('移除标识')}
              </button>
            </>
          )}
        </div>
        <label>
          {tx('报告备注')}
          <input
            maxLength={120}
            value={draft.note ?? ''}
            onChange={(e) => change({ note: e.target.value })}
            placeholder={tx('可填写复核口径、部门或使用范围')}
          />
        </label>
        <div className="preview22">
          <div
            style={{
              background:
                draft.color === 'standard' || draft.format === 'csv'
                  ? '#163949'
                  : '#' + draft.color,
            }}
          >
            <strong>{draft.title}</strong>
            <span>{draft.company}</span>
          </div>
          <p>
            {single
              ? tx('PDF 简报 · 来源、分组统计及签署信息')
              : draft.format === 'full'
                ? tx('概览　任务清单　差异明细　未完成清单')
                : draft.format === 'brief'
                  ? tx('概览　任务清单　未完成清单')
                  : tx('仅任务清单，附企业及签署字段。CSV 不含配色。')}
          </p>
          <p>
            {tx('制表')}　{draft.author || '—'}　　 {tx('复核')}　
            {draft.reviewer || '—'}
          </p>
        </div>
        <div className="save22">
          <label>
            {tx('模板名称')}
            <input
              maxLength={40}
              placeholder={tx('选填，命名后可保存复用')}
              value={draft.name}
              onChange={(e) => change({ name: e.target.value })}
            />
          </label>
          <button
            disabled={!clean.name || !clean.title}
            onClick={() => commit(false)}
          >
            {confirm === tx('确认覆盖') ? confirm : tx('保存模板')}
          </button>
          {existing && (
            <button onClick={() => commit(true)}>
              {confirm === tx('确认删除') ? confirm : tx('删除模板')}
            </button>
          )}
        </div>
        {note && <p role="status">{note}</p>}
        <div className="buttons">
          <button
            onClick={() => change({ ...standard, logo: undefined, note: '' })}
          >
            {tx('恢复默认')}
          </button>
          {preview && (
            <button disabled={!clean.title} onClick={() => preview(clean)}>
              {tx('打印预览')}
            </button>
          )}
          <button
            className="primary"
            disabled={!clean.title}
            onClick={() => apply(clean)}
          >
            {single ? tx('导出 PDF 简报') : tx('应用到本批次')}
          </button>
        </div>
      </div>
    </Dialog>
  )
}

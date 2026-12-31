import { msg as tx, dateLocale } from './i18n'
import { LanguageSelect } from './LanguageSelect'
import { useState, useEffect } from 'react'
import {
  ArrowUpRight,
  ArchiveRestore,
  ArrowRight,
  FileSpreadsheet,
  CalendarDays,
  BookOpen,
  History,
  ShieldCheck,
  ChevronRight,
  LockKeyhole,
  FileDown,
  Trash2,
} from 'lucide-react'
import { Version } from './Start'
import { Dialog } from './Results'
import { saveBlob } from './Rules'
import { catalog, reportFile, type Entry, type Report } from './archive'
import { localTime } from './ArchiveView'
import { backup, inspectBackup, applyBackup, clearHistory } from './backup'
import type { Template } from './storage'
import { decodeLibrary, storeKey } from './library'
import './desk.css'
function Drawing({ i }: { i: number }) {
  const ink = ['#008475', '#376fb6', '#845eb5'][i]
  return (
    <svg className="drawing23" viewBox="0 0 124 85" aria-hidden="true">
      <g fill="none" stroke={ink} strokeWidth="1.6" strokeLinejoin="round">
        {i === 0 ? (
          <>
            {[
              [30, 42],
              [69, 42],
              [49.5, 12],
            ].map(([x, y]) => (
              <g key={x} transform={'translate(' + x + ',' + y + ')'}>
                <path fill="white" d="M0 10 18 1 36 10V30L18 40 0 30Z" />
                <path fill={ink} opacity=".19" d="M18 19 36 10V30L18 40Z" />
                <path d="m0 10 18 9 18-9M18 19v21M9 6l18 9v8" />
              </g>
            ))}
          </>
        ) : i === 1 ? (
          <>
            {[22, 48].map((x, k) => (
              <g
                key={x}
                transform={'translate(' + x + ',' + (k ? 26 : 8) + ')'}
              >
                <rect width="63" height="49" rx="5" fill="white" />
                <path fill={ink} opacity=".2" d="M1 1h61v12H1zM5 26h53v8H5z" />
                <path d="M0 13h63M6 21h51M6 30h51M6 39h51M26 13v35" />
              </g>
            ))}
          </>
        ) : (
          <>
            <path
              d="M22 65V19Q22 14 28 14H49L58 22H97Q102 22 102 28V65Z"
              fill="white"
            />
            {[30, 37].map((y) => (
              <rect
                key={y}
                x="31"
                y={y}
                rx="3"
                width="62"
                height="34"
                fill="white"
              />
            ))}
            <path
              fill="#ede8f7"
              d="M22 69 30 44H111L102 69Q101 73 96 73H26Q20 73 22 69Z"
            />
            <path d="M39 53H68M36 60H56" />
          </>
        )}
        <circle
          cx="99"
          cy="62"
          r="13"
          stroke="white"
          strokeWidth="2"
          fill={ink}
        />
        <path
          d="m93 62 4 4 8-9"
          stroke="white"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}
import { Templates25 } from './IndustryView'
import { Welcome } from './Help'
import type { Industry } from './industry'
export function Desk({
  tryQuote,
  pick,
  help,
  edit,
  go,
  history,
  security,
  resume,
  rules,
  active,
  select,
  practice,
  about,
  revision,
  ongoing,
}: {
  help: () => void
  tryQuote: () => void
  pick: (name: Industry) => void
  go: (i: number) => void
  history: () => void
  security: () => void
  edit: (r: Report) => void
  resume: (e: Entry) => void
  rules: Template[]
  active: string
  select: (s: string) => void
  practice: (month: boolean) => void
  about: () => void
  revision: number
  ongoing: boolean
}) {
  const [privateMode, hide] = useState(() => {
    try {
      return localStorage.getItem('rr.hideRecent') === '1'
    } catch {
      return false
    }
  })
  const [items, set] = useState<(Entry | Report)[]>([]),
    [error, say] = useState(''),
    [ruleCount, count] = useState(0),
    [reports, files] = useState(0)
  useEffect(() => {
    let valid = true
    const load = async () => {
      try {
        const [a, b] = await Promise.all([
          catalog('catalog'),
          catalog('reports'),
        ])
        if (!valid) return
        count(decodeLibrary(localStorage.getItem(storeKey) ?? '[]').length)
        files(b.filter((r) => !r.locked).length)
        set(
          [...a, ...b.filter((x) => x.single || x.locked)].sort(
            (a, b) => b.updated - a.updated,
          ),
        )
        say('')
      } catch {
        say(tx('无法读取本地历史，仍可临时核对。'))
      }
    }
    void load()
    window.addEventListener('focus', load)
    return () => {
      valid = false
      window.removeEventListener('focus', load)
    }
  }, [revision])
  return (
    <main className="shell desk23">
      <div className="deskHead23">
        <div>
          <h1>{tx('核对工作台')}</h1>
          <p>
            <CalendarDays />
            {new Date().toLocaleDateString(dateLocale(), {
              month: 'long',
              day: 'numeric',
              weekday: 'long',
            })}
            　{tx('· 已存核对')} {items.length}　{tx('报告')} {reports}　
            {tx('核对规则')} {rules.length + ruleCount}
          </p>
        </div>
        <div className="deskTools25">
          <LanguageSelect />
          <button onClick={help}>
            <BookOpen />
            {tx('帮助中心')}
          </button>
          <button onClick={security}>
            <ShieldCheck />
            {tx('备份与恢复')}
          </button>
        </div>
      </div>
      <div className="routes23">
        {[tx('库存盘点'), tx('表格对比'), tx('批量处理')].map((title, i) => (
          <button aria-label={title} key={title} onClick={() => go(i)}>
            <Drawing i={i} />
            <strong>{title}</strong>
            <span>
              {
                [
                  tx('按物料与门店核对库存'),
                  tx('匹配订单、报价或名单'),
                  tx('文件夹配对，断点续跑'),
                ][i]
              }
            </span>
            <b>
              {i === 2 ? tx('打开批次') : tx('选择表格')}
              <ArrowRight />
            </b>
          </button>
        ))}
      </div>
      <Templates25 pick={pick} />
      <div className="panes23">
        <section>
          <div className="row23">
            <h2>
              <History />
              {tx('最近核对')}
            </h2>
            {!!items.length && (
              <button
                className="bare"
                onClick={() => {
                  hide(!privateMode)
                  try {
                    localStorage.setItem(
                      'rr.hideRecent',
                      privateMode ? '0' : '1',
                    )
                  } catch {
                    say(tx('设置仅本次有效。'))
                  }
                }}
              >
                {privateMode ? tx('显示记录') : tx('隐藏记录')}
              </button>
            )}
            <button onClick={history} className="bare">
              {tx('全部历史')}
              <ChevronRight />
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          {!items.length && !error && (
            <Welcome help={help} tryQuote={ongoing ? undefined : tryQuote}>
              <div className="empty23">
                <div>
                  <FileSpreadsheet />
                </div>
                <strong>{tx('还没有保存的核对')}</strong>
                <p>{tx('在结果页点“保存到历史”，或在批量核对中保存批次。')}</p>
              </div>
            </Welcome>
          )}
          {privateMode && !!items.length && (
            <p className="private24">
              {tx('已隐藏最近核对。可在全部历史中查看。')}
            </p>
          )}
          {!privateMode &&
            items.slice(0, 4).map((x) => (
              <button
                className="recent23"
                key={x.id}
                onClick={async () => {
                  if ('stats' in x) return resume(x)
                  if (x.locked) return edit(x)
                  try {
                    saveBlob(await reportFile(x.id), x.name)
                  } catch {
                    say(tx('报告已移除或无法读取，请重新打开历史。'))
                  }
                }}
              >
                <i>
                  {'stats' in x
                    ? tx('批量')
                    : tx(x.locked ?? x.single?.kind ?? '')}
                </i>
                <span>
                  {'stats' in x ? x.name : x.title}
                  <small>
                    {localTime(x.updated)}　·　
                    {'stats' in x
                      ? x.encrypted
                        ? tx('加密批次 · 需要批次口令')
                        : tx('完成 ') +
                          x.stats.completed +
                          tx(' 对，待核对 ') +
                          x.stats.waiting +
                          tx(' 对')
                      : x.locked
                        ? tx('可编辑 · 需要任务口令')
                        : tx('待确认 ') + x.single?.counts.pending + tx(' 组')}
                  </small>
                </span>
                {'stats' in x || x.locked ? <ArchiveRestore /> : <FileDown />}
              </button>
            ))}
        </section>
        <section>
          <div className="row23">
            <h2>
              <BookOpen />
              {ongoing ? tx('当前核对') : tx('库存练习')}
            </h2>
          </div>
          {ongoing ? (
            <>
              <p>{tx('文件与操作进度仍在当前窗口。请保存需要保留的结果。')}</p>
              <button className="primary" onClick={() => go(3)}>
                {tx('返回当前任务')}
                <ArrowUpRight />
              </button>
            </>
          ) : (
            <>
              <p>
                {tx(
                  '用两个月的门店数据练习，查看库存变化，再试试拆仓和箱规复核。',
                )}
              </p>
              <select
                aria-label={tx('核对规则')}
                value={active}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">{tx('根据列名推荐')}</option>
                {rules.map((r) => (
                  <option key={r.name}>{r.name}</option>
                ))}
              </select>
              <div className="trial23">
                <button className="primary" onClick={() => practice(false)}>
                  {tx('载入示例')}
                </button>
                <button className="bare" onClick={() => practice(true)}>
                  {tx('试试下个月')}
                  <ChevronRight />
                </button>
              </div>
            </>
          )}
        </section>
      </div>
      <footer>
        <Version open={about} />
        <span>{tx('文件在本机处理 · 历史与恢复副本保存在本机')}</span>
      </footer>
    </main>
  )
}
export function BackupPanel({
  close,
  cleared,
  update,
}: {
  close: () => void
  cleared: () => void
  update: (r: Template[]) => void
}) {
  const [password, pw] = useState(''),
    [repeat, again] = useState(''),
    [message, say] = useState(''),
    [page, tab] = useState(0),
    [file, choose] = useState<File>(),
    [preview, show] = useState<Awaited<ReturnType<typeof inspectBackup>>>(),
    [busy, lock] = useState(false)
  async function submit() {
    lock(true)
    say('')
    try {
      if (page === 0) {
        if (password !== repeat) throw Error(tx('两次口令不一致。'))
        const data = await backup(password)
        saveBlob(
          data,
          tx('核表记备份_') +
            new Date().toLocaleDateString('sv-SE') +
            '.rrbackup',
        )
        say(tx('加密备份已生成，请确认已保存文件并妥善保管口令。'))
      } else if (page === 1) {
        if (!preview) {
          if (!file) return
          show(await inspectBackup(file, password))
          return
        }
        const result = await applyBackup(preview)
        if (result.rules) update(result.rules)
        say(result.warning || tx('恢复完成。历史已添加副本，原有记录保留。'))
        show(undefined)
      } else {
        if (password !== tx('清除历史')) return
        await clearHistory()
        cleared()
        say(tx('已清除本机保存的批次与报告。当前窗口的任务仍可继续。'))
      }
      pw('')
      again('')
    } catch (e) {
      say(
        e instanceof Error && /[\u4e00-\u9fff]/.test(e.message)
          ? e.message
          : tx('操作失败，请检查存储权限、可用空间与备份内容。'),
      )
    } finally {
      lock(false)
    }
  }
  return (
    <Dialog
      title={tx('备份与恢复')}
      close={() => {
        if (!busy) close()
      }}
    >
      <form
        className="archive22"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="tabs22">
          {[tx('加密备份'), tx('恢复备份'), tx('清除记录')].map((label, i) => (
            <button
              key={label}
              disabled={busy}
              type="button"
              aria-pressed={page === i}
              onClick={() => {
                tab(i)
                say('')
                show(undefined)
                pw('')
                again('')
                choose(undefined)
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="hint22">
          {
            [
              tx(
                '包含已保存批次及源文件副本、核对历史、报告、企业模板和两类规则。加密批次和可编辑任务保留独立口令。普通报告与未加密批次仍以明文保存。含新版加密批次的备份需用 RC2 或兼容新版恢复。请保留升级前的备份。丢失口令将无法恢复。',
              ),
              tx(
                '仅打开可信来源的备份。验证后先预览，再确认导入。批次和报告添加副本，模板重名会改名，相同规则跳过。',
              ),
              tx(
                '将删除所有已保存的批次、可编辑任务、源文件副本及报告。保留模板、规则、已下载文件和当前窗口任务。操作无法撤销。',
              ),
            ][page]
          }
        </div>
        {page === 1 && (
          <label>
            {tx('选择备份文件')}
            <input
              type="file"
              disabled={busy}
              accept=".rrbackup"
              onChange={(e) => {
                choose(e.target.files?.[0])
                show(undefined)
                say('')
              }}
            />
          </label>
        )}
        {!preview && (
          <label>
            {page === 2 ? tx('输入“清除历史”确认') : tx('备份口令')}
            <input
              type={page === 2 ? 'text' : 'password'}
              disabled={busy}
              required
              autoComplete="off"
              placeholder={page === 2 ? tx('清除历史') : tx('至少 10 个字符')}
              value={password}
              onChange={(e) => pw(e.target.value)}
            />
          </label>
        )}
        {page === 0 && (
          <label>
            {tx('再次输入口令')}
            <input
              type="password"
              disabled={busy}
              required
              autoComplete="off"
              value={repeat}
              onChange={(e) => again(e.target.value)}
            />
          </label>
        )}
        {preview && (
          <strong>
            {tx('验证通过')}　
            {preview.batches.length + (preview.vaults?.length ?? 0)}{' '}
            {tx('个批次 ·')}{' '}
            {preview.reports.filter((r) => !r.info.locked).length}{' '}
            {tx('份报告')}
            {preview.reports.some((r) => r.info.locked) &&
              ' · ' +
                preview.reports.filter((r) => r.info.locked).length +
                tx(' 个加密任务')}{' '}
            · {preview.templates.length} {tx('个模板 ·')}{' '}
            {preview.rules ? tx('含规则') : tx('无规则')}
          </strong>
        )}
        {message && <p role="status">{message}</p>}
        <div className="buttons">
          <button disabled={busy} type="button" onClick={close}>
            {tx('关闭窗口')}
          </button>
          <button
            className={page === 2 ? 'danger23' : 'primary'}
            disabled={
              busy ||
              (page === 1 && !file) ||
              (page === 2 && password !== tx('清除历史'))
            }
          >
            {page === 2 ? <Trash2 /> : <LockKeyhole />}
            {busy
              ? tx('正在处理…')
              : page === 0
                ? tx('生成加密备份')
                : page === 2
                  ? tx('永久清除')
                  : preview
                    ? tx('确认恢复')
                    : tx('验证备份')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

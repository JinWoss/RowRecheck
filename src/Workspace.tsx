import { msg as tx, locale } from './i18n'
import { LanguageSelect } from './LanguageSelect'
import { useLayoutEffect, useState } from 'react'
import {
  LayoutDashboard,
  History,
  Layers3,
  Boxes,
  TableProperties,
  BookMarked,
  FolderSync,
  FileDown,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  CircleHelp,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  FileSpreadsheet,
  SlidersHorizontal,
  SearchCheck,
  Check,
} from 'lucide-react'
import { Transfer } from './Transfer'
import type { Template } from './storage'
import { Dialog } from './Results'
import { saveBlob } from './Rules'
import { decodeLibrary, storeKey, type Rule } from './library'

type Props = {
  home: boolean
  dashboard: () => void
  history: () => void
  batch: boolean
  openBatch: () => void
  general: boolean
  step: number
  count: number
  switchTo: (m: boolean) => void
  change: (items: Template[]) => void
  rules: () => void
  busy: boolean
  resume?: () => void
}
function downloadTemplate(general: boolean) {
  const columns = general
    ? tx('订单号,行号,商品,单价,数量,交付状态')
    : tx('物料号,门店,仓位,数量,单位')
  saveBlob(
    new Blob(['\ufeff' + columns + '\r\n'], { type: 'text/csv;charset=utf-8' }),
    tx('核表记_') + (general ? tx('通用') : tx('库存')) + tx('字段模板.csv'),
  )
}
function RuleIndex({ close }: { close: () => void }) {
  const [items] = useState<Rule[] | null>(() => {
    try {
      return decodeLibrary(localStorage.getItem(storeKey) ?? '[]')
    } catch {
      return null
    }
  })
  return (
    <Dialog title={tx('通用规则库')} close={close}>
      <p>
        {items
          ? tx('在确认字段时可以套用、保存、导入和删除规则。')
          : tx('无法读取本地规则，请检查存储权限。')}
      </p>
      {items?.length ? (
        <>
          {items.map((x) => (
            <details key={x.name} className="indexEntry">
              <summary>
                {x.name} · {x.fields.length} {tx('列')}
              </summary>
              {x.fields.map((f) => (
                <div key={f.left}>
                  {f.role === 'key' ? tx('匹配') : tx('对比')}　{f.left} →{' '}
                  {f.right}
                </div>
              ))}
            </details>
          ))}
          <button
            onClick={() =>
              saveBlob(
                new Blob([JSON.stringify(items)], { type: 'application/json' }),
                tx('核表记_通用规则.json'),
              )
            }
          >
            {tx('下载全部通用规则')}
          </button>
        </>
      ) : items ? (
        <p className="indexEntry">
          {tx('还没有通用规则。先选择两份文件，在字段页保存第一次设置。')}
        </p>
      ) : null}
    </Dialog>
  )
}
import { Help } from './Help'
function Guide({
  manual,
  general,
  close,
  resume,
}: {
  manual: () => void
  general: boolean
  close: () => void
  resume?: () => void
}) {
  return (
    <Dialog
      title={general ? tx('通用核对指南') : tx('库存核对指南')}
      close={close}
    >
      <div className="guide17">
        <button onClick={manual}>{tx('打开帮助中心')}</button>
        <h3>
          <FileSpreadsheet />
          {tx('选择文件')}
        </h3>
        <p>
          {tx(
            '将较早的表放在左边，新表放在右边。数据在同一个工作簿时，导入一次即可从另一侧选择不同的工作表。请在预览中核实表头行。',
          )}
        </p>
        <h3>
          <SlidersHorizontal />
          {tx('确认字段')}
        </h3>
        <p>
          {general
            ? tx(
                '匹配字段用来定位同一条记录，例如订单号和行号。点击列规则可设置金额精度、容差或日期。缺少匹配字段时，请先调整映射。',
              )
            : tx(
                '物料号和门店共同定位一组库存。编号建议存为文本以保留前导零。箱规与分仓依据需要人工核实。',
              )}
        </p>
        <h3>
          <SearchCheck />
          {tx('复核与导出')}
        </h3>
        <p>
          {tx(
            '开启“只看差异”可以排除一致记录。待确认项需要人工核实。导出报告包含所有分组，筛选不会影响导出。退出前请保存报告。',
          )}
        </p>
        <details className="indexEntry">
          <summary>{tx('如何恢复批量任务？')}</summary>
          <p>
            {tx(
              '批量核对中先点“保存批次”。每完成一对会自动保存，重新打开后在“历史与报告”中恢复。中断的一对从头核对。已保存的源文件是独立副本，原表更新后请手动替换。批次和生成的报告分别保留，清理应用数据可能丢失。',
            )}
          </p>
        </details>
        <details className="indexEntry">
          <summary>{tx('如何选择核对方式？')}</summary>
          <p>
            {tx(
              '库存核对适合比较物料在各门店的件数，支持仓位和箱规复核。订单、报价、名单可用通用核对，自选匹配字段和对比列。',
            )}
          </p>
          <p>
            {tx(
              '首次使用，在选表页载入示例可跟随提示练习。导入自己的文件后，引导自动结束。',
            )}
          </p>
        </details>
        <details className="indexEntry">
          <summary>{tx('表头、合计或文件读取有问题？')}</summary>
          <p>
            {tx(
              '在预览中检查表头位置和行数。遇到表尾合计，核实后点“排除表尾”，也可手动填写最后一条明细的行号。中间小计需要自行处理。',
            )}
          </p>
          <p>
            {tx(
              '不要选以 ~$ 开头的临时文件。遇到旧格式、加密文件或网页，请在源系统重新导出普通 XLSX 或 CSV UTF-8。',
            )}
          </p>
        </details>
        {resume && (
          <button
            className="primary resume20"
            onClick={() => {
              close()
              resume()
            }}
          >
            {tx('继续示例引导')}
          </button>
        )}
        <div className="shortcuts">
          <kbd>F1</kbd>
          {tx('指南')}　<kbd>Ctrl</kbd> + <kbd>F</kbd>
          {tx('查找结果')}　<kbd>Esc</kbd>
          {tx('关闭弹窗')}
        </div>
      </div>
    </Dialog>
  )
}
export function Workspace({
  home,
  dashboard,
  history,
  batch,
  openBatch,
  general,
  step,
  count,
  switchTo,
  rules,
  change,
  busy,
  resume,
}: Props) {
  const [mini, setMini] = useState(() => {
    try {
      return localStorage.getItem('rr.nav') === 'mini'
    } catch {
      return false
    }
  })
  const [panel, show] = useState('')
  useLayoutEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (busy || document.querySelector('dialog[open]')) return
      if (e.key === 'F1') {
        e.preventDefault()
        show('help')
      }
      if (
        step === 2 &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'f'
      ) {
        const input = document.querySelector<HTMLInputElement>(
          '.search input,.gtools input',
        )
        if (input) {
          e.preventDefault()
          input.focus()
          input.select()
        }
      }
    }
    document.addEventListener('keydown', handle)
    return () => document.removeEventListener('keydown', handle)
  }, [busy, step])
  const ruleLabel = general
    ? tx('通用规则库')
    : tx('我的规则') + (count ? ' · ' + count : '')
  const collapse = mini ? tx('展开侧栏') : tx('收起侧栏')
  return (
    <>
      <nav aria-label={tx('工作区')} className={'rail' + (mini ? ' mini' : '')}>
        <div className="identity">
          <svg
            aria-hidden
            width="38"
            height="38"
            viewBox="0 0 36 36"
            fill="none"
          >
            <defs>
              <linearGradient id="mark20" x1="0" x2="0.85" y1="0" y2="1">
                <stop stopColor="#20b99b" />
                <stop offset="1" stopColor="#007467" />
              </linearGradient>
            </defs>
            <rect width="36" height="36" rx="9" fill="url(#mark20)" />
            <path
              d="M0 24Q15 30 36 11V27Q36 36 27 36H9Q0 36 0 27Z"
              fill="#00554e"
              opacity=".24"
            />
            <path
              d="M8 10h20M8 17h10M8 24h6"
              stroke="white"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="m17 23 4.5 4.5 8-11"
              stroke="#dbffce"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>
            {tx('核表记')}
            {locale() === 'zh' && <small>RowRecheck</small>}
          </span>
        </div>
        <div className="railGroup">
          <h2>{tx('工作区')}</h2>
          <button
            aria-label={tx('工作台')}
            title={tx('工作台')}
            disabled={busy}
            aria-pressed={home}
            onClick={dashboard}
          >
            <LayoutDashboard />
            <span>{tx('工作台')}</span>
          </button>
          {[tx('库存核对'), tx('通用核对')].map((s, i) => (
            <button
              aria-label={s}
              title={s}
              key={s}
              disabled={busy}
              aria-pressed={!home && !batch && general === !!i}
              onClick={() => switchTo(!!i)}
            >
              {i ? <TableProperties /> : <Boxes />}
              <span>{s}</span>
            </button>
          ))}
          <button
            aria-label={tx('批量核对')}
            title={tx('批量核对')}
            disabled={busy}
            aria-pressed={batch}
            onClick={openBatch}
          >
            <Layers3 />
            <span>{tx('批量核对')}</span>
          </button>
        </div>
        <div className="railGroup tools17">
          <h2>{tx('工具')}</h2>
          <button
            title={tx('核对历史')}
            aria-label={tx('核对历史')}
            disabled={busy}
            onClick={history}
          >
            <History />
            <span>{tx('核对历史')}</span>
          </button>
          <button
            title={ruleLabel}
            aria-label={ruleLabel}
            onClick={() => (general ? show('library') : rules())}
          >
            <BookMarked />
            <span>{ruleLabel}</span>
          </button>
          <button
            title={tx('下载字段模板')}
            aria-label={tx('下载字段模板')}
            onClick={() => downloadTemplate(general)}
          >
            <FileDown />
            <span>{tx('下载字段模板')}</span>
          </button>
          <button
            title={tx('规则迁移')}
            aria-label={tx('规则迁移')}
            onClick={() => show('transfer')}
          >
            <FolderSync />
            <span>{tx('规则迁移')}</span>
          </button>
        </div>
        <div className="railBottom">
          {!home && <LanguageSelect disabled={busy} />}
          <button
            title={tx('使用指南 · F1')}
            aria-label={tx('使用指南')}
            onClick={() => show('help')}
          >
            <CircleHelp />
            <span>{tx('使用指南')}</span>
            <kbd>F1</kbd>
          </button>
          <button
            className="shrink"
            title={collapse}
            aria-label={collapse}
            onClick={() => {
              setMini(!mini)
              try {
                localStorage.setItem('rr.nav', mini ? 'wide' : 'mini')
              } catch {
                /* current session only */
              }
            }}
          >
            {mini ? <PanelLeftOpen /> : <PanelLeftClose />}
            <span>{collapse}</span>
          </button>
          <div className="railInfo" title={tx('文件仅在本机处理')}>
            <ShieldCheck />
            <span>{tx('文件仅在本机处理')}</span>
          </div>
        </div>
      </nav>
      {panel === 'transfer' && (
        <Transfer change={change} close={() => show('')} />
      )}
      {panel === 'library' && <RuleIndex close={() => show('')} />}
      {panel === 'manual' && <Help close={() => show('')} />}
      {panel === 'help' && batch && (
        <Dialog title={tx('批量核对指南')} close={() => show('')}>
          <div className="guide17">
            <button onClick={() => show('manual')}>{tx('打开帮助中心')}</button>
            <h3>{tx('先检查文件配对')}</h3>
            <p>
              {tx(
                '批量添加带上期、本期或年月的文件，如“上海_上期.xlsx”和“上海_本期.xlsx”。同名文件可分两次从上期、本期入口添加。选择文件夹可同时导入子目录，保留门店层级。配对使用目录和文件名，不会读取文件中的日期。请核实两侧，必要时在设置里互换期别。',
              )}
            </p>
            <h3>{tx('选择规则并运行')}</h3>
            <p>
              {tx(
                '统一规则可选已保存的通用或库存规则。点“载入规则”可临时使用单类备份，只有一条规则时会直接选中。通用推荐仅识别常见编号，按同名列对比。多工作表需在任务设置指定表名。可逐对修改规则及范围。',
              )}
            </p>
            <h3>{tx('处理失败并导出')}</h3>
            <p>
              {tx(
                '在失败任务中修改设置或替换单个文件后，点“重试失败项”。成功结果保留。待确认属于业务问题，请按报告中的源行回查。汇总含未完成任务，切换工作区保留本批次，临时批次关闭窗口后清除。需要跨次恢复时，先点“保存批次”。',
              )}
            </p>
          </div>
        </Dialog>
      )}
      {panel === 'help' && !batch && (
        <Guide
          manual={() => show('manual')}
          resume={resume}
          general={general}
          close={() => show('')}
        />
      )}
    </>
  )
}
export function Jump({
  page,
  total,
  go,
}: {
  page: number
  total: number
  go: (n: number) => void
}) {
  if (total <= 5)
    return (
      <span>
        {page + 1} / {total}
      </span>
    )
  return (
    <form
      className="jump18"
      key={page}
      onSubmit={(e) => {
        e.preventDefault()
        const value = Number(new FormData(e.currentTarget).get('page'))
        if (Number.isInteger(value) && value >= 1 && value <= total)
          go(value - 1)
      }}
    >
      <input
        aria-label={tx('跳转页码')}
        type="number"
        name="page"
        defaultValue={page + 1}
        min="1"
        max={total}
        required
      />{' '}
      / {total} {tx('页')}
      <button className="bare">{tx('跳转')}</button>
    </form>
  )
}
export function ReviewControls({
  index,
  total,
  go,
}: {
  index: number
  total: number
  go: (n: number) => void
}) {
  return (
    <div className="traverse">
      <button disabled={index <= 0} onClick={() => go(index - 1)}>
        <ChevronLeft />
        {tx('上一组')}
      </button>
      <span>
        {index + 1} / {total}
      </span>
      <button
        disabled={index < 0 || index + 1 >= total}
        onClick={() => go(index + 1)}
      >
        {tx('下一组')}
        <ChevronRight />
      </button>
    </div>
  )
}
export function FocusChanges({
  active,
  change,
}: {
  active: boolean
  change: () => void
}) {
  return (
    <button
      className="focusChanges"
      aria-label={tx('只看差异')}
      aria-pressed={active}
      onClick={change}
    >
      {active ? <Check /> : <ArrowRight />}
      {tx('只看差异')}
    </button>
  )
}

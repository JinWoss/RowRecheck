import { msg as tx } from './i18n'
import { useState } from 'react'
import {
  ShoppingCart,
  ReceiptText,
  PackageCheck,
  ChevronRight,
  Download,
} from 'lucide-react'
import { industries, specs, industryPlan, type Industry } from './industry'
import { Dialog } from './Results'
import { saveBlob } from './Rules'
import type { Pair, Plan } from './general'
const icons = [ShoppingCart, ReceiptText, PackageCheck]
export function Templates25({ pick }: { pick: (name: Industry) => void }) {
  return (
    <section className="industries25" aria-label={tx('行业模板')}>
      <h2>{tx('行业模板')}</h2>
      {industries.map((name, i) => {
        const Icon = icons[i]
        return (
          <button
            key={name}
            aria-label={tx(name) + tx('模板')}
            onClick={() => pick(name)}
          >
            <Icon />
            <span>
              {tx(name)}
              <small>{tx(specs[name].description)}</small>
            </span>
            <ChevronRight />
          </button>
        )
      })}
    </section>
  )
}
export function IndustryDialog({
  name,
  occupied,
  close,
  start,
}: {
  name: Industry
  occupied: boolean
  close: () => void
  start: (sample: boolean) => void
}) {
  const s = specs[name]
  const [replace, allow] = useState(false)
  return (
    <Dialog title={tx(name) + tx('模板')} close={close}>
      <div className="industry25">
        <p>
          {tx('匹配字段')}　<strong>{tx(s.description)}</strong>
        </p>
        <p>{tx(s.tip)}</p>
        <div>
          {s.columns.map(tx).map((v) => (
            <span key={v}>{v}</span>
          ))}
        </div>
        <button
          className="bare"
          onClick={() =>
            saveBlob(
              new Blob(['\uFEFF' + s.columns.map(tx).join(',') + '\r\n'], {
                type: 'text/csv;charset=utf-8',
              }),
              tx('核表记_') + tx(name) + tx('空表.csv'),
            )
          }
        >
          <Download size={16} />
          {tx('下载空白 CSV')}
        </button>
        <p>
          {tx(
            '编号含前导零时，请在 Excel 中按文本录入并另存为 XLSX。选择自己的文件后，仍可逐列调整。',
          )}
        </p>
        {occupied && (
          <label>
            <input
              type="checkbox"
              checked={replace}
              onChange={(e) => allow(e.target.checked)}
            />
            {tx('结束当前单次任务，放弃未保存的更改')}
          </label>
        )}
        <div className="buttons">
          <button disabled={occupied && !replace} onClick={() => start(true)}>
            {tx('用示例练习')}
          </button>
          <button
            className="primary"
            disabled={occupied && !replace}
            onClick={() => start(false)}
          >
            {tx('选择自己的文件')}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
export function ApplyIndustry({
  grids,
  change,
}: {
  grids: Pair
  change: (p: Plan) => void
}) {
  const [status, tell] = useState('')
  return (
    <div className="apply25">
      <select
        aria-label={tx('套用行业模板')}
        value=""
        onChange={(e) => {
          const name = e.target.value as Industry
          if (!name) return
          try {
            change(industryPlan(grids, name))
            tell(tx('已套用') + tx(name) + tx('。') + tx(specs[name].tip))
          } catch (e) {
            tell(tx('未改变字段。') + (e as Error).message)
          }
        }}
      >
        <option value="">{tx('套用行业模板')}</option>
        {industries.map((n) => (
          <option key={n} value={n}>
            {tx(n)}
          </option>
        ))}
      </select>
      {status && <span role="status">{status}</span>}
    </div>
  )
}

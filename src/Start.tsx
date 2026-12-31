import { msg as tx } from './i18n'
import {
  ArrowRight,
  CircleCheck,
  Compass,
  X,
  HardDrive,
  KeyRound,
  Monitor,
} from 'lucide-react'
import { Dialog } from './Results'
import { version } from '../package.json'

export function About({
  close,
  desktop,
}: {
  close: () => void
  desktop: boolean
}) {
  return (
    <Dialog title={tx('关于核表记')} close={close}>
      <div className="about20">
        <div className="aboutHead">
          <CircleCheck />
          <div>
            <strong>{tx('核表记 · RowRecheck')}</strong>
            <div>
              {desktop ? tx('Windows x64 桌面版') : tx('浏览器版')}　v{version}
              　{tx('· 本地试用')}
            </div>
          </div>
        </div>
        <h3>
          <Monitor />
          {tx('本版更新')}
        </h3>
        <p>
          {tx(
            '新增采购报价、财务对账和订单模板，支持单次任务加密自动保存。批量通用 CSV 每份最多 10 万行，可按 F1 进入指南查看限制。',
          )}
        </p>
        <h3>
          <HardDrive />
          {tx('文件与复核记录')}
        </h3>
        <p>
          {tx(
            '核对在本机完成。原表不会被改写。单次核对可保存摘要及 Excel 报告，或单独加密保存可编辑任务。临时批次关闭后无法恢复。选择“保存批次”会在本机保留源文件副本、结果及后续生成的报告。可在“历史与报告”中分别删除。',
          )}
        </p>
        <h3>
          <KeyRound />
          {tx('规则备份')}
        </h3>
        <p>
          {tx('规则保存在')}
          {desktop
            ? tx('当前 Windows 账户的桌面版配置中，卸载后保留')
            : tx('当前浏览器的本地存储中，清理站点数据可能丢失')}
          {tx('。换设备或升级前，请通过侧栏“规则迁移”备份。')}
        </p>
      </div>
    </Dialog>
  )
}
export function Version({ open }: { open: () => void }) {
  return (
    <button
      className="version20"
      aria-label={tx('关于核表记')}
      title={tx('版本信息与本地存储说明')}
      onClick={open}
    >
      {tx('核表记 v')}
      {version}
      <span>{tx('关于')}</span>
    </button>
  )
}
export function Preview({ general }: { general: boolean }) {
  return (
    <div className="preview20" aria-label={tx('示例变化预览')}>
      <span>{general ? tx('单价') : tx('北京 · M1')}</span>
      <s>{general ? '28.50' : tx('10 件')}</s>
      <ArrowRight size={15} />
      <b>{general ? '29.00' : tx('11 件')}</b>
    </div>
  )
}
export function Coach({
  general,
  month,
  step,
  total,
  pending,
  hide,
}: {
  general: boolean
  month: boolean
  step: number
  total: number
  pending: number
  hide: () => void
}) {
  const title = [tx('先检查两份表'), tx('核实匹配字段'), tx('查看核对结果')][
    step
  ]
  const tip =
    step === 0
      ? tx('左右分别是上期和本期。检查表头与数据范围，再点“确认字段”。')
      : step === 1
        ? (general
            ? tx('用订单号和行号定位明细，对比单价和数量。')
            : tx('用物料号和门店定位库存，检查数量和单位。')) +
          tx('确认后点“开始核对”。')
        : tx('共 ') +
          total +
          tx(' 组，') +
          (pending
            ? pending +
              tx(' 组待确认。') +
              (month
                ? tx('请核实拆仓和箱规，再导出报告。')
                : tx('请核对重复项与异常值。'))
            : general
              ? tx('点“查看对照”核实原值，再导出报告。')
              : tx('点“只看差异”检查变化，再导出报告。'))
  return (
    <section className="coach20" aria-label={tx('示例引导')}>
      <Compass aria-hidden="true" />
      <strong>
        {tx('练习')} {step + 1}/3　{title}
      </strong>
      <span aria-live="polite">{tip}</span>
      <button
        className="bare"
        aria-label={tx('隐藏引导')}
        title={tx('隐藏引导，可从使用指南恢复')}
        onClick={hide}
      >
        <X size={16} />
      </button>
    </section>
  )
}

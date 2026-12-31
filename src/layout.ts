import { msg as tx } from './i18n'
export const formats = {
  get full() {
    return tx('Excel · 完整明细')
  },
  get brief() {
    return tx('Excel · 汇总简报')
  },
  get csv() {
    return tx('CSV · 任务清单')
  },
}
export const colors = {
  get standard() {
    return tx('默认分色')
  },
  '087365': tx('松石绿'),
  '214B78': tx('深海蓝'),
  '6A4780': tx('葡萄紫'),
}
export type Layout = {
  name: string
  title: string
  omit?: number[]
  logo?: string
  note?: string
  company: string
  author: string
  reviewer: string
  format: keyof typeof formats
  color: keyof typeof colors
}
export const extraColumns: Record<number, string> = {
  get 5() {
    return tx('规则')
  },
  get 11() {
    return tx('一致')
  },
  get 12() {
    return tx('共同匹配')
  },
  get 13() {
    return tx('上期范围')
  },
  get 14() {
    return tx('本期范围')
  },
  get 15() {
    return tx('映射及比较设置')
  },
  get 17() {
    return tx('配对方式')
  },
  get 18() {
    return tx('执行次数')
  },
}
export const standard: Layout = {
  omit: [],
  name: '',
  get title() {
    return tx('核表记 · 批量核对')
  },
  company: '',
  author: '',
  reviewer: '',
  format: 'full',
  color: 'standard',
}
export function csvCell(value: unknown) {
  const s = String(value ?? '')
  return (
    '"' +
    (/^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]|^[ \p{Cf}]*[\t\r\n]/u.test(s)
      ? "'"
      : '') +
    s.replaceAll('"', '""') +
    '"'
  )
}

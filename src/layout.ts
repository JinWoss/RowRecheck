export const formats = {
  full: 'Excel · 完整明细',
  brief: 'Excel · 汇总简报',
  csv: 'CSV · 任务清单',
}
export const colors = {
  standard: '默认分色',
  '087365': '松石绿',
  '214B78': '深海蓝',
  '6A4780': '葡萄紫',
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
  5: '规则',
  11: '一致',
  12: '共同匹配',
  13: '上期范围',
  14: '本期范围',
  15: '映射及比较设置',
  17: '配对方式',
  18: '执行次数',
}
export const standard: Layout = {
  omit: [],
  name: '',
  title: '核表记 · 批量核对',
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

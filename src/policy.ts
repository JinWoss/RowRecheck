import { msg as tx } from './i18n'
// Invisible format controls in identifiers can create spurious added/removed pairs.
export const unsafeKey = /[\p{Cc}\p{Cf}\u034f\u2028\u2029]/u
export type Options = {
  kind?: 'text' | 'number' | 'date'
  digits?: number
  tolerance?: string
  required?: boolean
  trim?: boolean
  fold?: boolean
  width?: boolean
}
export function clean(s: string, o?: Options) {
  if (o?.width)
    s = s
      .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))
      .replace(/\u3000/g, ' ')
  if (o?.trim) s = s.trim()
  return o?.fold ? s.toLowerCase() : s
}
export function validateOptions(o: Options, key: boolean) {
  if (
    !o ||
    typeof o !== 'object' ||
    Array.isArray(o) ||
    Object.keys(o).some(
      (k) =>
        ![
          'kind',
          'digits',
          'tolerance',
          'trim',
          'fold',
          'width',
          'required',
        ].includes(k),
    ) ||
    [o.trim, o.fold, o.width, o.required].some(
      (x) => x !== undefined && typeof x !== 'boolean',
    ) ||
    !['text', 'number', 'date'].includes(o.kind ?? 'text') ||
    (key && o.kind && o.kind !== 'text')
  )
    return tx('无效字段设置')
  if (
    o.digits !== undefined &&
    (!Number.isInteger(o.digits) ||
      o.digits < 0 ||
      o.digits > 12 ||
      o.kind !== 'number')
  )
    return tx('保留位数只能为 0 至 12')
  if (
    o.tolerance !== undefined &&
    (o.kind !== 'number' ||
      typeof o.tolerance !== 'string' ||
      !/^\d{1,30}(?:\.\d{1,18})?$/.test(o.tolerance))
  )
    return tx('容差须为非负数，最多 18 位小数')
  return ''
}
export function describe(o?: Options) {
  const parts = [
    o?.kind === 'number'
      ? tx('数字 · ') +
        (o.digits == null ? tx('不舍入') : o.digits + tx(' 位小数')) +
        tx(' · 容差 ') +
        (o.tolerance ?? '0')
      : o?.kind === 'date'
        ? tx('日期 · 忽略时分秒')
        : tx('文本'),
    o?.required && tx('空值待确认'),
    o?.trim && tx('去首尾空格'),
    o?.width && tx('全角转半角'),
    o?.fold && tx('忽略大小写'),
  ].filter(Boolean)
  return parts.join(' · ')
}
// Fixed scale prevents binary float drift at the tolerance boundary.
function decimal(s: string, digits?: number) {
  if (
    s.length > 90 ||
    !/^[-+]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,18})?$/.test(s)
  )
    return undefined
  const [whole, fraction = ''] = s
    .replace(/^[-+]/, '')
    .replaceAll(',', '')
    .split('.')
  let n = BigInt(whole + fraction.padEnd(18, '0'))
  if (digits !== undefined) {
    const step = 10n ** BigInt(18 - digits)
    n = ((n + step / 2n) / step) * step
  }
  return s.startsWith('-') ? -n : n
}
function dateValue(s: string) {
  const date = s.match(
    /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?Z?)?$/,
  )
  const simple =
    s.match(/^(\d{4})(\d{2})(\d{2})$/) ||
    s.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/)
  if (!date && !simple) return
  const [y, m, d] = (date ? [date[1], date[3], date[4]] : simple!.slice(1)).map(
    Number,
  )
  if (
    y < 1000 ||
    m < 1 ||
    m > 12 ||
    d < 1 ||
    d > new Date(Date.UTC(y, m, 0)).getUTCDate()
  )
    return
  return y * 10000 + m * 100 + d
}
export function judge(a: string, b: string, o?: Options) {
  const x = clean(a, o),
    y = clean(b, o)
  if (o?.required && (!x.trim() || !y.trim()))
    return {
      issue:
        (!x.trim() ? tx('上期') : '') +
        (!y.trim() ? tx('本期') : '') +
        tx('为空'),
    }
  const convert = (s: string) =>
    s === ''
      ? ''
      : o?.kind === 'number'
        ? decimal(s, o.digits)
        : o?.kind === 'date'
          ? dateValue(s)
          : s
  const l = convert(x),
    r = convert(y)
  const problem = o?.kind === 'number' ? tx('数字格式无效') : tx('日期格式无效')
  if (l === undefined || r === undefined)
    return {
      issue:
        (l === undefined ? tx('上期') : '') +
        (r === undefined ? tx('本期') : '') +
        problem,
    }
  const equal =
    typeof l === 'bigint' && typeof r === 'bigint'
      ? (l > r ? l - r : r - l) <= decimal(o?.tolerance ?? '0')!
      : l === r
  return { equal }
}

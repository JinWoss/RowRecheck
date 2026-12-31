import { locale, msg as tx } from './i18n'
import sep from '../samples/09.csv?raw'
import oct from '../samples/10.csv?raw'
import nov from '../samples/11.csv?raw'
import { parseCSV } from './csv'
import before from '../samples/orders-before.csv?raw'
import after from '../samples/orders-after.csv?raw'
import enBefore from '../samples/us-orders-previous.csv?raw'
import enAfter from '../samples/us-orders-current.csv?raw'
import enSep from '../samples/uk-stock-09.csv?raw'
import enOct from '../samples/uk-stock-10.csv?raw'
import enNov from '../samples/uk-stock-11.csv?raw'
export function orders() {
  return (locale() === 'en' ? [enBefore, enAfter] : [before, after]).map(
    (raw, i) => ({
      file: i ? tx('订单_本期.csv') : tx('订单_上期.csv'),
      sheets: [parseCSV(raw)],
    }),
  )
}
export function demo(next: boolean) {
  return (
    locale() === 'en'
      ? next
        ? [enOct, enNov]
        : [enSep, enOct]
      : next
        ? [oct, nov]
        : [sep, oct]
  ).map((raw, i) => ({
    file:
      tx('示例_库存_') +
      String((next ? 10 : 9) + i).padStart(2, '0') +
      tx('月.csv'),
    sheets: [parseCSV(raw)],
  }))
}

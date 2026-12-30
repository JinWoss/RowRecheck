import sep from '../samples/09.csv?raw'
import oct from '../samples/10.csv?raw'
import nov from '../samples/11.csv?raw'
import { parseCSV } from './csv'
import before from '../samples/orders-before.csv?raw'
import after from '../samples/orders-after.csv?raw'
export function orders() {
  return [before, after].map((raw, i) => ({
    file: i ? '订单_本期.csv' : '订单_上期.csv',
    sheets: [parseCSV(raw)],
  }))
}
export function demo(next: boolean) {
  return (next ? [oct, nov] : [sep, oct]).map((raw, i) => ({
    file:
      '示例_库存_' + String((next ? 10 : 9) + i).padStart(2, '0') + '月.csv',
    sheets: [parseCSV(raw)],
  }))
}

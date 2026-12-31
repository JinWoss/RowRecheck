import { msg as tx } from './i18n'
import type { Layout } from './layout'
import { processPair } from './batchEngine'
import { batchReport } from './batchReport'
import type { ReportRow, TaskRow } from './batch'
export type BatchRequest =
  { row: TaskRow } | { rows: ReportRow[]; layout?: Layout }
export async function batchRequest(data: BatchRequest) {
  const meta: [string[], string[]] = [[], []]
  try {
    if ('row' in data)
      self.postMessage({ out: await processPair(data.row, meta), meta })
    else {
      const file = await batchReport(data.rows, data.layout)
      self.postMessage({ file }, { transfer: [file] })
    }
  } catch (err) {
    self.postMessage({
      error: err instanceof Error ? err.message : tx('处理失败。'),
      meta,
    })
  }
}

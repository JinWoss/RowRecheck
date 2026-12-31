import { msg as tx, setWorkerLocale } from './i18n'
import {
  BadKeys,
  iterateRows,
  type Plan,
  type Pair,
  type Result,
} from './general'
import { packResults, unpack, readResults } from './compact'
import { batchRequest, type BatchRequest } from './batchWorker'
import { markBook } from './mark'
import { readBook, report, generalReport } from './files'
import { compare, type Grid, type Mapping, type Group } from './engine'

export type Task =
  | {
      op: 'mark'
      raw: Blob
      sheet: string
      side: 0 | 1
      grids: Pair
      plan: Plan
      rows: Result[]
    }
  | { op: 'match'; grids: Pair; plan: Plan }
  | {
      op: 'generalReport'
      grids: Pair
      plan: Plan
      rows: Result[]
      sources: string[]
    }
  | { op: 'read'; file: string; buffer: ArrayBuffer }
  | { op: 'compare'; grids: [Grid, Grid]; maps: [Mapping, Mapping] }
  | { op: 'export'; groups: Group[]; sources: string[] }
type Snapshot = {
  grids: Pair
  plan: Plan
  compact: ReturnType<typeof packResults>
}
let snapshot: Snapshot | undefined
type ExportTask = Extract<Task, { op: 'generalReport' | 'mark' }>
type Reduced<T> = T extends unknown
  ? Omit<T, keyof Snapshot | 'rows'> & { cached: true }
  : never
self.onmessage = async ({
  data: request,
}: MessageEvent<Task | Reduced<ExportTask> | BatchRequest>) => {
  setWorkerLocale((request as { lang?: string }).lang)
  try {
    if ('row' in request || ('rows' in request && !('op' in request)))
      return await batchRequest(request)
    if ('cached' in request && !snapshot)
      throw Error(tx('核对结果已过期，请重新核对。'))
    if ('cached' in request) {
      const { compact, grids, plan } = snapshot!
      snapshot = undefined
      const value =
        request.op === 'mark'
          ? await markBook(
              await request.raw.arrayBuffer(),
              request.sheet,
              request.side,
              grids,
              plan,
              readResults(compact, grids, plan),
            )
          : await generalReport(
              grids,
              plan,
              () => unpack(compact, grids, plan),
              request.sources,
              (done, total) => self.postMessage({ progress: { done, total } }),
            )
      self.postMessage({ value }, { transfer: [value] })
      return
    }
    const data: Task = request
    switch (data.op) {
      case 'match': {
        const { grids, plan } = data
        const capacity = grids[0].rows.length + grids[1].rows.length
        const seq = iterateRows(grids, plan)
        if (capacity >= 10000) {
          const compact = packResults(seq, capacity)
          snapshot = { grids, plan, compact }
          const buffer = compact.buffer.slice(0)
          self.postMessage(
            { compact: { buffer, special: compact.special } },
            { transfer: [buffer] },
          )
        } else self.postMessage({ value: Array.from(seq) })
        break
      }
      case 'mark':
      case 'generalReport': {
        const value =
          data.op === 'mark'
            ? await markBook(
                await data.raw.arrayBuffer(),
                data.sheet,
                data.side,
                data.grids,
                data.plan,
                data.rows,
              )
            : await generalReport(
                data.grids,
                data.plan,
                data.rows,
                data.sources,
                (done, total) =>
                  self.postMessage({ progress: { done, total } }),
              )
        self.postMessage({ value }, { transfer: [value] })
        break
      }
      case 'read':
        self.postMessage({ value: await readBook(data.file, data.buffer) })
        break
      case 'compare':
        self.postMessage({
          value: compare(data.grids[0], data.grids[1], ...data.maps),
        })
        break
      case 'export':
        self.postMessage({ value: await report(data.groups, data.sources) })
        break
    }
  } catch (err) {
    self.postMessage({
      issues: err instanceof BadKeys ? err.issues : undefined,
      error: err instanceof Error ? err.message : tx('处理失败，请检查文件。'),
    })
  }
}

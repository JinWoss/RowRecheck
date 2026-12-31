import { msg as tx } from './i18n'
import { useState } from 'react'
import { Dialog } from './Results'
import { archiveReport, reportFile, type Report } from './archive'
import { seal, unseal } from './backup'
import { type Input, toGrid } from './views'
import {
  checkSize,
  decide,
  validate,
  type Group,
  type Mapping,
  type Grid,
} from './engine'
import { checkPlan, type Result, type Plan } from './general'
import Runner from './worker?worker&inline'

export type Snapshot = {
  stage?: 'fields' | 'results'
  slim?: boolean
  inputs: Input[]
  plan: Plan
  maps?: [Mapping, Mapping]
  general: boolean
  active: string
  verified: boolean
  sameConfirmed: boolean
  decisions: Pick<Group, 'id' | 'store' | 'decision'>[]
  sameBook?: boolean
}
type Restored = Snapshot & {
  grids: [Grid, Grid]
  base: Group[]
  groups: Group[]
  rows: Result[]
}
const format = new TextEncoder().encode('RRCTSK01')
export function protect(s: Snapshot, pass: string) {
  const sameBook = s.inputs[0].book === s.inputs[1].book
  // Uploaded XLSX sources already contain all sheets. Avoid keeping a second JSON copy.
  const inputs = s.inputs.map((x, i) => ({
    ...x,
    book: (i && sameBook) || x.source ? undefined : x.book,
    source: i && sameBook ? undefined : x.source,
  }))
  return seal({ ...s, inputs, sameBook, slim: true }, pass, format)
}
async function reopenWorkbook(file: File) {
  if (
    !(file instanceof File) ||
    file.size > 5242880 ||
    !/\.xlsx$/i.test(file.name)
  )
    throw Error()
  const buffer = await file.arrayBuffer()
  const worker = new Runner()
  try {
    return await new Promise<Input['book']>((ok, fail) => {
      const timer = setTimeout(() => fail(Error()), 90000)
      worker.onmessage = ({ data }) => {
        clearTimeout(timer)
        if (data.error) fail(Error())
        else ok(data.value)
      }
      worker.onerror = () => {
        clearTimeout(timer)
        fail(Error())
      }
      worker.postMessage({ op: 'read', file: file.name, buffer }, [buffer])
    })
  } finally {
    worker.terminate()
  }
}
async function recover(item: Report, pass: string): Promise<Restored> {
  const data = (await unseal(
    await reportFile(item.id),
    pass,
    format,
  )) as Snapshot
  if (
    !data ||
    typeof data.general !== 'boolean' ||
    data.inputs?.length !== 2 ||
    item.locked !== (data.general ? '通用' : '库存') ||
    !Array.isArray(data.decisions) ||
    typeof data.active !== 'string'
  )
    throw Error()
  const { inputs, general, plan, maps } = data
  if (data.slim)
    for (const input of inputs)
      if (input.source) input.book = await reopenWorkbook(input.source)
  if (data.sameBook) {
    inputs[1].book = inputs[0].book
    inputs[1].source = inputs[0].source
  }
  const grids = inputs.map((x) => {
    if (x.source && (!(x.source instanceof File) || x.source.size > 5242880))
      throw Error()
    return toGrid(x, general)
  }) as [Grid, Grid]
  checkSize(...grids, general)
  if (data.stage === 'fields') {
    if (general) {
      if (
        !Array.isArray(plan) ||
        plan.length !== grids[0].headers.length ||
        plan.some(
          (p) =>
            !p ||
            !['skip', 'value', 'key'].includes(p.role) ||
            !Number.isInteger(p.to) ||
            p.to < -1 ||
            p.to >= grids[1].headers.length,
        )
      )
        throw Error()
    } else if (!maps?.[0] || !maps[1]) throw Error()
    return { ...data, grids, base: [], rows: [], groups: [] }
  }
  if (general) {
    if (checkPlan(grids, plan)) throw Error()
  } else grids.forEach((g, i) => validate(g, maps![i]))
  const runner = new Runner()
  try {
    const value = await new Promise<Group[] | Result[]>((ok, fail) => {
      const timer = setTimeout(() => fail(Error()), 90000)
      runner.onmessage = ({ data: d }) => {
        if (d.progress) return
        clearTimeout(timer)
        if (d.error || !Array.isArray(d.value)) fail(Error())
        else ok(d.value)
      }
      runner.onerror = () => {
        clearTimeout(timer)
        fail(Error())
      }
      runner.postMessage(
        general ? { op: 'match', grids, plan } : { op: 'compare', grids, maps },
      )
    })
    const base = general ? [] : (value as Group[])
    const key = (g: Pick<Group, 'id' | 'store'>) =>
      JSON.stringify([g.id, g.store])
    const saved = new Map(data.decisions.map((g) => [key(g), g.decision]))
    const groups = base.map((g) => {
      const d = saved.get(key(g))
      if (!d) return g
      saved.delete(key(g))
      return { ...decide(g, d), decision: d }
    })
    if (saved.size) throw Error()
    return {
      ...data,
      grids,
      base,
      groups,
      rows: general ? (value as Result[]) : [],
    }
  } finally {
    runner.terminate()
  }
}
export function Editable({
  item,
  close,
  replace,
  capture,
  restored,
  stored,
}: {
  item?: Report
  close: () => void
  replace: boolean
  capture: () => Snapshot
  restored: (r: Restored) => void
  stored: () => void
}) {
  const [title, name] = useState(
      tx('核对任务 ') + new Date().toLocaleDateString('sv-SE'),
    ),
    [pass, enter] = useState(''),
    [again, repeat] = useState(''),
    [ok, allow] = useState(false),
    [busy, mark] = useState(false),
    [error, say] = useState('')
  async function submit() {
    if (!item && pass !== again) return say(tx('两次口令不一致，请重新输入。'))
    mark(true)
    try {
      if (item) {
        restored(await recover(item, pass))
        return
      }
      const s = capture()
      const blob = await protect(s, pass)
      const kind = s.general ? '通用' : '库存'
      await archiveReport(
        tx(kind) + tx(' · 可编辑'),
        '加密任务.rrtask',
        title.trim(),
        blob,
        undefined,
        kind,
      )
      stored()
    } catch (e) {
      say(
        item
          ? tx('任务口令错误、内容损坏或版本不兼容。当前工作未更改。')
          : String(e).includes('32 MiB')
            ? tx('任务索引超过 32 MiB，请缩小原文件后重试。')
            : tx('保存失败，请检查本地空间和存储权限。'),
      )
      mark(false)
    }
  }
  return (
    <Dialog
      title={item ? tx('解锁可编辑任务') : tx('保存可编辑任务')}
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="lock24">
        {item ? (
          <strong>{item.title}</strong>
        ) : (
          <>
            <p>
              {tx(
                '加密保存表格数据、原 XLSX、字段设置与已提交的复核记录。每次保存都会新增副本。历史中可见任务名称、类型、时间和大小，名称请避开敏感信息。',
              )}
            </p>
            <label>
              {tx('任务名称')}
              <input
                value={title}
                maxLength={52}
                onChange={(e) => name(e.target.value)}
              />
            </label>
          </>
        )}
        <label>
          {tx('任务口令')}
          <input
            type="password"
            autoComplete="new-password"
            placeholder={tx('至少 10 个字符')}
            value={pass}
            onChange={(e) => enter(e.target.value)}
          />
        </label>
        {!item && (
          <label>
            {tx('再输一次')}
            <input
              type="password"
              autoComplete="new-password"
              value={again}
              onChange={(e) => repeat(e.target.value)}
            />
          </label>
        )}
        <p>
          {item
            ? tx('解锁后可继续设置字段。已完成的任务会重新计算。')
            : tx('请单独保管口令，忘记后无法找回。恢复备份后仍需此口令。')}
        </p>
        {item && replace && (
          <label>
            <input
              type="checkbox"
              checked={ok}
              onChange={(e) => allow(e.target.checked)}
            />
            {tx('替换当前单次核对，放弃未保存的改动')}
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="buttons">
          <button disabled={busy} onClick={close}>
            {tx('取消')}
          </button>
          <button
            className="primary"
            disabled={
              busy ||
              pass.trim().length < 10 ||
              (item ? replace && !ok : !title.trim() || !again)
            }
            onClick={submit}
          >
            {busy ? tx('正在处理…') : item ? tx('解锁并继续') : tx('加密保存')}
          </button>
        </div>
      </div>
    </Dialog>
  )
}

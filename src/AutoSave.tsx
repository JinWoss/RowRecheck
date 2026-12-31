import { msg as tx, dateLocale } from './i18n'
import { useEffect, useRef, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Dialog } from './Results'
import { transaction, type Report } from './archive'
import { protect, type Snapshot } from './Editable'

type Session = { id: string; pass: string; rev: number; tail: Promise<void> }
export function useAutoSave(state: Snapshot | undefined, refresh: () => void) {
  const ref = useRef<Session | undefined>(undefined)
  const [session, set] = useState<Session>()
  const [status, tell] = useState(''),
    [failed, fail] = useState(false),
    [retry, tryAgain] = useState(0)
  function stop() {
    ref.current = undefined
    set(undefined)
    tell('')
    fail(false)
  }
  function begin(pass: string) {
    const s = { id: crypto.randomUUID(), rev: 0, pass, tail: Promise.resolve() }
    ref.current = s
    set(s)
  }
  useEffect(() => {
    function removed(e: Event) {
      if (ref.current?.id === (e as CustomEvent).detail) stop()
    }
    window.addEventListener('rr-erased', removed)
    return () => window.removeEventListener('rr-erased', removed)
  }, [])
  useEffect(() => {
    if (!state || !session) return
    let active = true
    tell(tx('等待加密保存…'))
    fail(false)
    const write = async () => {
      if (!active || session !== ref.current) return
      try {
        tell(tx('正在加密保存…'))
        const file = await protect(state, session.pass)
        if (!active || session !== ref.current) return
        const rev = session.rev + 1,
          kind = state.general ? '通用' : '库存'
        const item: Report = {
          id: session.id,
          name: '加密任务.rrtask',
          batch: tx(kind) + tx(' · 自动保存'),
          locked: kind,
          title:
            tx('自动保存 · ') +
            (state.stage === 'fields' ? tx('字段设置') : tx('核对结果')),
          size: file.size,
          updated: Date.now(),
          auto: rev,
        }
        await transaction<void>(
          ['reports', 'files'],
          true,
          (get, done, reject) => {
            const reports = get('reports'),
              prior = reports.get(item.id)
            prior.onsuccess = () => {
              if (session !== ref.current || !active)
                return reject(tx('已停止'))
              if (
                session.rev === 0
                  ? prior.result !== undefined
                  : prior.result?.auto !== session.rev
              )
                return reject(tx('记录已变化'))
              get('files').put(file, item.id)
              reports.put(item, item.id)
              done()
            }
          },
        )
        session.rev = rev
        if (active) {
          tell(
            tx('已自动保存 · ') +
              new Date(item.updated).toLocaleTimeString(dateLocale(), {
                hour12: false,
              }),
          )
          refresh()
        }
      } catch (e) {
        if (!active) return
        fail(true)
        tell(
          String(e).includes(tx('记录已变化'))
            ? tx('恢复记录已删除或已变化。请关闭后重新开启。')
            : String(e).includes('32 MiB')
              ? tx('索引超过 32 MiB，请缩小原表。')
              : tx('自动保存失败，请检查本机空间及存储权限。'),
        )
      }
    }
    const timer = setTimeout(
      () => {
        session.tail = session.tail.then(write)
      },
      session.rev === 0 ? 0 : 850,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [session, state, retry])
  const pending =
    !!session &&
    !['已自动保存', 'Saved'].some((prefix) => status.startsWith(prefix))
  return {
    on: !!session,
    pending,
    status,
    failed,
    stop,
    begin,
    retry: () => tryAgain((n) => n + 1),
  }
}
export function AutoBar({
  auto,
  drafts,
}: {
  auto: ReturnType<typeof useAutoSave>
  drafts: number
}) {
  const [open, show] = useState(false),
    [password, enter] = useState(''),
    [again, repeat] = useState('')
  const close = () => {
    show(false)
    enter('')
    repeat('')
  }
  return (
    <div className="check25">
      <span role={auto.failed ? 'alert' : 'status'}>
        <ShieldCheck size={17} />
        {auto.on ? auto.status : tx('临时任务 · 可开启本机加密恢复')}
        {drafts > 0 && tx('　未提交草稿不会保存')}
      </span>
      <div>
        {auto.failed && <button onClick={auto.retry}>{tx('重试保存')}</button>}
        <button onClick={() => (auto.on ? auto.stop() : show(true))}>
          {auto.on ? tx('关闭自动保存') : tx('开启自动保存')}
        </button>
      </div>
      {open && (
        <Dialog title={tx('开启自动保存')} close={close}>
          <div className="lock24">
            <p>
              {tx(
                '仅对这次核对生效。加密保存表格数据、原 XLSX、字段设置及已提交的复核记录。每次更新同一条历史。返回选表、换表或关闭后停止更新，保留最后成功的副本。',
              )}
            </p>
            <label>
              {tx('恢复口令')}
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => enter(e.target.value)}
                placeholder={tx('至少 10 个字符')}
              />
            </label>
            <label>
              {tx('重复口令')}
              <input
                type="password"
                autoComplete="new-password"
                value={again}
                onChange={(e) => repeat(e.target.value)}
              />
            </label>
            {again && again !== password && (
              <p role="alert">{tx('两次口令不一致')}</p>
            )}
            <p>
              {tx(
                '请等待“已自动保存”再退出。重开后在核对历史中解锁。口令丢失无法找回，时间、阶段、大小和类型在历史中可见。',
              )}
            </p>
            <div className="buttons">
              <button onClick={close}>{tx('取消')}</button>
              <button
                className="primary"
                disabled={password.trim().length < 10 || again !== password}
                onClick={() => {
                  auto.begin(password)
                  close()
                }}
              >
                {tx('确认开启')}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  )
}

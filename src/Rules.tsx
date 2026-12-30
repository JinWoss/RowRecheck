import { useRef, useState } from 'react'
import { Download, FileUp, Trash2, PencilLine, ChevronDown } from 'lucide-react'
import { decodeRules, encodeRules, templates, type Template } from './storage'
import { roles, fields } from './engine'
import { Dialog } from './Results'
import { Banner } from './views'

export function saveBlob(data: Blob, name: string) {
  const href = URL.createObjectURL(data)
  const a = document.createElement('a')
  a.href = href
  a.download = name
  // The embedded desktop host acknowledges downloads asynchronously.
  try {
    a.click()
  } finally {
    setTimeout(
      () => URL.revokeObjectURL(href),
      'chrome' in window &&
        (window as Window & { chrome?: { webview?: unknown } }).chrome?.webview
        ? 30000
        : 5000,
    )
  }
  return href
}
export function RuleLibrary({
  rules,
  change,
  onUse,
  rename,
  close,
}: {
  rules: Template[]
  change: (rules: Template[]) => void
  onUse?: (name: string) => void
  rename: (name: string) => void
  close: () => void
}) {
  const [query, search] = useState(''),
    [error, fail] = useState(''),
    [message, notify] = useState('')
  const [batch, setBatch] = useState<Template[]>([]),
    [remove, setRemove] = useState(''),
    [view, setView] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const matches = rules.filter((t) =>
    [t.name, ...t.columns.flatMap((c) => Object.values(c))]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  function reset() {
    fail('')
    notify('')
    setRemove('')
    setBatch([])
  }
  async function load(file: File) {
    reset()
    try {
      if (file.size > 512000) throw Error('请选择不超过 500 KiB 的规则备份。')
      setBatch(decodeRules(await file.text(), rules))
    } catch (e) {
      fail((e as Error).message)
    }
  }
  async function apply() {
    try {
      const next = await templates({ batch, remove })
      change(next)
      reset()
      search('')
      setView('')
      notify(remove ? '已删除规则。' : '已导入 ' + batch.length + ' 条规则。')
    } catch {
      fail('没有写入规则。请重新打开规则库，检查重名或浏览器存储权限。')
    }
  }
  function backup(items: Template[]) {
    reset()
    const blob = new Blob([encodeRules(items)], { type: 'application/json' })
    if (items.length > 200 || blob.size > 512000) {
      fail('备份超过单次导入限制，请选择单条备份。')
      return
    }
    saveBlob(
      blob,
      '核表记_规则备份_' + new Date().toISOString().slice(0, 10) + '.json',
    )
  }
  return (
    <Dialog title={'我的规则 · ' + rules.length} close={close}>
      <p className="help">
        规则仅保存在当前浏览器，换电脑或清理缓存前请备份。备份只包含名称、日期和列映射。
      </p>
      <div className="ruletools">
        <input
          type="file"
          ref={input}
          hidden
          accept=".json"
          aria-label="选择备份文件"
          onChange={(e) => {
            if (e.target.files?.[0]) void load(e.target.files[0])
            e.target.value = ''
          }}
        />
        <button onClick={() => input.current?.click()}>
          <FileUp />
          导入规则
        </button>
        <button onClick={() => backup(rules)} disabled={!rules.length}>
          <Download />
          备份全部规则
        </button>
      </div>
      {error && <Banner>{error}</Banner>}
      {message && <Banner ok>{message}</Banner>}
      {batch.length > 0 || remove ? (
        <>
          <Banner>
            {remove
              ? '确认删除「' + remove + '」？此操作无法撤销。'
              : '即将导入 ' + batch.length + ' 条。已为同名规则添加后缀。'}
          </Banner>
          {batch.length > 0 && (
            <div className="importlist">
              {batch.map((t) => (
                <p key={t.name}>{t.name}</p>
              ))}
            </div>
          )}
          <div className="buttons">
            <button onClick={reset}>取消</button>
            <button className="primary" onClick={apply}>
              {remove ? '确认删除' : '确认导入 ' + batch.length + ' 条'}
            </button>
          </div>
        </>
      ) : (
        <>
          {rules.length === 0 ? (
            <div className="summary">
              暂无规则。完成首次核对后点击“保存规则”，下次换表即可复用。
            </div>
          ) : (
            <input
              type="search"
              placeholder="搜索规则或字段"
              aria-label="搜索规则或字段"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          )}
          {rules.length > 0 && !matches.length && (
            <p>未找到匹配的规则，请修改关键词。</p>
          )}
          {matches.map((t) => (
            <div key={t.name} className="summary library">
              <b>{t.name}</b>
              <p>
                {t.columns[1].id} ＋ {t.columns[1].store}　/　{t.saved}
              </p>
              <div className="buttons">
                {onUse && (
                  <button className="primary" onClick={() => onUse(t.name)}>
                    使用规则
                  </button>
                )}
                <button
                  className="bare"
                  onClick={() => setView(view === t.name ? '' : t.name)}
                >
                  <ChevronDown />
                  {view === t.name ? '收起映射' : '查看映射'}
                </button>
                <button className="bare" onClick={() => rename(t.name)}>
                  <PencilLine />
                  重命名
                </button>
                <button className="bare" onClick={() => backup([t])}>
                  <Download />
                  备份
                </button>
                <button
                  className="bare"
                  onClick={() => {
                    reset()
                    setRemove(t.name)
                  }}
                >
                  <Trash2 />
                  删除
                </button>
              </div>
              {view === t.name && (
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>字段</th>
                        <th>上期列</th>
                        <th>本期列</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fields.map((k) => (
                        <tr key={k}>
                          <td>{roles[k]}</td>
                          <td>{t.columns[0][k] || '不使用'}</td>
                          <td>{t.columns[1][k] || '不使用'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </Dialog>
  )
}

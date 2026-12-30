import { useState, useRef, useEffect } from 'react'
import { Download, Upload, Trash2, Save, SlidersHorizontal } from 'lucide-react'
import { Dialog } from './Results'
import { Banner } from './views'
import { saveBlob } from './Rules'
import { clean, describe, validateOptions, type Options } from './policy'
import {
  storeKey,
  applyRule,
  makeRule,
  decodeLibrary,
  type Rule,
} from './library'
import type { Pair, Plan } from './general'
export function FieldRules({
  field,
  p,
  apply,
  examples,
}: {
  field: string
  p: Plan[number]
  apply: (o?: Options) => void
  examples: string[]
}) {
  const [edit, show] = useState(false)
  const [o, set] = useState<Options>({})
  const issue = validateOptions(o, p.role === 'key')
  const checks = [
    ['required', '空值列为待确认'],
    ['trim', '去掉首尾空格'],
    ['width', '全角英数、符号与空格转半角'],
    ['fold', '忽略大小写'],
  ] as const
  return (
    <>
      <button
        className="bare configField"
        disabled={p.role === 'skip'}
        aria-label={'设置' + field + '的规则'}
        title={describe(p.options)}
        onClick={() => {
          set(p.options ?? {})
          show(true)
        }}
      >
        <SlidersHorizontal />
        {p.role === 'skip'
          ? '不参与'
          : p.options
            ? describe(p.options)
            : '精确'}
      </button>
      {edit && (
        <Dialog title={'字段规则 · ' + field} close={() => show(false)}>
          <div className="policy">
            {p.role === 'value' ? (
              <label>
                比较方式
                <select
                  value={o.kind ?? 'text'}
                  onChange={(e) =>
                    set({
                      ...o,
                      kind: e.target.value as Options['kind'],
                      tolerance: undefined,
                      digits: undefined,
                    })
                  }
                >
                  <option value="text">文本</option>
                  <option value="number">数字 / 价格</option>
                  <option value="date">日期（只比较年月日）</option>
                </select>
              </label>
            ) : (
              <p>
                匹配字段按文本处理，保留前导零。清洗后发生重复时会提示确认。
              </p>
            )}
            {o.kind === 'number' && (
              <>
                <div className="policy-numbers">
                  <label>
                    小数位数
                    <select
                      value={o.digits ?? ''}
                      onChange={(e) =>
                        set({
                          ...o,
                          digits:
                            e.target.value === '' ? undefined : +e.target.value,
                        })
                      }
                    >
                      <option value="">不舍入</option>
                      {Array.from({ length: 13 }, (_, i) => (
                        <option key={i} value={i}>
                          {i} 位
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    绝对容差
                    <input
                      inputMode="decimal"
                      maxLength={49}
                      value={o.tolerance ?? '0'}
                      onChange={(e) => set({ ...o, tolerance: e.target.value })}
                    />
                  </label>
                </div>
                <p>
                  先按指定位数四舍五入，再比较绝对差。差值小于或等于容差即视为一致。空白与零分开处理。
                </p>
              </>
            )}
            {o.kind === 'date' && (
              <p>
                接受年在前的日期，如
                2026/5/1、20260501、2026年5月1日。忽略时分秒，不换算时区。日期含义不明会列为待确认。
              </p>
            )}
            <fieldset>
              <legend>清洗选项</legend>
              {checks
                .filter(([k]) => k !== 'required' || p.role !== 'key')
                .map(([k, text]) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={!!o[k]}
                      onChange={(e) => set({ ...o, [k]: e.target.checked })}
                    />
                    {text}
                  </label>
                ))}
            </fieldset>
            <div className="firstValues">
              <b>各表首行 · 清洗预览</b>
              {examples.map((v, i) => (
                <div key={i}>
                  {i ? '本期' : '上期'}　「{v}」 → 「{clean(v, o)}」
                </div>
              ))}
            </div>
            {issue && <Banner>{issue}</Banner>}
            <div className="buttons">
              <button
                onClick={() => {
                  apply(undefined)
                  show(false)
                }}
              >
                恢复精确
              </button>
              <button
                className="primary"
                disabled={!!issue}
                onClick={() => {
                  apply(o)
                  show(false)
                }}
              >
                应用设置
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  )
}
export function GeneralRules({
  grids,
  plan,
  apply,
  invalid,
}: {
  grids: Pair
  plan: Plan
  apply: (p: Plan) => void
  invalid: boolean
}) {
  const [items, list] = useState<Rule[]>([]),
    [active, select] = useState(''),
    [modal, open] = useState(''),
    [name, setName] = useState(''),
    [error, fail] = useState(''),
    [message, note] = useState('')
  const upload = useRef<HTMLInputElement>(null)
  const current = items.find((r) => r.name === active)
  function load() {
    return decodeLibrary(localStorage.getItem(storeKey) ?? '[]')
  }
  useEffect(() => {
    function refresh() {
      try {
        list(load())
      } catch {
        fail('无法读取本地规则，可继续手动设置。')
      }
    }
    refresh()
    window.addEventListener('rowrecheck-transfer', refresh)
    return () => window.removeEventListener('rowrecheck-transfer', refresh)
  }, [])
  function attempt(fn: () => void) {
    fail('')
    note('')
    try {
      fn()
    } catch (e) {
      fail(e instanceof Error ? e.message : '无法写入本地存储。')
    }
  }
  function commit(next: Rule[], target: string) {
    const raw = JSON.stringify(next)
    decodeLibrary(raw)
    if (JSON.stringify(load()) !== JSON.stringify(items))
      throw Error('其他窗口已修改规则，请刷新后重试。')
    localStorage.setItem(storeKey, raw)
    list(next)
    select(target)
    open('')
  }
  function submit() {
    attempt(() => {
      if (modal === 'delete') {
        commit(
          items.filter((x) => x.name !== active),
          '',
        )
        note('已删除规则。')
        return
      }
      const rule = makeRule(name, grids, plan)
      if (!name.trim() || items.some((r) => r.name === rule.name))
        throw Error('请输入未被使用的名称。')
      commit([...items, rule], rule.name)
      note('已保存通用规则「' + rule.name + '」。')
    })
  }
  async function restore(file: File) {
    if (file.size > 512000) {
      fail('备份超过 500 KiB。')
      return
    }
    try {
      const raw = await file.text()
      attempt(() => {
        const incoming = decodeLibrary(raw),
          next = [...items]
        for (const r of incoming) {
          let key = r.name,
            n = 1
          while (next.some((x) => x.name === key))
            key = r.name.slice(0, 36) + ' (导入 ' + n++ + ')'
          next.push({ ...r, name: key })
        }
        if (!incoming.length) throw Error('备份为空。')
        commit(next, next.at(-1)!.name)
        note('已导入 ' + incoming.length + ' 条通用规则。点击套用规则后生效。')
      })
    } catch {
      fail('无法读取备份。')
    }
  }
  return (
    <>
      <div className="rulebar">
        <select
          aria-label="选择通用规则"
          value={active}
          onChange={(e) => {
            select(e.target.value)
            note('')
            fail('')
          }}
        >
          <option value="">通用规则 · {items.length} 条</option>
          {items.map((x) => (
            <option key={x.name}>{x.name}</option>
          ))}
        </select>
        <button
          disabled={!current}
          onClick={() =>
            attempt(() => {
              const next = applyRule(grids, current!)
              apply(next)
              note('已套用「' + active + '」。未配置的列已忽略，请核实。')
            })
          }
        >
          套用规则
        </button>
        <button
          disabled={invalid}
          onClick={() => {
            fail('')
            setName(active ? active.slice(0, 42) + ' 副本' : '')
            open('save')
          }}
        >
          <Save />
          保存通用规则
        </button>
        <div className="buttons">
          <button
            className="bare"
            disabled={!items.length}
            onClick={() =>
              saveBlob(
                new Blob([JSON.stringify(items)], { type: 'application/json' }),
                '核表记_通用规则.json',
              )
            }
          >
            <Download />
            备份规则
          </button>
          <button className="bare" onClick={() => upload.current?.click()}>
            <Upload />
            导入规则
          </button>
          <input
            type="file"
            hidden
            accept=".json"
            aria-label="导入通用规则"
            ref={upload}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void restore(f)
              e.target.value = ''
            }}
          />
          <button
            className="bare"
            disabled={!current}
            onClick={() => {
              fail('')
              open('delete')
            }}
          >
            <Trash2 />
            删除规则
          </button>
        </div>
      </div>
      {message && !error && <Banner ok>{message}</Banner>}
      {error && !modal && <Banner>{error}</Banner>}
      {modal && (
        <Dialog
          title={modal === 'delete' ? '删除规则' : '保存通用规则'}
          close={() => {
            open('')
            fail('')
          }}
        >
          {modal === 'delete' ? (
            <p>确定删除「{active}」？当前字段设置会保留。</p>
          ) : (
            <>
              <label className="ruleName">
                通用规则名称
                <input
                  maxLength={48}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如 采购报价 · 月度复核"
                />
              </label>
              <p>
                只保存字段名称、用途和比较设置。套用时按列名查找，缺列时停止，不保存表内数据。
              </p>
            </>
          )}
          {error && <Banner>{error}</Banner>}
          <div className="buttons">
            <button
              onClick={() => {
                open('')
                fail('')
              }}
            >
              取消
            </button>
            <button
              className="primary"
              disabled={modal === 'save' && !name.trim()}
              onClick={submit}
            >
              {modal === 'delete' ? '确认删除' : '确认保存'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}

import { msg as tx } from './i18n'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  FolderInput,
  Boxes,
  TableProperties,
  CheckCircle2,
} from 'lucide-react'
import { Dialog } from './Results'
import { Banner } from './views'
import { saveBlob } from './Rules'
import { type Template } from './storage'
import {
  currentLibrary,
  packRules,
  prepare,
  importPlan,
  type Library,
} from './migration'

export function Transfer({
  close,
  change,
}: {
  close: () => void
  change: (items: Template[]) => void
}) {
  const [before, load] = useState<Library>()
  const [plan, preview] = useState<ReturnType<typeof prepare>>()
  const [message, note] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const upload = useRef<HTMLInputElement>(null)
  useEffect(() => {
    currentLibrary()
      .then(load)
      .catch(() => fail(tx('无法读取现有规则，请检查本地存储权限。')))
  }, [])
  async function run(work: () => Promise<void>) {
    wait(true)
    note('')
    fail('')
    try {
      await work()
    } catch (e) {
      fail(
        e instanceof Error && /[\u4e00-\u9fa5]/.test(e.message)
          ? e.message
          : tx('无法完成迁移，请检查备份格式和本机存储空间。'),
      )
    } finally {
      wait(false)
    }
  }
  const count = plan ? plan.inventory.length + plan.general.length : 0
  return (
    <Dialog title={tx('规则迁移')} close={close}>
      <section className="transfer18">
        <p>
          {tx(
            '将两类规则一起备份，换电脑或从浏览器切换到桌面版时可在这里恢复。',
          )}
        </p>
        {before && (
          <>
            <div className="summary18">
              <span>
                <Boxes />
                {tx('库存规则')} <b>{before.inventory.length}</b>
              </span>
              <span>
                <TableProperties />
                {tx('通用规则')} <b>{before.general.length}</b>
              </span>
            </div>
            <div className="buttons">
              <button
                disabled={
                  busy || (!before.general.length && !before.inventory.length)
                }
                onClick={() =>
                  run(async () => {
                    const data = await currentLibrary()
                    saveBlob(
                      new Blob([packRules(data.inventory, data.general)], {
                        type: 'application/json',
                      }),
                      tx('核表记_规则迁移_') +
                        new Date().toISOString().slice(0, 10) +
                        '.json',
                    )
                  })
                }
              >
                <ArrowDownToLine />
                {tx('备份两类规则')}
              </button>
              <button disabled={busy} onClick={() => upload.current?.click()}>
                <FolderInput />
                {tx('选择迁移文件')}
              </button>
              <input
                ref={upload}
                hidden
                type="file"
                accept=".json"
                aria-label={tx('导入迁移文件')}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file)
                    run(async () => {
                      preview(undefined)
                      if (file.size > 1048576)
                        throw Error(tx('文件超过 1 MiB。'))
                      const data = await currentLibrary()
                      load(data)
                      preview(
                        prepare(
                          await file.text(),
                          data.inventory,
                          data.general,
                        ),
                      )
                    })
                }}
              />
            </div>
            <small>
              {tx(
                '兼容旧版单类规则 JSON。备份含字段名称和核对设置，不含表格数据。',
              )}
            </small>
            {plan && (
              <div className="plan18">
                <h3>{tx('导入预览')}</h3>
                <p>
                  {tx('新增库存')} {plan.inventory.length} {tx('条 · 通用')}{' '}
                  {plan.general.length} {tx('条')}
                </p>
                <small>
                  {tx('跳过重复')} {plan.skipped} {tx('条，同名另存')}{' '}
                  {plan.renamed} {tx('条。现有规则保持不变。')}
                </small>
                <div className="ruleNames18">
                  {[...plan.inventory, ...plan.general].map((r, i) => (
                    <div key={i}>
                      <CheckCircle2 size={14} />
                      {r.name}
                    </div>
                  ))}
                </div>
                <div className="buttons">
                  <button disabled={busy} onClick={() => preview(undefined)}>
                    {tx('取消')}
                  </button>
                  <button
                    className="primary"
                    disabled={!count || busy}
                    onClick={() =>
                      run(async () => {
                        const inventory = await importPlan(before, plan)
                        load({
                          inventory,
                          general: [...before.general, ...plan.general],
                        })
                        change(inventory)
                        window.dispatchEvent(new Event('rowrecheck-transfer'))
                        note(tx('已迁移 ') + count + tx(' 条规则。'))
                        preview(undefined)
                      })
                    }
                  >
                    {tx('确认迁移')}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
        {message && <Banner ok>{message}</Banner>}
        {error && <Banner>{error}</Banner>}
      </section>
    </Dialog>
  )
}

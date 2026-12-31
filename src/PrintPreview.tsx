import { msg as tx } from './i18n'
import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Dialog } from './Results'
import { renderBrief } from './pdf'
import type { Single } from './archive'
import type { TaskRow } from './batch'
import type { Layout } from './layout'
export function PrintPreview({
  layout,
  input,
  close,
  save,
}: {
  layout: Layout
  input: TaskRow[] | Single
  close: () => void
  save: (b: Blob) => void
}) {
  const [source] = useState({ layout, input })
  const [doc, set] = useState<Awaited<ReturnType<typeof renderBrief>>>()
  const [err, error] = useState(''),
    [page, turn] = useState(0),
    [zoom, scale] = useState(false),
    [busy, mark] = useState(false)
  useEffect(() => {
    let mounted = true
    renderBrief(source.layout, source.input, true)
      .then((d) => {
        if (mounted) set(d)
      })
      .catch(() => error(tx('预览失败，请检查标识和可用内存。')))
    return () => {
      mounted = false
    }
  }, [source])
  async function download() {
    if (!doc) return
    mark(true)
    try {
      save(await doc.pdf())
    } catch {
      error(tx('生成失败，请重试。'))
      mark(false)
    }
  }
  return (
    <Dialog
      title={tx('打印预览')}
      close={() => {
        if (!busy) close()
      }}
    >
      {err && <p role="alert">{err}</p>}
      {doc ? (
        <div className="proof24">
          <div>
            <strong>{tx('A4 · 纵向')}</strong>
            <button disabled={!page} onClick={() => turn(page - 1)}>
              {tx('上一页')}
            </button>
            <span>
              {page + 1} / {doc.images.length}
            </span>
            <button
              disabled={page === doc.images.length - 1}
              onClick={() => turn(page + 1)}
            >
              {tx('下一页')}
            </button>
            <button onClick={() => scale(!zoom)}>
              {zoom ? tx('整页') : tx('放大')}
            </button>
          </div>
          <section>
            <img
              className={zoom ? 'zoom' : ''}
              src={doc.images[page]}
              alt={tx('简报第 ') + (page + 1) + tx(' 页')}
            />
          </section>
          <div>
            <button onClick={close} disabled={busy}>
              {tx('返回')}
            </button>
            <button
              onClick={async () => {
                try {
                  await Promise.all(
                    [
                      ...document.querySelectorAll<HTMLImageElement>(
                        '.print24 img',
                      ),
                    ].map((i) => i.decode()),
                  )
                  window.print()
                } catch {
                  error(tx('无法打开打印，请保存 PDF 后用阅读器打印。'))
                }
              }}
            >
              {tx('打印全部')}
            </button>
            <button className="primary" disabled={busy} onClick={download}>
              {busy ? tx('正在生成…') : tx('保存可搜索 PDF')}
            </button>
          </div>
          {createPortal(
            <div className="print24" aria-hidden="true">
              {doc.images.map((url, i) => (
                <img key={i} src={url} />
              ))}
            </div>,
            document.body,
          )}
        </div>
      ) : (
        !err && <p>{tx('正在排版…')}</p>
      )}
    </Dialog>
  )
}

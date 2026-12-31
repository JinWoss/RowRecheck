import { msg as tx, locale } from './i18n'
import { useState, type ReactNode } from 'react'
import { Compass, Search, X, ChevronRight } from 'lucide-react'
import { Dialog } from './Results'
import { saveBlob } from './Rules'
import { version } from '../package.json'
import guide from './guide.json'
import guideEN from './guide.en.json'
export function Welcome({
  children,
  tryQuote,
  help,
}: {
  children: ReactNode
  tryQuote?: () => void
  help: () => void
}) {
  const [hide, set] = useState(() => {
    try {
      return localStorage.getItem('rr.welcome25') === '1'
    } catch {
      return false
    }
  })
  if (hide) return children
  return (
    <div className="welcome25">
      <button
        className="bare"
        aria-label={tx('关闭首次引导')}
        onClick={() => {
          set(true)
          try {
            localStorage.setItem('rr.welcome25', '1')
          } catch {
            /* session */
          }
        }}
      >
        <X />
      </button>
      <strong>
        <Compass />
        {tx('第一次使用核表记')}
      </strong>
      <p>
        {tryQuote
          ? tx('用两份模拟报价单找出涨价的物料，无需准备文件。')
          : tx('已有任务，返回当前任务即可继续。')}
      </p>
      <ol>
        <li>{tx('选择两期文件')}</li>
        <li>{tx('核实匹配列')}</li>
        <li>{tx('检查差异')}</li>
      </ol>
      <div className="launch27">
        {tryQuote && (
          <button className="primary" onClick={tryQuote}>
            {tx('体验采购核对')}
          </button>
        )}
        <button className="bare" onClick={help}>
          {tx('查看入门教程')}
          <ChevronRight />
        </button>
      </div>
    </div>
  )
}
export function Help({ close }: { close: () => void }) {
  const [q, query] = useState(''),
    [pos, select] = useState(0)
  const chapters = (locale() === 'en' ? guideEN : guide) as [
    string,
    string,
    string[],
  ][]
  const keywords = [
    tx('新手 首次 示例'),
    tx('表头 表尾 GBK 前导零'),
    tx('多行同票 票号 对账单 采购单'),
    tx('清洗 拆仓'),
    tx('崩溃 断电 闪退 恢复口令'),
    tx('大表 超大文件 上限 断点续传'),
    tx('搜索文字 预览'),
    tx('隐私 数据安全 卸载'),
    tx('常见错误 失败'),
  ]
  const hits = chapters
    .map((v, i) => ({ v, i }))
    .filter(({ v, i }) =>
      q
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((t) =>
          (v.flat().join(' ') + ' ' + keywords[i]).toLowerCase().includes(t),
        ),
    )
  const current = hits.find((x) => x.i === pos) ?? hits[0]
  return (
    <Dialog title={tx('帮助中心')} close={close}>
      <div className="help25">
        <label>
          <Search size={18} />
          <input
            type="search"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                close()
              }
            }}
            aria-label={tx('搜索帮助')}
            placeholder={tx('搜索操作或问题，例如发票、自动保存、打印')}
            value={q}
            onChange={(e) => {
              query(e.target.value)
              select(-1)
            }}
          />
        </label>
        {current ? (
          <div>
            <nav aria-label={tx('手册章节')}>
              {hits.map(({ v, i }) => (
                <button
                  key={i}
                  aria-pressed={current.i === i}
                  onClick={() => select(i)}
                >
                  {v[0]}
                </button>
              ))}
            </nav>
            <article key={current.i}>
              <small>
                {tx('核表记 / 用户手册 /')}　{current.v[0]}
              </small>
              <h3>{current.v[1]}</h3>
              <ol>
                {current.v[2].map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ol>
              {current.i < chapters.length - 1 && !q && (
                <button className="bare" onClick={() => select(current.i + 1)}>
                  {tx('下一节 ·')} {chapters[current.i + 1][0]}
                  <ChevronRight size={16} />
                </button>
              )}
            </article>
          </div>
        ) : (
          <p role="status">
            {tx('未找到相关章节，试试“匹配”“文件”或“恢复”。')}
          </p>
        )}
        <footer className="beta27">
          <span>{tx('仅生成空白反馈表，不收集表格或文件名。')}</span>
          <button
            className="bare"
            onClick={() =>
              saveBlob(
                new Blob(
                  [
                    tx('\uFEFF核表记 ') +
                      version +
                      tx(
                        ' 内测反馈（自愿填写，未上传）\r\n请用模拟值描述，不填写姓名、公司、联系方式、文件名、路径、口令或客户数据。请勿附原表、备份或截图。\r\n\r\n任务编号（1 / 2 / 3）与可选匿名编号\r\n完成情况（独立完成 / 需要提示 / 未完成）\r\n用时与首次犹豫的位置\r\n浏览器及版本、系统和内存档位（选填）\r\n操作步骤（仅用练习数据）\r\n期望与实际结果，是否可以重复\r\n影响（结果有误 / 无法恢复 / 阻断操作 / 使用不便）\r\n最希望改进的一件事\r\n\r\n填写后自行检查再决定是否交给邀请人。可随时退出。\r\n',
                      ),
                  ],
                  { type: 'text/plain;charset=utf-8' },
                ),
                tx('核表记-内测反馈.txt'),
              )
            }
          >
            {tx('下载内测反馈表')}
          </button>
        </footer>
      </div>
    </Dialog>
  )
}

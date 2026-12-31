import { msg as tx, locale, systemMessage } from './i18n'
import { readFlat, flatName, excelNumber, checkNumericTokens } from './flat'
import { describe } from './policy'
import { column, rewrite } from './zipEdit'
import {
  indices,
  scope,
  noOverlap,
  names,
  type Pair,
  type Plan,
  type Result,
} from './general'
import ExcelJS from 'exceljs'
import { ZipReader, Uint8ArrayReader, Uint8ArrayWriter } from '@zip.js/zip.js'
import {
  type Group,
  type Book,
  type Row,
  totals,
  issueLabel,
  labels,
  type Status,
} from './engine'
import { parseCSV } from './csv'

export const MAX_FILE = 5 * 1024 * 1024
function outside(col: string, line: string) {
  return (
    Number(line) > 50050 || col.length > 2 || (col.length === 2 && col > 'AD')
  )
}
// Some ERP exports format empty cells far beyond the actual table. Only
// remove empty out-of-bounds elements in the in-memory reading copy.
function trimPadding(xml: string) {
  const cleaned = xml
    .replace(/<c\b[^>]*\/>/g, (tag) => {
      const ref = tag.match(/\sr=["']([A-Z]+)(\d+)["']/)
      return ref && outside(ref[1], ref[2]) ? '' : tag
    })
    .replace(/<row\b[^>]*\/>|<row\b[^>]*>\s*<\/row>/g, (tag) => {
      const line = tag.match(/\sr=["'](\d+)["']/)
      return line && outside('', line[1]) ? '' : tag
    })
  for (const [, col, line] of cleaned.matchAll(
    /<(?:row|c)\b[^>]*?\br=["']([A-Z]*)(\d+)["']/g,
  )) {
    if (outside(col, line))
      throw Error(
        tx('第 ') +
          line +
          tx(' 行') +
          (col ? ' ' + col + tx(' 列') : '') +
          tx('超过范围。请拆分文件，每张表最多 30 列、50,000 行数据。'),
      )
  }
  return cleaned
}
// Check archive budgets and sheet dimensions before handing the workbook to ExcelJS.
export async function preflight(
  buffer: ArrayBuffer,
  fast?: { sheet?: Book['sheets'][number] },
) {
  const archive = new ZipReader(new Uint8ArrayReader(new Uint8Array(buffer)), {
    useWebWorkers: false,
    useCompressionStream: true,
  })
  try {
    const entries = await archive.getEntries()
    if (
      entries.length > 300 ||
      new Set(entries.map((e) => e.filename)).size !== entries.length ||
      !entries.some((e) => e.filename === 'xl/workbook.xml')
    )
      throw Error(tx('不支持此工作簿结构。'))
    const patches = new Map<string, string>()
    let plain = ''
    let expanded = 0
    for (const e of entries) {
      expanded += e.uncompressedSize
      if (expanded > 32 * 1024 * 1024 || !Number.isSafeInteger(expanded))
        throw Error(tx('工作簿展开后超过 32 MiB，请拆分文件。'))
      if (
        e.encrypted ||
        /vbaproject\.bin$|^xl\/externalLinks\//i.test(e.filename)
      )
        throw Error(tx('不支持加密、宏或外部工作簿链接。'))
      if (e.directory || !/^xl\/worksheets\/sheet\d+\.xml$/i.test(e.filename))
        continue
      const xml = new TextDecoder('utf-8', { fatal: true }).decode(
        await e.getData(new Uint8ArrayWriter(), { checkSignature: true }),
      )
      checkNumericTokens(xml)
      if (
        fast &&
        xml.length >= 180000 &&
        e.filename === 'xl/worksheets/sheet1.xml'
      )
        plain = xml
      const mergeRanges = xml.matchAll(
        /<mergeCell\b[^>]*?\bref=["']([^"']+)["']/g,
      )
      let merges = 0
      for (const [, area] of mergeRanges) {
        if (
          ++merges > 100 ||
          !/^[A-Z]{1,2}\d{1,5}:[A-Z]{1,2}\d{1,5}$/.test(area) ||
          area.split(':').some((ref) => {
            const col = ref.replace(/\d/g, '')
            return (
              (col.length === 2 && col > 'AD') ||
              Number(ref.slice(col.length)) > 50050
            )
          }) ||
          Number(area.split(':')[1].replace(/[A-Z]/g, '')) -
            Number(area.split(':')[0].replace(/[A-Z]/g, '')) >
            50
        )
          throw Error(tx('合并区域过多或范围过大，请先另存为普通明细表。'))
      }
      for (const match of xml.matchAll(
        /<(?:row|c)\b[^>]*?\br=["']([A-Z]*)(\d+)["']/g,
      )) {
        const [, col, line] = match
        if (outside(col, line)) {
          patches.set(e.filename, trimPadding(xml))
          break
        }
      }
    }
    if (
      fast &&
      plain &&
      !patches.size &&
      !entries.some((e) =>
        /^xl\/(?:worksheets\/_rels|tables\/|worksheets\/sheet(?!1\.xml))/.test(
          e.filename,
        ),
      )
    ) {
      async function part(path: string) {
        const e = entries.find((x) => x.filename === path)
        if (!e || e.directory) return ''
        return new TextDecoder('utf-8', { fatal: true }).decode(
          await e.getData(new Uint8ArrayWriter(), { checkSignature: true }),
        )
      }
      const name = flatName(
        await part('xl/workbook.xml'),
        await part('xl/_rels/workbook.xml.rels'),
      )
      if (name) {
        const rows = readFlat(plain, await part('xl/sharedStrings.xml'))
        if (rows)
          fast.sheet = {
            name,
            rows,
            restricted: false,
            notices: [],
            merges: [],
          }
      }
    }
    return patches
  } finally {
    await archive.close()
  }
}

export async function readBook(
  file: string,
  buffer: ArrayBuffer,
  largeCsv = false,
): Promise<Book> {
  if (buffer.byteLength > MAX_FILE) throw Error(tx('单个文件不能超过 5 MiB。'))
  if (file.startsWith('~$'))
    throw Error(tx('这是 Excel 临时文件。请改选同目录中不带 ~$ 的原始文件。'))
  const head = new Uint8Array(buffer, 0, Math.min(512, buffer.byteLength))
  const csv = /\.csv$/i.test(file)
  if (
    [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every(
      (v, i) => head[i] === v,
    )
  )
    throw Error(
      tx(
        '可能是旧版 XLS 或加密工作簿。请在 Excel 中打开，另存为未加密的 XLSX 副本。',
      ),
    )
  if (csv && head[0] === 80 && head[1] === 75 && head[2] === 3 && head[3] === 4)
    throw Error(
      tx('该 CSV 实际为压缩文件或工作簿。请从来源重新导出 XLSX 或 CSV。'),
    )
  function checkPage(text: string) {
    if (
      /^\s*<(?:!doctype\s+html\b|html\b|head\b|body\b|table\b)[^>]*>(?![,;\t])/i.test(
        text,
      )
    )
      throw Error(
        tx(
          '文件内容像网页。请回到原系统登录并重新导出明细，或用 Excel 另存为 XLSX。',
        ),
      )
  }
  if (csv) {
    let text: string
    const bytes = new Uint8Array(buffer)
    const bom = bytes[0] * 256 + bytes[1]
    let encoding =
      bom === 0xfffe ? 'utf-16le' : bom === 0xfeff ? 'utf-16be' : 'utf-8'
    try {
      text = new TextDecoder(encoding, { fatal: true }).decode(buffer)
    } catch {
      try {
        if (encoding !== 'utf-8' || (bom === 0xefbb && bytes[2] === 0xbf))
          throw Error()
        encoding = 'gb18030'
        text = new TextDecoder(encoding, { fatal: true }).decode(buffer)
        if (!/[\u4e00-\u9fff]/u.test(text)) throw Error()
      } catch {
        throw Error(tx('无法识别编码，请另存为 CSV UTF-8 或 XLSX 后再试。'))
      }
    }
    checkPage(text.slice(0, 512))
    const sheet = parseCSV(text, largeCsv)
    sheet.restricted = encoding === 'gb18030'
    sheet.format =
      (sheet.restricted ? tx('疑似 GBK / GB18030') : encoding.toUpperCase()) +
      ' · ' +
      sheet.format
    return { file, sheets: [sheet] }
  }
  if (!/\.xlsx$/i.test(file))
    throw Error(
      tx('只接受 XLSX 和 CSV。请在 Excel 中另存为 .xlsx，修改扩展名无效。'),
    )
  checkPage(new TextDecoder().decode(head))
  const wb = new ExcelJS.Workbook()
  try {
    const fast: { sheet?: Book['sheets'][number] } = {}
    const patches = await preflight(buffer, fast)
    if (fast.sheet) return { file, sheets: [fast.sheet] }
    await wb.xlsx.load(
      patches.size ? await rewrite(buffer, async () => patches) : buffer,
    )
  } catch (err) {
    const detail = (err as Error).message
    throw Error(
      tx('无法读取 XLSX。') +
        (/[\u4e00-\u9fa5]/.test(detail)
          ? detail
          : tx('请确认文件完整且未加密。')),
    )
  }
  let cells = 0
  const sheets = wb.worksheets
    .filter((s) => s.state === 'visible')
    .map((s) => {
      if (s.rowCount > 50050 || s.columnCount > 30)
        throw Error(tx('工作表超出读取范围，请拆分。'))
      const rows: Row[] = []
      const notices = new Set<string>()
      if (s.autoFilter || s.columns?.some((c) => c.hidden))
        notices.add(tx('含隐藏或筛选区域，确认读取所有数据行'))
      if (s.getTables().length)
        notices.add(tx('含 Excel 表格，请确认已包含筛选行并检查汇总行'))
      for (let i = 1; i <= s.rowCount; i++) {
        const row = s.getRow(i)
        if (row.hidden) notices.add(tx('含隐藏或筛选区域，确认读取所有数据行'))
        const values: string[] = [],
          issues: Record<number, string> = {},
          numeric: number[] = []
        cells += row.cellCount
        if (cells > 400000) throw Error(tx('单文件超过 40 万个单元格。'))
        for (let j = 1; j <= row.cellCount; j++) {
          const cell = row.getCell(j)
          const v = cell.value
          let text = ''
          if (typeof v === 'string') text = v
          else if (typeof v === 'boolean') text = v ? 'TRUE' : 'FALSE'
          else if (
            typeof v === 'object' &&
            v &&
            'hyperlink' in v &&
            typeof v.text === 'string'
          ) {
            text = v.text
            notices.add(tx('超链接只比较显示文字，不比较链接地址'))
          } else if (typeof v === 'object' && v && 'error' in v) {
            text = String(v.error)
            issues[j - 1] = tx('Excel 错误 ') + text
          } else if (typeof v === 'number') {
            numeric.push(j - 1)
            text = excelNumber(v)
            if (
              cell.numFmt &&
              !/^(?:General|(?:#,##)?0(?:\.0+)?)$/.test(cell.numFmt)
            )
              issues[j - 1] = tx('特殊数字格式')
            else if (!Number.isSafeInteger(v) || Math.abs(v) >= 1e15)
              issues[j - 1] = '非整数或长编号'
          } else if (v !== null && v !== undefined) {
            if (typeof v === 'object' && 'richText' in v)
              text = v.richText.map((item) => item.text).join('')
            else {
              issues[j - 1] =
                cell.type === ExcelJS.ValueType.Formula
                  ? tx('公式（未使用缓存值）')
                  : cell.type === ExcelJS.ValueType.Date
                    ? '日期格式'
                    : tx('非普通值')
              text =
                cell.type === ExcelJS.ValueType.Formula
                  ? tx('[公式]')
                  : v instanceof Date && Number.isFinite(v.getTime())
                    ? v.toISOString().replace('T00:00:00.000Z', '')
                    : tx('[特殊值]')
            }
          }
          if (text.length > 4096) throw Error(tx('单元格长度超过 4096 字符。'))
          values.push(text)
        }
        rows.push({
          line: i,
          values,
          ...(Object.keys(issues).length ? { issues } : {}),
          ...(numeric.length ? { numeric } : {}),
        })
      }
      return {
        name: s.name,
        rows,
        restricted: notices.size > 0,
        notices: [...notices],
        merges: s.hasMerges ? s.model.merges : [],
      }
    })
    .filter((s) => s.rows.length)
  if (!sheets.length) throw Error(tx('没有可读取的可见工作表。'))
  return { file, sheets }
}

function fill(color: string): ExcelJS.FillPattern {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + color } }
}
export async function report(groups: Group[], sources: string[]) {
  const book = new ExcelJS.Workbook()
  const counts = totals(groups)
  const overview = book.addWorksheet(tx('摘要'))
  const details = book.addWorksheet(tx('复核明细'))
  const notes = book.addWorksheet(tx('人工确认记录'))
  const byGroup = book.addWorksheet(tx('分组结果'))
  const pending = book.addWorksheet(tx('待确认清单'))
  byGroup.addRow([
    tx('物料号'),
    tx('门店'),
    tx('上期（件）'),
    tx('本期（件）'),
    tx('净变化（件）'),
    tx('结果'),
    tx('判定方式'),
    tx('上期行号'),
    tx('本期行号'),
  ])
  pending.addRow([
    tx('物料号'),
    tx('门店'),
    tx('问题类型'),
    tx('核实事项'),
    tx('上期行号'),
    tx('本期行号'),
  ])
  overview.addRows([
    [tx('门店库存复核'), counts.pending ? tx('含待确认项') : tx('已全部核对')],
    [tx('上期'), sources[0]],
    [tx('本期'), sources[1]],
    [tx('规则参考'), sources[2] || tx('本次手动设置')],
    [tx('时间'), new Date().toISOString()],
    [tx('合计组数'), groups.length],
    [tx('已判定组数'), groups.length - counts.pending],
    [tx('人工确认组数'), groups.filter((g) => g.decision).length],
    ...Object.entries(counts).map(([key, n]) => [labels[key as Status], n]),
    [
      tx('说明'),
      tx(
        '先查看分组结果，每组只计一次。待确认清单列出仍须核实的原行。复核明细按原行展开，折算量仅在首行显示。空白表示未确定或不存在。',
      ),
    ],
  ])
  if (!groups.some((g) => g.old.length && g.current.length))
    overview.addRow([tx('请核实'), tx(noOverlap)])
  details.addRow([
    tx('物料号'),
    tx('门店'),
    tx('组状态'),
    tx('期别'),
    tx('原行'),
    tx('仓位'),
    tx('数量原值'),
    tx('原单位'),
    tx('上期合计（件）'),
    tx('本期合计（件）'),
    tx('差值（件）'),
    tx('说明'),
  ])
  notes.addRow([
    tx('物料号'),
    tx('门店'),
    tx('操作'),
    tx('每箱件数'),
    tx('确认依据'),
    tx('上期原行'),
    tx('本期原行'),
    tx('确认时间（UTC）'),
  ])
  for (const g of groups) {
    let first = true
    const diff =
      g.after !== undefined && g.before !== undefined
        ? String(g.after - g.before)
        : ''
    const lines = (rows: Group['old']) => {
      const ids = rows.map((r) => r.line).join(tx('、'))
      return ids.length > 32000
        ? tx('详见复核明细（') + rows.length + tx(' 行）')
        : ids || '—'
    }
    const from = lines(g.old),
      to = lines(g.current)
    const num = (n?: number) =>
      n === undefined ? '' : Math.abs(n) >= 1e15 ? String(n) : n
    const groupLine = byGroup.addRow([
      g.id,
      g.store,
      num(g.before),
      num(g.after),
      diff === '' ? '' : num(Number(diff)),
      labels[g.status],
      g.decision
        ? g.action === 'sum'
          ? tx('人工合计')
          : tx('人工换算')
        : g.status === 'pending'
          ? issueLabel(g)
          : tx('直接匹配'),
      from,
      to,
    ])
    const tint = {
      added: 'DDF4E9',
      removed: 'FCE1DA',
      changed: 'E1EFFD',
      same: 'EAF0F4',
      pending: 'FFF0C9',
    }[g.status]
    groupLine.getCell(6).fill = fill(tint)
    if (g.status === 'pending') {
      const p = pending.addRow([
        g.id,
        g.store,
        issueLabel(g),
        systemMessage(g.issue),
        from,
        to,
      ])
      p.getCell(3).fill = fill('FFF0C9')
      p.height = 44
    }
    for (const [index, entries] of [g.old, g.current].entries()) {
      for (const r of entries) {
        details.addRow([
          g.id,
          g.store,
          labels[g.status],
          index ? tx('本期') : tx('上期'),
          r.line,
          r.bin,
          r.qty,
          r.unit,
          first ? g.before?.toString() : '',
          first ? g.after?.toString() : '',
          first ? diff : '',
          g.decision?.reason ?? systemMessage(r.issue ?? g.issue),
        ])
        first = false
      }
    }
    if (g.decision)
      notes.addRow([
        g.id,
        g.store,
        g.action === 'sum' ? tx('仓位合计') : tx('箱规换算'),
        g.decision.factor?.toString() ?? '',
        g.decision.reason,
        from,
        to,
        g.decision.at,
      ])
  }
  const colors = ['163A4D', '376777', '087565', '087565', '98590B']
  const widths = [
    [21, 79],
    [18, 17, 14, 11, 10, 14, 16, 12, 18, 18, 17, 48],
    [19, 16, 18, 15, 42, 19, 19, 28],
    [20, 16, 16, 16, 18, 14, 19, 22, 22],
    [19, 17, 18, 56, 22, 22],
  ]
  book.worksheets.forEach((sheet, i) => {
    sheet.properties.tabColor = { argb: 'FF' + colors[i] }
    sheet.views = [
      {
        state: 'frozen',
        ySplit: 1,
        xSplit: i === 0 ? 0 : 2,
        showGridLines: false,
      },
    ]
    sheet.pageSetup = {
      orientation: i === 0 ? 'portrait' : 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '1:1',
    }
    sheet.headerFooter.oddFooter =
      tx('&L核表记  /  ') + sheet.name + '&R&P / &N'
    sheet.columns.forEach((column, j) => {
      column.width = Math.max(widths[i][j] ?? 18, locale() === 'en' ? 19 : 0)
    })
    const hdr = sheet.getRow(1)
    hdr.height = 30
    hdr.eachCell((cell) => {
      cell.fill = fill(colors[i])
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'center',
        wrapText: true,
      }
    })
    if (i > 0 && sheet.rowCount > 1)
      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: sheet.rowCount, column: sheet.columnCount },
      }
  })
  overview.eachRow((row, i) => {
    if (i === 1) return
    row.height = [2, 3, 4, overview.rowCount].includes(i) ? 54 : 24
    row.getCell(1).font = { bold: true, color: { argb: 'FF214755' } }
    row.getCell(1).fill = fill('DFECEF')
    row.getCell(2).fill = fill(
      row.getCell(1).text === tx('待确认') && counts.pending
        ? 'FFF0C9'
        : i % 2
          ? 'F1F7F8'
          : 'F8FBFC',
    )
    row.eachCell((c) => {
      c.alignment = {
        vertical: 'middle',
        wrapText: true,
        horizontal: 'left',
        indent: 1,
      }
    })
  })
  for (const [sheet, col] of [
    [pending, 4],
    [notes, 5],
    [details, 12],
  ] as const) {
    sheet.getColumn(col).eachCell((cell, row) => {
      if (row > 1) cell.alignment = { vertical: 'middle', wrapText: true }
    })
  }
  for (const col of [3, 4, 5])
    byGroup.getColumn(col).numFmt = col === 5 ? '+#,##0;-#,##0;0' : '#,##0'
  return book.xlsx.writeBuffer()
}
// ExcelJS builds the small template and shared styles. Feed rows to the ZIP
// encoder in bounded chunks instead of retaining a second workbook of cells.
export function escaped(s: string) {
  if (!/[\x00-\x1f&<>]|_x[0-9a-f]{4}_/i.test(s)) return s
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s))
    throw Error(tx('字段含 Excel 不支持的控制字符，请清理后导出。'))
  return s
    .replace(/_x([0-9a-fA-F]{4})_/g, '_x005F_x$1_')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\r', '&#13;')
}
export async function generalReport(
  grids: Pair,
  plan: Plan,
  input: Result[] | (() => Iterable<Result>),
  sources: string[],
  progress?: (done: number, total: number) => void,
) {
  const book = new ExcelJS.Workbook()
  const summary = book.addWorksheet(tx('摘要')),
    sheet = book.addWorksheet(tx('新旧对照'))
  const keys = indices(plan, 'key'),
    vals = indices(plan, 'value')
  const rawKeys = keys.filter(
    (i) =>
      plan[i].options?.fold || plan[i].options?.width || plan[i].options?.trim,
  )
  const rows = typeof input === 'function' ? input : () => input
  let count = 0,
    shared = 0,
    accepted = 0,
    totalGroups = 0
  const totals: Record<string, number> = {
    added: 0,
    removed: 0,
    pending: 0,
    changed: 0,
    same: 0,
  }
  for (const r of rows()) {
    count += r.a.length > 1 || r.b.length > 1 ? r.a.length + r.b.length : 1
    if (r.a.length && r.b.length) shared++
    if (r.accepted?.length) accepted++
    totals[r.status]++
    totalGroups++
  }
  summary.addRows([
    [tx('通用核对'), tx('核表记 · 全部分组')],
    [tx('上期'), sources[0]],
    [tx('本期'), sources[1]],
    [tx('总组数'), totalGroups],
    ...Object.entries(names).map(([s, name]) => [name, totals[s]]),
    [tx('规则内一致'), accepted + tx(' 组含原值不同但规则判为一致的字段')],
    [
      tx('判定'),
      tx('重复组逐行列出，不自动配对。空白值与不存在的行可用源行号区分。'),
    ],
    [tx('字段用途'), tx('上期 → 本期'), tx('比较规则')],
    ...plan.map((p, i) => [
      p.role === 'skip'
        ? tx('忽略')
        : p.role === 'key'
          ? tx('匹配')
          : tx('对比'),
      grids[0].headers[i] +
        (p.role === 'skip' ? '' : ' → ' + grids[1].headers[p.to]),
      p.role === 'skip' ? '' : describe(p.options),
    ]),
  ])
  const { unused } = scope(grids, plan, [])
  summary.addRow([tx('两期均有记录的组数'), shared])
  if (!shared) summary.addRow([tx('请核实'), tx(noOverlap)])
  for (const name of unused) summary.addRow([tx('本期未参与核对'), name])
  sheet.addRow([
    tx('状态'),
    tx('上期行'),
    tx('本期行'),
    tx('说明 / 变化字段'),
    ...keys.map((i) => grids[0].headers[i]),
    ...vals.flatMap((i) => [
      tx('旧 · ') + grids[0].headers[i],
      tx('新 · ') + grids[1].headers[plan[i].to],
    ]),
    ...rawKeys.flatMap((i) => [
      tx('上期原值 · ') + grids[0].headers[i],
      tx('本期原值 · ') + grids[1].headers[plan[i].to],
    ]),
  ])
  for (const s of [sheet, summary]) {
    s.views = [{ state: 'frozen', xSplit: s === sheet ? 3 : 1, ySplit: 1 }]
    s.columns.forEach((c, i) => {
      c.width =
        s === summary
          ? i
            ? 64
            : 23
          : i < 3
            ? locale() === 'en'
              ? 21
              : 12
            : i === 3
              ? 42
              : locale() === 'en'
                ? 36
                : 22
    })
    const h = s.getRow(1)
    h.height = 26
    h.eachCell((c) => {
      c.fill = fill('12695E')
      c.font = { color: { argb: 'FFFFFFFF' }, bold: true }
    })
  }
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: count + 1, column: sheet.columnCount },
  }
  for (const [i, color] of ['FFE4D5', 'CCF3E4', 'FFF0BC'].entries())
    sheet.getRow(2).getCell(i + 1).fill = fill(color)
  const columns = Array.from({ length: sheet.columnCount }, (_, i) => column(i))
  const template = (await book.xlsx.writeBuffer()) as ArrayBuffer
  return rewrite(template, async (get) => {
    const path = 'xl/worksheets/sheet2.xml',
      xml = await get(path)
    const begin = xml.indexOf('<row r="2"'),
      end = xml.indexOf('</sheetData>')
    const styles = Array.from(
      xml.slice(begin, end).matchAll(/\bs="(\d+)"/g),
      (m) => m[1],
    )
    if (begin < 0 || end < 0 || styles.length !== 3)
      throw Error(tx('无法构建报告样式。'))
    function* generate() {
      yield xml
        .slice(0, begin)
        .replace(
          /<dimension ref="[^"]+"/,
          '<dimension ref="A1:' + columns.at(-1) + (count + 1) + '"',
        )
      let n = 1
      for (const r of rows()) {
        const msg = [
          systemMessage(r.issue),
          r.diff.map((i) => grids[0].headers[i]).join(tx('、')),
          r.accepted?.length
            ? tx('规则内一致 · ') +
              r.accepted.map((i) => grids[0].headers[i]).join(tx('、'))
            : '',
        ]
          .filter(Boolean)
          .join(' / ')
        if (msg.length > 32767)
          throw Error(tx('字段说明超出 Excel 单元格长度限制，请缩短列名。'))
        const add = (a?: number, b?: number) => {
          const left = a === undefined ? undefined : grids[0].rows[a],
            right = b === undefined ? undefined : grids[1].rows[b]
          n++
          if ((n - 1) % 2000 === 0 || n === count + 1) progress?.(n - 1, count)
          let line = '<row r="' + n + '">',
            j = 0
          function cell(v?: number | string, style?: string) {
            const ref = columns[j++] + n
            if (v === undefined) return
            line +=
              '<c r="' +
              ref +
              '"' +
              (style ? ' s="' + style + '"' : '') +
              (typeof v === 'number'
                ? '><v>' + v + '</v></c>'
                : ' t="inlineStr"><is><t xml:space="preserve">' +
                  escaped(v) +
                  '</t></is></c>')
          }
          cell(names[r.status], r.status === 'pending' ? styles[2] : undefined)
          cell(left?.line)
          cell(right?.line)
          cell(msg)
          for (const k of r.key) cell(k)
          for (const i of vals) {
            const diff = r.diff.includes(i)
            cell(left?.values[i] ?? '', diff ? styles[0] : undefined)
            cell(right?.values[plan[i].to] ?? '', diff ? styles[1] : undefined)
          }
          for (const k of rawKeys) {
            cell(left?.values[k] ?? '')
            cell(right?.values[plan[k].to] ?? '')
          }
          return line + '</row>'
        }
        if (r.a.length > 1 || r.b.length > 1) {
          for (const a of r.a) yield add(a)
          for (const b of r.b) yield add(undefined, b)
        } else yield add(r.a[0], r.b[0])
      }
      yield xml.slice(end)
    }
    const parts = generate(),
      encoder = new TextEncoder()
    const data = new ReadableStream<Uint8Array>({
      pull(controller) {
        let chunk = ''
        while (chunk.length < 131072) {
          const next = parts.next()
          if (next.done) break
          chunk += next.value
        }
        if (chunk) controller.enqueue(encoder.encode(chunk))
        else controller.close()
      },
    })
    return new Map([[path, data]])
  })
}

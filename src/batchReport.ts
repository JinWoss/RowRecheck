import { msg as tx, defaultTitle, systemMessage } from './i18n'
import { standard, csvCell, type Layout } from './layout'
import { fileLabel, notesFor } from './batch'
import ExcelJS from 'exceljs'
import { modeLabel, rollup, rowState, type ReportRow } from './batch'
import { escaped } from './files'
import { rewrite, column } from './zipEdit'

export async function batchReport(
  rows: ReportRow[],
  layout: Layout = standard,
) {
  const summary = rollup(rows),
    c = summary.counts
  if (summary.lines > 1048575)
    throw Error(tx('差异明细超出 Excel 行数上限，请分批导出。'))
  const wb = new ExcelJS.Workbook()
  const selected = (_: unknown, i: number) =>
    ![5, 11, 12, 13, 14, 15, 17, 18].includes(i + 1) ||
    !layout.omit?.includes(i + 1)
  function table(
    title: string,
    headers: string[],
    widths: number[],
    color: string,
  ) {
    if (layout.color !== 'standard') color = layout.color
    if (title === tx('任务清单')) {
      headers = headers.filter(selected)
      widths = widths.filter(selected)
    }
    const s = wb.addWorksheet(title)
    s.pageSetup = {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '1:1',
    }
    s.headerFooter.oddFooter =
      '&L' +
      (layout.company || tx('核表记')).replaceAll('&', '&&') +
      '&R&P / &N'
    s.properties.tabColor = { argb: 'FF' + color }
    s.views = [{ state: 'frozen', xSplit: 1, ySplit: 1, showGridLines: true }]
    widths.forEach((width, i) => (s.getColumn(i + 1).width = width))
    const head = s.addRow(headers)
    head.height = 28
    head.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF' + color },
      }
      cell.alignment = { vertical: 'middle', horizontal: 'center' }
    })
    return s
  }
  const overview = table(
    tx('批次概览'),
    [defaultTitle(layout.title), layout.company || tx('统计与说明')],
    [27, 88],
    '163949',
  )
  const pairs = table(
    tx('任务清单'),
    [
      tx('任务'),
      tx('状态'),
      tx('上期文件'),
      tx('本期文件'),
      tx('规则'),
      tx('分组'),
      tx('变化'),
      tx('新增'),
      tx('移除'),
      tx('待确认'),
      tx('一致'),
      tx('共同匹配'),
      tx('上期范围'),
      tx('本期范围'),
      tx('映射及比较设置'),
      tx('提示或失败原因'),
      tx('配对方式'),
      tx('执行次数'),
    ],
    [12, 13, 32, 32, 28, 10, 10, 10, 10, 11, 10, 12, 45, 45, 65, 64, 16, 12],
    '087365',
  )
  const details = table(
    tx('差异明细'),
    [
      tx('任务'),
      tx('上期文件'),
      tx('本期文件'),
      tx('状态'),
      tx('匹配值'),
      tx('字段'),
      tx('上期原值'),
      tx('本期原值'),
      tx('上期源行'),
      tx('本期源行'),
      tx('说明'),
    ],
    [11, 29, 29, 13, 29, 30, 25, 25, 14, 14, 50],
    '14617B',
  )
  const gaps = table(
    tx('未完成清单'),
    [
      tx('任务'),
      tx('状态'),
      tx('上期文件'),
      tx('本期文件'),
      tx('未定期别'),
      tx('原因与操作'),
    ],
    [12, 14, 32, 32, 32, 80],
    '995B11',
  )
  overview.addRows([
    [tx('导出时间（UTC）'), new Date().toISOString()],
    [tx('已完成文件对'), summary.completed],
    [tx('失败文件对'), summary.failed],
    [tx('尚未核对文件对'), summary.waiting],
    [tx('未配对文件'), summary.unpaired],
    [tx('已核对分组'), summary.total],
    [tx('变化'), c.changed],
    [tx('新增'), c.added],
    [tx('移除'), c.removed],
    [tx('待确认'), c.pending],
    [tx('一致'), c.same],
    [tx('差异明细行'), summary.lines],
    [
      tx('统计口径'),
      tx(
        '仅汇总已完成的文件对。同一匹配值在不同任务中分别计数。一致组不写入差异明细。',
      ),
    ],
    [
      tx('复核提示'),
      tx(
        '变化按字段展开，新增、移除及待确认项列出对比值。重复记录逐条列出，请按任务编号和源行回查。',
      ),
    ],
    [
      tx('完整性'),
      summary.completed === rows.length
        ? tx('所有任务已运行，请复核待确认与提示。')
        : tx('本报告仅含部分结果，请查看未完成清单。'),
    ],
  ])
  if (layout.format === 'brief')
    overview.getCell('B15').value = tx(
      '本简报仅含汇总和任务清单。需要原值时请导出完整明细。',
    )
  overview.getCell('A1').alignment = {
    wrapText: true,
    vertical: 'middle',
    horizontal: 'center',
  }
  overview.getRow(1).height = layout.title.length > 12 ? 70 : 32
  for (const [key, value] of [
    [tx('企业名称'), layout.company],
    [tx('制表人'), layout.author],
    [tx('复核人'), layout.reviewer],
  ])
    if (value) overview.addRow([key, value])
  if (layout.note) overview.addRow([tx('报告备注'), layout.note])
  if (layout.logo) {
    const image = wb.addImage({ base64: layout.logo, extension: 'png' })
    const row = overview.addRow([tx('企业标识'), ''])
    row.height = 55
    overview.addImage(image, {
      tl: { col: 1, row: row.number - 1 },
      ext: { width: 162, height: 54 },
    })
  }
  for (const r of rows) {
    const id = '#' + r.id,
      a = fileLabel(r.a),
      b = fileLabel(r.b),
      out = r.out,
      notes = notesFor(out),
      n = out?.counts
    pairs.addRow(
      [
        id,
        rowState(r),
        a,
        b,
        modeLabel(r.mode),
        out?.total,
        n?.changed,
        n?.added,
        n?.removed,
        n?.pending,
        n?.same,
        out?.shared,
        ...(notes?.sources ?? ['', '']),
        notes?.mapping ?? '',
        systemMessage(r.error) || notes?.warning || '',
        r.origin.split(' · ').map(tx).join(' · '),
        r.attempts,
      ].filter(selected),
    )
    if (!out)
      gaps.addRow([
        id,
        rowState(r),
        a,
        b,
        fileLabel(r.unknown),
        systemMessage(r.error) ||
          (a && b
            ? tx('尚未核对，请继续运行。')
            : tx('请手动选择另一份文件或补充缺失期别。')),
      ])
  }
  for (const s of [overview, pairs, gaps])
    s.eachRow((row, i) => {
      if (i > 1) {
        row.height =
          s === overview
            ? row.getCell(1).value === tx('企业标识')
              ? 55
              : row.getCell(1).value === tx('报告备注')
                ? 56
                : 32
            : 46
        row.eachCell((cell) => {
          cell.alignment = { vertical: 'middle', wrapText: true }
          if (i % 2 === 0)
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFF0F7F7' },
            }
        })
      }
    })
  for (const s of [pairs, details, gaps])
    s.autoFilter = {
      from: { row: 1, column: 1 },
      to: {
        row: s === details ? summary.lines + 1 : s.rowCount,
        column: s.columnCount,
      },
    }
  if (layout.format === 'csv') {
    const records: string[] = []
    pairs.eachRow((row, i) => {
      const values = Array.from(
        { length: pairs.columnCount },
        (_, j) => row.getCell(j + 1).value,
      )
      if (i > 1 && rows[i - 2].unknown)
        values[2] = fileLabel(rows[i - 2].unknown) + tx('（期别未定）')
      values.push(
        ...(i === 1
          ? [
              tx('报告标题'),
              tx('企业名称'),
              tx('制表人'),
              tx('复核人'),
              tx('报告备注'),
            ]
          : [
              defaultTitle(layout.title),
              layout.company,
              layout.author,
              layout.reviewer,
              layout.note ?? '',
            ]),
      )
      records.push(values.map(csvCell).join(','))
    })
    return new TextEncoder().encode('\uFEFF' + records.join('\r\n') + '\r\n')
      .buffer as ArrayBuffer
  }
  if (layout.format === 'brief') wb.removeWorksheet(details.id)
  const bytes = await wb.xlsx.writeBuffer()
  const raw =
    bytes instanceof ArrayBuffer ? bytes : new Uint8Array(bytes).buffer
  if (!summary.lines || layout.format === 'brief') return raw
  return rewrite(raw, async (get) => {
    const path = 'xl/worksheets/sheet3.xml'
    const xml = await get(path),
      pos = xml.indexOf('</sheetData>')
    if (pos < 0) throw Error(tx('无法写入明细。'))
    const columns = Array.from({ length: 11 }, (_, j) => column(j))
    const enc = new TextEncoder()
    async function* build() {
      yield enc.encode(
        xml
          .slice(0, pos)
          .replace('ref="A1:K1"', 'ref="A1:K' + (summary.lines + 1) + '"'),
      )
      let i = 1,
        buffer = ''
      for (const r of rows) {
        if (!r.out || !r.out.lines) continue
        const fixed = ['#' + r.id, fileLabel(r.a), fileLabel(r.b)].map(escaped)
        const reader = r.out.detail.stream().getReader()
        const decoder = new TextDecoder('utf-8', { fatal: true })
        let count = 0
        let tail = ''
        try {
          while (true) {
            const { value, done } = await reader.read()
            if (done) {
              tail += decoder.decode()
              break
            }
            const records = (
              tail + decoder.decode(value, { stream: true })
            ).split('\n')
            tail = records.pop()!
            for (const record of records) {
              const values: string[] = JSON.parse(record)
              if (
                !Array.isArray(values) ||
                values.length !== 8 ||
                values.some((v) => typeof v !== 'string')
              )
                throw Error(tx('差异明细列数异常，请重新核对。'))
              values[0] = systemMessage(values[0])
              values[7] = systemMessage(values[7])
              count++
              const row = String(++i)
              buffer += '<row r="' + row + '">'
              for (let j = 0; j < 11; j++) {
                const value = j < 3 ? fixed[j] : escaped(values[j - 3])
                buffer +=
                  '<c r="' +
                  columns[j] +
                  row +
                  '" t="inlineStr"><is><t xml:space="preserve">' +
                  value +
                  '</t></is></c>'
              }
              buffer += '</row>'
              if (buffer.length >= 32768) {
                yield enc.encode(buffer)
                buffer = ''
              }
            }
          }
        } finally {
          try {
            await reader.cancel()
          } finally {
            reader.releaseLock()
          }
        }
        if (tail || count !== r.out.lines) throw Error(tx('明细数据不完整。'))
      }
      if (i !== summary.lines + 1) throw Error(tx('明细行数校验失败。'))
      yield enc.encode(buffer + xml.slice(pos))
    }
    const source = build()
    return new Map([
      [
        path,
        new ReadableStream<Uint8Array>({
          async cancel() {
            await source.return(undefined)
          },
          async pull(controller) {
            const n = await source.next()
            if (n.done) controller.close()
            else controller.enqueue(n.value)
          },
        }),
      ],
    ])
  })
}

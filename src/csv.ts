import { msg as tx } from './i18n'
import Papa from 'papaparse'
import type { Sheet, Row } from './engine'
export function parseCSV(text: string, large = false): Sheet {
  if (text.includes('\0'))
    throw Error(tx('文件含空字符，请另存为 CSV UTF-8 或 XLSX 后重试。'))
  const rows: Row[] = []
  let line = 1,
    last = 0
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  // Excel's sep= directive occupies a physical line, not a data record.
  const directive = /^sep=([,;\t])\n/i.exec(source)
  const body = directive ? source.slice(directive[0].length) : source
  if (directive) line++
  const delimiter = directive?.[1] ?? detectDelimiter(body)
  let error = ''
  Papa.parse<string[]>(body, {
    delimiter,
    header: false,
    dynamicTyping: false,
    step(res, parser) {
      const end = res.meta.cursor
      if (
        res.errors.length ||
        rows.length >= (large ? 100050 : 50050) ||
        res.data.length > 30 ||
        res.data.some((s) => s.length > 4096)
      ) {
        error = res.errors.length
          ? tx('CSV 引号不匹配，请检查第 ') + line + tx(' 行。')
          : large
            ? tx('批量 CSV 最多 100,000 行数据、30 列，单元格最多 4096 字符。')
            : tx('表格过大或单元格超过 4096 字符。')
        parser.abort()
        return
      }
      if (end > last) rows.push({ line, values: res.data })
      // The source has already been normalized to LF. Count physical lines without allocating a match array per record.
      for (let i = last; i < end; i++) if (body.charCodeAt(i) === 10) line++
      last = end
    },
  })
  if (error) throw Error(error)
  if (!rows.length) throw Error(tx('CSV 是空文件。'))
  return {
    name: 'CSV',
    rows,
    format: (
      { '\t': tx('制表符'), ',': tx('逗号'), ';': tx('分号') } as Record<
        string,
        string
      >
    )[delimiter],
  }
}

function detectDelimiter(text: string) {
  // A quoted comma in a field must not outweigh a real column delimiter.
  const delimiters = [',', '\t', ';']
  let best = ',',
    score = 0
  for (const delimiter of delimiters) {
    const records = Papa.parse<string[]>(text.slice(0, 65536), {
      delimiter,
      preview: 25,
      skipEmptyLines: true,
    }).data
    const widths = new Map<number, number>()
    for (const row of records) {
      if (row.length < 2) continue
      const n = (widths.get(row.length) ?? 0) + 1
      widths.set(row.length, n)
      const weight = n * 32 + Math.min(row.length, 31)
      if (weight > score) {
        score = weight
        best = delimiter
      }
    }
  }
  return best
}

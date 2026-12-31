import { msg as tx } from './i18n'
import { SaxesParser } from 'saxes'
import type { Row } from './engine'
import { column } from './zipEdit'

// A streaming reader for large, plain, single-sheet exports. Any nontrivial
// cell semantics must fall back to ExcelJS before any rows are returned.
const fallback = () => {
  throw Error('unsupported')
}
// Expand tiny XLSX numeric literals without rounding. User-entered text remains untouched.
export function excelNumber(value: number) {
  const s = String(value)
  const e = s.indexOf('e-')
  if (e === -1) return s
  const digits = s.slice(0, e).replace(/[-.]/g, '')
  return (
    (value < 0 ? '-' : '') +
    '0.' +
    '0'.repeat(Number(s.slice(e + 2)) - 1) +
    digits
  )
}
const letters = Array.from({ length: 30 }, (_, i) => column(i))
// Only consecutive, unstyled shared strings and small integers qualify.
// Every character must match. Anything else is parsed again by the SAX reader.
export function denseRows(body: string, dict: string[]): Row[] | undefined {
  const rowOpen =
    /<row r="([1-9]\d{0,4})"(?: spans="1:\d{1,2}")?(?: x14ac:dyDescent="[\d.]+")?>/y
  const cell =
    /<c r="([A-Z]{1,2})([1-9]\d{0,4})"( t="s")?><v>(-?\d{1,15})<\/v><\/c>/y
  const rows: Row[] = []
  const patterns = new Map<number, number[]>()
  let pos = 0,
    cells = 0
  let width = 0
  while (pos < body.length) {
    rowOpen.lastIndex = pos
    const start = rowOpen.exec(body)
    if (!start || +start[1] !== rows.length + 1 || rows.length >= 50050) return
    pos = rowOpen.lastIndex
    const values: string[] = width ? new Array<string>(width) : []
    let used = 0
    let mask = 0
    while (!body.startsWith('</row>', pos)) {
      cell.lastIndex = pos
      const m = cell.exec(body)
      const col = used
      if (!m || m[1] !== letters[col] || m[2] !== start[1] || ++cells > 400000)
        return
      if (m[3]) {
        if (m[4][0] === '-') return
        const value = dict[+m[4]]
        if (value === undefined) return
        values[used++] = value
      } else {
        mask |= 1 << col
        values[used++] = String(+m[4])
      }
      pos = cell.lastIndex
    }
    if (values.length !== used) values.length = used
    width = used
    pos += 6
    const row: Row = { line: rows.length + 1, values }
    if (mask) {
      let columns = patterns.get(mask)
      if (!columns) {
        columns = []
        for (let i = 0; i < values.length; i++)
          if (mask & (1 << i)) columns.push(i)
        if (patterns.size < 128) patterns.set(mask, columns)
      }
      row.numeric = columns
    }
    rows.push(row)
  }
  return rows.length ? rows : undefined
}
// Check the original numeric token before ExcelJS or Number can erase its
// low-order digits. Text cells, including long identifiers, stay untouched.
export function checkNumericTokens(xml: string) {
  if (!/<v\s*>\s*[+-]?(?:[\d.]{16}|[\d.]+[eE][+-]?\d{3})/.test(xml)) return
  let cell = '',
    token = '',
    reading = false
  const parser = new SaxesParser()
  parser.on('opentag', ({ name, attributes: a }) => {
    if (name === 'c') cell = !a.t || a.t === 'n' ? a.r || tx('未知单元格') : ''
    if (name === 'f') cell = '' // cached formula values are never used
    if (name === 'v' && cell) {
      token = ''
      reading = true
    }
  })
  parser.on('text', (s) => {
    if (reading) token += s
  })
  parser.on('closetag', ({ name }) => {
    if (name === 'c') cell = ''
    if (name !== 'v' || !reading) return
    reading = false
    const raw = token.trim()
    if (!raw) return
    const n = Number(raw)
    const digits = (s: string) =>
      s
        .split(/[eE]/, 1)[0]
        .replace(/[+.-]/g, '')
        .replace(/^0+|0+$/g, '')
    const original = digits(raw)
    if (
      !Number.isFinite(n) ||
      (n === 0 && original) ||
      digits(String(n)) !== original
    ) {
      throw Error(
        cell + tx(' 数值超出可准确读取的精度，请将原始数字按文本重新导出。'),
      )
    }
  })
  parser.write(xml).close()
}

export function readFlat(xml: string, shared: string): Row[] | undefined {
  try {
    if (
      /<!(?:DOCTYPE|\[CDATA)|<(?:cols|mergeCells|hyperlinks|tableParts|autoFilter|sheetProtection|conditionalFormatting|dataValidations|extLst)\b/.test(
        xml,
      ) ||
      /<!|_x[\da-f]{4}_/i.test(shared)
    )
      return
    const dict: string[] = []
    let path = '',
      value = ''
    if (shared) {
      const parser = new SaxesParser()
      parser.on('opentag', ({ name }) => {
        path += '/' + name
        if (!['/sst', '/sst/si', '/sst/si/t'].includes(path)) fallback()
        if (name === 'si') value = ''
      })
      parser.on('text', (s) => {
        if (path === '/sst/si/t') value += s
        else if (s.trim()) fallback()
      })
      parser.on('closetag', ({ name }) => {
        if (name === 'si') {
          if (value.length > 4096 || dict.length >= 400000) fallback()
          dict.push(value)
        }
        path = path.slice(0, -name.length - 1)
      })
      parser.write(shared).close()
    }
    let dense: Row[] | undefined
    if (xml.length >= 180000 && !xml.includes('<!') && !xml.includes('<?', 2)) {
      const start = xml.indexOf('<sheetData>'),
        end = xml.indexOf('</sheetData>')
      if (start >= 0 && end > start) {
        const content = start + 11
        dense = denseRows(xml.slice(content, end), dict)
        if (dense) xml = xml.slice(0, content) + xml.slice(end)
      }
    }
    let row: Row | undefined,
      kind = '',
      col = -1,
      cells = 0,
      depth = 0,
      seen = false,
      hasValue = false
    const rows: Row[] = []
    // Common numeric column positions are immutable once the row closes.
    const patterns = new Map<number, number[]>()
    let numeric = 0
    const parser = new SaxesParser()
    parser.on('opentag', ({ name, attributes: a }) => {
      depth++
      if (depth === 1 && name !== 'worksheet') fallback()
      if (
        depth === 2 &&
        ![
          'sheetPr',
          'dimension',
          'sheetViews',
          'sheetFormatPr',
          'sheetData',
          'pageMargins',
          'pageSetup',
          'headerFooter',
          'printOptions',
        ].includes(name)
      )
        fallback()
      if (name === 'sheetData') {
        if (depth !== 2 || seen) fallback()
        seen = true
        path = 'data'
      } else if (!path) return
      else if (name === 'row' && depth === 3) {
        const line = Number(a.r)
        if (
          !Number.isInteger(line) ||
          line <= rows.length ||
          line > 50050 ||
          a.hidden ||
          a.s ||
          a.customFormat ||
          a.outlineLevel
        )
          fallback()
        while (rows.length < line - 1)
          rows.push({ line: rows.length + 1, values: [] })
        row = { line, values: [] }
        numeric = 0
      } else if (name === 'c' && depth === 4 && row) {
        if (a.s || a.cm || a.vm || !a.r?.endsWith(String(row.line))) fallback()
        col = letters.indexOf(a.r.slice(0, -String(row.line).length))
        if (col < row.values.length) fallback()
        while (row.values.length < col) row.values.push('')
        kind = a.t || 'n'
        if (!['s', 'n', 'b'].includes(kind)) fallback()
        value = ''
        hasValue = false
      } else if (name === 'v' && depth === 5 && !hasValue) hasValue = true
      else fallback()
    })
    parser.on('text', (s) => {
      if (depth === 5 && path) value += s
      else if (path && s.trim()) fallback()
    })
    parser.on('closetag', ({ name }) => {
      if (name === 'sheetData') path = ''
      else if (path && name === 'row' && row) {
        cells += row.values.length
        if (cells > 400000) fallback()
        if (numeric) {
          let positions = patterns.get(numeric)
          if (!positions) {
            positions = []
            for (let k = 0; k < 30; k++)
              if (numeric & (1 << k)) positions.push(k)
            if (patterns.size < 128) patterns.set(numeric, positions)
          }
          row.numeric = positions
        }
        rows.push(row)
        row = undefined
      } else if (path && name === 'c' && row) {
        if (!hasValue || !value.length) fallback()
        if (kind === 's') {
          if (!/^\d+$/.test(value)) fallback()
          const v = dict[Number(value)]
          if (v === undefined) fallback()
          row.values.push(v)
        } else if (kind === 'b') {
          if (!/^[01]$/.test(value)) fallback()
          row.values.push(value === '1' ? 'TRUE' : 'FALSE')
        } else {
          const n = Number(value)
          if (
            !Number.isFinite(n) ||
            !value.trim() ||
            Number.parseFloat(value) !== n
          )
            fallback()
          numeric |= 1 << col
          if (!Number.isSafeInteger(n) || Math.abs(n) >= 1e15)
            (row.issues ??= {})[col] = '非整数或长编号'
          row.values.push(excelNumber(n))
        }
      }
      depth--
    })
    parser.write(xml).close()
    if (dense && seen && !rows.length) return dense
    return rows.length ? rows : undefined
  } catch {
    return
  }
}
export function flatName(workbook: string, rels: string) {
  let name = '',
    id = '',
    count = 0,
    matched = false
  try {
    const book = new SaxesParser()
    book.on('opentag', (t) => {
      if (t.name === 'sheet') {
        count++
        const a = t.attributes
        if (a.state && a.state !== 'visible') fallback()
        name = a.name
        id = a['r:id']
      }
    })
    book.write(workbook).close()
    const links = new SaxesParser()
    links.on('opentag', (t) => {
      if (
        t.name === 'Relationship' &&
        t.attributes.Id === id &&
        /^\/?(?:xl\/)?worksheets\/sheet1\.xml$/.test(t.attributes.Target) &&
        t.attributes.Type?.endsWith('/worksheet') &&
        !t.attributes.TargetMode
      )
        matched = true
    })
    links.write(rels).close()
    return count === 1 && name && id && matched ? name : undefined
  } catch {
    return
  }
}

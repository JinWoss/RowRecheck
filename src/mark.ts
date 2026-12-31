import { msg as tx } from './i18n'
import { DOMParser, XMLSerializer, type Element } from '@xmldom/xmldom'
import type { Pair, Plan, Result } from './general'
import { column, rewrite } from './zipEdit'
import { preflight } from './files'
const parser = new DOMParser()
function elements(e: Element, name: string) {
  return Array.from(e.getElementsByTagName(name))
}
const parse = (s: string) =>
  parser.parseFromString(s, 'application/xml').documentElement!
function decorate(xml: string) {
  const root = parse(xml),
    fills = elements(root, 'fills')[0],
    xfs = elements(root, 'cellXfs')[0]
  if (!fills || !xfs) throw Error(tx('工作簿样式不支持标记。'))
  const originals = elements(xfs, 'xf'),
    base = elements(fills, 'fill').length
  const colors = ['FFF0A8', 'BCECDC', 'FFD4C7', 'FFDCA6']
  const cache = new Map<string, number>()
  let count = originals.length
  colors.forEach((color, i) => {
    const node = parse(
      '<fill xmlns="' +
        root.namespaceURI +
        '"><patternFill patternType="solid"><fgColor rgb="FF' +
        color +
        '"/><bgColor indexed="64"/></patternFill></fill>',
    )
    fills.appendChild(root.ownerDocument!.importNode(node, true))
    fills.setAttribute('count', String(base + i + 1))
  })
  return {
    style(original: number, tint: number) {
      const k = original + '/' + tint
      if (!cache.has(k)) {
        if (!originals[original] || count >= 64000)
          throw Error(tx('原表样式异常或数量已到上限。'))
        const xf = originals[original].cloneNode(true) as Element
        xf.setAttribute('fillId', String(base + tint))
        xf.setAttribute('applyFill', '1')
        xfs.appendChild(xf)
        cache.set(k, count++)
        xfs.setAttribute('count', String(count))
      }
      return cache.get(k)!
    },
    serialize: () => new XMLSerializer().serializeToString(root.ownerDocument!),
  }
}
export async function markBook(
  raw: ArrayBuffer,
  sheetName: string,
  side: 0 | 1,
  grids: Pair,
  plan: Plan,
  rows: Result[],
) {
  await preflight(raw)
  const highlights = new Map<number, { cols: number[]; tint: number }>()
  const all = plan
    .flatMap((p, i) => (p.role === 'skip' ? [] : [side ? p.to : i]))
    .sort((a, b) => a - b)
  for (const r of rows) {
    if (r.status === 'same') continue
    const cols =
      r.status === 'changed'
        ? r.diff.map((i) => (side ? plan[i].to : i)).sort((a, b) => a - b)
        : all
    const tint = { changed: 0, added: 1, removed: 2, pending: 3 }[r.status]
    for (const n of side ? r.b : r.a)
      highlights.set(grids[side].rows[n].line, { cols, tint })
  }
  if (!highlights.size)
    throw Error(tx('这一侧没有需标记的记录。新增在本期，移除在上期。'))
  return rewrite(raw, async (get) => {
    const sheet = elements(parse(await get('xl/workbook.xml')), 'sheet').find(
      (el) => el.getAttribute('name') === sheetName,
    )
    const rel = elements(
      parse(await get('xl/_rels/workbook.xml.rels')),
      'Relationship',
    ).find((el) => el.getAttribute('Id') === sheet?.getAttribute('r:id'))
    const path = rel?.getAttribute('Target')?.replace(/^\/?xl\//, '')
    if (!path || !/^worksheets\/sheet\d+\.xml$/.test(path))
      throw Error(tx('未找到对应工作表，已取消标记。'))
    const style = decorate(await get('xl/styles.xml'))
    const xml = await get('xl/' + path)
    if (/<sheetProtection\b|<!--|<!\[CDATA\[/.test(xml))
      throw Error(tx('受保护或非常规工作表不支持标记，请导出报告。'))
    // Change only the style reference. Insert a styled blank for a cleared value.
    const changed = xml.replace(
      /<row\b[^>]*?\/>|<row\b[^>]*>[\s\S]*?<\/row>/g,
      (row) => {
        const line = Number(
          row.slice(0, row.indexOf('>')).match(/\sr=["'](\d+)["']/)?.[1],
        )
        const mark = highlights.get(line)
        if (!mark || !row.endsWith('</row>')) return row
        let index = 0
        const take = (until: number) => {
          let cells = ''
          while (index < mark.cols.length && mark.cols[index] < until) {
            cells +=
              '<c r="' +
              column(mark.cols[index++]) +
              line +
              '" s="' +
              style.style(0, mark.tint) +
              '"/>'
          }
          return cells
        }
        const body = row.replace(/<c\b[^>]*>/g, (tag) => {
          const ref = tag.match(/\sr=["']([A-Z]+)(\d+)["']/)
          if (!ref || Number(ref[2]) !== line)
            throw Error(tx('不支持未指定行列的单元格。'))
          const n =
            Array.from(ref[1]).reduce(
              (v, c) => v * 26 + c.charCodeAt(0) - 64,
              0,
            ) - 1
          const prefix = take(n)
          if (mark.cols[index] !== n) return prefix + tag
          index++
          const old = tag.match(/\ss=["'](\d+)["']/)
          const attr =
            ' s="' + style.style(Number(old?.[1] ?? 0), mark.tint) + '"'
          return (
            prefix +
            (old ? tag.replace(old[0], attr) : tag.replace('<c', '<c' + attr))
          )
        })
        highlights.delete(line)
        return body.replace('</row>', take(Infinity) + '</row>')
      },
    )
    if (highlights.size) throw Error(tx('部分行无法定位，已取消标记。'))
    return new Map([
      ['xl/styles.xml', style.serialize()],
      ['xl/' + path, changed],
    ])
  })
}

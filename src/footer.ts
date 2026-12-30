import type { Row } from './engine'

// Only suggest a cutoff near the end, never skip potential detail lines.
export function findFooter(rows: Row[], first: number) {
  for (let i = rows.length - 1; i >= Math.max(0, rows.length - 12); i--) {
    const r = rows[i]
    if (r.line <= first) break
    const cells = r.values.map((x) => x.trim()).filter(Boolean)
    if (!cells.length) continue
    const label = cells[0]
    if (
      /^(合计|总计|总合计|小计|grandtotal|total)[:：]?$/i.test(
        label.replace(/\s+/g, ''),
      )
    ) {
      if (
        rows.some(
          (x) =>
            x.line >= first &&
            x.line < r.line &&
            x.values.some((v) => v.trim()),
        )
      )
        return { line: r.line, label }
      break
    }
    if (
      !/^(?:(?:备注|说明|制表人?|审核人?|复核人?|签字|notes?)[:：]|(?:审核|制表|复核|经办)人?签字[:：]?$)/i.test(
        label,
      ) ||
      cells.some((x) => x !== label)
    )
      break
  }
}

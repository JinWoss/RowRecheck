import { msg as tx, defaultTitle, locale, dateLocale } from './i18n'
import { fileLabel, rollup, rowState, type TaskRow } from './batch'
import type { Single } from './archive'
import type { Layout } from './layout'
import { textPdf, type Draw } from './textPdf'
async function imageOf(url: string) {
  const img = new Image()
  img.src = url
  await img.decode()
  return img
}
export async function normalizeLogo(file: File) {
  if (
    !['image/png', 'image/jpeg'].includes(file.type) ||
    file.size > 1024 * 1024
  )
    throw Error(tx('请选择 1 MiB 以内的 PNG 或 JPEG。'))
  const reader = new FileReader()
  const url = await new Promise<string>((yes, no) => {
    reader.onload = () => yes(String(reader.result))
    reader.onerror = no
    reader.readAsDataURL(file)
  })
  const im = await imageOf(url)
  if (im.width * im.height > 16000000) throw Error(tx('标识分辨率过大。'))
  const c = document.createElement('canvas')
  c.width = 384
  c.height = 128
  const scale = Math.min(c.width / im.width, c.height / im.height)
  c.getContext('2d')!.drawImage(
    im,
    (384 - im.width * scale) / 2,
    (128 - im.height * scale) / 2,
    im.width * scale,
    im.height * scale,
  )
  return c.toDataURL('image/png')
}
export async function renderBrief(
  l: Layout,
  input: TaskRow[] | Single,
  preview = false,
) {
  const rows = Array.isArray(input) ? input : [],
    s = rollup(rows)
  const counts = Array.isArray(input) ? s.counts : input.counts
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const brand = l.color === 'standard' ? '#086D60' : '#' + l.color
  const sheets: Draw[][] = [],
    images: string[] = [],
    count = Math.max(1, Math.ceil(rows.length / 9))
  const logo = l.logo ? await imageOf(l.logo) : null
  const c = document.createElement('canvas')
  c.width = preview ? 1785 : 1
  c.height = preview ? 2526 : 1
  const pen = c.getContext('2d')!
  pen.scale(3, 3)
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    pen.fillStyle = color
    sheets.at(-1)!.push({ op: 'rect', x, y, w, h, color })
    if (preview) pen.fillRect(x, y, w, h)
  }
  function text(
    v: string | number,
    x: number,
    y: number,
    size = 10,
    color = '#19354a',
    bold = false,
    max = 504,
  ) {
    pen.font =
      (bold ? '600 ' : '400 ') + size + 'px "Microsoft YaHei", sans-serif'
    pen.fillStyle = color
    const raw = String(v).replace(/[\r\n]/g, ' ')
    let a = raw
    if (pen.measureText(a).width > max) {
      let n = Math.min(a.length, 180)
      do {
        n--
        a =
          raw.slice(0, Math.ceil(n * 0.56)) +
          '…' +
          raw.slice(raw.length - Math.floor(n * 0.44))
      } while (n > 1 && pen.measureText(a).width > max)
    }
    sheets.at(-1)!.push({ op: 'text', text: a, x, y, size, color, bold })
    if (preview) pen.fillText(a, x, y, max)
  }
  function wrap(
    v: string,
    x: number,
    y: number,
    width: number,
    maxLines: number,
  ) {
    let line = '',
      n = 0
    for (const ch of v) {
      pen.font = '10px "Microsoft YaHei", sans-serif'
      if (pen.measureText(line + ch).width > width) {
        if (++n === maxLines) {
          text(line.slice(0, -1) + '…', x, y)
          return
        }
        text(line, x, y)
        line = ''
        y += 15
      }
      line += ch
    }
    text(line, x, y)
  }
  const date = new Date().toLocaleString(dateLocale(), { hour12: false })
  for (let page = 0; page < count; page++) {
    sheets.push([])
    rect(0, 0, 595, 842, 'white')
    rect(0, 0, 595, 6, brand)
    if (logo) pen.drawImage(logo, 448, 24, 108, 36)
    text(l.company || tx('核表记  /  RowRecheck'), 39, 44, 12, brand, true, 400)
    text(defaultTitle(l.title), 39, 83, 20, '#163246', true, 515)
    text(tx('核对简报    ') + date, 40, 107, 9, '#526b7c')
    text(
      locale() === 'en'
        ? 'Page ' + (page + 1) + ' / ' + count
        : '第 ' + (page + 1) + ' / ' + count + ' 页',
      475,
      107,
      9,
      '#526b7c',
    )
    rect(39, 125, 517, 71, '#f0f6f7')
    ;[
      tx('核对分组'),
      tx('变化'),
      tx('新增'),
      tx('移除'),
      tx('待确认'),
      tx('一致'),
    ].forEach((k, i) => {
      const x = 50 + i * 86
      text(k, x, 147, 9, '#526b7c')
      text(
        [
          total,
          counts.changed,
          counts.added,
          counts.removed,
          counts.pending,
          counts.same,
        ][i],
        x,
        177,
        15,
        i === 4 && counts.pending ? '#a45211' : brand,
        true,
      )
    })
    if (Array.isArray(input)) {
      text(tx('任务清单'), 39, 225, 13, brand, true)
      text(
        tx('已完成 ') +
          s.completed +
          tx(' 对     失败 ') +
          s.failed +
          tx(' 对     待核对 ') +
          s.waiting +
          tx(' 对     未配对 ') +
          s.unpaired +
          tx(' 份'),
        208,
        225,
        10,
      )
      rect(39, 239, 517, 28, brand)
      const xs = [48, 93, 351, 420, 485]
      ;[
        tx('任务'),
        tx('上期 / 本期'),
        tx('状态'),
        tx('差异组'),
        tx('待确认'),
      ].forEach((label, i) => text(label, xs[i], 257, 9, 'white', true))
      rows.slice(page * 9, page * 9 + 9).forEach((r, i) => {
        const y = 268 + i * 46
        if (i % 2 === 0) rect(39, y, 517, 46, '#f3f7f9')
        text('#' + r.id, xs[0], y + 26, 9)
        text(
          r.unknown
            ? tx('期别未定 · ') + fileLabel(r.unknown)
            : fileLabel(r.a) || '—',
          xs[1],
          y + 17,
          9,
          '#334d60',
          false,
          244,
        )
        text(fileLabel(r.b) || '—', xs[1], y + 33, 9, '#334d60', false, 244)
        text(rowState(r), xs[2], y + 26, 9, r.out ? brand : '#a44a17', true)
        const a = r.out?.counts
        text(a ? a.changed + a.added + a.removed : '—', xs[3], y + 26)
        text(a?.pending ?? '—', xs[4], y + 26)
      })
      text(
        tx(
          '仅统计已完成的文件对。差异组含变化、新增、移除。长路径缩略显示，源值请查看完整 Excel。',
        ),
        40,
        700,
        9,
      )
    } else {
      text(tx(input.kind) + tx('核对  /  文件与范围'), 39, 236, 13, brand, true)
      input.sources.forEach((v, i) => {
        text(i ? tx('本期') : tx('上期'), 40, 277 + 90 * i, 11, brand, true)
        wrap(v, 40, 301 + 90 * i, 504, 4)
      })
      text(tx('分组分布'), 39, 500, 13, brand, true)
      ;[tx('变化'), tx('新增'), tx('移除'), tx('待确认'), tx('一致')].forEach(
        (label, i) => {
          rect(
            40 + i * 100,
            557,
            9,
            9,
            [brand, '#5fb6a0', '#c86e4c', '#deab43', '#cddce5'][i],
          )
          text(label, 55 + i * 100, 566, 10)
        },
      )
      let left = 39
      ;[
        counts.changed,
        counts.added,
        counts.removed,
        counts.pending,
        counts.same,
      ].forEach((v, i) => {
        const w = (v / Math.max(1, total)) * 517
        rect(
          left,
          523,
          w,
          16,
          [brand, '#5fb6a0', '#c86e4c', '#deab43', '#cddce5'][i],
        )
        left += w
      })
      text(
        tx(
          '待确认项请回到核对结果中复核。完整原值、源行和详细设置请查看 Excel 报告。',
        ),
        40,
        605,
      )
    }
    if (l.note) wrap(l.note, 40, 726, 505, 3)
    rect(39, 771, 517, 1, '#cedce1')
    text(
      tx('制表人　') + (l.author || '________________'),
      40,
      798,
      10,
      '#334d60',
      false,
      245,
    )
    text(
      tx('复核人　') + (l.reviewer || '________________'),
      310,
      798,
      10,
      '#334d60',
      false,
      245,
    )
    if (preview) images.push(c.toDataURL('image/jpeg', 0.95))
  }
  c.width = 0
  return { images, pdf: () => textPdf(sheets, logo) }
}
export async function pdfReport(l: Layout, input: TaskRow[] | Single) {
  return (await renderBrief(l, input)).pdf()
}

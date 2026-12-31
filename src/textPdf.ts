import { msg as tx } from './i18n'
// A self-contained A4 PDF. Each embedded Type 3 font contains only the glyphs
// used by this document, with a ToUnicode map for selection and search.
export type Draw =
  | { op: 'rect'; x: number; y: number; w: number; h: number; color: string }
  | {
      op: 'text'
      x: number
      y: number
      size: number
      color: string
      bold: boolean
      text: string
    }
const enc = new TextEncoder()
const hex = (n: number, d = 2) => n.toString(16).padStart(d, '0')
function utf16(s: string) {
  let r = ''
  for (let i = 0; i < s.length; i++) r += hex(s.charCodeAt(i), 4)
  return r
}
const fmt = (n: number) => String(Number(n.toFixed(4)))
function color(c: string) {
  if (c === 'white') return '1 1 1 rg'
  if (!/^#[0-9a-f]{6}$/i.test(c)) throw Error(tx('无效配色'))
  return (
    [1, 3, 5].map((i) => fmt(parseInt(c.slice(i, i + 2), 16) / 255)).join(' ') +
    ' rg'
  )
}
type Glyph = {
  char: string
  width: number
  bold: boolean
  code: number
  bank: number
  object: number
}
export async function textPdf(sheets: Draw[][], logo: HTMLImageElement | null) {
  const parts: BlobPart[] = [],
    offsets = [0]
  let length = 0
  function add(s: string | Uint8Array<ArrayBuffer>) {
    const b = typeof s === 'string' ? enc.encode(s) : s
    length += b.length
    parts.push(b)
  }
  function obj(body: string, data?: Uint8Array<ArrayBuffer>) {
    const id = offsets.length
    offsets.push(length)
    add(
      id +
        ' 0 obj\n<< ' +
        body +
        (data ? ' /Length ' + data.byteLength : '') +
        ' >>\n',
    )
    if (data) {
      add('stream\n')
      add(data)
      add('\nendstream\n')
    }
    add('endobj\n')
    return id
  }
  add('%PDF-1.4\n%âãÏÓ\n')
  obj('/Type /Catalog /Pages 2 0 R')
  obj(
    '/Type /Pages /Count ' +
      sheets.length +
      ' /Kids [' +
      sheets.map((_, i) => 3 + 2 * i + ' 0 R').join(' ') +
      ']',
  )
  const resource = 3 + 2 * sheets.length
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  const glyphs = new Map<string, Glyph>()
  function assign(char: string, bold: boolean) {
    const key = Number(bold) + char
    let g = glyphs.get(key)
    if (!g) {
      pen.font = (bold ? '600 ' : '400 ') + '96px "Microsoft YaHei", sans-serif'
      g = {
        char,
        bold,
        width: Math.round((pen.measureText(char).width / 96) * 1000),
        code: (glyphs.size % 240) + 1,
        bank: Math.floor(glyphs.size / 240),
        object: 0,
      }
      glyphs.set(key, g)
    }
    return g
  }
  for (const [i, page] of sheets.entries()) {
    const stream: string[] = []
    for (const p of page) {
      stream.push(color(p.color))
      if (p.op === 'rect') {
        stream.push(
          [p.x, 842 - p.y - p.h, p.w, p.h].map(fmt).join(' ') + ' re f',
        )
        continue
      }
      stream.push('BT 1 0 0 1 ' + fmt(p.x) + ' ' + fmt(842 - p.y) + ' Tm')
      let bank = -1,
        run = ''
      for (const char of p.text) {
        const glyph = assign(char, p.bold)
        if (bank !== glyph.bank) {
          if (run) stream.push('<' + run + '> Tj')
          bank = glyph.bank
          run = ''
          stream.push('/F' + bank + ' ' + p.size + ' Tf')
        }
        run += hex(glyph.code)
      }
      if (run) stream.push('<' + run + '> Tj')
      stream.push('ET')
    }
    if (logo) stream.push('q 108 0 0 36 448 782 cm /Logo Do Q')
    obj(
      '/Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources ' +
        resource +
        ' 0 R /Contents ' +
        (4 + 2 * i) +
        ' 0 R',
    )
    obj('', enc.encode(stream.join('\n')))
  }
  const all = [...glyphs.values()]
  const banks = Math.ceil(all.length / 240)
  const firstFont = resource + 1 + all.length + 1
  obj(
    '/Font << ' +
      Array.from(
        { length: banks },
        (_, i) => '/F' + i + ' ' + (firstFont + i * 2) + ' 0 R',
      ).join(' ') +
      ' >>' +
      (logo
        ? ' /XObject << /Logo ' + (firstFont + 2 * banks - 1) + ' 0 R >>'
        : ''),
  )
  for (const [i, g] of all.entries()) {
    pen.clearRect(0, 0, 128, 128)
    pen.font = (g.bold ? '600 ' : '400 ') + '96px "Microsoft YaHei", sans-serif'
    pen.fillText(g.char, 10, 98)
    const bitmap = pen.getImageData(0, 0, 128, 128).data
    const bits = new Uint8Array(2048)
    for (let j = 0; j < 16384; j++)
      if (bitmap[j * 4 + 3] < 115) bits[j >> 3] |= 128 >> (j % 8)
    const bytes = await new Response(
      new Blob([bits]).stream().pipeThrough(new CompressionStream('deflate')),
    ).arrayBuffer()
    const command =
      g.width +
      ' 0 -105 -313 1230 1022 d1\nq 1333.333 0 0 1333.333 -104.167 -312.5 cm\nBI /W 128 /H 128 /BPC 1 /IM true /F [/AHx /Fl] ID\n' +
      Array.from(new Uint8Array(bytes), (n) => hex(n)).join('') +
      '>\nEI\nQ'
    g.object = obj('', enc.encode(command))
    if (i % 64 === 63) await new Promise((r) => setTimeout(r, 0))
  }
  for (let i = 0; i < banks; i++) {
    const bank = all.slice(i * 240, i * 240 + 240)
    const cmap = [
      '/CIDInit /ProcSet findresource begin',
      '12 dict begin',
      'begincmap',
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
      '/CMapName /RowUnicode def',
      '/CMapType 2 def',
      '1 begincodespacerange',
      '<00> <FF>',
      'endcodespacerange',
    ]
    for (let k = 0; k < bank.length; k += 100) {
      const group = bank.slice(k, k + 100)
      cmap.push(
        group.length + ' beginbfchar',
        ...group.map((g) => '<' + hex(g.code) + '> <' + utf16(g.char) + '>'),
        'endbfchar',
      )
    }
    cmap.push(
      'endcmap',
      'CMapName currentdict /CMap defineresource pop',
      'end',
      'end',
    )
    const unicode = obj('', enc.encode(cmap.join('\n')))
    obj(
      '/Type /Font /Subtype /Type3 /Name /F' +
        i +
        ' /FontBBox [-105 -313 1230 1022] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << ' +
        bank.map((g) => '/g' + g.code + ' ' + g.object + ' 0 R').join(' ') +
        ' >> /Encoding << /Type /Encoding /Differences [1 ' +
        bank.map((g) => '/g' + g.code).join(' ') +
        '] >> /FirstChar 1 /LastChar ' +
        bank.length +
        ' /Widths [' +
        bank.map((g) => g.width).join(' ') +
        '] /ToUnicode ' +
        unicode +
        ' 0 R /Resources << >>',
    )
  }
  if (logo) {
    canvas.width = 384
    canvas.height = 128
    pen.fillStyle = '#ffffff'
    pen.fillRect(0, 0, 384, 128)
    pen.drawImage(logo, 0, 0, 384, 128)
    const file = await new Promise<Blob>((ok, no) =>
      canvas.toBlob(
        (b) => (b ? ok(b) : no(Error(tx('标识生成失败')))),
        'image/jpeg',
        0.98,
      ),
    )
    obj(
      '/Type /XObject /Subtype /Image /Width 384 /Height 128 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',
      new Uint8Array(await file.arrayBuffer()),
    )
  }
  canvas.width = 0
  const start = length
  add('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n')
  for (const n of offsets.slice(1))
    add(String(n).padStart(10, '0') + ' 00000 n \n')
  add(
    'trailer\n<< /Size ' +
      offsets.length +
      ' /Root 1 0 R >>\nstartxref\n' +
      start +
      '\n%%EOF\n',
  )
  return new Blob(parts, { type: 'application/pdf' })
}

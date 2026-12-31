import { msg as tx } from './i18n'
import {
  ZipReader,
  ZipWriter,
  Uint8ArrayReader,
  Uint8ArrayWriter,
} from '@zip.js/zip.js'
export { column } from './column'
export async function rewrite(
  raw: ArrayBuffer,
  update: (
    get: (path: string) => Promise<string>,
  ) => Promise<Map<string, string | ReadableStream<Uint8Array>>>,
) {
  const settings = { useWebWorkers: false, useCompressionStream: true }
  const zip = new ZipReader(new Uint8ArrayReader(new Uint8Array(raw)), settings)
  const out = new ZipWriter(new Uint8ArrayWriter(), settings)
  try {
    const entries = await zip.getEntries()
    if (
      entries.some((e) => e.filename.startsWith('_xmlsignatures/')) ||
      new Set(entries.map((e) => e.filename)).size !== entries.length
    )
      throw Error(tx('签名或重名部件不支持标记。'))
    const patches = await update(async (path) => {
      const part = entries.find((e) => e.filename === path)
      if (!part || part.directory) throw Error(tx('找不到工作簿部件 ') + path)
      const xml = new TextDecoder('utf-8', { fatal: true }).decode(
        await part.getData(new Uint8ArrayWriter(), { checkSignature: true }),
      )
      if (/<!DOCTYPE/i.test(xml)) throw Error(tx('不支持该 XML 结构。'))
      return xml
    })
    for (const part of entries) {
      if (part.directory) continue
      const data = patches.get(part.filename)
      if (data instanceof ReadableStream)
        await out.add(part.filename, data, { zip64: false, level: 1 })
      else
        await out.add(
          part.filename,
          new Uint8ArrayReader(
            data === undefined
              ? await part.getData(new Uint8ArrayWriter(), {
                  checkSignature: true,
                })
              : new TextEncoder().encode(data),
          ),
        )
    }
    const bytes = await out.close()
    if (
      bytes.byteOffset === 0 &&
      bytes.byteLength === bytes.buffer.byteLength &&
      bytes.buffer instanceof ArrayBuffer
    )
      return bytes.buffer
    return bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer
  } finally {
    await zip.close()
  }
}

// Inline the built assets for a user who opens the tool directly from disk.
import { readFile, writeFile } from 'node:fs/promises'
const read = (path) => readFile('dist/' + path, 'utf8')
let html = await read('index.html')
const license = (await readFile('LICENSE', 'utf8')).trim()
if (!license.startsWith('MIT License') || license.includes('--'))
  throw Error('Invalid project license')
html = html.replace('<head>', () => '<head><!--\n' + license + '\n-->')
const js = html.match(/<script[^>]+src="([^"]+)"[^>]*><\/script>/)
const css = html.match(/<link[^>]+href="([^"]+\.css)"[^>]*>/)
if (!js || !css) throw Error('Missing bundle')
const script = (await read(js[1]))
  .replace(/<\/script/gi, '<\\/script')
  // Prevent the HTML tokenizer entering a double-escaped state inside inline worker strings.
  .replace(/<(?=script\b|!--)/gi, '\\x3c')
if (/<(?:\/?script\b|!--)/i.test(script))
  throw Error('Unsafe inline script delimiter')
const style = await read(css[1])
const policy =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob: data:; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'\">"
html = html
  .replace(js[0], '')
  .replace(css[0], () => policy + '<style>' + style + '</style>')
  .replace(
    '</body>',
    () => '<script type="module">' + script + '</script></body>',
  )
await writeFile('dist/RowRecheck.html', html)

await writeFile('dist/ROWRECHECK-LICENSE.txt', license+'\n')
await writeFile('dist/THIRD-PARTY-NOTICES.txt', await readFile('THIRD-PARTY-NOTICES.txt'))

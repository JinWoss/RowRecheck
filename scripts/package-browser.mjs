// Build after the normal offline app. Nothing outside this explicit list enters the ZIP.
import { readFile, writeFile } from 'node:fs/promises'
import { ZipWriter, Uint8ArrayWriter, Uint8ArrayReader } from '@zip.js/zip.js'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const offline = await readFile('dist/RowRecheck.html')
const meta = JSON.parse(await readFile('package.json', 'utf8'))
assert(offline.includes(meta.version) && offline.includes("connect-src 'none'"))
const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false })
const add = (name, content) =>
  zip.add(name, new Uint8ArrayReader(Buffer.from(content)), { zip64: false })
const load = (name) => readFile(name, 'utf8').then(JSON.parse)
const escape = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const sections = (rows) =>
  rows
    .map(
      ([category, title, steps], i) =>
        '<section><small>' +
        String(i + 1).padStart(2, '0') +
        ' · ' +
        escape(category) +
        '</small><h2>' +
        escape(title) +
        '</h2><ol>' +
        steps.map((x) => '<li>' + escape(x) + '</li>').join('') +
        '</ol></section>',
    )
    .join('')
const head =
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;;style-src &#39;unsafe-inline&#39;;base-uri &#39;none&#39;"><title>核表记 · RowRecheck | Guide</title><style>body{margin:auto;max-width:780px;padding:30px 6%;font:16px/1.7 Segoe UI,Microsoft YaHei,sans-serif;color:#153347}h1{line-height:1.3}nav{display:flex;gap:20px;flex-wrap:wrap}a,small{color:#067264;font-weight:650}a:first-child{color:white;background:#086c60;text-decoration:none;padding:7px 15px;border-radius:7px}nav{align-items:center}section{border-top:1px solid #cadae1;margin:32px 0;padding-top:16px}h2{font-size:21px;margin:4px 0}li{margin:5px 0}ol{padding-left:1.4em}article{margin:50px 0}p{background:#eff8f6;padding:14px}@media print{nav{display:none}section{break-inside:avoid}article{break-before:page}}</style></head><body>'
const nav =
  '<nav><a href="RowRecheck.html">打开核表记 / Open RowRecheck</a><a href="#en">English</a><a href="#zh">简体中文</a></nav>'
const info =
  '<h1>核表记 · RowRecheck</h1><small>v' +
  escape(meta.version) +
  ' · 双语公开测试版 / Bilingual public beta</small>'
const zh =
  '<article id="zh"><h2>选择语言</h2><p>请先完整解压，再打开 RowRecheck.html。首页右上角可选跟随系统、简体中文或 English。自动模式使用浏览器首选语言，中文环境显示简体中文，其余显示英文。已保存的历史报告不变。更新前请备份并保留旧版目录。</p><p>samples 目录中的模拟样表包含英国库存、美国订单及欧洲报价。价格和币种按原值核对，不执行货币换算。仅使用模拟数据试用，不要发送真实客户表格。</p>' +
  sections(await load('src/guide.json')) +
  '</article>'
const en =
  '<article id="en" lang="en"><h2>Choose a language</h2>' +
  nav +
  '<p>Extract all files and open RowRecheck.html. Choose System, 简体中文 or English at the top right of Home. System follows the first browser preference. Chinese locales use Simplified Chinese and others use English. Switching never changes saved reports. Back up before upgrading and keep the old folder.</p><p>Try the synthetic UK stock, US order and EU quote files in samples. Use the Supplier quotes template for EU quotes. Currency codes are compared without conversion. Never share private records.</p>' +
  sections(await load('src/guide.en.json')) +
  '</article>'
await add('RowRecheck.html', offline)
await add('Guide.html', head + nav + info + zh + en + '</body></html>')
for (const [source, target] of [
  ['LICENSE', 'ROWRECHECK-LICENSE.txt'],
  ['THIRD-PARTY-NOTICES.txt', 'THIRD-PARTY-NOTICES.txt'],
  ['docs/dependencies.json', 'dependencies.json'],
])
  await add(target, await readFile(source))
for (const name of [
  'us-orders-previous',
  'us-orders-current',
  'uk-stock-09',
  'uk-stock-10',
  'uk-stock-11',
  'eu-quotes-previous',
  'eu-quotes-current',
]) {
  const path = 'samples/' + name + '.csv'
  await add(path, await readFile(path))
}
const name = 'RowRecheck-v' + meta.version + '-browser.zip'
const kit = await zip.close()
await writeFile('dist/' + name, kit)
await writeFile(
  'dist/SHA256SUMS.txt',
  [
    [name, kit],
    ['RowRecheck.html', offline],
  ]
    .map(
      ([n, b]) =>
        createHash('sha256').update(b).digest('hex') + '  ' + n + '\n',
    )
    .join(''),
)
console.log(name)

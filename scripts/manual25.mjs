import {readFile, writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import { chromium } from '@playwright/test'
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs'
import assert from 'node:assert/strict'
const guide=JSON.parse(await readFile('src/guide.json','utf8'))
const {version}=JSON.parse(await readFile('package.json','utf8'))
const titles=['快速上手','识别表头与选择模板','核对规则与任务恢复','批量处理与交付报告','数据管理与问题排查']
const escape=t=>t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const num=i=>String(i+1).padStart(2,'0')
const entry=i=>{
 const [name,title,lines]=guide[i]
 return '<section id="s'+i+'"><h2><b>'+num(i)+'</b>'+escape(title)+'</h2><ol>'+lines.map(t=>'<li>'+escape(t)+'</li>').join('')+'</ol></section>'
}
const links=guide.map(([name,title],i)=>'<a href="#s'+i+'"><b>'+num(i)+'</b>'+escape(name)+'<span>'+String(1+Math.ceil(i/2))+'</span></a>').join('')
const css=`
@page{size:A4;margin:0}
*{box-sizing:border-box}
html{font:11pt/1.75 "Microsoft YaHei","Segoe UI",sans-serif;color:#213d51;background:#edf3f6}
body{margin:0}
main{margin:20px auto;width:min(210mm,100%);padding:14mm 17mm;background:white;position:relative;min-height:297mm}
header,footer,h2,a{display:flex;align-items:center;gap:10px}
header,footer{justify-content:space-between}
header{border-bottom:1px solid #b9d8d3;padding-bottom:12px;color:#156757;font-weight:bold}
header strong{font-size:14pt}
header span,footer{font-size:10pt;color:#547181}
h1{font-size:22pt;color:#123a47;margin:20px 0 24px}
h2{font-size:14pt;color:#086759;margin:18px 0 10px}
b{display:inline-block;font:600 11pt "Segoe UI",sans-serif;color:#10776b}
h2 b{background:#e6f4f0;text-align:center;padding:6px 8px;border-radius:5px}
ol{padding-left:23px;margin:8px 0}
li{padding-left:5px;margin:6px 0}
li::marker{color:#097866;font-weight:bold}
section+section{margin-top:24px;border-top:1px solid #e2eaee}
footer{position:absolute;bottom:11mm;left:17mm;right:17mm;border-top:1px solid #d0dfe6;padding-top:9px}
footer a{border:0;color:#4a6977}
nav{display:grid;grid-template-columns:1fr 1fr;gap:0 30px}
a{text-decoration:none;color:#224558;padding:7px 0;border-bottom:1px solid #e1e9ec}
a span{margin-left:auto;color:#58788b}
aside{background:#e9f6f3;color:#185a54;border-left:3px solid #107868;padding:12px 16px;margin:20px 0}
h3{font-size:12pt;margin:24px 0 6px}
@media screen and (max-width:750px){main{padding:20px;margin:5px auto;min-height:auto}footer{position:static;margin-top:20px}nav{grid-template-columns:1fr}}
@media print{main{margin:0;break-after:page}main:last-child{break-after:auto}html{background:white;print-color-adjust:exact}}`
const pages=titles.map((title,i)=>'<main><header><strong>核表记　RowRecheck</strong><span>用户手册　v'+version+'</span></header><h1>'+title+'</h1>'+(i?entry(i*2-1)+entry(i*2):'<aside>请先解压试用包。Windows 便携版在 Windows-x64 目录，浏览器版可直接打开 RowRecheck.html。两种版本的本机历史各自独立。</aside>'+entry(0)+'<h3 id="index">章节索引</h3><nav>'+links+'</nav><aside>首次试用建议从 samples/business24 选一组模拟样表。原表不会被改写，核对完成后请按需保存结果。</aside>')+'<footer><a href="#index">返回章节索引</a><span>核表记　/　'+title+'　　 '+(i+1)+' / 5</span></footer></main>').join('')
const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>核表记 · 用户手册</title><style>'+css+'</style><body>'+pages+'</body></html>'
const dest='docs/manual-'+version
await writeFile(dest+'.html',html)
const browser=await chromium.launch({channel:'chrome'})
try{
const p=await browser.newPage({offline:true,viewport:{width:1060,height:1100}})
await p.goto(pathToFileURL(dest+'.html').href)
await p.emulateMedia({media:'print'})
await p.evaluate(()=>document.fonts.ready)
const margins=await p.locator('main').evaluateAll(pages=>pages.map(p=>p.querySelector('footer').getBoundingClientRect().top-p.querySelector('footer').previousElementSibling.getBoundingClientRect().bottom))
console.log('space before footer',margins)
assert(margins.every(x=>x>8))
await p.pdf({path:dest+'.pdf',printBackground:true,preferCSSPageSize:true,tagged:true,outline:true})
}finally{await browser.close()}
const job=getDocument({data:new Uint8Array(await readFile(dest+'.pdf'))})
try{
const pdf=await job.promise
assert.equal(pdf.numPages,5)
for(let i=0;i<5;i++){
const p=await pdf.getPage(i+1)
const t=(await p.getTextContent()).items.map(x=>x.str).join('').replace(/\s/g,'')
assert(t.includes(titles[i]))
for(const j of i?[i*2-1,i*2]:[0])assert(t.includes(guide[j][1].replace(/\s/g,'')))
}
console.log('manual pages and searchable text passed')
}finally{await job.destroy()}


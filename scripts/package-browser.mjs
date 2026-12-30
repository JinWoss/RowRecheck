// Run after pnpm build from the project root. Only the files below enter the kit.
import {readFile,writeFile} from 'node:fs/promises'
import {ZipWriter, Uint8ArrayWriter, Uint8ArrayReader} from '@zip.js/zip.js'
import assert from 'node:assert/strict'
const { version } = JSON.parse(await readFile('package.json','utf8'))
const folder='docs/rc6/'
const guide=await readFile(folder+'开始试用.html','utf8')
assert.ok(guide.includes('href="../../dist/RowRecheck.html"')&&guide.includes(version))
const offline = await readFile('dist/RowRecheck.html','utf8')
assert.ok(offline.includes(version)&&offline.includes("connect-src 'none'"))
const files=new Map([
  ['RowRecheck.html','dist/RowRecheck.html'],
  ['ROWRECHECK-LICENSE.txt','LICENSE'],
  ['THIRD-PARTY-NOTICES.txt','THIRD-PARTY-NOTICES.txt'],
  ['用户手册.pdf','docs/RowRecheck-Guide-ZH.pdf'],
  ...['内测任务卡.md','核验答案.md','内测反馈表.txt','练习报价_上期.csv','练习报价_本期.csv','dependencies.json','LICENSING.md'].map(name=>[name,folder+name])
])
const zip=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false})
const add=(name,bytes)=>zip.add(name,new Uint8ArrayReader(bytes),{zip64:false})
await add('开始试用.html', new TextEncoder().encode(guide.replace('href="../../dist/RowRecheck.html"','href="RowRecheck.html"')))
for(const [name,path] of files)await add(name,await readFile(path))
const output='dist/RowRecheck-v'+version+'-browser.zip'
await writeFile(output,await zip.close())
console.log(output)


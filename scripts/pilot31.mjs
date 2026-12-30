import { chromium,expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const root=process.env.KIT_PATH || 'docs/rc6'
const browser=await chromium.launch({channel:'msedge'})
try{
 const ctx=await browser.newContext({offline:true,acceptDownloads:true})
 const external=[],errors=[]
 ctx.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())})
 ctx.on('page',p=>p.on('pageerror',e=>errors.push(String(e))))
 const page=await ctx.newPage()
 page.setDefaultTimeout(6000)
 await page.goto(pathToFileURL(join(root,'开始试用.html')).href)
 for(const [width,height] of [[390,790],[1100,762]]){
   await page.setViewportSize({width,height})
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await page.screenshot({path:'bench-results/pilot-'+width+'.png',fullPage:true})
 }
 const exportBtn=page.getByRole('button',{name:'保存反馈到本机'})
 await expect(exportBtn).toBeDisabled()
 const link=page.getByRole('link',{name:'打开核表记'})
 await expect(link).toHaveAttribute('href',process.env.KIT_PATH?'RowRecheck.html':'../../dist/RowRecheck.html')
 if(process.env.KIT_PATH){
  const popup=page.waitForEvent('popup')
  await link.click()
  const app=await popup
  await expect(app.getByRole('button',{name:'体验采购核对'})).toBeVisible()
  await app.close()
 }
 await page.getByLabel('任务 1 完成情况').selectOption({label:'独立完成'})
 await page.getByLabel('任务 2 完成情况').selectOption({label:'遇到困难'})
 await page.getByLabel('最需要改进').selectOption({label:'导出报告'})
 await page.getByText('查看核验答案',{exact:false}).click()
 await expect(page.getByText(/11.30.*12.43/)).toBeVisible()
 const ready=page.waitForEvent('download')
 await exportBtn.click()
 const d=await ready
 const txt=await readFile(await d.path(),'utf8')
 assert.match(txt,/0.13.0-rc.6/)
 assert.match(txt,/任务 1.*独立完成/)
 assert.match(txt,/任务 2.*遇到困难/)
 assert.match(txt,/任务 3.*未尝试/)
 assert.match(txt,/导出报告/)
 assert.doesNotMatch(txt,/0008|C:|D:|@|\.xlsx|\.csv|S01|12\.43/)
 await page.getByRole('button',{name:'清空选择'}).click()
 await expect(exportBtn).toBeDisabled()
 assert.deepEqual(external,[])
 assert.deepEqual(errors,[])
 console.log('Pilot passed: responsive, local app link, answer reveal, anonymous download, reset, no external requests')
}finally{await browser.close()}



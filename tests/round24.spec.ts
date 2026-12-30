import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import ExcelJS from 'exceljs'
const root = 'bench-results/'
const pass = 'test-only-task-2026'
const click = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).click()
async function save(p: Page, name: string, dest: string) {
  const ev = p.waitForEvent('download')
  await click(p, name)
  await (await ev).saveAs(root + dest)
}
async function lock(p: Page) {
  await click(p, '保存可编辑任务')
  await p.getByLabel('任务名称', { exact: true }).fill('月末复盘')
  await p.screenshot({ path: root + 'lock24.png' })
  await p.getByLabel('任务口令', { exact: true }).fill(pass)
  await p.getByLabel('再输一次').fill('different-pass')
  await click(p, '加密保存')
  await expect(p.locator('dialog')).toContainText('两次口令不一致')
  await p.getByLabel('再输一次').fill(pass)
  await click(p, '加密保存')
  await expect(p.getByText(/已加密保存。可在/).first()).toBeVisible()
}
async function unlock(p: Page) {
  await click(p, '全部历史')
  await click(p, '解锁编辑')
  const field = p.getByLabel('任务口令', { exact: true })
  await field.fill('bad-password')
  await click(p, '解锁并继续')
  await expect(p.locator('dialog')).toContainText('当前工作未更改')
  await field.fill(pass)
  await click(p, '解锁并继续')
  await expect(p.getByText(/已解锁并重新核对/).first()).toBeVisible()
}
test.beforeEach(async ({ page: p }) => {
  await p.setViewportSize({ width: 1440, height: 1050 })
  p.setDefaultTimeout(10000)
  await p.context().setOffline(true)
  await p.goto(pathToFileURL('dist/RowRecheck.html').href)
})
for (const name of ['采购报价', '库存', '供应商对账', '订单']) {
  test(name + ' · 中英异名列到报告回读', async ({ page: p }) => {
    await click(p, name === '库存' ? '库存核对' : '通用核对')
    for (const [i, side] of ['上期', '本期'].entries()) {
      await p
        .locator('.slot input[type=file]')
        .nth(i)
        .setInputFiles('samples/business24/' + name + '_' + side + '.xlsx')
      await expect(
        p.getByLabel(side + '表头起始行', { exact: true }),
      ).toHaveValue('3')
      await expect(
        p.getByLabel(side + '表头行数', { exact: true }),
      ).toHaveValue(name === '采购报价' && !i ? '4' : '1')
      if (name === '供应商对账') await p.getByLabel(side + '截止行').fill('6')
    }
    await click(p, '确认字段')
    if (name !== '库存')
      await expect(p.locator('.advice24')).toContainText('5 组异名对应')
    if (name === '采购报价')
      await p.screenshot({ path: root + 'suggest24.png', fullPage: true })
    await click(p, '开始核对')
    if (name === '库存') {
      await click(p, '核实单位')
      await p.getByLabel('每箱件数').fill('12')
      await p.getByLabel('确认依据').fill('包装清单')
      await click(p, '确认换算')
      await lock(p)
      await p.reload()
      await unlock(p)
      await expect(
        p.getByText('已全部核对', { exact: false }).first(),
      ).toBeVisible()
    } else {
      await expect(
        p.getByRole('button', {
          name: name === '订单' ? '变化 3' : '变化 2',
          exact: true,
        }),
      ).toBeVisible()
    }
    await save(p, '导出报告', name + '24.xlsx')
    const w = new ExcelJS.Workbook()
    await w.xlsx.readFile(root + name + '24.xlsx')
    expect(w.worksheets.length).toBeGreaterThan(1)
    if (name === '库存') expect(JSON.stringify(w.model)).toContain('包装清单')
    if (name !== '采购报价') return
    await lock(p)
    const data = await p.evaluate(async () => {
      const req = indexedDB.open('rowrecheck-work-v1')
      const db = await new Promise<IDBDatabase>((ok) => {
        req.onsuccess = () => ok(req.result)
      })
      const get = (key: string) =>
        new Promise<any[]>((ok) => {
          const r = db.transaction(key).objectStore(key).getAll()
          r.onsuccess = () => ok(r.result)
        })
      const reports = await get('reports'),
        [b] = await get('files')
      db.close()
      return [
        JSON.stringify(reports),
        await b.text(),
        JSON.stringify(localStorage),
      ].join(' ')
    })
    for (const text of ['采购报价', '物料编号', pass])
      expect(data).not.toContain(text)
    await p.reload()
    await click(p, '隐藏记录')
    await p.reload()
    await expect(p.locator('.recent23')).toHaveCount(0)
    await click(p, '显示记录')
    await expect(p.locator('.recent23')).toContainText('月末复盘')
    await click(p, '备份与恢复')
    await p.getByLabel('备份口令', { exact: true }).fill('another-backup-pass')
    await p.getByLabel('再次输入口令').fill('another-backup-pass')
    await save(p, '生成加密备份', 'task24.rrbackup')
    await click(p, '清除记录')
    await p.locator('dialog input').fill('清除历史')
    await click(p, '永久清除')
    await expect(p.locator('dialog')).toContainText('已清除本机')
    await click(p, '恢复备份')
    await p.getByLabel('选择备份文件').setInputFiles(root + 'task24.rrbackup')
    await p.getByLabel('备份口令', { exact: true }).fill('another-backup-pass')
    await click(p, '验证备份')
    await expect(p.locator('dialog')).toContainText('1 个加密任务')
    await click(p, '确认恢复')
    await expect(p.locator('dialog')).toContainText('恢复完成')
    await p.reload()
    await unlock(p)
    await save(p, '标记本期副本', 'edit24.xlsx')
    await click(p, '调整字段')
    await expect(p.locator('.mapping-intro')).toContainText('匹配 2 列')
    await click(p, '开始核对')
    await click(p, '导出 PDF')
    await p.getByLabel('报告标题', { exact: true }).fill('华南采购报价复盘')
    await click(p, '打印预览')
    await expect(p.locator('.proof24 img')).toBeVisible()
    await p.screenshot({ path: root + 'preview24.png' })
    await p.pdf({
      path: root + 'printed24.pdf',
      preferCSSPageSize: true,
      printBackground: true,
    })
    await save(p, '保存可搜索 PDF', 'quote24.pdf')
    expect(
      (await readFile(root + 'quote24.pdf')).includes(
        Buffer.from('/ToUnicode'),
      ),
    ).toBe(true)
  })
}
test('批量两页打印预览 · 翻页、放大和整批打印', async ({ page: p }) => {
  await click(p, '批量核对')
  await p.getByLabel('自动配对文件').setInputFiles(
    Array.from({ length: 20 }, (_, i) => ({
      name:
        '门店' + (10 + Math.floor(i / 2)) + (i % 2 ? '_上期.csv' : '_本期.csv'),
      mimeType: 'text/csv',
      buffer: Buffer.from('ID,数量\n1,' + i),
    })),
  )
  await click(p, '开始批量核对')
  await click(p, '打印预览')
  await click(p, '下一页')
  await expect(p.locator('.proof24')).toContainText('2 / 2')
  await click(p, '放大')
  await click(p, '整页')
  await p.pdf({
    path: root + 'multiprint24.pdf',
    preferCSSPageSize: true,
    printBackground: true,
  })
  await save(p, '保存可搜索 PDF', 'multi24.pdf')
})

import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import ExcelJS from 'exceljs'
test.beforeEach(async ({ page }) => {
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/RowRecheck.html')).href)
})
test('侧栏、模式切换保护、快捷检索、差异逐项浏览', async ({ page }) => {
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 3000 })
  await click('收起侧栏')
  await click('展开侧栏')
  await page.keyboard.press('F1')
  await expect(page.getByRole('dialog')).toContainText('Ctrl')
  await page.keyboard.press('Escape')
  for (const n of ['通用核对', '载入订单示例', '确认字段', '开始核对'])
    await click(n)
  await expect(page.getByLabel('搜索匹配值')).toBeVisible()
  await page.keyboard.press('Control+f')
  await expect(page.getByLabel('搜索匹配值')).toBeFocused()
  await click('只看差异')
  await expect(page.locator('.diff-list tbody tr')).toHaveCount(4)
  await page.getByText('查看对照', { exact: true }).first().click()
  await click('下一组')
  await expect(page.getByRole('dialog')).toContainText('PO-2401 / 02')
  await page.keyboard.press('Escape')
  await click('库存核对')
  await click('取消')
  await expect(page.locator('.diff-list tbody tr')).toHaveCount(4)
  await click('库存核对')
  await click('保留文件并切换')
  await expect(page.locator('.fileline')).toHaveCount(2)
})
test('一次导入工作簿，跳过封面并复用第二张明细表，禁止同表自比', async ({
  page,
}) => {
  const w = new ExcelJS.Workbook()
  w.addWorksheet('说明').addRow(['使用说明'])
  for (const month of [10, 11]) {
    const s = w.addWorksheet(month + '月')
    s.addRows([['订单明细'], ['订单号', '单价'], ['P1', month]])
    s.mergeCells('A1:B1')
  }
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 3000 })
  await click('通用核对')
  await page
    .locator('.slot input[type=file]')
    .first()
    .setInputFiles({
      name: '多表.xlsx',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from(await w.xlsx.writeBuffer()),
    })
  await click('从上期工作簿选择')
  await expect(page.getByLabel('本期工作表')).toHaveValue('2')
  await page.getByLabel('本期工作表').selectOption('1')
  await expect(page.getByRole('button', { name: '确认字段' })).toBeDisabled()
  await page.getByLabel('本期工作表').selectOption('2')
  await click('展开上期预览')
  await expect(page.getByRole('dialog')).toContainText('P1')
  await page.keyboard.press('Escape')
  await click('确认字段')
  await click('开始核对')
  await expect(page.getByRole('button', { name: '变化 1' })).toBeVisible()
})
test('逐组复核暂存各组独立的箱规和确认依据，提交后清空草稿', async ({
  page,
}) => {
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 3000 })
  for (const name of ['试试下个月', '确认字段', '开始核对', '核实单位'])
    await click(name)
  const factor = page.getByPlaceholder('仅填正整数')
  const reason = page.getByLabel('确认依据', { exact: true })
  await factor.fill('12')
  await reason.fill('本期包装清单')
  await click('上一组')
  await expect(reason).toHaveValue('')
  await reason.fill('各仓独立')
  await click('下一组')
  await expect(factor).toHaveValue('12', { timeout: 1000 })
  await expect(reason).toHaveValue('本期包装清单')
  await click('确认换算')
  await click('查看拆仓')
  await expect(reason).toHaveValue('各仓独立')
  await click('保留待确认')
  await expect(
    page.getByRole('heading', { name: '1 组待确认', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('region', { name: '示例引导' })).toContainText(
    '共 5 组，1 组待确认',
  )
  await click('确认记录')
  await click('撤销本次确认')
  await click('核实单位')
  await expect(reason).toHaveValue('')
  await expect(factor).toHaveValue('')
})

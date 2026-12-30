import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import ExcelJS from 'exceljs'
async function offline(page: Page) {
  const requests: string[] = []
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) requests.push(req.url())
  })
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(path.resolve('dist/RowRecheck.html')).href)
  return requests
}
async function load(page: Page, side: number, name: string) {
  await page
    .locator('input[type=file]')
    .nth(side)
    .setInputFiles('samples/' + name)
  await expect(page.getByText(name, { exact: true })).toBeVisible()
}
test('断网直接打开，CSV 与工作簿混合，导出未完成报告并复读', async ({
  page,
}) => {
  const requests = await offline(page)
  await load(page, 0, '10.xlsx')
  await load(page, 1, '11.csv')
  await page.getByText('确认字段', { exact: true }).last().click()
  await page.getByRole('button', { name: '开始核对' }).click()
  await expect(page.getByText('2 组待确认')).toBeVisible()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出报告' }).click()
  const file = await pending
  expect(file.suggestedFilename()).toContain('含待确认')
  const book = new ExcelJS.Workbook()
  await book.xlsx.readFile(await file.path())
  expect(book.worksheets[0].getCell('B1').value).toBe('含待确认项')
  expect(book.worksheets[1].rowCount).toBe(12)
  expect(requests).toEqual([])
})
test('上期 CSV 和本期 XLSX 同名表头阻断，换表恢复', async ({ page }) => {
  await offline(page)
  await load(page, 0, '09.csv')
  await load(page, 1, 'duplicate-header.xlsx')
  await page.getByRole('button', { name: '确认字段' }).click()
  await expect(page.getByText(/表头重名/)).toBeVisible()
  await expect(page.getByRole('button', { name: '开始核对' })).toBeDisabled()
  await page.getByRole('button', { name: '返回选表' }).click()
  await load(page, 1, '10.xlsx')
  await page.getByRole('button', { name: '确认字段' }).click()
  await page.getByRole('button', { name: '开始核对' }).click()
  await expect(page.locator('.results tbody tr')).toHaveCount(6)
  await page.getByLabel('搜索物料号或门店').fill('001')
  await expect(page.locator('.results tbody tr')).toHaveCount(1)
})
test('小屏下无需整页横向滚动', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await offline(page)
  for (const name of ['载入示例', '确认字段', '开始核对']) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(360)
  }
})

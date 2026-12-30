import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import ExcelJS from 'exceljs'
test.beforeEach(async ({ page }) => {
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/RowRecheck.html')).href)
  await page.getByRole('button', { name: '通用核对' }).click()
})
test('规则保存、恢复、导出、重新导入和按容差核对', async ({ page }) => {
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 3500 })
  await click('载入订单示例')
  await click('确认字段')
  await click('设置单价的规则')
  await page.getByLabel('比较方式').selectOption('number')
  await page.getByLabel('绝对容差').fill('0.50')
  await click('应用设置')
  await click('保存通用规则')
  await page.getByLabel('通用规则名称').fill('单价核对')
  await click('确认保存')
  await page.reload()
  await click('通用核对')
  await click('载入订单示例')
  await click('确认字段')
  await page.getByLabel('选择通用规则').selectOption({ label: '单价核对' })
  await click('套用规则')
  const event = page.waitForEvent('download')
  await click('备份规则')
  const path = await (await event).path()
  await click('删除规则')
  await click('确认删除')
  await page.locator('input[aria-label="导入通用规则"]').setInputFiles(path)
  await expect(page.getByText(/已导入 1 条通用规则/)).toBeVisible()
  await click('开始核对')
  await expect(page.getByRole('button', { name: '一致 3' })).toBeVisible()
  await expect(page.locator('.diff-list')).toContainText('规则内一致')
})
test('按对应列标记原表副本', async ({ page }) => {
  for (const [i, file] of [
    'quotes-before.xlsx',
    'quotes-after.csv',
  ].entries()) {
    await page
      .locator('.slot input[type=file]')
      .nth(i)
      .setInputFiles('samples/' + file)
    await page.locator('.fileline').nth(i).waitFor()
  }
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 3500 })
  await click('确认字段')
  for (const [h, label, role] of [
    ['供应商', '厂商', 'key'],
    ['零件号', '料号', 'key'],
    ['含税价', '报价', 'value'],
    ['交期', '交期', 'value'],
  ]) {
    await page.getByLabel(h + '的对应列').selectOption({ label })
    await page.getByLabel(h + '的用途').selectOption(role)
  }
  await click('开始核对')
  const ready = page.waitForEvent('download')
  await click('标记上期副本')
  const file = await ready
  expect(file.suggestedFilename()).toContain('标记')
  const w = new ExcelJS.Workbook()
  await w.xlsx.readFile(await file.path())
  const s = w.worksheets[0]
  expect(s.getCell('C2').fill).toMatchObject({ pattern: 'solid' })
  expect(s.getCell('D3').fill).toMatchObject({ pattern: 'solid' })
  expect(s.getCell('C4').fill).not.toMatchObject({ pattern: 'solid' })
})

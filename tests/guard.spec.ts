import { test, expect } from '@playwright/test'
import ExcelJS from 'exceljs'
test('替换失败不能继续使用旧表，数字编码需明确核实', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '载入示例' }).click()
  const file = page.locator('input[type=file]').nth(1)
  const next = page.getByRole('button', { name: '确认字段' })
  await file.setInputFiles({
    name: 'broken.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('bad'),
  })
  await expect(page.getByText(/无法读取 XLSX/)).toBeVisible()
  await expect(next).toBeDisabled({ timeout: 1500 })
  const wb = new ExcelJS.Workbook()
  wb.addWorksheet('表').addRows([
    ['物料号', '门店', '数量', '单位'],
    [1, '北京', 5, '件'],
  ])
  await file.setInputFiles({
    name: 'numbers.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(await wb.xlsx.writeBuffer()),
  })
  await next.click()
  const run = page.getByRole('button', { name: '开始核对' })
  await expect(run).toBeDisabled()
  await page.getByRole('checkbox', { name: /数字编号/ }).check()
  await expect(run).toBeEnabled()
})

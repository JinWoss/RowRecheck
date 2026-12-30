import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import ExcelJS from 'exceljs'
test('报价表异名列、混合格式、筛选与完整报告', async ({ page }) => {
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/RowRecheck.html')).href)
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 4800 })
  await click('通用核对')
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
  await click('变化 2')
  await page.getByLabel('筛选变化字段').selectOption({ label: '交期' })
  await expect(page.locator('.newval')).toHaveText('2026-11-15')
  await page.getByLabel('搜索匹配值').fill('002')
  await expect(page.locator('.diff-list tbody tr')).toHaveCount(1)
  const ready = page.waitForEvent('download')
  await click('导出报告')
  const w = new ExcelJS.Workbook()
  await w.xlsx.readFile(await (await ready).path())
  expect(w.getWorksheet('新旧对照')!.rowCount).toBe(4)
  expect(w.getWorksheet('新旧对照')!.getCell('G2').value).toBe('12.5')
  expect(w.getWorksheet('新旧对照')!.getCell('H2').value).toBe('13')
})

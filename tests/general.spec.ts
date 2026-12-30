import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
test.beforeEach(async ({ page }) => {
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/RowRecheck.html')).href)
  await page.getByRole('button', { name: '通用核对' }).click({ timeout: 2200 })
  await page.getByText('载入订单示例', { exact: true }).click()
  await page.getByText('确认字段', { exact: true }).click()
})
test('离线订单示例、筛选、高亮与下载', async ({ page }) => {
  await page.getByText('开始核对', { exact: true }).click()
  await page.getByRole('button', { name: /变化 2/ }).click()
  await expect(page.locator('.diff-list tbody tr')).toHaveCount(2)
  await expect(page.locator('.oldval').first()).toHaveText('28.50')
  await expect(page.locator('.newval').first()).toHaveText('29.00')
  await page.getByLabel('筛选变化字段').selectOption({ label: '单价' })
  await expect(page.locator('.diff-list tbody tr')).toHaveCount(1)
  const d = page.waitForEvent('download')
  await page.getByText('导出报告', { exact: true }).click()
  expect((await d).suggestedFilename()).toMatch(/通用.*xlsx/)
})
test('修改联合键、重复分组、返回设置及移动端宽度', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByLabel('行号的用途').selectOption('skip')
  await page.getByText('开始核对', { exact: true }).click()
  await page.getByRole('button', { name: /待确认 1/ }).click()
  await expect(page.locator('.diff-list')).toContainText('重复')
  await page.getByText('查看对照', { exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('第 2 行')
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
  await page.keyboard.press('Escape')
  await page.getByText('调整字段', { exact: true }).click()
  await expect(page.getByLabel('行号的用途')).toHaveValue('skip')
})

import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
test.beforeEach(async ({ page }) => {
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/RowRecheck.html')).href)
})
test('离线恢复规则，同名保留副本，备份不含库存行', async ({ page }) => {
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 3500 })
  for (const text of [
    '载入示例',
    '确认字段',
    '开始核对',
    '保存规则',
    '确认保存',
  ])
    await click(text)
  await expect(page.getByText('规则已保存到当前浏览器。')).toBeVisible()
  await click('我的规则 · 1')
  const download = page.waitForEvent('download')
  await click('备份全部规则')
  const path = await (await download).path()
  const raw = await readFile(path, 'utf8')
  expect(raw).not.toMatch(/北京|M1|001|库存_09/)
  await page.locator('dialog input[type=file]').setInputFiles({
    name: 'rules.json',
    mimeType: 'application/json',
    buffer: Buffer.from(raw),
  })
  await click('确认导入 1 条')
  await expect(
    page.getByText('已导入 1 条规则。', { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText('门店月末盘点 (导入 1)', { exact: true }),
  ).toBeVisible()
  await page.reload()
  await click('我的规则 · 2')
  await page.getByPlaceholder('搜索规则或字段').fill('导入')
  await click('查看映射')
  await expect(page.getByRole('dialog').getByText('上期列')).toBeVisible()
})
test('待办筛选、原行定位、清空组合筛选', async ({ page }) => {
  for (const name of ['试试下个月', '确认字段', '开始核对'])
    await page.getByRole('button', { name, exact: true }).click()
  await expect(
    page.getByRole('heading', { name: '2 组待确认', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('region', { name: '示例引导' })).toContainText(
    '共 5 组，2 组待确认',
  )
  await page.getByLabel('异常类型').selectOption('箱规未知', { timeout: 2500 })
  await expect(page.locator('.results tbody tr')).toHaveCount(1)
  await page.getByLabel('搜索物料号或门店').fill('上海')
  await page.getByRole('button', { name: '重置筛选' }).click()
  await expect(page.locator('.results tbody tr')).toHaveCount(5)
  await page.getByRole('button', { name: '核实单位' }).click()
  await expect(page.getByRole('dialog').getByText(/上期.*10月/)).toBeVisible()
})
test('示例模板下载后可用，快捷切换到下一期', async ({ page }) => {
  const event = page.waitForEvent('download')
  await page
    .getByRole('button', { name: '下载字段模板' })
    .click({ timeout: 2500 })
  const raw = await readFile(await (await event).path(), 'utf8')
  expect(raw).toContain('物料号,门店,仓位,数量,单位')
  for (const name of ['载入示例', '确认字段', '开始核对', '沿用本期'])
    await page.getByRole('button', { name, exact: true }).click()
  await page.getByRole('button', { name: '确认换期' }).click()
  await expect(page.getByText('示例_库存_10月.csv')).toBeVisible()
  await expect(page.getByRole('button', { name: '确认字段' })).toBeDisabled()
})

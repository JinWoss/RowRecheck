import { expect, test } from '@playwright/test'
test('完整走查、保存规则、确认例外与导出', async ({ page }) => {
  await page.goto('/')
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await click('载入示例')
  await click('确认字段')
  await click('开始核对')
  await expect(
    page.getByText('共 6 组', { exact: false }).first(),
  ).toBeVisible()
  await click('保存规则')
  await click('确认保存')
  await expect(page.getByText('规则已保存到当前浏览器。')).toBeVisible()
  await page.reload()
  await expect(
    page.getByText('门店月末盘点', { exact: false }).first(),
  ).toBeAttached()
  await page
    .getByLabel('核对规则', { exact: true })
    .selectOption({ label: '门店月末盘点' })
  await click('试试下个月')
  await click('确认字段')
  await click('开始核对')
  await expect(
    page.getByText('2 组待确认', { exact: false }).first(),
  ).toBeVisible()
  await click('查看拆仓')
  await page.getByLabel('确认依据').fill('独立仓位')
  await click('确认合计')
  await click('核实单位')
  await page.getByLabel('每箱件数').fill('12')
  await page.getByLabel('确认依据').fill('清单')
  await click('确认换算')
  await expect(
    page.getByText('已全部核对', { exact: false }).first(),
  ).toBeVisible()
  const pending = page.waitForEvent('download')
  await click('导出报告')
  expect((await pending).suggestedFilename()).toContain('.xlsx')
})

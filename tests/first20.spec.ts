import { readFileSync } from 'node:fs'
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(3500)
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/RowRecheck.html')).href)
})
test('首次练习随步骤切换，关闭后保留文件，指南能再次开启', async ({
  page: p,
}) => {
  const click = (name: string) =>
    p.getByRole('button', { name, exact: true }).click()
  await click('载入示例')
  const guide = p.getByRole('region', { name: '示例引导' })
  await expect(guide).toContainText('确认字段')
  await click('确认字段')
  await expect(guide).toContainText('开始核对')
  await click('隐藏引导')
  await expect(guide).toHaveCount(0)
  await p.keyboard.press('F1')
  await click('继续示例引导')
  await click('开始核对')
  await expect(guide).toContainText('6 组')
  await click('库存核对')
  await click('通用核对')
  await click('保留文件并切换')
  await expect(guide).toHaveCount(0)
  await click('载入订单示例')
  await click('确认字段')
  await click('开始核对')
  await expect(guide).toContainText('查看对照')
  await click('关于核表记')
  await expect(p.getByRole('dialog')).toContainText(version)
})
test('表尾合计仅提示，用户可以排除并恢复，不改动表头设置', async ({
  page: p,
}) => {
  await p.getByRole('button', { name: '通用核对' }).click()
  await p
    .locator('.slot input[type=file]')
    .first()
    .setInputFiles('samples/closing20.xlsx')
  const end = p.getByLabel('上期截止行')
  await expect(p.getByText(/第 7 行疑似合计/)).toBeVisible()
  await expect(end).toHaveValue('')
  await p.getByLabel('上期表头起始行').selectOption('2')
  await p.getByLabel('上期表头行数').selectOption('2')
  await p.getByRole('button', { name: '排除上期表尾' }).click()
  await expect(end).toHaveValue('6')
  await p.getByRole('button', { name: '恢复上期表尾' }).click()
  await expect(end).toHaveValue('')
  await expect(p.getByLabel('上期表头行数')).toHaveValue('2')
})
test('多文件拖入不静默使用第一份，临时文件给出重选提示', async ({
  page: p,
}) => {
  await p.getByRole('button', { name: '库存核对', exact: true }).click()
  const dataTransfer = await p.evaluateHandle(() => {
    const d = new DataTransfer()
    for (const k of ['a', 'b'])
      d.items.add(new File(['ID,价格\n1,30'], k + '.csv'))
    return d
  })
  await p.locator('.zone').first().dispatchEvent('drop', { dataTransfer })
  await expect(p.getByText(/每个位置只能放一份/)).toBeVisible()
  await expect(p.locator('.fileline')).toHaveCount(0)
  await p
    .locator('.slot input[type=file]')
    .first()
    .setInputFiles({
      name: '~$报价.xlsx',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('tmp'),
    })
  await expect(p.getByText(/临时文件/)).toBeVisible()
})

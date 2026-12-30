import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import ExcelJS from 'exceljs'
const url = pathToFileURL(resolve('dist/RowRecheck.html')).href
test.beforeEach(async ({ page }) => {
  await page.context().setOffline(true)
  await page.goto(url)
})
test('Excel 双层合并表头、范围预览和带公式表尾保留', async ({ page }) => {
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 4000 })
  const file = 'samples/excel18-quotes.xlsx',
    before = await readFile(file)
  await click('通用核对')
  await page.locator('.slot input[type=file]').first().setInputFiles(file)
  await click('从上期工作簿选择')
  for (const label of ['上期', '本期']) {
    await expect(
      page.getByLabel(label + '表头起始行', { exact: true }),
    ).toHaveValue('2')
    await page.getByLabel(label + '表头行数').selectOption('2')
    await page.getByLabel(label + '截止行').fill('7')
  }
  await click('展开本期预览')
  await expect(page.getByRole('dialog')).toContainText('销售 / 单价')
  await expect(page.locator('dialog tbody tr')).toHaveCount(4)
  await page.keyboard.press('Escape')
  await click('确认字段')
  await click('紧凑行距')
  await click('开始核对')
  await expect(page.getByRole('button', { name: '变化 1' })).toBeVisible()
  await expect(page.locator('.diff-list tbody tr')).toHaveCount(5)
  await expect(page.locator('.diff-list')).toContainText('采购 / 单价')
  await expect(page.locator('.diff-list')).not.toContainText('合计')
  await expect(page.getByRole('button', { name: '标准行距' })).toBeVisible()
  for (const [name, id] of [
    ['导出报告', 'report'],
    ['标记本期副本', 'marked'],
  ]) {
    const download = page.waitForEvent('download', { timeout: 6000 })
    await click(name)
    const output = 'bench-results/excel18-' + id + '.xlsx'
    await (await download).saveAs(output)
    const w = new ExcelJS.Workbook()
    await w.xlsx.readFile(output)
    if (id === 'marked') {
      const sheet = w.getWorksheet('本期')!
      expect(
        (sheet.getCell('C4').fill as ExcelJS.FillPattern).fgColor?.argb,
      ).toBe('FFFFF0A8')
      expect(sheet.getCell('B8').formula).toBe('SUM(B4:B7)')
      expect(sheet.getCell('F9').text).toContain('备注')
    } else {
      expect(w.getWorksheet('新旧对照')?.rowCount).toBe(6)
      expect(
        JSON.stringify(w.getWorksheet('摘要')?.getSheetValues()),
      ).toContain('截止第 7 行')
    }
  }
  expect(await readFile(file)).toEqual(before)
})
test('两类规则一起导出，在全新配置中预览、恢复、复用并拒绝重复', async ({
  page,
  browser,
}) => {
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 4000 })
  for (const n of ['载入示例', '确认字段', '开始核对', '保存规则', '确认保存'])
    await click(n)
  await expect(page.getByText('规则已保存到当前浏览器。')).toBeVisible()
  await page.reload()
  for (const n of ['通用核对', '载入订单示例', '确认字段', '保存通用规则'])
    await click(n)
  await page.getByLabel('通用规则名称').fill('月度订单')
  await click('确认保存')
  await click('规则迁移')
  const event = page.waitForEvent('download', { timeout: 4500 })
  await click('备份两类规则')
  const path = await (await event).path()
  expect(await readFile(path, 'utf8')).not.toMatch(/PO-2401|北京|库存_09/)
  const dest = await browser.newPage({ offline: true })
  try {
    await dest.goto(url)
    const act = (name: string) =>
      dest.getByRole('button', { name, exact: true }).click({ timeout: 4000 })
    await act('规则迁移')
    const choose = dest.getByLabel('导入迁移文件')
    await choose.setInputFiles(path)
    await expect(dest.getByRole('dialog')).toContainText(
      '新增库存 1 条 · 通用 1 条',
    )
    await act('确认迁移')
    await expect(dest.getByRole('dialog')).toContainText('已迁移 2 条规则')
    await choose.setInputFiles(path)
    await expect(dest.getByRole('dialog')).toContainText('跳过重复 2 条')
    await expect(dest.getByRole('button', { name: '确认迁移' })).toBeDisabled()
    await dest.reload()
    await expect(dest.getByLabel('核对规则')).toContainText('门店月末盘点')
    for (const n of ['通用核对', '载入订单示例', '确认字段']) await act(n)
    await dest.getByLabel('选择通用规则').selectOption({ label: '月度订单' })
    await act('套用规则')
    await act('开始核对')
    await expect(dest.locator('.diff-list tbody tr')).toHaveCount(6)
  } finally {
    await dest.close()
  }
})
test('大表跨页、重新导出和重新选表不会复用旧匹配结果', async ({ page }) => {
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 5000 })
  await click('通用核对')
  for (const side of [0, 1]) {
    await page
      .locator('.slot input[type=file]')
      .nth(side)
      .setInputFiles({
        name: '数据' + side + '.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
          'ID,数\n' +
            Array.from(
              { length: 5100 },
              (_, i) => 'K' + i + ',' + (i + side),
            ).join('\n'),
        ),
      })
    await expect(page.locator('.fileline')).toHaveCount(side + 1)
  }
  await click('确认字段')
  await click('开始核对')
  await page.getByLabel('跳转页码').fill('170')
  await click('跳转')
  await expect(page.locator('.diff-list')).toContainText('K5099')
  for (let i = 0; i < 2; i++) {
    const event = page.waitForEvent('download', { timeout: 8000 })
    await click('导出报告')
    const w = new ExcelJS.Workbook()
    await w.xlsx.readFile(await (await event).path())
    const sheet = w.getWorksheet('新旧对照')!
    expect(sheet.rowCount).toBe(5101)
    expect(sheet.getCell('G5101').text).toBe('5100')
  }
  await click('重新选表')
  await click('确认离开')
  await click('载入订单示例')
  if (await page.getByRole('dialog').count()) await click('载入示例文件')
  await click('确认字段')
  await click('开始核对')
  await expect(page.locator('.diff-list tbody tr')).toHaveCount(6)
})
test('通用规则写入失败时撤销整批库存导入', async ({ page }) => {
  await page.getByRole('button', { name: '规则迁移' }).click()
  const col = { id: '编号', store: '门店', qty: '数量', unit: '单位', bin: '' }
  const sample = {
    schema: 'rowrecheck/transfer-1',
    inventory: [{ name: '盘点', columns: [col, col], saved: '2026-12-27' }],
    general: [
      {
        name: '月结',
        fields: [
          { left: 'ID', right: '编号', role: 'key' },
          { left: '成本', right: '成本', role: 'value' },
        ],
      },
    ],
  }
  await page
    .getByLabel('导入迁移文件')
    .setInputFiles({
      name: '模拟.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(sample)),
    })
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await page.getByRole('button', { name: '确认迁移' }).click()
  await expect(page.getByRole('dialog')).toContainText('无法完成迁移')
  await page.reload()
  await page.getByRole('button', { name: '规则迁移' }).click()
  await expect(page.locator('.summary18 b')).toHaveText(['0', '0'])
})

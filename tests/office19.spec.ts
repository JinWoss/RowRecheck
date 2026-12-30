import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import ExcelJS from 'exceljs'
test.beforeEach(async ({ page }) => {
  await page.context().setOffline(true)
  page.setDefaultTimeout(3800)
  await page.goto(pathToFileURL(resolve('dist/RowRecheck.html')).href)
})
const click = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).click()
async function pair(p: Page, old: string, current: string) {
  await click(p, '通用核对')
  for (const [i, data] of [old, current].entries()) {
    await p
      .locator('.slot input[type=file]')
      .nth(i)
      .setInputFiles({
        name: '对账' + i + '.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(data),
      })
    await expect(p.locator('.fileline')).toHaveCount(i + 1)
  }
}
test('改名后重复选表要求确认，换表后清除确认', async ({ page: p }) => {
  const csv = '订单号,金额\nA,12\nB,20'
  await pair(p, csv, csv)
  const next = p.getByRole('button', { name: '确认字段' })
  await expect(next).toBeDisabled({ timeout: 1200 })
  await p.getByLabel(/已核实两份文件/).check()
  await expect(next).toBeEnabled()
  await p
    .locator('.slot input[type=file]')
    .nth(1)
    .setInputFiles({
      name: '另一份.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csv),
    })
  await expect(p.getByText('另一份.csv', { exact: true })).toBeVisible()
  await expect(next).toBeDisabled()
})
test('采购报价调整截止行后保留价格容差，更换文件后丢弃旧列设置', async ({
  page: p,
}) => {
  await pair(
    p,
    '物料号,含税价\nM1,50\nM2,42\n合计,92',
    '物料号,含税价\nM1,50.02\nM2,42\n合计,92.02',
  )
  await click(p, '确认字段')
  await click(p, '设置含税价的规则')
  await p.getByLabel('比较方式').selectOption('number')
  await p.getByLabel('绝对容差').fill('0.02')
  await click(p, '应用设置')
  await click(p, '返回选表')
  for (const side of ['上期', '本期'])
    await p.getByLabel(side + '截止行').fill('3')
  await click(p, '确认字段')
  await expect(
    p.getByRole('button', { name: '设置含税价的规则' }),
  ).toContainText('0.02', { timeout: 1200 })
  await click(p, '开始核对')
  await expect(p.getByRole('button', { name: '一致 2' })).toBeVisible()
  await click(p, '调整字段')
  await click(p, '返回选表')
  await p
    .locator('.slot input[type=file]')
    .nth(1)
    .setInputFiles({
      name: '月底.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('物料号,含税价\nM1,50.02\nM2,42'),
    })
  await expect(p.getByText('月底.csv', { exact: true })).toBeVisible()
  await click(p, '确认字段')
  await expect(
    p.getByRole('button', { name: '设置含税价的规则' }),
  ).toContainText('精确')
})
test('订单号分散的空格问题集中定位，经明确选择后重试并保留原值', async ({
  page: p,
}) => {
  await pair(p, '订单号,金额\n X ,10\nY,20', '订单号,金额\nX,12\nY ,20')
  await click(p, '确认字段')
  await click(p, '开始核对')
  const modal = p.getByRole('dialog', { name: '检查匹配字段' })
  await expect(modal).toContainText('2 处', { timeout: 1900 })
  await expect(modal).toContainText('上期第 2 行')
  await expect(modal).toContainText('本期第 3 行')
  await click(p, '去掉首尾空格并重试')
  await expect(p.getByRole('button', { name: '变化 1' })).toBeVisible()
  await expect(p.getByRole('button', { name: '一致 1' })).toBeVisible()
  const event = p.waitForEvent('download')
  await click(p, '导出报告')
  const w = new ExcelJS.Workbook()
  await w.xlsx.readFile(await (await event).path())
  expect(w.getWorksheet('新旧对照')?.getRow(2).values).toContain(' X ')
})
test('零匹配和本期漏比列在页面与报告中标明', async ({ page: p }) => {
  await pair(p, '订单号,金额\n001,10', '订单号,金额,折扣\n1,10,5%')
  await click(p, '确认字段')
  await click(p, '开始核对')
  await expect(p.getByText(/两期没有匹配记录/)).toBeVisible({ timeout: 1600 })
  await click(p, '核对范围')
  await expect(p.getByRole('dialog')).toContainText('折扣')
  await p.keyboard.press('Escape')
  const event = p.waitForEvent('download')
  await click(p, '导出报告')
  const w = new ExcelJS.Workbook()
  await w.xlsx.readFile(await (await event).path())
  const text = JSON.stringify(w.getWorksheet('摘要')?.getSheetValues())
  expect(text).toContain('两期没有匹配记录')
  expect(text).toContain('折扣')
})
test('库存未确认草稿退出前提醒，取消后仍可继续', async ({ page: p }) => {
  for (const n of ['试试下个月', '确认字段', '开始核对', '核实单位'])
    await click(p, n)
  await p.getByPlaceholder('仅填正整数').fill('12')
  await click(p, '保留待确认')
  await click(p, '调整字段')
  await expect(p.getByRole('dialog')).toContainText('草稿', { timeout: 1500 })
  await click(p, '取消')
  await click(p, '核实单位')
  await expect(p.getByPlaceholder('仅填正整数')).toHaveValue('12')
})

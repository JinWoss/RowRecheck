import { chromium, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import ExcelJS from 'exceljs'
const root = process.env.KIT_PATH || 'docs/rc6'
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--js-flags=--max-old-space-size=256'],
})
try {
  const p = await browser.newPage({
    offline: true,
    viewport: { width: 1080, height: 680 },
  })
  const c = await p.context().newCDPSession(p)
  await c.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await p.goto(
    pathToFileURL(
      process.env.KIT_PATH
        ? join(root, 'RowRecheck.html')
        : 'dist/RowRecheck.html',
    ).href,
  )
  const button = (name) => p.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click({ timeout: 6000 })
  await click('采购报价模板')
  await click('选择自己的文件')
  for (const [i, side] of ['上期', '本期'].entries()) {
    await p
      .locator('.slot input[type=file]')
      .nth(i)
      .setInputFiles(join(root, '练习报价_' + side + '.csv'))
    await expect(
      p.getByLabel(side + '表头起始行', { exact: true }),
    ).toHaveValue('1')
  }
  await click('确认字段')
  await click('开始核对')
  await expect(button('导出报告')).toBeVisible()
  const evt = p.waitForEvent('download')
  await click('导出报告')
  const book = new ExcelJS.Workbook()
  await book.xlsx.readFile(await (await evt).path())
  console.log(book.worksheets.map((s) => s.name))
  const sheet = book.getWorksheet('新旧对照')
  expect(sheet.rowCount).toBe(11)
  const rows = sheet.getSheetValues().slice(2)
  expect(rows.map((r) => r[1])).toEqual([
    '一致',
    '一致',
    '变化',
    '变化',
    '待确认',
    '移除',
    '待确认',
    '待确认',
    '待确认',
    '新增',
  ])
  expect(rows.map((r) => r[6])).toEqual([
    '0008',
    '8',
    '12345678901234567890',
    '0008',
    '0001',
    '0033',
    '0022',
    '0022',
    '0022',
    '0044',
  ])
  expect(rows[2].slice(7, 9)).toEqual(['9.00', '9.010000001'])
  expect(rows[3].slice(11, 13)).toEqual(['CNY', 'USD'])
  for (const name of ['变化 2', '一致 2', '待确认 2', '新增 1', '移除 1'])
    await expect(button(name)).toBeVisible()
  console.log(
    '8 groups, 10 detail rows, 20-digit code, currency and exact tolerance verified at 4x CPU throttling',
  )
} finally {
  await browser.close()
}

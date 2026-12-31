import { expect, test, type Page } from '@playwright/test'
import ExcelJS from 'exceljs'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
const url = pathToFileURL('dist/RowRecheck.html').href
const click = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).first().click({ timeout: 5000 })
async function save(p: Page, name: string) {
  const download = p.waitForEvent('download', { timeout: 9000 })
  await click(p, name)
  return (await download).path()
}
async function sheet(p: Page, name: string) {
  const file = await save(p, name)
  const book = new ExcelJS.Workbook()
  await book.xlsx.readFile(file)
  return book
}
async function readable(file: string) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const job = getDocument({ data: new Uint8Array(await readFile(file)) })
  try {
    const doc = await job.promise
    const content = await (await doc.getPage(1)).getTextContent()
    return content.items
      .map((t) => ('str' in t ? t.str : ''))
      .join('')
      .replaceAll(/\s/g, '')
  } finally {
    await job.destroy()
  }
}
const lang = (p: Page, value: string) =>
  p.locator('.language34 select:visible').first().selectOption(value)
async function english(p: Page) {
  const copy = await p.evaluate(() =>
    document.body.innerText.replaceAll('简体中文', '').match(/[一-龥]+/g),
  )
  expect(copy).toBeNull()
}
test.use({ locale: 'en-GB' })
test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(5800)
  await page.context().setOffline(true)
  await page.goto(url)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
})
test('automatic locale, persisted choice, fallback and help', async ({
  page: p,
}) => {
  await english(p)
  await lang(p, 'zh')
  await p.reload()
  await expect(p.getByText('核对工作台', { exact: true })).toBeVisible()
  await lang(p, 'auto')
  await click(p, 'Help center')
  await p.getByLabel('Search help').fill('autosave')
  await expect(p.locator('.help25 article')).toContainText(/autosave/i)
  await english(p)
  await p.keyboard.press('Escape')
  await p.reload()
  await expect(p.locator('html')).toHaveAttribute('lang', 'en-US')
})
test('quoted prices, live switch, English Excel and searchable PDF', async ({
  page: p,
}) => {
  await click(p, 'Try sample quotes')
  await english(p)
  await click(p, 'Review fields')
  await english(p)
  await click(p, 'Compare')
  await expect(p.locator('.coach27')).toContainText('12.43')
  await lang(p, 'zh')
  await expect(p.getByText('新旧值对照', { exact: true })).toBeVisible()
  await lang(p, 'en')
  await expect(p.locator('body')).toContainText('12.43')
  await english(p)
  const book = await sheet(p, 'Export report')
  expect(book.worksheets.map((s) => s.name)).toEqual([
    'Summary',
    'Before and after',
  ])
  const data = JSON.stringify(book.worksheets.map((s) => s.getSheetValues()))
  expect(data).toContain('12.43')
  expect(data.match(/[一-龥]+/g)).toBeNull()
  await click(p, 'Export PDF')
  await p.getByLabel('Report title', { exact: true }).fill('Quote review 34')
  await click(p, 'Print preview')
  const text = await readable(await save(p, 'Save searchable PDF'))
  expect(text).toContain('Quotereview34')
  expect(text).toContain('Changed')
  expect(text.match(/[一-龥]+/g)).toBeNull()
})
test('batch pairing, exported summary and details, PDF', async ({
  page: p,
}) => {
  await click(p, 'Batch')
  await click(p, 'Try a batch')
  await click(p, 'Run batch')
  await expect(p.getByText(/Summary ready/)).toBeVisible()
  await english(p)
  const book = await sheet(p, 'Export summary')
  expect(book.worksheets.map((s) => s.name)).toContain('Differences')
  expect(book.getWorksheet('Differences')!.rowCount).toBeGreaterThan(4)
  const data = JSON.stringify(book.worksheets.map((s) => s.getSheetValues()))
  expect(data.match(/[一-龥]+/g)).toBeNull()
  const text = await readable(await save(p, 'Export PDF'))
  expect(text).toContain('London')
  expect(text.match(/[一-龥]+/g)).toBeNull()
})
for (const name of ['Reconciliation', 'Orders'])
  test(name + ' template with English columns', async ({ page: p }) => {
    await click(p, name + ' template')
    await english(p)
    await click(p, 'Try sample')
    await click(p, 'Review fields')
    await english(p)
    await click(p, 'Compare')
    await expect(
      p.getByRole('button', { name: 'Export report', exact: true }),
    ).toBeVisible()
    await english(p)
  })
test('inventory with English units and bin split', async ({ page: p }) => {
  await click(p, 'Next month')
  await click(p, 'Review fields')
  await english(p)
  await click(p, 'Compare')
  await expect(p.locator('body')).toContainText('London')
  await english(p)
  const book = await sheet(p, 'Export report')
  expect(book.worksheets.map((s) => s.name)).toContain('Group results')
  expect(
    JSON.stringify(book.worksheets.map((s) => s.getSheetValues())).match(
      /[一-龥]+/g,
    ),
  ).toBeNull()
})
test('denied preference storage still switches language in memory', async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('disabled')
      },
    })
  })
  await p.reload()
  await lang(p, 'zh')
  await expect(p.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await lang(p, 'en')
  await expect(p.locator('html')).toHaveAttribute('lang', 'en-US')
})
for (const width of [390, 960, 1366])
  test('language picker and layout at ' + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height: 768 })
    await expect(p.locator('.deskTools25 select')).toBeVisible()
    await lang(p, 'en')
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width + 1)
  })
test('regenerate batch notes after a live language change without translating source values', async ({
  page: p,
}) => {
  await click(p, 'Batch')
  await click(p, 'Try a batch')
  await lang(p, 'zh')
  await click(p, '开始批量核对')
  await expect(p.getByText(/可导出汇总报告/)).toBeVisible()
  await lang(p, 'en')
  const book = await sheet(p, 'Export summary')
  const data = JSON.stringify(book.worksheets.map((s) => s.getSheetValues()))
  expect(data).toContain('London_previous.csv')
  expect(data).toContain('Duplicate key')
  expect(data.match(/[一-龥]+/g)).toBeNull()
})
test('English file errors and switching with imported Chinese values', async ({
  page: p,
}) => {
  await click(p, 'Compare tables')
  const file = p.locator('.slot input[type=file]').first()
  await file.setInputFiles({
    name: 'bad.csv',
    mimeType: 'text/csv',
    buffer: Buffer.alloc(0),
  })
  await expect(p.locator('body')).toContainText('Empty file')
  const inputs = p.locator('main.shell:not([hidden]) .slot input[type=file]')
  for (const i of [0, 1]) {
    await inputs
      .nth(i)
      .setInputFiles({
        name: 'orders' + i + '.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('Order ID,公司,Quantity\n0001,变化,' + (1 + i)),
      })
    await expect(p.locator('.slot').nth(i)).toContainText('orders' + i + '.csv')
  }
  await click(p, 'Review fields')
  await click(p, 'Compare')
  const book = await sheet(p, 'Export report')
  const data = JSON.stringify(book.worksheets.map((s) => s.getSheetValues()))
  expect(data).toContain('公司')
  expect(data).toContain('变化')
  expect(data).toContain('0001')
})

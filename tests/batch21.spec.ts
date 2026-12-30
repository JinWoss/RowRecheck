import { expect, test, type Page } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import ExcelJS from 'exceljs'
const click = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).click()
const csv = (name: string, value = '1') => ({
  name: name + '.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from('ID,数量\nA,' + value),
})
test.beforeEach(async ({ page: p }) => {
  await p.context().setOffline(true)
  p.setDefaultTimeout(6500)
  await p.goto(pathToFileURL(resolve('dist/RowRecheck.html')).href)
  await click(p, '批量核对')
})
test('混合导入、载入 JSON、替换失败文件、仅重试失败项、导出完整结果', async ({
  page: p,
}) => {
  const dir = 'samples/batch21/'
  await p
    .getByLabel('自动配对文件')
    .setInputFiles(
      [
        '杭州_本期',
        '南京_2026-10',
        '杭州_上期',
        '上海_上期',
        '南京_2026-09',
        '上海_本期',
      ].map((f) => dir + f + '.xlsx'),
    )
  await p.getByLabel('载入批量规则').setInputFiles(dir + '订单规则.json')
  await expect(p.getByLabel('统一规则')).toHaveValue('2')
  await click(p, '开始批量核对')
  await expect(p.locator('[data-state=已完成]')).toHaveCount(2)
  await expect(p.getByText(/本期缺少「订单号」/)).toBeVisible()
  await click(p, '设置任务 4')
  await p.getByLabel('替换本期文件').setInputFiles(dir + '上海修正.xlsx')
  await click(p, '保存设置')
  await click(p, '重试失败项')
  await expect(p.locator('[data-state=已完成]')).toHaveCount(3)
  const event = p.waitForEvent('download')
  await click(p, '导出汇总报告')
  const w = new ExcelJS.Workbook()
  await w.xlsx.readFile(await (await event).path())
  expect(w.worksheets[0].getCell('B7').value).toBe(7)
  expect(w.worksheets[1].getColumn(18).values.slice(2)).toEqual([1, 2, 1])
  expect(w.worksheets[2].rowCount).toBe(10)
  expect(w.worksheets[3].rowCount).toBe(1)
  expect(
    await p.evaluate(() => localStorage.getItem('rowrecheck-general-v1')),
  ).toBeNull()
})
test('同名分期、取消配对、手动改配、工作区切换与清空确认', async ({
  page: p,
}) => {
  await p.getByLabel('添加上期').setInputFiles(csv('月结'))
  await p.getByLabel('添加本期').setInputFiles(csv('月结', '2'))
  const match = p.getByLabel('任务 1 本期文件')
  await expect(match).toHaveValue('2')
  await match.selectOption('0')
  await expect(p.locator('[data-state=未配对]')).toHaveCount(2)
  await match.selectOption('2')
  await click(p, '开始批量核对')
  await expect(p.locator('[data-state=已完成]')).toHaveCount(1)
  await click(p, '库存核对')
  await click(p, '载入示例')
  await click(p, '批量核对')
  await click(p, '详情')
  await expect(p.getByRole('dialog')).toContainText('数量')
  await p.keyboard.press('Escape')
  await click(p, '清空批次')
  await click(p, '取消')
  await expect(p.locator('article.entry21')).toHaveCount(1)
  await click(p, '清空批次')
  await click(p, '确认')
  await expect(p.locator('article.entry21')).toHaveCount(0)
  await click(p, '库存核对')
  await expect(p.locator('.fileline')).toHaveCount(2)
})
test('未配对、单对指定、相同文件确认及独立重试', async ({ page: p }) => {
  await p
    .getByLabel('自动配对文件')
    .setInputFiles([csv('甲'), csv('乙'), csv('丙')])
  await expect(p.locator('[data-state=未配对]')).toHaveCount(3)
  await p.getByLabel('任务 1 本期文件').selectOption('2')
  await click(p, '开始批量核对')
  await expect(p.getByText(/两份文件内容相同/)).toBeVisible()
  await click(p, '设置任务 1')
  await p.getByLabel(/若内容相同/).check()
  await click(p, '保存设置')
  await click(p, '重试')
  await expect(p.locator('[data-state=已完成]')).toHaveCount(1)
  await expect(p.locator('[data-state=未配对]')).toHaveCount(1)
})
test('库存与通用任务混跑，修改规则前取消，保留已完成结果', async ({
  page: p,
}) => {
  const stock = (name: string, value: number) => ({
    ...csv(name),
    buffer: Buffer.from('物料号,门店,数量,单位\nA,杭州,' + value + ',件'),
  })
  await p
    .getByLabel('自动配对文件')
    .setInputFiles([
      stock('库存_上期', 3),
      stock('库存_本期', 4),
      csv('单号_上期'),
      csv('单号_本期', '4'),
    ])
  await click(p, '设置任务 1')
  await p.getByLabel('任务规则').selectOption('1')
  await click(p, '保存设置')
  await click(p, '开始批量核对')
  await expect(p.locator('[data-state=已完成]')).toHaveCount(2)
  await p.getByLabel('统一规则').selectOption('1')
  await click(p, '取消')
  await expect(p.locator('[data-state=已完成]')).toHaveCount(2)
  await click(p, '批量核对')
  await p.keyboard.press('F1')
  await expect(p.getByRole('dialog')).toContainText('批量核对指南')
})
test('停止队列后只继续未完成任务', async ({ page: p }) => {
  await p
    .getByLabel('自动配对文件')
    .setInputFiles(
      Array.from({ length: 12 }, (_, i) => [
        csv('门店' + i + '_上期'),
        csv('门店' + i + '_本期', '2'),
      ]).flat(),
    )
  // A reused worker can finish this small queue before a second Playwright round trip.
  await p.evaluate(() => {
    const observer = new MutationObserver(() => {
      if (!document.querySelector('[data-state=已完成]')) return
      const stop = Array.from(document.querySelectorAll('.dock21 button')).find(
        (b) => b.textContent?.trim() === '停止',
      )
      if (stop instanceof HTMLButtonElement) {
        observer.disconnect()
        stop.click()
      }
    })
    observer.observe(document.querySelector('.batch21')!, {
      subtree: true,
      childList: true,
      attributes: true,
    })
  })
  await click(p, '开始批量核对')
  await expect(p.getByText(/已停止/)).toBeVisible()
  await click(p, '继续核对')
  await expect(p.locator('[data-state=已完成]')).toHaveCount(12, {
    timeout: 16000,
  })
  await expect(p.getByText(/已运行 1 次/)).toHaveCount(12)
})

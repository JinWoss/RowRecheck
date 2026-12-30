import { expect, test, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import ExcelJS from 'exceljs'
const home = pathToFileURL('dist/RowRecheck.html').href
const click = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).click()
const download = async (p: Page, name: string) => {
  const d = p.waitForEvent('download')
  await click(p, name)
  return (await d).path()
}
const pass = '导入导出测试-only-23'
test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(9000)
  await page.context().setOffline(true)
  await page.goto(home)
})
test('工作台、通用核对、摘要历史与 PDF', async ({ page: p }) => {
  await expect(p.getByRole('heading', { name: '核对工作台' })).toBeVisible()
  await click(p, '表格对比')
  for (const name of [
    '载入订单示例',
    '确认字段',
    '开始核对',
    '保存到历史',
    '保存核对结果',
  ])
    await click(p, name)
  await expect(p.getByText(/已保存摘要和完整/)).toBeVisible()
  await click(p, '导出 PDF')
  const pdf = await readFile(await download(p, '导出 PDF 简报'))
  expect(pdf.subarray(0, 8).toString()).toBe('%PDF-1.4')
  await click(p, '工作台')
  await expect(p.locator('.recent23')).toHaveCount(1)
  await click(p, '全部历史')
  await click(p, '通用')
  await p.getByText('核对摘要').click()
  await expect(p.locator('.summary23')).toContainText('待确认')
  const w = new ExcelJS.Workbook()
  await w.xlsx.readFile(await download(p, '下载'))
  expect(w.worksheets[1].rowCount).toBeGreaterThan(5)
})
test('任务清单移除可选列，明细表仍完整，CSV 备注安全', async ({ page: p }) => {
  await click(p, '批量处理')
  await click(p, '载入批量示例')
  await click(p, '开始批量核对')
  await click(p, '报告模板')
  await p.locator('.columns23 summary').click()
  await p.getByRole('checkbox', { name: '执行次数' }).uncheck()
  await p.getByLabel('报告备注').fill('=SUM(A1)')
  await click(p, '应用到本批次')
  const w = new ExcelJS.Workbook()
  await w.xlsx.readFile(await download(p, '导出汇总报告'))
  expect(w.worksheets[1].columnCount).toBe(17)
  expect(w.worksheets[1].getRow(1).values).not.toContain('执行次数')
  expect(w.worksheets[2].columnCount).toBe(11)
  await click(p, '报告模板')
  await p.getByLabel('导出格式').selectOption('csv')
  await click(p, '应用到本批次')
  const text = await readFile(await download(p, '导出汇总报告'), 'utf8')
  expect(text).not.toContain('执行次数')
  expect(text).toContain("'=SUM(A1)")
})
test('跨独立用户恢复，修改或截断备份不写库，原规则可复用', async ({
  page: p,
  browser,
}) => {
  for (const s of [
    '载入示例',
    '确认字段',
    '开始核对',
    '保存规则',
    '确认保存',
    '保存到历史',
    '保存核对结果',
  ])
    await click(p, s)
  await expect(p.getByText(/已保存摘要和完整/)).toBeVisible()
  await click(p, '批量核对')
  await click(p, '载入批量示例')
  await click(p, '保存批次')
  await click(p, '保存到本机')
  await click(p, '开始批量核对')
  await expect(p.locator('.entry21 [data-state=已完成]')).toHaveCount(3)
  await click(p, '工作台')
  await click(p, '备份与恢复')
  await p.getByLabel('备份口令', { exact: true }).fill(pass)
  await p.getByLabel('再次输入口令').fill(pass)
  const bytes = await readFile(await download(p, '生成加密备份'))
  expect(bytes.includes(Buffer.from('门店月末盘点'))).toBe(false)
  const q = await browser.newPage({ offline: true })
  q.setDefaultTimeout(8000)
  try {
    await q.goto(home)
    await click(q, '备份与恢复')
    await click(q, '恢复备份')
    const load = async (buffer: Buffer) => {
      await q
        .getByLabel('选择备份文件')
        .setInputFiles({
          name: 'demo.rrbackup',
          mimeType: 'application/octet-stream',
          buffer,
        })
      await q.getByLabel('备份口令', { exact: true }).fill(pass)
      await click(q, '验证备份')
    }
    const bad = Buffer.from(bytes)
    bad[bad.length - 8] ^= 1
    for (const b of [bad, bytes.subarray(0, bytes.length - 10)]) {
      await load(b)
      await expect(q.locator('dialog')).toContainText('口令不正确')
      await expect(q.getByText('确认恢复')).toHaveCount(0)
    }
    await load(bytes)
    await expect(q.locator('dialog')).toContainText('验证通过')
    await click(q, '确认恢复')
    await expect(q.locator('dialog')).toContainText('恢复完成')
    await q.reload()
    await expect(q.locator('.recent23')).toHaveCount(2)
    await expect(q.getByLabel('核对规则', { exact: true })).toContainText(
      '门店月末盘点',
    )
    await q.locator('.recent23').filter({ hasText: '批量' }).click()
    await expect(q.locator('.entry21 [data-state=已完成]')).toHaveCount(3)
    const w = new ExcelJS.Workbook()
    await w.xlsx.readFile(await download(q, '导出汇总报告'))
    expect(w.worksheets[1].getColumn(18).values.slice(2)).toEqual([1, 1, 1])
  } finally {
    await q.close()
  }
})

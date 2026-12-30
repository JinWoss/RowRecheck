import { expect, test, type Page } from '@playwright/test'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import ExcelJS from 'exceljs'
const click = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).click()
const home = async (p: Page) => {
  await p.goto(pathToFileURL('dist/RowRecheck.html').href)
  await click(p, '批量核对')
}
const save = async (p: Page) => {
  await click(p, '保存批次')
  await p.getByLabel('批次名称').fill('月末测试')
  await click(p, '保存到本机')
  await expect(p.locator('.bar22')).toContainText('另存批次')
}
const load = async (p: Page) => {
  await click(p, '历史与报告')
  await click(p, '恢复')
  await expect(p.locator('.bar22')).toContainText('月末测试')
}
const exportFile = async (p: Page, name = '导出汇总报告') => {
  const event = p.waitForEvent('download')
  await click(p, name)
  return (await event).path()
}
test.beforeEach(async ({ page: p }) => {
  await p.context().setOffline(true)
  p.setDefaultTimeout(6000)
  await home(p)
})
test('目录隔离、替换原件、重开、报告字节相同、分别删除', async ({
  page: p,
}, info) => {
  const folder = info.outputPath('门店')
  for (const a of ['上期', '本期'])
    for (const city of ['上海', '杭州']) {
      const dir = folder + '/' + a + '/' + city
      await mkdir(dir, { recursive: true })
      await writeFile(dir + '/订单.csv', 'ID,数量\n1,' + (a === '上期' ? 1 : 2))
    }
  await writeFile(folder + '/~$订单.xlsx', 'ignore')
  await p.getByLabel('导入文件夹').setInputFiles(folder)
  await expect(p.locator('article')).toHaveCount(2)
  await expect(p.locator('.dock21')).toContainText('已跳过 1')
  await save(p)
  await writeFile(folder + '/上期/杭州/订单.csv', 'modified')
  await home(p)
  await load(p)
  await click(p, '开始批量核对')
  const path = await exportFile(p)
  const w = new ExcelJS.Workbook()
  await w.xlsx.readFile(path)
  expect(w.worksheets[0].getCell('B8').value).toBe(2)
  for (const i of [2, 3]) {
    const row = w.worksheets[2].getRow(i)
    expect(String(row.getCell(2).value).replace('上期', '本期')).toBe(
      row.getCell(3).value,
    )
    expect(row.getCell(7).value).toBe('1')
  }
  await home(p)
  await click(p, '历史与报告')
  await click(p, '删除批次')
  await click(p, '确认删除')
  await expect(p.locator('.tabs22')).toContainText('已存批次 · 0')
  await click(p, '生成报告 · 1')
  const again = await exportFile(p, '下载')
  expect((await readFile(path)).equals(await readFile(again))).toBe(true)
  await click(p, '历史与报告')
  await click(p, '生成报告 · 1')
  await click(p, '删除报告')
  await click(p, '确认删除')
  await expect(p.locator('.tabs22')).toContainText('生成报告 · 0')
})
test('中途停止，恢复从断点继续，每对只完成一次', async ({ page: p }) => {
  const files = Array.from({ length: 30 }, (_, i) => ({
    name: '店' + Math.floor(i / 2) + (i % 2 ? '上期' : '本期') + '.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'ID,数量\n' +
        Array.from({ length: 800 }, (_, k) => k + ',' + (i % 2)).join('\n'),
    ),
  }))
  await p.getByLabel('自动配对文件').setInputFiles(files)
  await save(p)
  await click(p, '开始批量核对')
  const done = p.locator('.entry21 [data-state=已完成]')
  await done.first().waitFor()
  await click(p, '停止')
  await expect(p.getByText('继续核对', { exact: true })).toBeEnabled()
  const count = await done.count()
  expect(count).toBeGreaterThan(0)
  expect(count).toBeLessThan(15)
  await home(p)
  await load(p)
  await expect(done).toHaveCount(count)
  await click(p, '继续核对')
  await expect(done).toHaveCount(15)
  const w = new ExcelJS.Workbook()
  await w.xlsx.readFile(await exportFile(p))
  expect(w.worksheets[1].getColumn(18).values.slice(2)).toEqual(
    Array(15).fill(1),
  )
  expect(w.worksheets[2].rowCount).toBe(12001)
})
test('模板持久化、汇总简报、CSV 转义、临时任务不留历史', async ({
  page: p,
}) => {
  await click(p, '报告模板')
  await p.getByLabel('报告标题').fill('年度盘点')
  await p.getByLabel('企业名称').fill('=1+1')
  await p.getByLabel('模板名称').fill('测试')
  await p.getByLabel('导出格式').selectOption('brief')
  await p.getByLabel('表头配色').selectOption('214B78')
  await click(p, '保存模板')
  await expect(p.locator('dialog')).toContainText('已保存在本机')
  await home(p)
  await click(p, '载入批量示例')
  await click(p, '报告模板')
  await p.getByLabel('套用本机模板').selectOption('测试')
  await click(p, '应用到本批次')
  await click(p, '开始批量核对')
  const w = new ExcelJS.Workbook()
  await w.xlsx.readFile(await exportFile(p))
  expect(w.worksheets.map((x) => x.name)).toEqual([
    '批次概览',
    '任务清单',
    '未完成清单',
  ])
  expect(w.worksheets[0].getCell('A1').value).toBe('年度盘点')
  expect(w.worksheets[0].properties.tabColor.argb).toBe('FF214B78')
  await click(p, '报告模板')
  await p.getByLabel('导出格式').selectOption('csv')
  await click(p, '应用到本批次')
  const csv = await readFile(await exportFile(p), 'utf8')
  expect(csv.startsWith('\uFEFF')).toBe(true)
  expect(csv).toContain('"\'=1+1"')
  await click(p, '历史与报告')
  await expect(p.locator('.tabs22')).toContainText('生成报告 · 0')
  await expect(p.locator('.tabs22')).toContainText('已存批次 · 0')
})
test('旧窗口不会覆盖较新进度', async ({ page: p }) => {
  await click(p, '载入批量示例')
  await save(p)
  const other = await p.context().newPage()
  await home(other)
  await load(other)
  await click(p, '开始批量核对')
  await expect(p.locator('[data-state=已完成]')).toHaveCount(3)
  await expect(p.getByText('导出汇总报告', { exact: true })).toBeEnabled()
  await click(other, '开始批量核对')
  await expect(other.locator('[role=alert]')).toContainText('其他窗口')
  await home(p)
  await load(p)
  await expect(p.locator('[data-state=已完成]')).toHaveCount(3)
})
test('零差异完整 Excel 仍可导出', async ({ page: p }) => {
  const make = (name: string) => ({
    name,
    mimeType: 'text/csv',
    buffer: Buffer.from(
      name.includes('上期') ? 'ID,数量\n1,2\n2,3' : 'ID,数量\n2,3\n1,2',
    ),
  })
  await p
    .getByLabel('自动配对文件')
    .setInputFiles([make('甲上期.csv'), make('甲本期.csv')])
  await click(p, '开始批量核对')
  const w = new ExcelJS.Workbook()
  await w.xlsx.readFile(await exportFile(p))
  expect(w.worksheets[0].getCell('B3').value).toBe(1)
  expect(w.worksheets[2].rowCount).toBe(1)
})
test('存储不可用时保留内存任务', async ({ page: p }) => {
  await p.evaluate(() =>
    Object.defineProperty(window, 'indexedDB', { value: null }),
  )
  await click(p, '载入批量示例')
  await click(p, '保存批次')
  await click(p, '保存到本机')
  await expect(p.locator('[role=alert]')).toContainText('保存已暂停')
  await click(p, '开始批量核对')
  await expect(p.locator('[data-state=已完成]')).toHaveCount(3)
})

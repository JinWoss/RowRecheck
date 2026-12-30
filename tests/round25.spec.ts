import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
const click = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).click()
const pw = 'local-demo-2026!'
const shot = (p: Page, n: string) =>
  p.screenshot({ path: 'bench-results/' + n + '25.png' })
test.beforeEach(async ({ page: p }) => {
  p.setDefaultTimeout(8500)
  await p.context().setOffline(true)
  await p.setViewportSize({ width: 1360, height: 900 })
  await p.goto(pathToFileURL('dist/RowRecheck.html').href)
})
async function begin(p: Page) {
  await click(p, '开启自动保存')
  await p.getByLabel('恢复口令', { exact: true }).fill(pw)
  await p.getByLabel('重复口令').fill(pw)
  await click(p, '确认开启')
  await expect(p.locator('.check25')).toContainText('已自动保存')
}
async function reopen(p: Page) {
  await click(p, '全部历史')
  await expect(p.locator('.record22')).toHaveCount(1)
  await click(p, '解锁编辑')
  await p.getByLabel('任务口令', { exact: true }).fill(pw)
  await click(p, '解锁并继续')
}
test('首次引导与可搜索帮助，不遮挡常用入口', async ({ page: p }) => {
  await expect(p.locator('.welcome25')).toBeVisible()
  await shot(p, 'desk')
  await click(p, '查看入门教程')
  await p.getByLabel('搜索帮助').fill('锁定无记录')
  await expect(p.locator('dialog')).toContainText('未找到')
  await p.getByLabel('搜索帮助').fill('多行同票')
  await expect(p.locator('.help25 article')).toContainText('财务')
  await shot(p, 'help')
  await p.keyboard.press('Escape')
  await click(p, '关闭首次引导')
  await p.reload()
  await expect(p.locator('.welcome25')).toHaveCount(0)
  await p.keyboard.press('F1')
  await click(p, '打开帮助中心')
  await expect(p.getByRole('dialog')).toContainText('用户手册')
})
test('行业模板下载、示例和调整后重新计算', async ({ page: p }) => {
  for (const [name, count] of [
    ['采购报价', 1],
    ['财务对账', 2],
    ['订单核对', 2],
  ] as const) {
    await click(p, name + '模板')
    if (name === '采购报价') {
      await shot(p, 'industry')
      const ev = p.waitForEvent('download')
      await click(p, '下载空白 CSV')
      expect(await readFile(await (await ev).path(), 'utf8')).toContain(
        '供应商编码,物料编号,含税单价',
      )
    }
    await click(p, '用示例练习')
    await click(p, '确认字段')
    await expect(
      p.getByText('已套用' + name, { exact: false }).first(),
    ).toBeVisible()
    await click(p, '开始核对')
    await expect(
      p.getByRole('button', { name: '变化 ' + count, exact: true }),
    ).toBeVisible()
    await p.reload()
  }
})
test('字段修改后断开页面，从唯一加密恢复副本继续', async ({
  page: p,
  context,
}) => {
  await click(p, '订单核对模板')
  await click(p, '用示例练习')
  await click(p, '确认字段')
  await begin(p)
  await p.getByLabel('商品编码的用途').selectOption('skip')
  await expect(p.locator('.check25')).toContainText('等待加密保存')
  await expect(p.locator('.check25')).toContainText('已自动保存')
  await shot(p, 'auto')
  const dest = p.url()
  await p.close({ runBeforeUnload: false })
  const q = await context.newPage()
  await q.goto(dest)
  await reopen(q)
  await expect(q.getByLabel('商品编码的用途')).toHaveValue('skip')
  await click(q, '开始核对')
  await expect(
    q.getByRole('button', { name: '变化 1', exact: true }),
  ).toBeVisible()
  await expect(q.locator('.check25')).toContainText('开启自动保存')
})
test('XLSX 原件自动保存，解锁重算并标记副本', async ({ page: p }) => {
  await click(p, '采购报价模板')
  await click(p, '选择自己的文件')
  for (const [i, side] of ['上期', '本期'].entries()) {
    await p
      .locator('.slot input[type=file]')
      .nth(i)
      .setInputFiles('samples/business24/采购报价_' + side + '.xlsx')
    await expect(
      p.getByLabel(side + '表头起始行', { exact: true }),
    ).toHaveValue('3')
  }
  await click(p, '确认字段')
  await begin(p)
  await click(p, '开始核对')
  await expect(p.locator('.diff-list')).toBeVisible()
  await expect(p.locator('.check25')).toContainText('已自动保存')
  await p.reload()
  await reopen(p)
  await expect(
    p.getByRole('button', { name: '变化 1', exact: true }),
  ).toBeVisible()
  const event = p.waitForEvent('download')
  await click(p, '标记本期副本')
  expect((await event).suggestedFilename()).toMatch(/xlsx$/)
})
test('删除恢复项后后续编辑不复活，临时核对不写库', async ({ page: p }) => {
  await click(p, '财务对账模板')
  await click(p, '用示例练习')
  await click(p, '确认字段')
  await begin(p)
  await click(p, '核对历史')
  await click(p, '删除加密任务')
  await click(p, '确认删除')
  await expect(p.locator('.record22')).toHaveCount(0)
  await p.keyboard.press('Escape')
  await expect(p.locator('.check25')).toContainText('开启自动保存')
  await click(p, '开始核对')
  await expect(p.locator('.diff-list')).toBeVisible()
  await p.reload()
  await click(p, '全部历史')
  await expect(p.locator('.record22')).toHaveCount(0)
})

import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
test('批次加密、报告隔离、解锁和断点', async ({ page: p }) => {
  await p.context().setOffline(true)
  p.setDefaultTimeout(4500)
  await p.goto(pathToFileURL('dist/RowRecheck.html').href)
  const click = (name: string) =>
    p.getByRole('button', { name, exact: true }).click()
  const pass = randomUUID()
  await click('批量核对')
  await p.getByLabel('低内存模式').check()
  await expect(p.getByLabel('低内存模式')).toBeChecked()
  await p
    .getByLabel('自动配对文件')
    .setInputFiles([
      'samples/business24/订单_上期.xlsx',
      'samples/business24/订单_本期.xlsx',
    ])
  await click('保存批次')
  await p.getByLabel('加密保存批次').check()
  await p.getByLabel('批次口令', { exact: true }).fill(pass)
  await p.getByLabel('再次输入口令').fill(pass)
  await click('保存到本机')
  await expect(p.getByText(/已加密 ·/).first()).toBeVisible()
  await click('开始批量核对')
  await p.locator('.entry21 [data-state=已完成]').waitFor()
  const down = p.waitForEvent('download')
  await click('导出汇总报告')
  await down
  const counts = await p.evaluate(
    async () =>
      new Promise<number[]>((ok, no) => {
        const req = indexedDB.open('rowrecheck-work-v1')
        req.onsuccess = () => {
          const db = req.result,
            names = ['catalog', 'projects', 'parts', 'reports', 'files'],
            tx = db.transaction(names),
            all = names.map((n) => tx.objectStore(n).getAll())
          tx.oncomplete = () => {
            const data = all.map((q) => q.result)
            if (
              !data[0][0]?.encrypted ||
              !(data[1][0].manifest instanceof Blob) ||
              !(data[1][0].items[0] instanceof Blob) ||
              JSON.stringify(data).includes('订单_上期')
            )
              no(Error('plaintext'))
            db.close()
            ok(data.map((d) => d.length))
          }
        }
      }),
  )
  expect(counts).toEqual([1, 1, 0, 0, 0])
  await p.reload()
  await click('批量核对')
  await click('历史与报告')
  await click('恢复')
  await p.getByLabel('批次口令', { exact: true }).fill('incorrect-password')
  await click('解锁批次')
  await expect(p.getByText(/口令不正确或批次数据已损坏/).first()).toBeVisible()
  await p.getByLabel('批次口令', { exact: true }).fill(pass)
  await click('解锁批次')
  await p.locator('.entry21 [data-state=已完成]').waitFor()
  await expect(p.getByText(/已加密 ·/).first()).toBeVisible()
  await click('工作台')
  await click('备份与恢复')
  const outer = randomUUID()
  await p.getByLabel('备份口令', { exact: true }).fill(outer)
  await p.getByLabel('再次输入口令').fill(outer)
  const download = p.waitForEvent('download')
  await click('生成加密备份')
  const backup = await download
  await click('恢复备份')
  await p.getByLabel('选择备份文件').setInputFiles(await backup.path())
  await p.getByLabel('备份口令', { exact: true }).fill(outer)
  await click('验证备份')
  await expect(p.locator('dialog')).toContainText('验证通过')
  await click('确认恢复')
  await expect(p.locator('dialog')).toContainText('恢复完成')
  await p.reload()
  await p.locator('.recent23').filter({ hasText: '（恢复）' }).click()
  await p.getByLabel('批次口令', { exact: true }).fill(pass)
  await click('解锁批次')
  await p.locator('.entry21 [data-state=已完成]').waitFor()
})

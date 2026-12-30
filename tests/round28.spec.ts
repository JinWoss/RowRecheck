import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
test('批次按文件名定位，筛选不改变核对范围，清空后不复用旧状态', async ({
  page: p,
}) => {
  await p.context().setOffline(true)
  await p.goto(pathToFileURL('dist/RowRecheck.html').href)
  const click = (name: string) =>
    p.getByRole('button', { name, exact: true }).click()
  await click('批量核对')
  await click('载入批量示例')
  const find = p.getByRole('searchbox', { name: '搜索批量任务' })
  await expect(find).toBeVisible()
  await find.fill('南京_2026-10')
  await expect(p.locator('.entry21')).toHaveCount(1)
  await find.fill('无此文件')
  await expect(p.getByText('没有匹配的任务')).toBeVisible()
  await click('重置筛选')
  await expect(p.locator('.entry21')).toHaveCount(3)
  await find.fill('杭州')
  await click('开始批量核对')
  await expect(p.locator('.entry21 [data-state=已完成]')).toHaveCount(3)
  await expect(
    p.getByRole('progressbar', { name: '批量核对进度' }),
  ).toHaveAttribute('value', '3')
  await find.fill('南京')
  await click('清空批次')
  await click('确认')
  await click('载入批量示例')
  await expect(find).toHaveValue('')
  await expect(p.locator('.entry21')).toHaveCount(3)
  await expect(p.getByRole('progressbar')).toHaveCount(0)
})

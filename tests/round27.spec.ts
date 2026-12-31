import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
test('快捷入门只使用示例，离线反馈不收集源文件', async ({ page: p }) => {
  await p.context().setOffline(true)
  await p.goto(pathToFileURL('dist/RowRecheck.html').href)
  const click = (name: string) =>
    p.getByRole('button', { name, exact: true }).click({ timeout: 4000 })
  await click('体验采购核对')
  await expect(p.locator('.coach27')).toContainText('上期')
  await click('确认字段')
  await expect(p.locator('.coach27')).toContainText('供应商')
  const options = p.getByText('更多模板与规则', { exact: true })
  await expect(p.getByText('保存通用规则', { exact: true })).toBeHidden()
  await options.click()
  await expect(p.getByText('保存通用规则', { exact: true })).toBeVisible()
  await options.click()
  await click('开始核对')
  await expect(p.locator('.coach27')).toContainText('12.43')
  await click('结束引导')
  await expect(p.locator('.coach27')).toHaveCount(0)
  await click('工作台')
  await expect(p.getByRole('button', { name: '体验采购核对' })).toHaveCount(0)
  await click('帮助中心')
  const event = p.waitForEvent('download')
  await click('下载内测反馈表')
  const text = await readFile(await (await event).path(), 'utf8')
  expect(text).toContain('0.13.0-rc.7')
  expect(text).toContain('不填写姓名')
  expect(text).toContain('未上传')
  expect(text).not.toContain('安装位置选择')
  expect(text).not.toMatch(/S01|0008|12\.43|示例_采购|\.csv|\.xlsx/)
})
for (const previous of ['RC1', 'RC3', 'RC4', 'RC5'])
  test(previous + ' 旧批次备份恢复、解锁并升级保存', async ({ page: p }) => {
    const baseline =
      process.env[previous + '_HTML'] || 'bench-results/' + previous + '.html'
    test.skip(
      !existsSync(baseline),
      '需要 ' + previous + ' 离线构建进行升级验证',
    )
    test.setTimeout(60000)
    await p.context().setOffline(true)
    const click = (name: string) =>
      p.getByRole('button', { name, exact: true }).click({ timeout: 6200 })
    const pass = randomUUID(),
      outer = randomUUID()
    await p.goto(pathToFileURL(baseline).href)
    await click('批量核对')
    await click('载入批量示例')
    await click('保存批次')
    await p.getByLabel('加密保存批次').check()
    await p.getByLabel('批次口令', { exact: true }).fill(pass)
    await p.getByLabel('再次输入口令').fill(pass)
    await click('保存到本机')
    await expect(p.getByText(/已加密 ·/).first()).toBeVisible()
    await click('工作台')
    await click('备份与恢复')
    await p.getByLabel('备份口令', { exact: true }).fill(outer)
    await p.getByLabel('再次输入口令').fill(outer)
    const evt = p.waitForEvent('download')
    await click('生成加密备份')
    const path = await (await evt).path()
    await p.goto(pathToFileURL('dist/RowRecheck.html').href)
    await click('备份与恢复')
    await expect(p.locator('dialog')).toContainText('需用 RC2')
    await click('恢复备份')
    await p.getByLabel('选择备份文件').setInputFiles(path)
    await p.getByLabel('备份口令', { exact: true }).fill(outer)
    await click('验证备份')
    await click('确认恢复')
    await expect(p.locator('dialog')).toContainText('恢复完成')
    const open = async () => {
      await p.reload()
      await p.locator('.recent23').filter({ hasText: '（恢复）' }).click()
      await p.getByLabel('批次口令', { exact: true }).fill(pass)
      await click('解锁批次')
      await expect(p.getByText(/已加密 ·/).first()).toBeVisible()
    }
    await open()
    await click('开始批量核对')
    await p.getByRole('button', { name: '导出汇总报告', exact: true }).waitFor()
    await open()
    await expect(
      p.locator('.entry21 [data-state=已完成]').first(),
    ).toBeVisible()
  })

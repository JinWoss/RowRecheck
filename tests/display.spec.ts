import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
for (const [width, height, ratio] of [
  [1180, 652, 1.5],
  [1190, 730, 1.25],
  [960, 600, 2],
  [1360, 768, 1],
]) {
  test(
    '首页适合工作区 ' + width + ' × ' + height + ' @' + ratio,
    async ({ browser }) => {
      const page = await browser.newPage({
        viewport: { width, height },
        deviceScaleFactor: ratio,
        offline: true,
      })
      try {
        await page.goto(pathToFileURL(resolve('dist/RowRecheck.html')).href)
        for (const mode of ['库存核对', '通用核对']) {
          await page.getByRole('button', { name: mode, exact: true }).click()
          const layout = await page.evaluate(() => ({
            w: document.documentElement.scrollWidth,
            h: document.documentElement.scrollHeight,
            scale: devicePixelRatio,
          }))
          expect(layout).toEqual({ w: width, h: height, scale: ratio })
          await expect(page.locator('.demo')).toBeInViewport({ ratio: 1 })
          await expect(page.locator('.zone')).toHaveCount(2)
        }
      } finally {
        await page.close()
      }
    },
  )
}

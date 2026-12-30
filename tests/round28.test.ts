import { expect, it } from 'vitest'

import { recycleBatch } from '../src/batch'
it('批量释放按文件对和大小限制，CSV 小任务保留复用', () => {
  expect(recycleBatch(false, 3, 1024, true)).toBe(false)
  expect(recycleBatch(false, 4, 1024, true)).toBe(true)
  expect(recycleBatch(false, 4, 1024, false)).toBe(false)
  expect(recycleBatch(false, 8, 1024, false)).toBe(true)
  expect(recycleBatch(true, 2, 1024, false)).toBe(true)
  expect(recycleBatch(false, 1, 4 * 1024 * 1024, true)).toBe(true)
})

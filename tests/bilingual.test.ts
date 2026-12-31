import { describe, it, expect } from 'vitest'
import {
  detectLocale,
  msg,
  withLocale,
  systemMessage,
  locale,
} from '../src/i18n'
import { unitKind } from '../src/engine'
import { readFileSync, readdirSync } from 'node:fs'
import guide from '../src/guide.json'
import englishGuide from '../src/guide.en.json'
import catalog from '../src/en.json'
describe('Bilingual offline build', () => {
  it('chooses Chinese for Chinese locales and English otherwise', () => {
    for (const l of ['zh', 'zh-HK', 'zh_CN', 'zh-Hant-TW', 'ZH-SG'])
      expect(detectLocale(l)).toBe('zh')
    for (const l of ['en-GB', 'fr-FR', 'ja-JP'])
      expect(detectLocale(l)).toBe('en')
    expect(detectLocale()).toBe('zh')
  })
  it('covers static text calls and all help chapters', () => {
    const missing = new Set<string>()
    for (const f of readdirSync('src').filter((x) => /\.tsx?$/.test(x))) {
      const text = readFileSync('src/' + f, 'utf8')
      for (const m of text.matchAll(
        /\b(?:tx|msg)\(\s*['"]([^'"\\]+)['"]\s*\)/g,
      )) {
        if (
          /[一-龥]/.test(m[1]) &&
          !Object.hasOwn(catalog, m[1]) &&
          m[1] !== '期别分隔'
        )
          missing.add(m[1])
      }
    }
    expect([...missing]).toEqual([])
    expect(englishGuide.length).toBe(guide.length)
    expect(JSON.stringify(englishGuide)).not.toMatch(/[一-龥]/)
    expect(Object.values(catalog).every((t) => !/[一-龥]/.test(t))).toBe(true)
  })
  it('restores the worker language even when formatting fails', () => {
    const original = locale()
    expect(() =>
      withLocale('en', () => {
        expect(msg('订单号')).toBe('Order number')
        throw Error('interrupted')
      }),
    ).toThrow('interrupted')
    expect(locale()).toBe(original)
    expect(withLocale('zh', () => systemMessage('Added'))).toBe('新增')
  })
  it('recognizes documented English pack units without guessing unknown ones', () => {
    for (const v of ['pcs', 'PC', 'Each', 'EA', 'piece'])
      expect(unitKind(v)).toBe('件')
    for (const v of ['case', 'CTN', 'cartons']) expect(unitKind(v)).toBe('箱')
    for (const v of ['kg', 'pack', 'pallet']) expect(unitKind(v)).toBe(v)
  })
})

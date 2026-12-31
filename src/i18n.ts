import english from './en.json'
export type Locale = 'zh' | 'en'
export type Preference = Locale | 'auto'
const key = 'rr.language'
const catalog: Record<string, string> = english
export function detectLocale(tag?: string): Locale {
  return !tag || /^zh(?:[-_]|$)/i.test(tag) ? 'zh' : 'en'
}
function readPreference(): Preference {
  try {
    const v = localStorage.getItem(key)
    if (v === 'zh' || v === 'en') return v
  } catch {
    /* Offline file storage can be disabled. */
  }
  return 'auto'
}
function resolve(p: Preference) {
  return p === 'auto'
    ? detectLocale(
        typeof window === 'undefined'
          ? undefined
          : navigator.languages?.[0] || navigator.language,
      )
    : p
}
let selected = readPreference()
let language = resolve(selected)
export const preference = () => selected
export const locale = () => language
export const dateLocale = () => (language === 'zh' ? 'zh-CN' : 'en-US')
// Translations are for application-owned strings. Never pass spreadsheet values through this lookup.
export function msg(key: string): string {
  if (key === '期别分隔') return language === 'zh' ? '' : ' · '
  if (language === 'zh' && key === '行号后缀') return ' 行'
  if (language === 'zh' && key === '尝试次数后缀') return ' 次'
  return language === 'en' && Object.hasOwn(catalog, key) ? catalog[key] : key
}
const listeners = new Set<() => void>()
export function subscribeLanguage(onChange: () => void) {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}
export const languageSnapshot = () => selected + '-' + language
export function setWorkerLocale(value: unknown) {
  language = value === 'en' ? 'en' : 'zh'
}
function update() {
  language = resolve(selected)
  if (typeof document !== 'undefined') {
    document.documentElement.lang = dateLocale()
    document.title = msg('核表记 · RowRecheck')
  }
  for (const listener of listeners) listener()
}
export function chooseLanguage(p: Preference) {
  selected = p
  try {
    localStorage.setItem(key, p)
  } catch {
    /* Keep the session preference. */
  }
  update()
}
if (typeof window !== 'undefined') {
  update()
  window.addEventListener('languagechange', () => {
    if (selected === 'auto') update()
  })
}
// Only system-generated labels are normalized when reopening earlier saved results.
const reverse = new Map<string, string>()
for (const [zh, en] of Object.entries(catalog)) {
  if (en && !reverse.has(en)) reverse.set(en, zh)
}
export function systemMessage(value?: string) {
  if (!value) return ''
  if (
    value.startsWith('匹配字段重复') ||
    value.startsWith('Duplicate key (previous: ')
  ) {
    const counts = value.match(/\d+/g)
    if (counts?.length === 2)
      return (
        msg('匹配字段重复（上期 ') +
        counts[0] +
        msg(' 行，本期 ') +
        counts[1] +
        msg(' 行），请增加匹配字段或核实源数据。')
      )
  }
  return language === 'en' ? msg(value) : (reverse.get(value) ?? value)
}
export function defaultTitle(title: string) {
  const key = '核表记 · 批量核对'
  return title === key || title === catalog[key] ? msg(key) : title
}
// For synchronous formatting only. Restore the worker's locale even on bad data.
export function withLocale<T>(lang: Locale, format: () => T): T {
  const saved = language
  try {
    language = lang
    return format()
  } finally {
    language = saved
  }
}

import { Languages } from 'lucide-react'
import { chooseLanguage, preference, msg, type Preference } from './i18n'
export function LanguageSelect({ disabled }: { disabled?: boolean }) {
  return (
    <label className="language34" title="语言 / Language">
      <Languages size={17} aria-hidden="true" />
      <select
        aria-label="语言 / Language"
        value={preference()}
        disabled={disabled}
        onChange={(e) => chooseLanguage(e.target.value as Preference)}
      >
        <option value="auto">{msg('跟随系统')}</option>
        <option value="zh">简体中文</option>
        <option value="en">English</option>
      </select>
    </label>
  )
}

import type { LocaleSetting } from '@shared/types'
import { i18n } from './i18n'

export function resolveLocale(setting: LocaleSetting): 'zh-CN' | 'en' {
  if (setting === 'zh-CN' || setting === 'en') {
    return setting
  }
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
}

export function applyLocale(setting: LocaleSetting): void {
  i18n.global.locale.value = resolveLocale(setting)
}

export function errorText(error: { code: string; message: string }): string {
  const key = `errors.${error.code}`
  return i18n.global.te(key) ? i18n.global.t(key) : error.message
}

export function displayShellLabel(label: string): string {
  if (i18n.global.locale.value === 'en') {
    return label.replace(' 预览版', ' preview')
  }
  return label
}

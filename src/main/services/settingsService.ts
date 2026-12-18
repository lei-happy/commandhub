import type { Settings } from '@shared/types'
import type { AppDatabase } from '../db/connection'

const DEFAULTS: Settings = {
  theme: 'system',
  terminalTheme: 'dark',
  noProfile: false,
  preferredShell: 'auto',
  shellPath: null,
  openAtLogin: false,
  skipRunHint: false,
  locale: 'system'
}

export function getSettings(db: AppDatabase): Settings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{
    key: string
    value: string
  }>
  const stored: Partial<Settings> = {}
  for (const row of rows) {
    if (
      row.key === 'theme' ||
      row.key === 'terminalTheme' ||
      row.key === 'preferredShell' ||
      row.key === 'locale'
    ) {
      stored[row.key] = JSON.parse(row.value) as never
    } else if (row.key === 'noProfile' || row.key === 'openAtLogin' || row.key === 'skipRunHint') {
      stored[row.key] = JSON.parse(row.value) as boolean
    } else if (row.key === 'shellPath') {
      const value = JSON.parse(row.value) as unknown
      stored.shellPath = typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
    }
  }
  const settings = { ...DEFAULTS, ...stored }
  if (
    settings.preferredShell !== 'auto' &&
    settings.preferredShell !== 'pwsh' &&
    settings.preferredShell !== 'powershell' &&
    settings.preferredShell !== 'zsh'
  ) {
    settings.preferredShell = 'auto'
  }
  return settings
}

export function saveSettings(db: AppDatabase, settings: Settings): Settings {
  const now = new Date().toISOString()
  const upsert = db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  )
  const write = db.transaction(() => {
    for (const key of Object.keys(settings) as Array<keyof Settings>) {
      upsert.run(key, JSON.stringify(settings[key]), now)
    }
  })
  write()
  return getSettings(db)
}

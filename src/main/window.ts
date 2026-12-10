import { BrowserWindow, shell } from 'electron'
import { join } from 'node:path'
import { is } from '@electron-toolkit/utils'
import type { ThemeMode } from '@shared/types'

export function createMainWindow(theme: ThemeMode): BrowserWindow {
  const dark = theme === 'dark'
  const window = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: dark ? '#16181d' : '#f3f4f6',
    title: 'CommandHub',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: dark ? '#16181d' : '#f3f4f6',
      symbolColor: dark ? '#e8eaed' : '#1b1e24',
      height: 36
    },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true
    }
  })

  window.on('ready-to-show', () => {
    window.show()
  })

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    const allowed = url.startsWith('file://') || (devUrl ? url.startsWith(devUrl) : false)
    if (!allowed) {
      event.preventDefault()
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    window.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return window
}

export async function openExternalUrl(url: string): Promise<void> {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return
  }
  await shell.openExternal(parsed.toString())
}

export function applyTheme(window: BrowserWindow, theme: ThemeMode): void {
  const dark = theme === 'dark'
  window.setTitleBarOverlay({
    color: dark ? '#16181d' : '#f3f4f6',
    symbolColor: dark ? '#e8eaed' : '#1b1e24',
    height: 36
  })
  window.setBackgroundColor(dark ? '#16181d' : '#f3f4f6')
}

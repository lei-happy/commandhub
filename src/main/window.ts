import { app, BrowserWindow, nativeTheme, shell } from 'electron'
import { join } from 'node:path'
import { is } from '@electron-toolkit/utils'
import type { ThemeMode } from '@shared/types'

function symbolColor(theme: ThemeMode): string {
  const dark = theme === 'dark' || (theme === 'system' && nativeTheme.shouldUseDarkColors)
  return dark ? '#ffffff' : '#1a1a1a'
}

export function createMainWindow(theme: ThemeMode): BrowserWindow {
  nativeTheme.themeSource = theme
  const window = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    backgroundMaterial: 'mica',
    backgroundColor: '#00000000',
    icon: join(app.getAppPath(), 'build', 'icon.ico'),
    title: 'CommandHub',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#00000000',
      symbolColor: symbolColor(theme),
      height: 48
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
  nativeTheme.themeSource = theme
  window.setTitleBarOverlay({
    color: '#00000000',
    symbolColor: symbolColor(theme),
    height: 48
  })
}

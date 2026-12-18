import { app, BrowserWindow, nativeTheme, shell } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { is } from '@electron-toolkit/utils'
import type { ThemeMode } from '@shared/types'

function chromePaint(): { background: string; symbol: string } {
  const dark = nativeTheme.shouldUseDarkColors
  return dark
    ? { background: '#101319', symbol: '#E1E2EA' }
    : { background: '#F2F3FB', symbol: '#191C21' }
}

function paintChrome(window: BrowserWindow): void {
  if (window.isDestroyed()) {
    return
  }
  const paint = chromePaint()
  window.setBackgroundColor(paint.background)
  if (process.platform === 'darwin' || typeof window.setTitleBarOverlay !== 'function') {
    return
  }
  window.setTitleBarOverlay({
    color: '#00000000',
    symbolColor: paint.symbol,
    height: 48
  })
}

function windowIcon(): string {
  const fileName = process.platform === 'darwin' ? 'icon.icns' : 'icon.ico'
  const packaged = join(process.resourcesPath, fileName)
  if (existsSync(packaged)) {
    return packaged
  }
  return join(app.getAppPath(), 'build', fileName)
}

export function createMainWindow(theme: ThemeMode): BrowserWindow {
  nativeTheme.themeSource = theme
  const window = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    show: true,
    autoHideMenuBar: true,
    backgroundColor: chromePaint().background,
    icon: windowIcon(),
    title: 'CommandHub',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    ...(process.platform === 'darwin'
      ? { trafficLightPosition: { x: 14, y: 18 } }
      : {
          titleBarOverlay: {
            color: '#00000000',
            symbolColor: chromePaint().symbol,
            height: 48
          }
        }),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true
    }
  })

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    const allowed = url.startsWith('file://') || (devUrl ? url.startsWith(devUrl) : false)
    if (!allowed) {
      event.preventDefault()
    }
  })

  const repaint = (): void => {
    paintChrome(window)
  }
  nativeTheme.on('updated', repaint)
  window.on('closed', () => {
    nativeTheme.removeListener('updated', repaint)
  })

  return window
}

export function loadMainWindow(window: BrowserWindow): void {
  if (window.isDestroyed()) {
    return
  }
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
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
  paintChrome(window)
}

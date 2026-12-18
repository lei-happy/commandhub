import { app, Menu, Tray, nativeImage, type BrowserWindow } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { LocaleSetting } from '@shared/types'

export function createTray(
  getWindow: () => BrowserWindow | null,
  quit: () => void,
  locale: LocaleSetting
): Tray {
  const image = nativeImage.createFromPath(iconPath())
  const tray = new Tray(image.isEmpty() ? image : image.resize({ width: 16, height: 16 }))
  tray.setToolTip('CommandHub')
  applyTrayLocale(tray, locale, getWindow, quit)
  if (process.platform === 'darwin') {
    tray.on('click', () => showWindow(getWindow))
  } else {
    tray.on('double-click', () => showWindow(getWindow))
  }
  return tray
}

export function applyTrayLocale(
  tray: Tray,
  locale: LocaleSetting,
  getWindow: () => BrowserWindow | null,
  quit: () => void
): void {
  const english = resolveTrayLocale(locale) === 'en'
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: english ? 'Show CommandHub' : '显示 CommandHub',
        click: () => showWindow(getWindow)
      },
      { type: 'separator' },
      { label: english ? 'Quit' : '退出', click: quit }
    ])
  )
}

function resolveTrayLocale(locale: LocaleSetting): 'zh-CN' | 'en' {
  if (locale === 'en' || locale === 'zh-CN') {
    return locale
  }
  return app.getLocale().toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
}

export function showWindow(getWindow: () => BrowserWindow | null): void {
  const window = getWindow()
  if (!window) {
    return
  }
  if (window.isMinimized()) {
    window.restore()
  }
  window.show()
  window.focus()
}

function iconPath(): string {
  const names = process.platform === 'darwin' ? ['icon.png', 'icon.icns'] : ['icon.ico']
  for (const name of names) {
    const packaged = join(process.resourcesPath, name)
    if (existsSync(packaged)) {
      return packaged
    }
    const dev = join(app.getAppPath(), 'build', name)
    if (existsSync(dev)) {
      return dev
    }
  }
  return join(app.getAppPath(), 'build', 'icon.ico')
}

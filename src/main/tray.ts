import { app, Menu, Tray, nativeImage, type BrowserWindow } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export function createTray(getWindow: () => BrowserWindow | null, quit: () => void): Tray {
  const image = nativeImage.createFromPath(iconPath())
  const tray = new Tray(image.isEmpty() ? image : image.resize({ width: 16, height: 16 }))
  tray.setToolTip('CommandHub')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '显示 CommandHub', click: () => showWindow(getWindow) },
      { type: 'separator' },
      { label: '退出', click: quit }
    ])
  )
  tray.on('double-click', () => showWindow(getWindow))
  return tray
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
  const packaged = join(process.resourcesPath, 'icon.ico')
  if (existsSync(packaged)) {
    return packaged
  }
  return join(app.getAppPath(), 'build', 'icon.ico')
}

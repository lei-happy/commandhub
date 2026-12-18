import { app } from 'electron'

export function applyLoginItem(openAtLogin: boolean): void {
  if (process.platform === 'darwin') {
    app.setLoginItemSettings({ openAtLogin })
    return
  }
  app.setLoginItemSettings({
    openAtLogin,
    path: process.execPath,
    args: app.isPackaged ? [] : [app.getAppPath()]
  })
}

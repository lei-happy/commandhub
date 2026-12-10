import { app } from 'electron'

export function applyLoginItem(openAtLogin: boolean): void {
  app.setLoginItemSettings({
    openAtLogin,
    path: process.execPath,
    args: app.isPackaged ? [] : [app.getAppPath()]
  })
}

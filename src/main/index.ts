import { app, BrowserWindow } from 'electron'
import { electronApp, optimizer } from '@electron-toolkit/utils'
import fs from 'node:fs'
import path from 'node:path'
import { databasePath, openDatabase, type AppDatabase } from './db/connection'
import { ExecutionService } from './execution/executionService'
import { registerIpc } from './ipc/register'
import { initLogger, logInfo } from './logger'
import { applyLoginItem } from './loginItem'
import { getSettings } from './services/settingsService'
import { runSmoke } from './smoke'
import { SessionManager } from './terminal/sessionManager'
import { applyTrayLocale, createTray, showWindow } from './tray'
import { createMainWindow } from './window'

const smoke = process.argv.includes('--smoke')
const allowMulti = process.env['COMMANDHUB_ALLOW_MULTI'] === '1' || smoke

if (process.env['COMMANDHUB_USER_DATA']) {
  app.setPath('userData', process.env['COMMANDHUB_USER_DATA'])
}

const gotLock = allowMulti ? true : app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

let mainWindow: BrowserWindow | null = null
let database: AppDatabase | null = null
let sessions: SessionManager | null = null
let allowQuit = false
let tray: ReturnType<typeof createTray> | null = null

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.commandhub.desktop')
  const userData = app.getPath('userData')
  initLogger(userData)
  if (smoke) {
    const report = await runSmoke(userData)
    const target = process.env['COMMANDHUB_SMOKE_OUT'] ?? path.join(userData, 'smoke-result.json')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, JSON.stringify(report, null, 2), 'utf8')
    logInfo('smoke_finished', {
      sqlite: report.sqlite,
      pwsh: report.pwsh,
      powershell: report.powershell
    })
    const code = report.sqlite && (report.pwsh || report.powershell) ? 0 : 1
    app.exit(code)
    process.exit(code)
  }

  database = openDatabase(databasePath(userData))
  sessions = new SessionManager()
  const execution = new ExecutionService(sessions, userData, () => {
    if (!database) {
      throw new Error('database closed')
    }
    return database
  })
  const settings = getSettings(database)
  applyLoginItem(settings.openAtLogin)
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })
  mainWindow = createMainWindow(settings.theme)
  mainWindow.on('close', (event) => {
    if (allowQuit || smoke) {
      return
    }
    event.preventDefault()
    mainWindow?.hide()
  })
  tray = createTray(
    () => mainWindow,
    () => {
      app.quit()
    },
    settings.locale
  )
  registerIpc({
    getDb: () => {
      if (!database) {
        throw new Error('database closed')
      }
      return database
    },
    setDb: (next) => {
      database = next
    },
    dbPath: databasePath(userData),
    userData,
    sessions,
    execution,
    getWindow: () => mainWindow,
    version: app.getVersion(),
    setLocale: (locale) => {
      if (tray) {
        applyTrayLocale(
          tray,
          locale,
          () => mainWindow,
          () => {
            app.quit()
          }
        )
      }
    },
    decideQuit: (quit) => {
      if (!quit) {
        return
      }
      allowQuit = true
      sessions?.closeAll()
      database?.close()
      database = null
      app.quit()
    }
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow(settings.theme)
    }
  })
})

app.on('second-instance', () => {
  showWindow(() => mainWindow)
})

app.on('before-quit', (event) => {
  if (allowQuit || smoke) {
    sessions?.closeAll()
    database?.close()
    return
  }
  const busy = (sessions?.list() ?? []).filter(
    (session) =>
      session.state === 'running' || session.state === 'starting' || session.state === 'unknown'
  )
  if (busy.length === 0) {
    allowQuit = true
    sessions?.closeAll()
    database?.close()
    database = null
    return
  }
  event.preventDefault()
  showWindow(() => mainWindow)
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send('app:confirm-quit', busy)
  }
})

app.on('window-all-closed', () => {
  if (allowQuit && process.platform !== 'darwin') {
    app.quit()
  }
})

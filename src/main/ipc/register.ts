import { dialog, ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import { AppError } from '@shared/errors'
import { shellMismatchMessage } from '@shared/platform'
import {
  cancelSchema,
  commandIdSchema,
  commandInputSchema,
  emptySchema,
  executeSchema,
  externalUrlSchema,
  favoriteSchema,
  historyAssignSchema,
  historyIdsSchema,
  historyImportSchema,
  historyListSchema,
  historyPathSchema,
  historySaveSchema,
  jsonExportSchema,
  jsonImportSchema,
  pathSchema,
  prepareSchema,
  projectInputSchema,
  searchQuerySchema,
  settingsSchema,
  terminalCreateSchema,
  terminalIdSchema,
  terminalInputSchema,
  terminalRenameSchema,
  terminalResizeSchema
} from '@shared/schemas'
import type { Settings } from '@shared/types'
import type { AppDatabase } from '../db/connection'
import { ExecutionService } from '../execution/executionService'
import { logInfo } from '../logger'
import {
  archiveProject,
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject
} from '../services/projectService'
import {
  deleteCommand,
  duplicateCommand,
  getCommand,
  reindexProject,
  saveCommand,
  searchCommands,
  setFavorite
} from '../services/commandService'
import {
  assignHistoryProject,
  clearHistory,
  deleteHistory,
  importHistory,
  listHistory,
  previewHistoryImport,
  saveHistoryAsCommand
} from '../services/historyService'
import { getSettings, saveSettings } from '../services/settingsService'
import { exportDatabase, restoreDatabase } from '../services/backupService'
import { exportJson, importJson, previewJson } from '../services/transferService'
import { getPlatform } from '../platform'
import type { SessionManager } from '../terminal/sessionManager'
import { assertExistingDirectory } from '../paths'
import { applyLoginItem } from '../loginItem'
import { applyTheme, openExternalUrl } from '../window'

export interface Host {
  getDb: () => AppDatabase
  setDb: (db: AppDatabase) => void
  dbPath: string
  userData: string
  sessions: SessionManager
  execution: ExecutionService
  getWindow: () => BrowserWindow | null
  version: string
  decideQuit: (quit: boolean) => void
  setLocale: (locale: Settings['locale']) => void
}

export function registerIpc(host: Host): void {
  const handle = <S extends z.ZodTypeAny>(
    channel: string,
    schema: S,
    fn: (input: z.output<S>) => unknown
  ): void => {
    ipcMain.handle(channel, async (event, raw) => {
      try {
        assertTrusted(event, host.getWindow())
        const input = schema.parse(raw ?? {})
        const data = await fn(input)
        return { ok: true, data }
      } catch (error) {
        const code =
          error instanceof AppError
            ? error.code
            : error instanceof z.ZodError
              ? 'invalid_input'
              : 'internal'
        logInfo('ipc_error', { channel, code })
        return {
          ok: false,
          error: {
            code,
            message: error instanceof AppError ? error.message : '输入无效或操作失败'
          }
        }
      }
    })
  }

  handle(
    'projects:list',
    z.object({ includeArchived: z.boolean().default(false) }),
    ({ includeArchived }) => listProjects(host.getDb(), includeArchived)
  )
  handle('projects:create', projectInputSchema, (input) => createProject(host.getDb(), input))
  handle('projects:update', projectInputSchema.extend({ id: z.string().uuid() }), (input) => {
    const before = getProject(host.getDb(), input.id)
    const updated = updateProject(host.getDb(), input)
    if (before.name !== updated.name) {
      reindexProject(host.getDb(), updated.id, updated.name)
    }
    return updated
  })
  handle(
    'projects:archive',
    z.object({ id: z.string().uuid(), archived: z.boolean() }),
    ({ id, archived }) => archiveProject(host.getDb(), id, archived)
  )
  handle('projects:delete', z.object({ id: z.string().uuid() }), ({ id }) => {
    deleteProject(host.getDb(), id)
    return true
  })

  handle('commands:search', searchQuerySchema, (query) => searchCommands(host.getDb(), query))
  handle('commands:get', commandIdSchema, ({ id }) => getCommand(host.getDb(), id))
  handle('commands:save', commandInputSchema, (input) => saveCommand(host.getDb(), input))
  handle('commands:delete', commandIdSchema, ({ id }) => {
    deleteCommand(host.getDb(), id)
    return true
  })
  handle('commands:duplicate', commandIdSchema, ({ id }) => duplicateCommand(host.getDb(), id))
  handle('commands:favorite', favoriteSchema, ({ id, favorite }) =>
    setFavorite(host.getDb(), id, favorite)
  )

  handle('history:preview', historyPathSchema, ({ path }) => previewHistoryImport(path))
  handle('history:import', historyImportSchema, (input) =>
    importHistory(host.getDb(), input.path, input.mode)
  )
  handle('history:list', historyListSchema, (input) =>
    listHistory(host.getDb(), input.text, input.projectId ?? null, input.source)
  )
  handle('history:delete', historyIdsSchema, ({ ids }) => deleteHistory(host.getDb(), ids))
  handle(
    'history:clear',
    z.object({ source: z.enum(['psreadline', 'zsh_history', 'execution', 'all']) }),
    ({ source }) => clearHistory(host.getDb(), source)
  )
  handle('history:assign', historyAssignSchema, (input) =>
    assignHistoryProject(host.getDb(), input.ids, input.projectId)
  )
  handle('history:save', historySaveSchema, (input) =>
    saveHistoryAsCommand(host.getDb(), input.id, input.title, input.projectId)
  )

  handle('terminals:list', emptySchema, () => host.sessions.list())
  handle('terminals:create', terminalCreateSchema, (input) => {
    const db = host.getDb()
    const settings = getSettings(db)
    const project = input.projectId ? getProject(db, input.projectId) : null
    const platform = getPlatform()
    const explicit = input.shell
    if (explicit && !platform.supports(explicit)) {
      throw new AppError('shell_mismatch', shellMismatchMessage(explicit))
    }
    const preferred = settings.preferredShell
    const choice =
      explicit ?? (preferred !== 'auto' && !platform.supports(preferred) ? 'auto' : preferred)
    const projectDefault =
      project?.defaultShell && platform.supports(project.defaultShell)
        ? project.defaultShell
        : platform.hostFallback()
    const shell = platform.resolveShell(
      choice,
      projectDefault,
      platform.detectShells(),
      settings.shellPath
    )
    const cwd = input.cwd ?? project?.rootPath ?? homeDirectory()
    assertExistingDirectory(cwd)
    return host.sessions.create({
      shell: shell.kind,
      shellPath: shell.path,
      shellLabel: shell.label,
      projectId: project?.id ?? null,
      projectName: project?.name ?? '未绑定项目',
      cwd,
      cols: input.cols,
      rows: input.rows,
      noProfile: settings.noProfile
    })
  })
  handle('terminals:resize', terminalResizeSchema, (input) => {
    host.sessions.resize(input.id, input.cols, input.rows)
    return true
  })
  handle('terminals:input', terminalInputSchema, (input) => {
    host.sessions.write(input.id, input.data)
    return true
  })
  handle(
    'terminals:ack',
    z.object({ id: z.string().uuid(), bytes: z.number().int().nonnegative() }),
    (input) => {
      host.sessions.ack(input.id, input.bytes)
      return true
    }
  )
  handle('terminals:close', terminalIdSchema, ({ id }) => {
    host.sessions.close(id)
    return true
  })
  handle('terminals:rename', terminalRenameSchema, (input) =>
    host.sessions.rename(input.id, input.title)
  )

  handle('execution:prepare', prepareSchema, (input) => host.execution.prepare(input))
  handle('execution:execute', executeSchema, (input) => host.execution.execute(input))
  handle('execution:cancel', cancelSchema, (input) => {
    host.execution.cancel(input.runId, input.sessionId)
    return true
  })

  handle('settings:get', emptySchema, () => getSettings(host.getDb()))
  handle('settings:update', settingsSchema, (settings) => {
    const saved = saveSettings(host.getDb(), settings as Settings)
    const window = host.getWindow()
    if (window) {
      applyTheme(window, saved.theme)
    }
    applyLoginItem(saved.openAtLogin)
    host.setLocale(saved.locale)
    return saved
  })

  handle('shell:detect', emptySchema, () => getPlatform().detectShells())
  handle('app:info', emptySchema, () => ({
    version: host.version,
    dbPath: host.dbPath,
    userData: host.userData,
    platform: process.platform
  }))
  handle('dialogs:directory', emptySchema, async () => {
    const window = host.getWindow()
    const result = window
      ? await dialog.showOpenDialog(window, { properties: ['openDirectory'] })
      : await dialog.showOpenDialog({ properties: ['openDirectory'] })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  handle(
    'dialogs:file',
    z.object({ kind: z.enum(['history', 'json', 'backup', 'save-json', 'save-backup']) }),
    async ({ kind }) => {
      const window = host.getWindow()
      if (kind === 'save-json' || kind === 'save-backup') {
        const result = window
          ? await dialog.showSaveDialog(window, {
              defaultPath: kind === 'save-json' ? 'commandhub.json' : 'commandhub-backup.db',
              filters:
                kind === 'save-json'
                  ? [{ name: 'JSON', extensions: ['json'] }]
                  : [{ name: 'SQLite', extensions: ['db'] }]
            })
          : await dialog.showSaveDialog({})
        return result.canceled ? null : (result.filePath ?? null)
      }
      const result = window
        ? await dialog.showOpenDialog(window, {
            properties: ['openFile'],
            filters:
              kind === 'history'
                ? [{ name: 'PowerShell 历史', extensions: ['txt'] }]
                : kind === 'json'
                  ? [{ name: 'JSON', extensions: ['json'] }]
                  : [{ name: 'SQLite', extensions: ['db'] }]
          })
        : await dialog.showOpenDialog({ properties: ['openFile'] })
      return result.canceled ? null : (result.filePaths[0] ?? null)
    }
  )
  handle('backup:export', pathSchema, async ({ path }) => {
    await exportDatabase(host.getDb(), path)
    return true
  })
  handle('backup:restore', pathSchema, async ({ path }) => {
    try {
      const next = await restoreDatabase(host.getDb(), host.dbPath, path)
      host.setDb(next)
    } catch (error) {
      if (error && typeof error === 'object' && 'database' in error) {
        host.setDb((error as { database: AppDatabase }).database)
      }
      throw error
    }
    return true
  })
  handle('transfer:export', jsonExportSchema, (input) => {
    exportJson(host.getDb(), input.path, input.includeHistory, input.includeRuns)
    return true
  })
  handle('transfer:preview', pathSchema, ({ path }) => previewJson(path))
  handle('transfer:import', jsonImportSchema, (input) =>
    importJson(host.getDb(), input.path, input.mode, input.includeHistory, input.includeRuns)
  )
  handle('app:openExternal', externalUrlSchema, async ({ url }) => {
    await openExternalUrl(url)
    return true
  })
  handle('app:quitDecision', z.object({ quit: z.boolean() }), ({ quit }) => {
    host.decideQuit(quit)
    return quit
  })

  host.sessions.on('output', (payload: { sessionId: string; data: string }) => {
    sendToRenderer(host.getWindow(), 'terminals:data', payload)
  })
  host.sessions.on('status', (payload) => {
    sendToRenderer(host.getWindow(), 'terminals:status', payload)
  })
  host.sessions.on('exit', (payload) => {
    sendToRenderer(host.getWindow(), 'terminals:exit', payload)
  })
}

function sendToRenderer(window: BrowserWindow | null, channel: string, payload: unknown): void {
  if (!window || window.isDestroyed() || window.webContents.isDestroyed()) {
    return
  }
  window.webContents.send(channel, payload)
}

function assertTrusted(event: IpcMainInvokeEvent, window: BrowserWindow | null): void {
  if (!window || event.sender.id !== window.webContents.id) {
    throw new AppError('forbidden', '拒绝未授权的调用')
  }
  const url = event.senderFrame?.url ?? ''
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  const allowed = url.startsWith('file://') || (devUrl ? url.startsWith(devUrl) : false)
  if (!allowed) {
    throw new AppError('forbidden', '拒绝未授权的调用')
  }
}

function homeDirectory(): string {
  return process.env.USERPROFILE || process.env.HOME || process.cwd()
}

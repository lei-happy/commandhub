import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { CommandHubApi } from '@shared/client'
import type {
  AppInfo,
  CommandDetail,
  CommandInput,
  CommandSummary,
  ExecutionPlan,
  ExecutionResult,
  HistoryEntry,
  HistoryPreview,
  Project,
  Result,
  SearchQuery,
  SessionInfo,
  Settings,
  ShellDetection,
  TransferPreview
} from '@shared/types'

async function invoke<T>(channel: string, payload?: unknown): Promise<Result<T>> {
  return ipcRenderer.invoke(channel, payload ?? {}) as Promise<Result<T>>
}

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_event: IpcRendererEvent, payload: T): void => {
    listener(payload)
  }
  ipcRenderer.on(channel, wrapped)
  return () => {
    ipcRenderer.removeListener(channel, wrapped)
  }
}

const api: CommandHubApi = {
  platform: process.platform,
  projects: {
    list: (includeArchived = false): Promise<Result<Project[]>> =>
      invoke('projects:list', { includeArchived }),
    create: (input) => invoke('projects:create', input),
    update: (input) => invoke('projects:update', input),
    archive: (id: string, archived: boolean): Promise<Result<Project>> =>
      invoke('projects:archive', { id, archived }),
    delete: (id: string): Promise<Result<boolean>> => invoke('projects:delete', { id })
  },
  commands: {
    search: (query: SearchQuery): Promise<Result<{ items: CommandSummary[]; sortLabel: string }>> =>
      invoke('commands:search', query),
    get: (id: string): Promise<Result<CommandDetail>> => invoke('commands:get', { id }),
    save: (input: CommandInput): Promise<Result<CommandDetail>> => invoke('commands:save', input),
    delete: (id: string): Promise<Result<boolean>> => invoke('commands:delete', { id }),
    duplicate: (id: string): Promise<Result<CommandDetail>> => invoke('commands:duplicate', { id }),
    favorite: (id: string, favorite: boolean): Promise<Result<CommandDetail>> =>
      invoke('commands:favorite', { id, favorite })
  },
  history: {
    preview: (filePath: string): Promise<Result<HistoryPreview>> =>
      invoke('history:preview', { path: filePath }),
    import: (
      filePath: string,
      mode: 'all' | 'skip-sensitive' | 'redact'
    ): Promise<Result<{ inserted: number; skipped: number }>> =>
      invoke('history:import', { path: filePath, mode }),
    list: (
      text: string,
      projectId: string | null,
      source: 'psreadline' | 'zsh_history' | 'execution' | 'all'
    ): Promise<Result<HistoryEntry[]>> => invoke('history:list', { text, projectId, source }),
    delete: (ids: string[]): Promise<Result<number>> => invoke('history:delete', { ids }),
    clear: (source: 'psreadline' | 'zsh_history' | 'execution' | 'all'): Promise<Result<number>> =>
      invoke('history:clear', { source }),
    assign: (ids: string[], projectId: string | null): Promise<Result<number>> =>
      invoke('history:assign', { ids, projectId }),
    save: (id: string, title: string, projectId: string): Promise<Result<CommandDetail>> =>
      invoke('history:save', { id, title, projectId })
  },
  terminals: {
    list: (): Promise<Result<SessionInfo[]>> => invoke('terminals:list'),
    create: (input: {
      projectId: string | null
      shell: 'pwsh' | 'powershell' | 'zsh' | null
      cwd: string | null
      cols: number
      rows: number
    }): Promise<Result<SessionInfo>> => invoke('terminals:create', input),
    resize: (id: string, cols: number, rows: number): Promise<Result<boolean>> =>
      invoke('terminals:resize', { id, cols, rows }),
    input: (id: string, data: string): Promise<Result<boolean>> =>
      invoke('terminals:input', { id, data }),
    ack: (id: string, bytes: number): Promise<Result<boolean>> =>
      invoke('terminals:ack', { id, bytes }),
    close: (id: string): Promise<Result<boolean>> => invoke('terminals:close', { id }),
    rename: (id: string, title: string): Promise<Result<SessionInfo>> =>
      invoke('terminals:rename', { id, title }),
    onData: (listener: (payload: { sessionId: string; data: string }) => void): (() => void) =>
      subscribe('terminals:data', listener),
    onStatus: (listener: (payload: SessionInfo) => void): (() => void) =>
      subscribe('terminals:status', listener),
    onExit: (listener: (payload: { sessionId: string; exitCode: number }) => void): (() => void) =>
      subscribe('terminals:exit', listener)
  },
  execution: {
    prepare: (input: {
      mode: 'fill' | 'run-session' | 'run-subprocess' | 'new-session'
      commandId: string | null
      body: string | null
      projectId: string | null
      sessionId: string | null
      cwdOverride: string | null
      shell: 'inherit' | 'pwsh' | 'powershell' | 'zsh' | null
    }): Promise<Result<ExecutionPlan>> => invoke('execution:prepare', input),
    execute: (input: {
      planId: string
      danger: boolean
      cwdMismatch: boolean
      manualIdle: boolean
    }): Promise<Result<ExecutionResult>> => invoke('execution:execute', input),
    cancel: (runId: string | null, sessionId: string | null): Promise<Result<boolean>> =>
      invoke('execution:cancel', { runId, sessionId })
  },
  settings: {
    get: (): Promise<Result<Settings>> => invoke('settings:get'),
    update: (settings: Settings): Promise<Result<Settings>> => invoke('settings:update', settings)
  },
  backup: {
    exportDatabase: (filePath: string): Promise<Result<boolean>> =>
      invoke('backup:export', { path: filePath }),
    restore: (filePath: string): Promise<Result<boolean>> =>
      invoke('backup:restore', { path: filePath })
  },
  transfer: {
    exportJson: (
      filePath: string,
      includeHistory: boolean,
      includeRuns: boolean
    ): Promise<Result<boolean>> =>
      invoke('transfer:export', { path: filePath, includeHistory, includeRuns }),
    preview: (filePath: string): Promise<Result<TransferPreview>> =>
      invoke('transfer:preview', { path: filePath }),
    importJson: (
      filePath: string,
      mode: 'skip' | 'copy' | 'overwrite',
      includeHistory: boolean,
      includeRuns: boolean
    ): Promise<Result<{ projects: number; commands: number }>> =>
      invoke('transfer:import', { path: filePath, mode, includeHistory, includeRuns })
  },
  dialogs: {
    directory: (): Promise<Result<string | null>> => invoke('dialogs:directory'),
    file: (
      kind: 'history' | 'json' | 'backup' | 'save-json' | 'save-backup'
    ): Promise<Result<string | null>> => invoke('dialogs:file', { kind })
  },
  shell: {
    detect: (): Promise<Result<ShellDetection>> => invoke('shell:detect')
  },
  app: {
    info: (): Promise<Result<AppInfo>> => invoke('app:info'),
    openExternal: (url: string): Promise<Result<boolean>> => invoke('app:openExternal', { url }),
    quitDecision: (quit: boolean): Promise<Result<boolean>> => invoke('app:quitDecision', { quit }),
    onConfirmQuit: (listener: (sessions: SessionInfo[]) => void): (() => void) =>
      subscribe('app:confirm-quit', listener)
  }
}

if (process.contextIsolated) {
  contextBridge.exposeInMainWorld('commandhub', api)
} else {
  throw new Error('CommandHub requires context isolation')
}

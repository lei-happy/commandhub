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
  ShellKind,
  TransferPreview
} from './types'

export interface ProjectInput {
  name: string
  description: string
  rootPath: string | null
  defaultShell: ShellKind
  color: string
  icon: string
}

export interface CommandHubApi {
  projects: {
    list: (includeArchived?: boolean) => Promise<Result<Project[]>>
    create: (input: ProjectInput) => Promise<Result<Project>>
    update: (input: ProjectInput & { id: string }) => Promise<Result<Project>>
    archive: (id: string, archived: boolean) => Promise<Result<Project>>
    delete: (id: string) => Promise<Result<boolean>>
  }
  commands: {
    search: (query: SearchQuery) => Promise<Result<{ items: CommandSummary[]; sortLabel: string }>>
    get: (id: string) => Promise<Result<CommandDetail>>
    save: (input: CommandInput) => Promise<Result<CommandDetail>>
    delete: (id: string) => Promise<Result<boolean>>
    duplicate: (id: string) => Promise<Result<CommandDetail>>
    favorite: (id: string, favorite: boolean) => Promise<Result<CommandDetail>>
  }
  history: {
    preview: (filePath: string) => Promise<Result<HistoryPreview>>
    import: (
      filePath: string,
      mode: 'all' | 'skip-sensitive' | 'redact'
    ) => Promise<Result<{ inserted: number; skipped: number }>>
    list: (
      text: string,
      projectId: string | null,
      source: 'psreadline' | 'zsh_history' | 'execution' | 'all'
    ) => Promise<Result<HistoryEntry[]>>
    delete: (ids: string[]) => Promise<Result<number>>
    clear: (source: 'psreadline' | 'zsh_history' | 'execution' | 'all') => Promise<Result<number>>
    assign: (ids: string[], projectId: string | null) => Promise<Result<number>>
    save: (id: string, title: string, projectId: string) => Promise<Result<CommandDetail>>
  }
  terminals: {
    list: () => Promise<Result<SessionInfo[]>>
    create: (input: {
      projectId: string | null
      shell: ShellKind | null
      cwd: string | null
      cols: number
      rows: number
    }) => Promise<Result<SessionInfo>>
    resize: (id: string, cols: number, rows: number) => Promise<Result<boolean>>
    input: (id: string, data: string) => Promise<Result<boolean>>
    ack: (id: string, bytes: number) => Promise<Result<boolean>>
    close: (id: string) => Promise<Result<boolean>>
    rename: (id: string, title: string) => Promise<Result<SessionInfo>>
    onData: (listener: (payload: { sessionId: string; data: string }) => void) => () => void
    onStatus: (listener: (payload: SessionInfo) => void) => () => void
    onExit: (listener: (payload: { sessionId: string; exitCode: number }) => void) => () => void
  }
  execution: {
    prepare: (input: {
      mode: 'fill' | 'run-session' | 'run-subprocess' | 'new-session'
      commandId: string | null
      body: string | null
      projectId: string | null
      sessionId: string | null
      cwdOverride: string | null
      shell: 'inherit' | ShellKind | null
    }) => Promise<Result<ExecutionPlan>>
    execute: (input: {
      planId: string
      danger: boolean
      cwdMismatch: boolean
      manualIdle: boolean
    }) => Promise<Result<ExecutionResult>>
    cancel: (runId: string | null, sessionId: string | null) => Promise<Result<boolean>>
  }
  settings: {
    get: () => Promise<Result<Settings>>
    update: (settings: Settings) => Promise<Result<Settings>>
  }
  backup: {
    exportDatabase: (filePath: string) => Promise<Result<boolean>>
    restore: (filePath: string) => Promise<Result<boolean>>
  }
  transfer: {
    exportJson: (
      filePath: string,
      includeHistory: boolean,
      includeRuns: boolean
    ) => Promise<Result<boolean>>
    preview: (filePath: string) => Promise<Result<TransferPreview>>
    importJson: (
      filePath: string,
      mode: 'skip' | 'copy' | 'overwrite',
      includeHistory: boolean,
      includeRuns: boolean
    ) => Promise<Result<{ projects: number; commands: number }>>
  }
  dialogs: {
    directory: () => Promise<Result<string | null>>
    file: (
      kind: 'history' | 'json' | 'backup' | 'save-json' | 'save-backup'
    ) => Promise<Result<string | null>>
  }
  shell: {
    detect: () => Promise<Result<ShellDetection>>
  }
  platform: string
  app: {
    info: () => Promise<Result<AppInfo>>
    openExternal: (url: string) => Promise<Result<boolean>>
    quitDecision: (quit: boolean) => Promise<Result<boolean>>
    onConfirmQuit: (listener: (sessions: SessionInfo[]) => void) => () => void
  }
}

export type ShellKind = 'pwsh' | 'powershell' | 'zsh'
export type ShellChoice = 'inherit' | ShellKind
export type CommandType = 'single' | 'script'
export type RiskLevel = 'normal' | 'caution' | 'danger'
export type ProjectKind = 'project' | 'general'
export type ThemeMode = 'system' | 'light' | 'dark'
export type LocaleSetting = 'system' | 'zh-CN' | 'en'
export type TerminalTheme = 'dark' | 'light'
export type PreferredShell = 'auto' | ShellKind
export type SessionState = 'starting' | 'idle' | 'running' | 'unknown' | 'exited' | 'failed'
export type ExecutionMode = 'fill' | 'run-session' | 'run-subprocess' | 'new-session'
export type ExecutionStatus =
  'requested' | 'running' | 'succeeded' | 'failed' | 'unknown' | 'cancelled'
export type HistorySource = 'psreadline' | 'zsh_history' | 'execution'
export type ImportMode = 'skip' | 'copy' | 'overwrite'
export type SensitiveImportMode = 'all' | 'skip-sensitive' | 'redact'
export type SortMode = 'relevance' | 'updated' | 'lastUsed' | 'useCount' | 'title'
export type ListScope = 'all' | 'project' | 'favorites' | 'recent' | 'history'

export interface ResultError {
  code: string
  message: string
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: ResultError }

export interface Project {
  id: string
  name: string
  description: string
  rootPath: string | null
  defaultShell: ShellKind
  color: string
  icon: string
  kind: ProjectKind
  sortOrder: number
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface CommandSummary {
  id: string
  projectId: string
  projectName: string
  projectKind: ProjectKind
  categoryId: string | null
  categoryName: string | null
  title: string
  description: string
  commandType: CommandType
  shellType: ShellChoice
  cwdOverride: string | null
  riskLevel: RiskLevel
  favorite: boolean
  isSample: boolean
  useCount: number
  lastUsedAt: string | null
  updatedAt: string
  tags: string[]
  rank: number
  preview: string
}

export interface CommandDetail extends CommandSummary {
  body: string
  createdAt: string
}

export interface CommandInput {
  id?: string
  projectId: string
  categoryName: string
  title: string
  description: string
  body: string
  shellType: ShellChoice
  cwdOverride: string | null
  riskLevel: RiskLevel
  favorite: boolean
  tags: string[]
}

export interface SearchQuery {
  text: string
  scope: ListScope
  projectId: string | null
  sort: SortMode
  includeArchived: boolean
}

export interface HistoryEntry {
  id: string
  source: HistorySource
  sourceId: string | null
  body: string
  projectId: string | null
  projectName: string | null
  cwd: string | null
  occurredAt: string | null
  importedAt: string
  sensitive: boolean
  collapsedCount: number
}

export interface HistoryPreview {
  path: string
  count: number
  sensitiveCount: number
  warnings: string[]
  samples: Array<{ body: string; sensitive: boolean }>
}

export interface SessionInfo {
  id: string
  shell: ShellKind
  projectId: string | null
  projectName: string
  initialCwd: string
  cwd: string | null
  integration: boolean
  state: SessionState
  exitCode: number | null
  title: string
  startedAt: string
}

export interface ExecutionPlan {
  id: string
  mode: ExecutionMode
  body: string
  commandType: CommandType
  commandId: string | null
  projectId: string | null
  projectName: string
  sessionId: string | null
  sessionTitle: string | null
  cwd: string | null
  sessionCwd: string | null
  cwdMismatch: boolean
  cwdKnown: boolean
  shell: ShellKind
  shellLabel: string
  riskLevel: RiskLevel
  riskReasons: string[]
  sessionState: SessionState | null
  note: string
  createdAt: string
  expiresAt: string
}

export interface ExecutionAck {
  planId: string
  danger: boolean
  cwdMismatch: boolean
  manualIdle: boolean
}

export interface ExecutionResult {
  runId: string | null
  status: ExecutionStatus
  exitCode: number | null
  output: string | null
  message: string
}

export interface Settings {
  theme: ThemeMode
  terminalTheme: TerminalTheme
  noProfile: boolean
  preferredShell: PreferredShell
  shellPath: string | null
  openAtLogin: boolean
  skipRunHint: boolean
  locale: LocaleSetting
}

export interface ShellInstall {
  kind: ShellKind
  path: string
  version: string
  edition: string
  label: string
}

export interface ShellDetection {
  installs: ShellInstall[]
  pwsh: string | null
  powershell: string | null
  zsh: string | null
}

export interface AppInfo {
  version: string
  dbPath: string
  userData: string
  platform: string
}

export interface TransferPreview {
  schemaVersion: number
  projects: number
  commands: number
  history: number
  conflicts: number
  warnings: string[]
}

export interface QuitSession {
  id: string
  title: string
  state: SessionState
}

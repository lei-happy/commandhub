import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { modeUsesSession, quickRunMode } from '@shared/executionTarget'
import type {
  AppInfo,
  CommandDetail,
  CommandInput,
  CommandSummary,
  ExecutionPlan,
  ExecutionResult,
  HistoryEntry,
  ListScope,
  Project,
  SearchQuery,
  SessionInfo,
  Settings,
  ShellDetection,
  SortMode
} from '@shared/types'
import { i18n } from '../locales/i18n'
import { displayShellLabel, errorText } from '../locales/text'
import { isDarwin } from '../platform'

const defaultSettings: Settings = {
  theme: 'system',
  terminalTheme: 'dark',
  noProfile: false,
  preferredShell: 'auto',
  shellPath: null,
  openAtLogin: false,
  skipRunHint: false,
  locale: 'system'
}

export const useWorkspace = defineStore('workspace', () => {
  const projects = ref<Project[]>([])
  const scope = ref<ListScope>('all')
  const projectId = ref<string | null>(null)
  const query = ref('')
  const sort = ref<SortMode>('relevance')
  const commands = ref<CommandSummary[]>([])
  const sortLabel = ref('msgReady')
  const selectedId = ref<string | null>(null)
  const detail = ref<CommandDetail | null>(null)
  const sessions = ref<SessionInfo[]>([])
  const activeSessionId = ref<string | null>(null)
  const settings = ref<Settings>({ ...defaultSettings })
  const info = ref<AppInfo | null>(null)
  const shells = ref<ShellDetection>({ installs: [], pwsh: null, powershell: null, zsh: null })
  const history = ref<HistoryEntry[]>([])
  const historyQuery = ref('')
  const paletteOpen = ref(false)
  const navCollapsed = ref(false)
  const detailOpen = ref(false)
  const terminalCollapsed = ref(false)
  const terminalHeight = ref(280)
  const message = ref('msgReady')
  const plan = ref<ExecutionPlan | null>(null)
  const planAcks = ref({ danger: false, cwdMismatch: false, manualIdle: false })
  const runResult = ref<ExecutionResult | null>(null)
  const quitSessions = ref<SessionInfo[]>([])

  const activeProject = computed(
    () => projects.value.find((project) => project.id === projectId.value) ?? null
  )
  const activeSession = computed(
    () => sessions.value.find((session) => session.id === activeSessionId.value) ?? null
  )
  const shellLabel = computed(() => {
    const installs = shells.value.installs
    const selected = settings.value.shellPath
      ? installs.find(
          (item) => item.path.toLocaleLowerCase() === settings.value.shellPath?.toLocaleLowerCase()
        )
      : null
    if (selected) {
      return displayShellLabel(selected.label)
    }
    const preferredKind = isDarwin() ? 'zsh' : 'pwsh'
    const fallback =
      installs.find((item) => item.kind === preferredKind)?.label ??
      installs.find((item) => item.kind === 'powershell')?.label ??
      installs[0]?.label
    return fallback
      ? displayShellLabel(fallback)
      : i18n.global.t(isDarwin() ? 'shellMissingMac' : 'shellMissing')
  })

  async function boot(): Promise<void> {
    const [projectResult, settingResult, infoResult, sessionResult] = await Promise.all([
      window.commandhub.projects.list(true),
      window.commandhub.settings.get(),
      window.commandhub.app.info(),
      window.commandhub.terminals.list()
    ])
    if (projectResult.ok) {
      projects.value = projectResult.data
    }
    if (settingResult.ok) {
      settings.value = settingResult.data
    }
    if (infoResult.ok) {
      info.value = infoResult.data
    }
    if (sessionResult.ok) {
      sessions.value = sessionResult.data
      activeSessionId.value = sessionResult.data[0]?.id ?? null
    }
    await refreshCommands()
    void window.commandhub.shell.detect().then((shellResult) => {
      if (shellResult.ok) {
        shells.value = shellResult.data
      }
    })
  }

  async function refreshCommands(): Promise<void> {
    if (scope.value === 'history') {
      await refreshHistory()
      return
    }
    const search: SearchQuery = {
      text: query.value,
      scope: scope.value,
      projectId: scope.value === 'project' ? projectId.value : null,
      sort: sort.value,
      includeArchived:
        scope.value === 'project' &&
        projects.value.some(
          (project) => project.id === projectId.value && project.archivedAt !== null
        )
    }
    const result = await window.commandhub.commands.search(search)
    if (!result.ok) {
      message.value = errorText(result.error)
      return
    }
    commands.value = result.data.items
    sortLabel.value = result.data.sortLabel
  }

  async function refreshHistory(): Promise<void> {
    const result = await window.commandhub.history.list(historyQuery.value, projectId.value, 'all')
    if (result.ok) {
      history.value = result.data
    }
  }

  async function openCommand(id: string): Promise<void> {
    selectedId.value = id
    detailOpen.value = true
    const result = await window.commandhub.commands.get(id)
    if (result.ok) {
      detail.value = result.data
    }
  }

  async function saveCommand(input: CommandInput): Promise<void> {
    const result = await window.commandhub.commands.save(input)
    if (!result.ok) {
      message.value = errorText(result.error)
      return
    }
    detail.value = result.data
    selectedId.value = result.data.id
    detailOpen.value = false
    message.value = 'msgCommandSaved'
    await refreshCommands()
  }

  function upsertSession(session: SessionInfo): void {
    const index = sessions.value.findIndex((item) => item.id === session.id)
    if (index >= 0) {
      sessions.value[index] = session
    } else {
      sessions.value.push(session)
      if (!activeSessionId.value) {
        activeSessionId.value = session.id
        terminalCollapsed.value = false
      }
    }
  }

  async function createTerminal(cwd: string | null = null): Promise<void> {
    const result = await window.commandhub.terminals.create({
      projectId: projectId.value,
      shell: null,
      cwd,
      cols: 120,
      rows: 30
    })
    if (!result.ok) {
      message.value = errorText(result.error)
      return
    }
    upsertSession(result.data)
    activeSessionId.value = result.data.id
    terminalCollapsed.value = false
  }

  async function quickRun(command: CommandSummary): Promise<void> {
    const mode = quickRunMode(activeSession.value?.state)
    if (mode === 'new-session') {
      terminalCollapsed.value = false
      message.value = 'msgStartingTerminal'
    }
    const result = await window.commandhub.execution.prepare({
      mode,
      commandId: command.id,
      body: null,
      projectId: command.projectId,
      sessionId: modeUsesSession(mode) ? activeSessionId.value : null,
      cwdOverride: command.cwdOverride,
      shell: command.shellType
    })
    if (!result.ok) {
      message.value = errorText(result.error)
      return
    }
    const routine =
      settings.value.skipRunHint &&
      result.data.riskLevel === 'normal' &&
      !result.data.cwdMismatch &&
      result.data.commandType === 'single' &&
      (mode === 'new-session' || result.data.sessionState === 'idle')
    if (routine) {
      message.value = mode === 'new-session' ? 'msgStartingTerminal' : 'msgRunning'
      await finishExecution(result.data.id, {
        danger: false,
        cwdMismatch: false,
        manualIdle: false
      })
      return
    }
    plan.value = result.data
    planAcks.value = { danger: false, cwdMismatch: false, manualIdle: false }
  }

  async function prepare(mode: ExecutionPlan['mode'], manualBody?: string): Promise<void> {
    const result = await window.commandhub.execution.prepare({
      mode,
      commandId: manualBody ? null : (detail.value?.id ?? null),
      body: manualBody ?? detail.value?.body ?? null,
      projectId: detail.value?.projectId ?? projectId.value,
      sessionId: modeUsesSession(mode) ? activeSessionId.value : null,
      cwdOverride: detail.value?.cwdOverride ?? null,
      shell: detail.value?.shellType ?? null
    })
    if (!result.ok) {
      message.value = errorText(result.error)
      return
    }
    plan.value = result.data
    planAcks.value = { danger: false, cwdMismatch: false, manualIdle: false }
  }

  async function finishExecution(
    planId: string,
    acks: { danger: boolean; cwdMismatch: boolean; manualIdle: boolean }
  ): Promise<string | null> {
    const result = await window.commandhub.execution.execute({ planId, ...acks })
    if (!result.ok) {
      const text = errorText(result.error)
      message.value = text
      return text
    }
    runResult.value = result.data
    message.value = result.data.message
    if (result.data.runId) {
      await refreshCommands()
    }
    return null
  }

  async function confirmPlan(acks?: {
    danger: boolean
    cwdMismatch: boolean
    manualIdle: boolean
  }): Promise<string | null> {
    if (!plan.value) {
      return i18n.global.t('msgNothingToConfirm')
    }
    const error = await finishExecution(plan.value.id, acks ?? { ...planAcks.value })
    if (!error) {
      plan.value = null
    }
    return error
  }

  async function launchInNewTerminal(): Promise<string | null> {
    const current = plan.value
    if (!current) {
      return i18n.global.t('msgNothingToConfirm')
    }
    terminalCollapsed.value = false
    const result = await window.commandhub.execution.prepare({
      mode: 'new-session',
      commandId: current.commandId,
      body: current.commandId ? null : current.body,
      projectId: current.projectId,
      sessionId: null,
      cwdOverride: current.cwd,
      shell: current.shell
    })
    if (!result.ok) {
      const text = errorText(result.error)
      message.value = text
      return text
    }
    if (result.data.riskLevel !== 'normal') {
      plan.value = result.data
      planAcks.value = { danger: false, cwdMismatch: false, manualIdle: false }
      return null
    }
    message.value = 'msgStartingTerminal'
    const error = await finishExecution(result.data.id, {
      danger: false,
      cwdMismatch: false,
      manualIdle: false
    })
    if (!error) {
      plan.value = null
    }
    return error
  }

  function applyTheme(): void {
    const dark =
      settings.value.theme === 'dark' ||
      (settings.value.theme === 'system' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
  }

  return {
    projects,
    scope,
    projectId,
    query,
    sort,
    commands,
    sortLabel,
    selectedId,
    detail,
    sessions,
    activeSessionId,
    settings,
    info,
    shells,
    history,
    historyQuery,
    paletteOpen,
    navCollapsed,
    detailOpen,
    terminalCollapsed,
    terminalHeight,
    message,
    plan,
    planAcks,
    runResult,
    quitSessions,
    activeProject,
    activeSession,
    shellLabel,
    boot,
    refreshCommands,
    refreshHistory,
    openCommand,
    saveCommand,
    upsertSession,
    createTerminal,
    quickRun,
    prepare,
    confirmPlan,
    launchInNewTerminal,
    applyTheme
  }
})

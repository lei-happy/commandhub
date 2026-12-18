<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import VirtualList from './components/VirtualList.vue'
import CommandEditor from './components/CommandEditor.vue'
import FluentSelect from './components/FluentSelect.vue'
import RadioGroup from './components/RadioGroup.vue'
import TerminalDock from './components/TerminalDock.vue'
import EmptyState from './components/EmptyState.vue'
import Icon from './components/Icon.vue'
import appIcon from './assets/app-icon.png'
import { GENERAL_PROJECT_ID } from '@shared/constants'
import { applyLocale, displayShellLabel, errorText } from './locales/text'
import { useWorkspace } from './stores/workspace'
import type {
  CommandInput,
  CommandSummary,
  HistoryPreview,
  HistorySource,
  Project,
  ShellKind
} from '@shared/types'
import { isDarwin, modLabel, shortcutMod } from './platform'

const { t, te } = useI18n()
const store = useWorkspace()
const draft = reactive<CommandInput>({
  projectId: '',
  categoryName: '',
  title: '',
  description: '',
  body: '',
  shellType: 'inherit',
  cwdOverride: null,
  riskLevel: 'normal',
  favorite: false,
  tags: []
})
const tagText = ref('')
const projectForm = reactive({
  id: '' as string | undefined,
  name: '',
  description: '',
  rootPath: '' as string | null,
  defaultShell: (isDarwin() ? 'zsh' : 'pwsh') as ShellKind,
  color: '#2457c5',
  icon: ''
})
const projectOpen = ref(false)
const settingsOpen = ref(false)
const skipRunHintChecked = ref(false)
const planError = ref('')
watch(
  () => store.plan?.id ?? '',
  () => {
    planError.value = ''
  }
)
const pendingDelete = ref<{
  kind: 'command' | 'project' | 'history'
  id: string
  name: string
} | null>(null)
const contextMenu = ref<{ x: number; y: number; kind: 'history' | 'command'; id: string } | null>(
  null
)
const clearHistoryOpen = ref(false)
const projectColors = ['#0067c0', '#0f7b0f', '#c42b1c', '#9a4bd8', '#ca5010', '#038387', '#4c4a48']
const sortOptions = computed(() => [
  { value: 'relevance', label: t('sortRelevance') },
  { value: 'updated', label: t('sortUpdated') },
  { value: 'lastUsed', label: t('sortLastUsed') },
  { value: 'useCount', label: t('sortUseCount') },
  { value: 'title', label: t('sortTitle') }
])
const shellOptions = computed(() =>
  isDarwin()
    ? [{ value: 'zsh' as const, label: t('shellZsh') }]
    : [
        { value: 'pwsh' as const, label: t('shellPwsh') },
        { value: 'powershell' as const, label: t('shellWindows') }
      ]
)
const projectShellOptions = computed(() => {
  const options: Array<{ value: ShellKind; label: string }> = [...shellOptions.value]
  if (!options.some((item) => item.value === projectForm.defaultShell)) {
    options.push({
      value: projectForm.defaultShell,
      label: projectShellTag(projectForm.defaultShell)
    })
  }
  return options
})
const commandShellOptions = computed(() => {
  const options: Array<{ value: string; label: string }> = [
    { value: 'inherit', label: t('shellInherit') },
    ...shellOptions.value
  ]
  if (draft.shellType !== 'inherit' && !options.some((item) => item.value === draft.shellType)) {
    options.push({ value: draft.shellType, label: projectShellTag(draft.shellType) })
  }
  return options
})
const riskOptions = computed(() => [
  { value: 'normal', label: t('riskNormal') },
  { value: 'caution', label: t('riskCaution') },
  { value: 'danger', label: t('riskDanger') }
])
const themeOptions = computed(() => [
  { value: 'system', label: t('themeSystem') },
  { value: 'light', label: t('themeLight') },
  { value: 'dark', label: t('themeDark') }
])
const terminalThemeOptions = computed(() => [
  { value: 'dark', label: t('themeDark') },
  { value: 'light', label: t('themeLight') }
])
const openProjects = computed(() => store.projects.filter((project) => !project.archivedAt))
const archivedProjects = computed(() =>
  store.projects.filter((project) => project.archivedAt && project.kind !== 'general')
)
const editingArchived = computed(
  () => store.projects.find((project) => project.id === projectForm.id)?.archivedAt ?? null
)
const localeOptions = computed(() => [
  { value: 'system', label: t('localeSystem') },
  { value: 'zh-CN', label: '中文' },
  { value: 'en', label: 'English' }
])
const shellChoice = computed({
  get(): string {
    const selected = store.settings.shellPath
    if (!selected) {
      return ''
    }
    const found = store.shells.installs.some(
      (item) => item.path.toLocaleLowerCase() === selected.toLocaleLowerCase()
    )
    return found ? selected : ''
  },
  set(value: string): void {
    const install = store.shells.installs.find(
      (item) => item.path.toLocaleLowerCase() === value.toLocaleLowerCase()
    )
    store.settings.shellPath = install?.path ?? null
    store.settings.preferredShell = install?.kind ?? 'auto'
  }
})
const shellChoiceOptions = computed(() => [
  { value: '', label: t(isDarwin() ? 'shellAutoMac' : 'shellAuto') },
  ...store.shells.installs.map((item) => ({
    value: item.path,
    label: displayShellLabel(item.label)
  }))
])
const paletteQuery = ref('')
const searchInput = ref<HTMLInputElement | null>(null)
const paletteIndex = ref(0)
const paletteItems = ref<CommandSummary[]>([])
const historyPreview = ref<HistoryPreview | null>(null)
const historyPath = ref('')
let searchTimer = 0
let listTimer = 0

watch(
  () => store.detail,
  (detail) => {
    if (!detail) {
      return
    }
    draft.id = detail.id
    draft.projectId = detail.projectId
    draft.categoryName = detail.categoryName ?? ''
    draft.title = detail.title
    draft.description = detail.description
    draft.body = detail.body
    draft.shellType = detail.shellType
    draft.cwdOverride = detail.cwdOverride
    draft.riskLevel = detail.riskLevel
    draft.favorite = detail.favorite
    draft.tags = [...detail.tags]
    tagText.value = detail.tags.join(', ')
  }
)

watch(
  () => store.paletteOpen,
  (open) => {
    if (!open) {
      return
    }
    void nextTick(() => {
      searchInput.value?.focus()
    })
  }
)

watch([paletteQuery, () => store.paletteOpen], () => {
  window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(async () => {
    if (!store.paletteOpen) {
      return
    }
    const result = await window.commandhub.commands.search({
      text: paletteQuery.value,
      scope: 'all',
      projectId: null,
      sort: 'relevance',
      includeArchived: false
    })
    if (result.ok) {
      paletteItems.value = result.data.items.slice(0, 30)
    }
  }, 150)
})

watch([() => store.query, () => store.scope, () => store.projectId, () => store.sort], () => {
  window.clearTimeout(listTimer)
  listTimer = window.setTimeout(() => {
    void store.refreshCommands()
  }, 150)
})

function onKey(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  const inTerminal = Boolean(target?.closest('.xterm'))
  const mod = shortcutMod(event)
  if (mod && event.key.toLowerCase() === 'k' && !inTerminal) {
    event.preventDefault()
    store.paletteOpen = true
    paletteIndex.value = 0
    void nextTick(() => {
      searchInput.value?.focus()
    })
  }
  if (mod && event.shiftKey && event.key.toLowerCase() === 't') {
    event.preventDefault()
    void store.createTerminal()
  }
  if (!store.paletteOpen) {
    if (mod && event.key === 'Enter' && store.detail) {
      event.preventDefault()
      void store.prepare('run-session')
    }
    return
  }
  if (event.key === 'Escape') {
    store.paletteOpen = false
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    paletteIndex.value = Math.min(paletteItems.value.length - 1, paletteIndex.value + 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    paletteIndex.value = Math.max(0, paletteIndex.value - 1)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const item = paletteItems.value[paletteIndex.value]
    if (!item) {
      return
    }
    void store.openCommand(item.id).then(() => {
      store.paletteOpen = false
      if (shortcutMod(event)) {
        void store.prepare('run-session')
      } else {
        void store.prepare('fill')
      }
    })
  }
}

let settingsReady = false
watch(
  () =>
    [
      store.settings.theme,
      store.settings.terminalTheme,
      store.settings.openAtLogin,
      store.settings.noProfile,
      store.settings.locale
    ] as const,
  async () => {
    applyLocale(store.settings.locale)
    store.applyTheme()
    if (!settingsReady) {
      return
    }
    const result = await window.commandhub.settings.update({ ...store.settings })
    if (!result.ok) {
      store.message = errorText(result.error)
    }
  }
)

function openContextMenu(event: MouseEvent, kind: 'history' | 'command', id: string): void {
  contextMenu.value = { x: event.clientX, y: event.clientY, kind, id }
}

function closeContextMenu(): void {
  contextMenu.value = null
}

function askContextDelete(): void {
  const menu = contextMenu.value
  contextMenu.value = null
  if (!menu) {
    return
  }
  if (menu.kind === 'command') {
    const item = store.commands.find((command) => command.id === menu.id)
    pendingDelete.value = { kind: 'command', id: menu.id, name: item?.title ?? t('thisCommand') }
    return
  }
  const item = store.history.find((entry) => entry.id === menu.id)
  const line = item?.body.split(/\r?\n/).find((part) => part.trim()) ?? t('thisEntry')
  pendingDelete.value = { kind: 'history', id: menu.id, name: line.slice(0, 40) }
}

async function deleteHistoryItem(id: string): Promise<void> {
  const result = await window.commandhub.history.delete([id])
  store.message = result.ok ? 'msgHistoryDeleted' : errorText(result.error)
  if (result.ok) {
    await store.refreshHistory()
  }
}

async function clearAllHistory(): Promise<void> {
  clearHistoryOpen.value = false
  const result = await window.commandhub.history.clear('all')
  store.message = result.ok
    ? t('msgHistoryCleared', { count: result.data })
    : errorText(result.error)
  if (result.ok) {
    await store.refreshHistory()
  }
}

onMounted(async () => {
  await store.boot()
  applyLocale(store.settings.locale)
  store.applyTheme()
  settingsReady = true
  window.addEventListener('keydown', onKey)
  window.addEventListener('pointerdown', closeContextMenu)
  window.commandhub.app.onConfirmQuit((sessions) => {
    store.quitSessions = sessions
  })
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  media.addEventListener('change', () => store.applyTheme())
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('pointerdown', closeContextMenu)
})

function pageTitle(): string {
  switch (store.scope) {
    case 'all':
      return t('allCommands')
    case 'favorites':
      return t('favorites')
    case 'recent':
      return t('recent')
    case 'history':
      return t('history')
    case 'project':
      return projectLabel(store.activeProject)
    default: {
      const neverScope: never = store.scope
      return neverScope
    }
  }
}

function pageSubtitle(): string {
  if (store.scope === 'history') {
    return t('historySubtitle', { count: store.history.length })
  }
  return t('commandSubtitle', { sort: sortText(), count: store.commands.length })
}

function sortText(): string {
  if (store.query && store.sort === 'relevance') {
    return t('sortRelevanceDetail')
  }
  switch (store.sort) {
    case 'relevance':
      return t('sortRelevance')
    case 'updated':
      return t('sortUpdated')
    case 'lastUsed':
      return t('sortLastUsed')
    case 'useCount':
      return t('sortUseCount')
    case 'title':
      return t('sortTitle')
    default: {
      const neverSort: never = store.sort
      return neverSort
    }
  }
}

function historyProject(item: { projectId: string | null; projectName: string | null }): string {
  if (!item.projectName) {
    return t('unknown')
  }
  if (item.projectId === GENERAL_PROJECT_ID) {
    return t('general')
  }
  return item.projectName
}

function historySourceLabel(source: HistorySource): string {
  switch (source) {
    case 'psreadline':
      return 'PSReadLine'
    case 'zsh_history':
      return 'zsh'
    case 'execution':
      return t('historySourceWorkbench')
    default: {
      const neverSource: never = source
      return neverSource
    }
  }
}

function projectShellTag(shell: ShellKind): string {
  const installs = store.shells.installs.filter((item) => item.kind === shell)
  const preferred = store.settings.shellPath
    ? installs.find(
        (item) => item.path.toLocaleLowerCase() === store.settings.shellPath?.toLocaleLowerCase()
      )
    : null
  const label = (preferred ?? installs[0])?.label
  if (label) {
    return displayShellLabel(label)
  }
  switch (shell) {
    case 'pwsh':
      return t('shellPwsh')
    case 'powershell':
      return t('shellWindows')
    case 'zsh':
      return t('shellZsh')
    default: {
      const neverShell: never = shell
      return neverShell
    }
  }
}

function projectLabel(
  project:
    { kind?: string; projectKind?: string; name?: string; projectName?: string } | null | undefined
): string {
  if (!project) {
    return t('project')
  }
  const kind = project.kind ?? project.projectKind
  const name = project.name ?? project.projectName ?? ''
  return kind === 'general' ? t('general') : name || t('project')
}

function statusText(): string {
  return te(store.message) ? t(store.message) : store.message
}

function reasonText(reason: string): string {
  return te(reason) ? t(reason) : reason
}

function runSessionBlocked(): boolean {
  const plan = store.plan
  return Boolean(plan && plan.mode === 'run-session' && plan.sessionState !== 'idle')
}

function runSessionDirectoryChoice(): boolean {
  const plan = store.plan
  return Boolean(
    plan && plan.mode === 'run-session' && plan.sessionState === 'idle' && plan.cwdMismatch
  )
}

function planNoteText(): string {
  const plan = store.plan
  if (!plan) {
    return ''
  }
  if (plan.mode === 'run-session' && plan.sessionState !== 'idle') {
    return plan.sessionId ? t('planBusy') : t('planNoSession')
  }
  if (plan.mode === 'run-session' && plan.cwdMismatch) {
    return t('planDirectoryChoice')
  }
  switch (plan.mode) {
    case 'fill':
      return t('planFill')
    case 'new-session':
      return t('planNewSession')
    case 'run-subprocess':
      return t('planSubprocess')
    case 'run-session':
      return plan.commandType === 'script' ? t('planScript') : t('planRun')
    default: {
      const neverMode: never = plan.mode
      return neverMode
    }
  }
}

function selectScope(scope: typeof store.scope, id: string | null = null): void {
  store.scope = scope
  store.projectId = id
}

function newCommand(): void {
  const project = store.projectId ?? store.projects[0]?.id ?? ''
  draft.id = undefined
  draft.projectId = project
  draft.categoryName = ''
  draft.title = ''
  draft.description = ''
  draft.body = ''
  draft.shellType = 'inherit'
  draft.cwdOverride = null
  draft.riskLevel = 'normal'
  draft.favorite = false
  draft.tags = []
  tagText.value = ''
  store.detail = null
  store.detailOpen = true
}

async function saveDraft(): Promise<void> {
  draft.tags = tagText.value
    .split(/[,，]/)
    .map((tag) => tag.trim())
    .filter(Boolean)
  await store.saveCommand({ ...draft, tags: [...draft.tags] })
}

async function deleteCommandItem(id: string): Promise<void> {
  const result = await window.commandhub.commands.delete(id)
  if (!result.ok) {
    store.message = errorText(result.error)
    return
  }
  if (draft.id === id) {
    store.detailOpen = false
    draft.id = undefined
    store.detail = null
    store.selectedId = null
  }
  store.message = 'msgCommandDeleted'
  await store.refreshCommands()
}

function askDeleteProject(): void {
  const project = store.activeProject
  if (!project || project.kind === 'general') {
    return
  }
  pendingDelete.value = { kind: 'project', id: project.id, name: project.name }
}

function deleteDialogTitle(): string {
  switch (pendingDelete.value?.kind) {
    case 'project':
      return t('deleteProject')
    case 'command':
      return t('deleteThisCommand')
    case 'history':
      return t('deleteThisHistory')
    default:
      return t('delete')
  }
}

function deleteDialogMessage(): string {
  const target = pendingDelete.value
  if (!target) {
    return ''
  }
  switch (target.kind) {
    case 'project':
      return t('deleteProjectBody', { name: target.name })
    case 'command':
      return t('deleteCommandBody', { name: target.name })
    case 'history':
      return t('deleteHistoryBody', { name: target.name })
    default: {
      const neverKind: never = target.kind
      return neverKind
    }
  }
}

async function confirmDelete(): Promise<void> {
  const target = pendingDelete.value
  if (!target) {
    return
  }
  pendingDelete.value = null
  switch (target.kind) {
    case 'command':
      await deleteCommandItem(target.id)
      return
    case 'history':
      await deleteHistoryItem(target.id)
      return
    case 'project':
      break
    default: {
      const neverKind: never = target.kind
      return neverKind
    }
  }
  const result = await window.commandhub.projects.delete(target.id)
  if (!result.ok) {
    store.message = errorText(result.error)
    return
  }
  if (store.projectId === target.id) {
    selectScope('all')
  }
  if (draft.projectId === target.id) {
    store.detailOpen = false
    draft.id = undefined
    store.detail = null
    store.selectedId = null
  }
  const listed = await window.commandhub.projects.list(true)
  if (listed.ok) {
    store.projects = listed.data
  }
  store.message = 'msgProjectDeleted'
  await store.refreshCommands()
}

async function copyBody(): Promise<void> {
  await navigator.clipboard.writeText(draft.body)
  store.message = 'msgCopied'
}

function openProjectForm(project?: Project): void {
  projectForm.id = project?.id
  projectForm.name = project?.name ?? ''
  projectForm.description = project?.description ?? ''
  projectForm.rootPath = project?.rootPath ?? ''
  projectForm.defaultShell = project?.defaultShell ?? shellOptions.value[0].value
  projectForm.color = project?.color ?? '#2457c5'
  projectForm.icon = project?.icon ?? ''
  projectOpen.value = true
}

async function pickProjectDir(): Promise<void> {
  const result = await window.commandhub.dialogs.directory()
  if (result.ok && result.data) {
    projectForm.rootPath = result.data
  }
}

async function saveProject(): Promise<void> {
  const payload = {
    name: projectForm.name,
    description: projectForm.description,
    rootPath: projectForm.rootPath || null,
    defaultShell: projectForm.defaultShell,
    color: projectForm.color,
    icon: projectForm.icon
  }
  const result = projectForm.id
    ? await window.commandhub.projects.update({ ...payload, id: projectForm.id })
    : await window.commandhub.projects.create(payload)
  if (!result.ok) {
    store.message = errorText(result.error)
    return
  }
  projectOpen.value = false
  const listed = await window.commandhub.projects.list(true)
  if (listed.ok) {
    store.projects = listed.data
  }
}

function pickPalette(id: string): void {
  void store.openCommand(id)
  store.paletteOpen = false
  void store.prepare('fill')
}

function useHistory(item: { body: string; projectId: string | null }): void {
  draft.body = item.body
  const firstLine = item.body.split('\n')[0] ?? t('msgHistoryCommand')
  draft.title = firstLine.slice(0, 40) || t('msgHistoryCommand')
  draft.projectId = item.projectId || store.projects[0]?.id || ''
  store.detailOpen = true
}

async function importHistory(): Promise<void> {
  const picked = await window.commandhub.dialogs.file('history')
  if (!picked.ok || !picked.data) {
    return
  }
  const preview = await window.commandhub.history.preview(picked.data)
  if (!preview.ok) {
    store.message = errorText(preview.error)
    return
  }
  historyPath.value = picked.data
  historyPreview.value = preview.data
}

async function confirmHistoryImport(mode: 'all' | 'skip-sensitive' | 'redact'): Promise<void> {
  const imported = await window.commandhub.history.import(historyPath.value, mode)
  historyPreview.value = null
  store.message = imported.ok
    ? t('msgHistoryImported', {
        inserted: imported.data.inserted,
        skipped: imported.data.skipped
      })
    : errorText(imported.error)
  await store.refreshHistory()
}

async function runInNewTerminal(): Promise<void> {
  const error = await store.launchInNewTerminal()
  planError.value = error ?? ''
}

async function runHereAfterCd(): Promise<void> {
  const error = await store.confirmPlan({
    danger: store.planAcks.danger,
    cwdMismatch: true,
    manualIdle: false
  })
  planError.value = error ?? ''
}

async function continuePlan(): Promise<void> {
  if (
    skipRunHintChecked.value &&
    store.plan &&
    store.plan.riskLevel === 'normal' &&
    !store.plan.cwdMismatch
  ) {
    store.settings.skipRunHint = true
    const saved = await window.commandhub.settings.update({ ...store.settings })
    if (!saved.ok) {
      store.message = errorText(saved.error)
    }
  }
  skipRunHintChecked.value = false
  const error = await store.confirmPlan()
  planError.value = error ?? ''
}

async function cancelPlan(): Promise<void> {
  skipRunHintChecked.value = false
  planError.value = ''
  store.plan = null
}

async function saveSettings(): Promise<void> {
  const result = await window.commandhub.settings.update({ ...store.settings })
  if (!result.ok) {
    store.message = errorText(result.error)
    return
  }
  store.settings = result.data
  store.applyTheme()
  settingsOpen.value = false
  store.message = 'msgSettingsSaved'
}

async function exportBackup(): Promise<void> {
  const picked = await window.commandhub.dialogs.file('save-backup')
  if (picked.ok && picked.data) {
    const result = await window.commandhub.backup.exportDatabase(picked.data)
    store.message = result.ok ? 'msgBackupSaved' : errorText(result.error)
  }
}

async function setProjectArchived(id: string, archived: boolean): Promise<void> {
  const result = await window.commandhub.projects.archive(id, archived)
  projectOpen.value = false
  store.message = result.ok
    ? archived
      ? 'msgProjectArchived'
      : 'msgProjectRestored'
    : errorText(result.error)
  const listed = await window.commandhub.projects.list(true)
  if (listed.ok) {
    store.projects = listed.data
  }
  await store.refreshCommands()
}

async function quitApp(quit: boolean): Promise<void> {
  if (!quit) {
    store.quitSessions = []
  }
  await window.commandhub.app.quitDecision(quit)
}

async function exportTransfer(): Promise<void> {
  const picked = await window.commandhub.dialogs.file('save-json')
  if (!picked.ok || !picked.data) {
    return
  }
  const result = await window.commandhub.transfer.exportJson(picked.data, false, false)
  store.message = result.ok ? 'msgExported' : errorText(result.error)
}

async function importTransfer(): Promise<void> {
  const picked = await window.commandhub.dialogs.file('json')
  if (!picked.ok || !picked.data) {
    return
  }
  const preview = await window.commandhub.transfer.preview(picked.data)
  if (!preview.ok) {
    store.message = errorText(preview.error)
    return
  }
  const result = await window.commandhub.transfer.importJson(picked.data, 'skip', false, false)
  store.message = result.ok
    ? t('msgImported', { projects: result.data.projects, commands: result.data.commands })
    : errorText(result.error)
  if (result.ok) {
    await store.boot()
  }
}

async function restoreBackup(): Promise<void> {
  const picked = await window.commandhub.dialogs.file('backup')
  if (!picked.ok || !picked.data) {
    return
  }
  const result = await window.commandhub.backup.restore(picked.data)
  store.message = result.ok ? 'msgRestored' : errorText(result.error)
  if (result.ok) {
    await store.boot()
  }
}
</script>

<template>
  <div class="app" :class="{ darwin: isDarwin() }">
    <header class="titlebar">
      <div class="brand-lockup">
        <img class="app-icon" :src="appIcon" alt="" />
        <strong class="brand">{{ t('appName') }}</strong>
      </div>
      <button class="search-btn" @click="store.paletteOpen = true">
        <span class="search-btn-label">
          <Icon name="search" :size="16" />
          <span>{{ t('search') }}</span>
        </span>
        <span class="kbd">{{ t('searchHint', { mod: modLabel() }) }}</span>
      </button>
      <button class="text-btn settings-btn" @click="settingsOpen = !settingsOpen">
        <Icon name="settings" :size="16" />
        {{ t('settings') }}
      </button>
    </header>
    <div class="workspace">
      <aside class="nav" :class="{ collapsed: store.navCollapsed }">
        <div class="nav-tools">
          <button
            class="nav-toggle"
            type="button"
            :title="store.navCollapsed ? t('expandNav') : t('collapseNav')"
            @click="store.navCollapsed = !store.navCollapsed"
          >
            <Icon :name="store.navCollapsed ? 'chevron_right' : 'chevron_left'" :size="18" />
          </button>
        </div>
        <nav :aria-label="t('workbench')">
          <div class="nav-label">{{ t('workbench') }}</div>
          <button
            class="nav-item"
            :class="{ active: store.scope === 'all' }"
            :title="store.navCollapsed ? t('allCommands') : undefined"
            @click="selectScope('all')"
          >
            <Icon name="terminal" :size="18" />
            <span class="nav-text">{{ t('allCommands') }}</span>
          </button>
          <button
            class="nav-item"
            :class="{ active: store.scope === 'favorites' }"
            :title="store.navCollapsed ? t('favorites') : undefined"
            @click="selectScope('favorites')"
          >
            <Icon name="star" :size="18" />
            <span class="nav-text">{{ t('favorites') }}</span>
          </button>
          <button
            class="nav-item"
            :class="{ active: store.scope === 'recent' }"
            :title="store.navCollapsed ? t('recent') : undefined"
            @click="selectScope('recent')"
          >
            <Icon name="schedule" :size="18" />
            <span class="nav-text">{{ t('recent') }}</span>
          </button>
          <button
            class="nav-item"
            :class="{ active: store.scope === 'history' }"
            :title="store.navCollapsed ? t('history') : undefined"
            @click="selectScope('history')"
          >
            <Icon name="history" :size="18" />
            <span class="nav-text">{{ t('history') }}</span>
          </button>
        </nav>
        <nav :aria-label="t('projects')">
          <div class="nav-label">{{ t('projects') }}</div>
          <button
            v-for="project in openProjects"
            :key="project.id"
            class="nav-item"
            :class="{ active: store.scope === 'project' && store.projectId === project.id }"
            :title="store.navCollapsed ? projectLabel(project) : undefined"
            @click="selectScope('project', project.id)"
            @dblclick="openProjectForm(project)"
          >
            <Icon name="folder" :size="18" :style="{ color: project.color }" />
            <span class="nav-name nav-text">{{ projectLabel(project) }}</span>
          </button>
          <button
            class="text-btn"
            :title="store.navCollapsed ? t('newProject') : undefined"
            @click="openProjectForm()"
          >
            <Icon name="create_new_folder" :size="18" />
            <span class="nav-text">{{ t('newProject') }}</span>
          </button>
        </nav>
        <nav v-if="archivedProjects.length" :aria-label="t('archivedProjects')">
          <div class="nav-label">{{ t('archivedProjects') }}</div>
          <button
            v-for="project in archivedProjects"
            :key="project.id"
            class="nav-item archived"
            :class="{ active: store.scope === 'project' && store.projectId === project.id }"
            :title="store.navCollapsed ? projectLabel(project) : undefined"
            @click="selectScope('project', project.id)"
            @dblclick="openProjectForm(project)"
          >
            <Icon name="folder" :size="18" :style="{ color: project.color }" />
            <span class="nav-name nav-text">{{ projectLabel(project) }}</span>
          </button>
        </nav>
      </aside>
      <div class="column">
        <div class="stage">
          <main class="list">
            <section class="page">
              <div class="page-head">
                <div class="page-title-row">
                  <h1>{{ pageTitle() }}</h1>
                  <div class="list-head">
                    <label v-if="store.scope !== 'history'" class="search-field">
                      <span class="sr-only">{{ t('search') }}</span>
                      <Icon name="search" :size="16" />
                      <input v-model="store.query" :placeholder="t('searchCommands')" />
                    </label>
                    <label v-else class="search-field narrow">
                      <span class="sr-only">{{ t('searchHistory') }}</span>
                      <Icon name="search" :size="16" />
                      <input
                        v-model="store.historyQuery"
                        :placeholder="t('searchHistory')"
                        @input="store.refreshHistory()"
                      />
                    </label>
                    <FluentSelect
                      v-if="store.scope !== 'history'"
                      v-model="store.sort"
                      :options="sortOptions"
                    />
                    <button class="ghost" @click="newCommand">
                      <Icon name="add" :size="16" />
                      {{ t('newCommand') }}
                    </button>
                    <button v-if="store.scope === 'history'" class="ghost" @click="importHistory">
                      <Icon name="upload" :size="16" />
                      {{ t('importHistory') }}
                    </button>
                    <button
                      v-if="store.scope === 'history'"
                      class="danger"
                      type="button"
                      @click="clearHistoryOpen = true"
                    >
                      <Icon name="delete_sweep" :size="16" />
                      {{ t('clearHistory') }}
                    </button>
                  </div>
                </div>
                <p class="muted">{{ pageSubtitle() }}</p>
              </div>
              <section v-if="store.scope === 'project' && store.activeProject" class="project-home">
                <div class="project-card">
                  <div class="project-facts">
                    <span class="tag">{{ projectShellTag(store.activeProject.defaultShell) }}</span>
                    <p v-if="store.activeProject.archivedAt" class="muted">
                      {{ t('archivedNote') }}
                    </p>
                    <div class="project-fact">
                      <span>{{ t('description') }}</span>
                      <p>{{ store.activeProject.description || t('noDescription') }}</p>
                    </div>
                    <div class="project-fact">
                      <span>{{ t('directory') }}</span>
                      <p class="mono">
                        {{ store.activeProject.rootPath || t('unboundDirectory') }}
                      </p>
                    </div>
                  </div>
                  <div class="actions">
                    <button
                      class="ghost"
                      type="button"
                      @click="openProjectForm(store.activeProject)"
                    >
                      <Icon name="edit" :size="16" />
                      {{ t('editProject') }}
                    </button>
                    <button
                      v-if="store.activeProject.archivedAt"
                      class="ghost"
                      type="button"
                      @click="setProjectArchived(store.activeProject.id, false)"
                    >
                      {{ t('unarchive') }}
                    </button>
                    <button
                      v-if="store.activeProject.kind !== 'general'"
                      class="danger"
                      type="button"
                      @click="askDeleteProject"
                    >
                      {{ t('deleteProject') }}
                    </button>
                  </div>
                </div>
              </section>
              <div v-if="store.scope !== 'history'" class="rows">
                <div v-if="store.commands.length === 0" class="empty">
                  <EmptyState v-if="!store.query" :title="t('emptyCommands')" />
                  <p v-else>{{ t('emptySearch') }}</p>
                </div>
                <VirtualList v-else :items="store.commands" :item-height="72">
                  <template #default="{ item }">
                    <div
                      class="cmd-card"
                      :class="{ active: item.id === store.selectedId }"
                      @click="store.openCommand(item.id)"
                      @contextmenu.prevent="openContextMenu($event, 'command', item.id)"
                    >
                      <div class="cmd-main">
                        <div class="cmd-title-row">
                          <h2 class="cmd-title">
                            <Icon v-if="item.favorite" name="star" :size="14" />
                            <span>{{ item.title }}</span>
                          </h2>
                          <span v-if="item.preview" class="cmd-preview mono">{{
                            item.preview
                          }}</span>
                        </div>
                        <div class="cmd-meta">
                          {{ projectLabel(item) }} · {{ item.tags.join(' / ') || t('noTags') }}
                        </div>
                      </div>
                      <button type="button" class="run-btn" @click.stop="store.quickRun(item)">
                        <Icon name="play_arrow" :size="16" />
                        {{ t('runAction') }}
                      </button>
                    </div>
                  </template>
                </VirtualList>
              </div>
              <div v-else class="rows">
                <div v-if="store.history.length === 0" class="empty">
                  <EmptyState
                    v-if="!store.historyQuery"
                    :title="t('emptyCommands')"
                    :hint="t(isDarwin() ? 'emptyHistoryHintMac' : 'emptyHistoryHint')"
                  />
                  <p v-else>{{ t('emptyHistorySearch') }}</p>
                </div>
                <VirtualList v-else :items="store.history" :item-height="92">
                  <template #default="{ item }">
                    <button
                      class="cmd-card history-card"
                      @click="useHistory(item)"
                      @contextmenu.prevent="openContextMenu($event, 'history', item.id)"
                    >
                      <div class="cmd-main">
                        <div class="cmd-title">
                          {{ historySourceLabel(item.source) }}
                          ·
                          {{ historyProject(item) }}
                        </div>
                        <div class="cmd-meta mono">{{ item.body.replaceAll('\n', ' ⏎ ') }}</div>
                        <div class="cmd-meta">
                          {{ t('time') }} {{ item.occurredAt || t('unknown') }} ·
                          {{ t('directory') }}
                          {{ item.cwd || t('unknown') }}
                        </div>
                      </div>
                    </button>
                  </template>
                </VirtualList>
              </div>
            </section>
          </main>
        </div>
        <TerminalDock />
      </div>
    </div>
    <footer class="status">
      <span class="status-local"><i class="status-dot" />{{ t('local') }}</span>
      <span class="mono status-session">{{
        store.activeSession
          ? `${store.shellLabel} · ${store.activeSession.title} · ${store.activeSession.state}`
          : `${store.shellLabel} · ${t('noTerminal')}`
      }}</span>
      <span class="spacer" />
      <span class="status-message">{{ statusText() }}</span>
      <span class="mono">v{{ store.info?.version ?? '0.1.0' }}</span>
    </footer>

    <div
      v-if="contextMenu"
      class="context-menu"
      :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }"
      @pointerdown.stop
    >
      <button type="button" class="danger" @click="askContextDelete">
        {{ contextMenu.kind === 'command' ? t('deleteThisCommand') : t('deleteThisHistory') }}
      </button>
    </div>

    <div v-if="clearHistoryOpen" class="modal-back">
      <div class="modal">
        <div class="dialog-head">
          <strong>{{ t('clearHistoryTitle') }}</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            :aria-label="t('close')"
            @click="clearHistoryOpen = false"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p>{{ t('clearHistoryBody') }}</p>
        <div class="actions">
          <button class="danger" type="button" @click="clearAllHistory">{{ t('clear') }}</button>
          <button class="ghost" type="button" @click="clearHistoryOpen = false">
            {{ t('cancel') }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="store.detailOpen" class="modal-back">
      <form class="modal command-dialog" @submit.prevent="saveDraft">
        <div class="detail-head">
          <strong class="dialog-title">
            <Icon name="add_box" :size="20" />
            {{ draft.id ? t('editCommand') : t('newCommand') }}
          </strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            :aria-label="t('close')"
            @click="store.detailOpen = false"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <div class="command-dialog-body">
          <label class="field"
            >{{ t('title')
            }}<input v-model="draft.title" required :placeholder="t('titlePlaceholder')"
          /></label>
          <div class="field">
            <span>{{ t('project') }}</span>
            <RadioGroup
              v-model="draft.projectId"
              name="command-project"
              :options="
                store.projects.map((project) => ({ value: project.id, label: project.name }))
              "
            />
          </div>
          <div class="field-grid">
            <label class="field"
              >{{ t('category')
              }}<input v-model="draft.categoryName" :placeholder="t('categoryPlaceholder')"
            /></label>
            <label class="field"
              >{{ t('tags') }}<input v-model="tagText" :placeholder="t('tagsPlaceholder')"
            /></label>
          </div>
          <label class="field"
            >{{ t('description')
            }}<input v-model="draft.description" :placeholder="t('descriptionPlaceholder')"
          /></label>
          <div class="field">
            <span>Shell</span>
            <RadioGroup
              v-model="draft.shellType"
              name="command-shell"
              :options="commandShellOptions"
            />
          </div>
          <label class="field"
            >{{ t('cwdOverride')
            }}<input v-model="draft.cwdOverride" :placeholder="t('cwdOverridePlaceholder')"
          /></label>
          <div class="field-row">
            <div class="field">
              <span>{{ t('riskLevel') }}</span>
              <RadioGroup v-model="draft.riskLevel" name="command-risk" :options="riskOptions" />
            </div>
            <label class="check favorite-check">
              <input v-model="draft.favorite" type="checkbox" />
              <Icon name="star" :size="16" />
              {{ t('favorite') }}
            </label>
          </div>
          <label class="field code-field">
            <span>{{ t('command') }}</span>
            <CommandEditor v-model="draft.body" />
          </label>
        </div>
        <div class="actions">
          <button class="primary" type="submit">
            <Icon name="save" :size="16" />
            {{ t('save') }}
          </button>
          <button class="ghost" type="button" @click="store.prepare('fill')">
            {{ t('fill') }}
          </button>
          <button class="ghost" type="button" @click="store.prepare('run-session')">
            <Icon name="play_arrow" :size="16" />
            {{ t('run') }}
          </button>
          <button class="ghost" type="button" @click="store.prepare('new-session')">
            {{ t('runNew') }}
          </button>
          <button class="ghost" type="button" @click="store.prepare('run-subprocess')">
            {{ t('subprocess') }}
          </button>
          <button class="ghost" type="button" @click="copyBody">
            <Icon name="content_copy" :size="16" />
            {{ t('copy') }}
          </button>
        </div>
      </form>
    </div>

    <div v-if="store.paletteOpen" class="palette">
      <div class="palette-card" role="dialog" :aria-label="t('paletteLabel')">
        <label class="palette-search">
          <Icon name="search" :size="18" />
          <input ref="searchInput" v-model="paletteQuery" :placeholder="t('palettePlaceholder')" />
          <span class="kbd">Esc</span>
        </label>
        <div class="palette-results">
          <button
            v-for="(item, index) in paletteItems.slice(0, 30)"
            :key="item.id"
            class="palette-item"
            :class="{ active: index === paletteIndex }"
            @click="pickPalette(item.id)"
          >
            <Icon name="terminal" :size="18" />
            <span class="palette-copy">
              <span class="cmd-title">{{ item.title }}</span>
              <span class="muted"
                >{{ projectLabel(item) }} · {{ t('paletteHint', { mod: modLabel() }) }}</span
              >
              <span v-if="item.preview" class="cmd-preview mono">{{ item.preview }}</span>
            </span>
          </button>
        </div>
        <div class="palette-foot">
          <span>{{ t('paletteSelect') }}</span>
          <span>{{ t('paletteHint', { mod: modLabel() }) }}</span>
          <span class="spacer" />
          <span>{{ t('paletteCount', { count: paletteItems.length }) }}</span>
        </div>
      </div>
    </div>

    <div v-if="projectOpen" class="modal-back">
      <form class="modal project-dialog" @submit.prevent="saveProject">
        <div class="dialog-head">
          <strong>{{ projectForm.id ? t('editProjectTitle') : t('newProject') }}</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            :aria-label="t('close')"
            @click="projectOpen = false"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p class="muted">{{ t('projectIntro') }}</p>
        <label class="field"
          >{{ t('name')
          }}<input v-model="projectForm.name" required :placeholder="t('namePlaceholder')"
        /></label>
        <label class="field"
          >{{ t('description')
          }}<input
            v-model="projectForm.description"
            :placeholder="t('projectDescriptionPlaceholder')"
        /></label>
        <label class="field"
          >{{ t('workingDirectory') }}
          <span class="dir-row">
            <input
              v-model="projectForm.rootPath"
              :aria-label="t('workingDirectory')"
              :placeholder="
                t(isDarwin() ? 'workingDirectoryPlaceholderMac' : 'workingDirectoryPlaceholder')
              "
            />
            <button class="ghost" type="button" @click="pickProjectDir">
              <Icon name="folder_open" :size="16" />
              {{ t('chooseFolder') }}
            </button>
          </span>
        </label>
        <label class="field"
          >{{ t('defaultShell') }}
          <FluentSelect v-model="projectForm.defaultShell" :options="projectShellOptions" />
        </label>
        <div class="field">
          <span>{{ t('color') }}</span>
          <div class="swatches">
            <button
              v-for="color in projectColors"
              :key="color"
              type="button"
              class="swatch"
              :class="{ selected: projectForm.color.toLowerCase() === color }"
              :style="{ background: color }"
              @click="projectForm.color = color"
            />
            <input
              v-model="projectForm.color"
              class="color-input"
              type="color"
              :aria-label="t('color')"
            />
          </div>
        </div>
        <div class="actions">
          <button class="primary" type="submit">{{ t('save') }}</button>
          <button
            v-if="projectForm.id && projectForm.id !== GENERAL_PROJECT_ID && !editingArchived"
            class="danger"
            type="button"
            @click="setProjectArchived(projectForm.id, true)"
          >
            {{ t('archive') }}
          </button>
          <button
            v-if="projectForm.id && projectForm.id !== GENERAL_PROJECT_ID && editingArchived"
            class="ghost"
            type="button"
            @click="setProjectArchived(projectForm.id, false)"
          >
            {{ t('unarchive') }}
          </button>
          <button class="ghost" type="button" @click="projectOpen = false">
            {{ t('cancel') }}
          </button>
        </div>
      </form>
    </div>

    <div v-if="store.plan" class="modal-back">
      <div class="modal">
        <div class="dialog-head">
          <strong>{{ t('confirmAction') }}</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            :aria-label="t('close')"
            @click="cancelPlan"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p>{{ planNoteText() }}</p>
        <p>{{ t('shellLabel', { value: displayShellLabel(store.plan.shellLabel) }) }}</p>
        <p>{{ t('directoryLabel', { value: store.plan.cwd || t('unspecified') }) }}</p>
        <p v-if="store.plan.sessionTitle">
          {{
            t('terminalLabel', {
              title: store.plan.sessionTitle,
              state: store.plan.sessionState || t('unknown')
            })
          }}
        </p>
        <p v-if="store.plan.cwdMismatch && !runSessionBlocked()" class="risk">
          {{ t('cwdMismatch', { cwd: store.plan.sessionCwd || t('unknown') }) }}
        </p>
        <ul v-if="store.plan.riskReasons.length" class="risk">
          <li v-for="reason in store.plan.riskReasons" :key="reason">{{ reasonText(reason) }}</li>
        </ul>
        <pre class="mono">{{ store.plan.body }}</pre>
        <p v-if="planError" class="risk">{{ planError }}</p>
        <label
          v-if="
            store.plan.riskLevel === 'normal' && !store.plan.cwdMismatch && !runSessionBlocked()
          "
          class="check"
        >
          <input v-model="skipRunHintChecked" type="checkbox" /> {{ t('skipNext') }}
        </label>
        <label v-if="store.plan.riskLevel !== 'normal'"
          ><input v-model="store.planAcks.danger" type="checkbox" /> {{ t('ackDanger') }}</label
        >
        <label v-if="store.plan.mode === 'fill' && store.plan.cwdMismatch"
          ><input v-model="store.planAcks.cwdMismatch" type="checkbox" /> {{ t('ackCwd') }}</label
        >
        <label v-if="store.plan.mode === 'fill' && store.plan.sessionState !== 'idle'">
          <input v-model="store.planAcks.manualIdle" type="checkbox" />
          {{ t('ackIdle') }}
        </label>
        <div class="actions">
          <button
            v-if="runSessionBlocked() || runSessionDirectoryChoice()"
            class="primary"
            type="button"
            @click="runInNewTerminal"
          >
            {{ runSessionDirectoryChoice() ? t('runNewInDirectory') : t('runNewInstead') }}
          </button>
          <button
            v-if="runSessionDirectoryChoice()"
            class="ghost"
            type="button"
            @click="runHereAfterCd"
          >
            {{ t('runHereAfterCd') }}
          </button>
          <button
            v-if="!runSessionBlocked() && !runSessionDirectoryChoice()"
            class="primary"
            type="button"
            @click="continuePlan"
          >
            {{ t('continue') }}
          </button>
          <button class="ghost" type="button" @click="cancelPlan">{{ t('cancel') }}</button>
        </div>
      </div>
    </div>

    <div v-if="store.runResult?.output" class="modal-back">
      <div class="modal">
        <div class="dialog-head">
          <strong>{{
            t('subprocessOutput', {
              status: store.runResult.status,
              code: store.runResult.exitCode ?? t('unknown')
            })
          }}</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            :aria-label="t('close')"
            @click="store.runResult = null"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <pre class="mono">{{ store.runResult.output }}</pre>
      </div>
    </div>

    <div v-if="historyPreview" class="modal-back">
      <div class="modal">
        <div class="dialog-head">
          <strong>{{ t('importPowerShell') }}</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            :aria-label="t('close')"
            @click="historyPreview = null"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p>
          {{
            t('importPreview', {
              count: historyPreview.count,
              sensitive: historyPreview.sensitiveCount
            })
          }}
        </p>
        <p v-for="warning in historyPreview.warnings" :key="warning">{{ warning }}</p>
        <pre class="mono">{{
          historyPreview.samples.map((sample) => sample.body).join('\n---\n')
        }}</pre>
        <div class="actions">
          <button class="primary" type="button" @click="confirmHistoryImport('all')">
            {{ t('importAll') }}
          </button>
          <button class="ghost" type="button" @click="confirmHistoryImport('skip-sensitive')">
            {{ t('skipSensitive') }}
          </button>
          <button class="ghost" type="button" @click="confirmHistoryImport('redact')">
            {{ t('redactImport') }}
          </button>
          <button class="ghost" type="button" @click="historyPreview = null">
            {{ t('cancel') }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="pendingDelete" class="modal-back">
      <div class="modal">
        <div class="dialog-head">
          <strong>{{ deleteDialogTitle() }}</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            :aria-label="t('close')"
            @click="pendingDelete = null"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p>{{ deleteDialogMessage() }}</p>
        <div class="actions">
          <button class="danger" type="button" @click="confirmDelete">{{ t('delete') }}</button>
          <button class="ghost" type="button" @click="pendingDelete = null">
            {{ t('cancel') }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="store.quitSessions.length" class="modal-back">
      <div class="modal">
        <div class="dialog-head">
          <strong>{{ t('sessionsRunning') }}</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            :aria-label="t('close')"
            @click="quitApp(false)"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p>{{ t('sessionsRunningBody') }}</p>
        <ul>
          <li v-for="session in store.quitSessions" :key="session.id">
            {{ session.title }} · {{ session.state }}
          </li>
        </ul>
        <div class="actions">
          <button class="danger" type="button" @click="quitApp(true)">{{ t('quit') }}</button>
          <button class="ghost" type="button" @click="quitApp(false)">{{ t('stay') }}</button>
        </div>
      </div>
    </div>

    <div v-if="settingsOpen" class="modal-back">
      <form class="modal settings-dialog" @submit.prevent="saveSettings">
        <div class="dialog-head">
          <strong class="dialog-title"
            ><Icon name="settings" :size="20" />{{ t('settings') }}</strong
          >
          <button
            class="icon-btn dialog-close"
            type="button"
            :aria-label="t('close')"
            @click="settingsOpen = false"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <div class="field-grid">
          <label class="field"
            >{{ t('language') }}
            <FluentSelect v-model="store.settings.locale" :options="localeOptions" />
          </label>
          <label class="field"
            >{{ t('theme') }}
            <FluentSelect v-model="store.settings.theme" :options="themeOptions" />
          </label>
          <label class="field"
            >{{ t('terminalTheme') }}
            <FluentSelect v-model="store.settings.terminalTheme" :options="terminalThemeOptions" />
          </label>
        </div>
        <label class="field"
          >{{ t('defaultPowerShell') }}
          <FluentSelect v-model="shellChoice" :options="shellChoiceOptions" />
        </label>
        <div class="shell-list">
          <span>{{ t('installedShells') }}</span>
          <p v-if="store.shells.installs.length === 0" class="shell-path">
            {{ t('noPowerShell') }}
          </p>
          <div v-for="item in store.shells.installs" :key="item.path">
            <strong>{{ displayShellLabel(item.label) }}</strong>
            <p class="shell-path">{{ item.path }}</p>
          </div>
        </div>
        <label class="check"
          ><input v-model="store.settings.noProfile" type="checkbox" /> {{ t('noProfile') }}</label
        >
        <label class="check"
          ><input v-model="store.settings.openAtLogin" type="checkbox" />
          {{ t('openAtLogin') }}</label
        >
        <label class="check"
          ><input v-model="store.settings.skipRunHint" type="checkbox" />
          {{ t('skipRunHint') }}</label
        >
        <div class="settings-note">
          <p class="muted">{{ t('trayNote') }}</p>
          <p class="muted mono">{{ t('database', { path: store.info?.dbPath }) }}</p>
        </div>
        <div class="actions">
          <button class="ghost" type="button" @click="exportBackup">{{ t('backup') }}</button>
          <button class="ghost" type="button" @click="restoreBackup">{{ t('restore') }}</button>
          <button class="ghost" type="button" @click="exportTransfer">{{ t('exportJson') }}</button>
          <button class="ghost" type="button" @click="importTransfer">{{ t('importJson') }}</button>
        </div>
        <div class="actions">
          <span class="spacer" />
          <button class="primary" type="submit">{{ t('saveSettings') }}</button>
        </div>
      </form>
    </div>
  </div>
</template>

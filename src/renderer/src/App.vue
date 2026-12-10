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
import { useWorkspace } from './stores/workspace'
import type { CommandInput, CommandSummary, HistoryPreview, Project } from '@shared/types'

const { t } = useI18n()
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
  defaultShell: 'pwsh' as 'pwsh' | 'powershell',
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
const pendingDelete = ref<{ kind: 'command' | 'project'; id: string; name: string } | null>(null)
const contextMenu = ref<{ x: number; y: number; kind: 'history' | 'command'; id: string } | null>(
  null
)
const clearHistoryOpen = ref(false)
const projectColors = ['#0067c0', '#0f7b0f', '#c42b1c', '#9a4bd8', '#ca5010', '#038387', '#4c4a48']
const sortOptions = [
  { value: 'relevance', label: '相关度' },
  { value: 'updated', label: '最近更新' },
  { value: 'lastUsed', label: '最近使用' },
  { value: 'useCount', label: '使用次数' },
  { value: 'title', label: '标题' }
]
const shellOptions = [
  { value: 'pwsh', label: 'PowerShell 7' },
  { value: 'powershell', label: 'Windows PowerShell 5.1' }
]
const commandShellOptions = [{ value: 'inherit', label: '继承项目' }, ...shellOptions]
const riskOptions = [
  { value: 'normal', label: '普通' },
  { value: 'caution', label: '需留意' },
  { value: 'danger', label: '高风险' }
]
const themeOptions = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' }
]
const terminalThemeOptions = [
  { value: 'dark', label: '深色' },
  { value: 'light', label: '浅色' }
]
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
  { value: '', label: '自动（优先较新的 PowerShell 7）' },
  ...store.shells.installs.map((item) => ({ value: item.path, label: item.label }))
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
  if (event.ctrlKey && event.key.toLowerCase() === 'k' && !inTerminal) {
    event.preventDefault()
    store.paletteOpen = true
    paletteIndex.value = 0
    void nextTick(() => {
      searchInput.value?.focus()
    })
  }
  if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 't') {
    event.preventDefault()
    void store.createTerminal()
  }
  if (!store.paletteOpen) {
    if (event.ctrlKey && event.key === 'Enter' && store.detail) {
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
      if (event.ctrlKey) {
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
      store.settings.noProfile
    ] as const,
  async () => {
    store.applyTheme()
    if (!settingsReady) {
      return
    }
    const result = await window.commandhub.settings.update({ ...store.settings })
    if (!result.ok) {
      store.message = result.error.message
    }
  }
)

function openContextMenu(event: MouseEvent, kind: 'history' | 'command', id: string): void {
  contextMenu.value = { x: event.clientX, y: event.clientY, kind, id }
}

function closeContextMenu(): void {
  contextMenu.value = null
}

async function deleteHistoryItem(): Promise<void> {
  const id = contextMenu.value?.kind === 'history' ? contextMenu.value.id : null
  contextMenu.value = null
  if (!id) {
    return
  }
  const result = await window.commandhub.history.delete([id])
  store.message = result.ok ? '已删除这条历史' : result.error.message
  if (result.ok) {
    await store.refreshHistory()
  }
}

async function clearAllHistory(): Promise<void> {
  clearHistoryOpen.value = false
  const result = await window.commandhub.history.clear('all')
  store.message = result.ok ? `已清除 ${result.data} 条历史` : result.error.message
  if (result.ok) {
    await store.refreshHistory()
  }
}

onMounted(async () => {
  await store.boot()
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
      return '全部命令'
    case 'favorites':
      return '收藏'
    case 'recent':
      return '最近使用'
    case 'history':
      return '历史记录'
    case 'project':
      return store.activeProject?.name ?? '项目'
    default: {
      const neverScope: never = store.scope
      return neverScope
    }
  }
}

function pageSubtitle(): string {
  if (store.scope === 'history') {
    return `共 ${store.history.length} 条 · 记录每次终端执行与工作目录`
  }
  return `排序：${store.sortLabel} · 共 ${store.commands.length} 条命令`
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

async function deleteCommandItem(): Promise<void> {
  const id = contextMenu.value?.kind === 'command' ? contextMenu.value.id : null
  contextMenu.value = null
  if (!id) {
    return
  }
  const result = await window.commandhub.commands.delete(id)
  if (!result.ok) {
    store.message = result.error.message
    return
  }
  if (draft.id === id) {
    store.detailOpen = false
    draft.id = undefined
    store.detail = null
    store.selectedId = null
  }
  store.message = '命令已删除'
  await store.refreshCommands()
}

function askDeleteProject(): void {
  const project = store.activeProject
  if (!project || project.kind === 'general') {
    return
  }
  pendingDelete.value = { kind: 'project', id: project.id, name: project.name }
}

async function confirmDelete(): Promise<void> {
  const target = pendingDelete.value
  if (!target) {
    return
  }
  pendingDelete.value = null
  const result = await window.commandhub.projects.delete(target.id)
  if (!result.ok) {
    store.message = result.error.message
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
  const listed = await window.commandhub.projects.list(false)
  if (listed.ok) {
    store.projects = listed.data
  }
  store.message = '项目已删除'
  await store.refreshCommands()
}

async function copyBody(): Promise<void> {
  await navigator.clipboard.writeText(draft.body)
  store.message = '已复制，没有执行'
}

function openProjectForm(project?: Project): void {
  projectForm.id = project?.id
  projectForm.name = project?.name ?? ''
  projectForm.description = project?.description ?? ''
  projectForm.rootPath = project?.rootPath ?? ''
  projectForm.defaultShell = project?.defaultShell ?? (store.shells.pwsh ? 'pwsh' : 'powershell')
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
    store.message = result.error.message
    return
  }
  projectOpen.value = false
  const listed = await window.commandhub.projects.list(false)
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
  const firstLine = item.body.split('\n')[0] ?? '历史命令'
  draft.title = firstLine.slice(0, 40) || '历史命令'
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
    store.message = preview.error.message
    return
  }
  historyPath.value = picked.data
  historyPreview.value = preview.data
}

async function confirmHistoryImport(mode: 'all' | 'skip-sensitive' | 'redact'): Promise<void> {
  const imported = await window.commandhub.history.import(historyPath.value, mode)
  historyPreview.value = null
  store.message = imported.ok
    ? `导入 ${imported.data.inserted} 条，跳过或折叠 ${imported.data.skipped} 条`
    : imported.error.message
  await store.refreshHistory()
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
      store.message = saved.error.message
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
    store.message = result.error.message
    return
  }
  store.settings = result.data
  store.applyTheme()
  settingsOpen.value = false
  store.message = '设置已保存'
}

async function exportBackup(): Promise<void> {
  const picked = await window.commandhub.dialogs.file('save-backup')
  if (picked.ok && picked.data) {
    const result = await window.commandhub.backup.exportDatabase(picked.data)
    store.message = result.ok ? '数据库已备份' : result.error.message
  }
}

async function archiveCurrentProject(): Promise<void> {
  if (!projectForm.id) {
    return
  }
  const result = await window.commandhub.projects.archive(projectForm.id, true)
  projectOpen.value = false
  store.message = result.ok ? '项目已归档' : result.error.message
  const listed = await window.commandhub.projects.list(false)
  if (listed.ok) {
    store.projects = listed.data
  }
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
  store.message = result.ok ? '已导出项目和命令，默认不包含历史' : result.error.message
}

async function importTransfer(): Promise<void> {
  const picked = await window.commandhub.dialogs.file('json')
  if (!picked.ok || !picked.data) {
    return
  }
  const preview = await window.commandhub.transfer.preview(picked.data)
  if (!preview.ok) {
    store.message = preview.error.message
    return
  }
  const result = await window.commandhub.transfer.importJson(picked.data, 'skip', false, false)
  store.message = result.ok
    ? `导入完成：项目 ${result.data.projects}，命令 ${result.data.commands}`
    : result.error.message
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
  store.message = result.ok ? '已恢复，正在重新加载' : result.error.message
  if (result.ok) {
    await store.boot()
  }
}
</script>

<template>
  <div class="app">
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
        <span class="kbd">{{ t('searchHint') }}</span>
      </button>
      <button class="text-btn settings-btn" @click="settingsOpen = !settingsOpen">
        <Icon name="settings" :size="16" />
        {{ t('settings') }}
      </button>
    </header>
    <div class="workspace">
      <aside class="nav" :class="{ collapsed: store.navCollapsed }">
        <nav aria-label="工作台">
          <div class="nav-label">工作台</div>
          <button
            class="nav-item"
            :class="{ active: store.scope === 'all' }"
            @click="selectScope('all')"
          >
            <Icon name="terminal" :size="18" />
            {{ t('allCommands') }}
          </button>
          <button
            class="nav-item"
            :class="{ active: store.scope === 'favorites' }"
            @click="selectScope('favorites')"
          >
            <Icon name="star" :size="18" />
            {{ t('favorites') }}
          </button>
          <button
            class="nav-item"
            :class="{ active: store.scope === 'recent' }"
            @click="selectScope('recent')"
          >
            <Icon name="schedule" :size="18" />
            {{ t('recent') }}
          </button>
          <button
            class="nav-item"
            :class="{ active: store.scope === 'history' }"
            @click="selectScope('history')"
          >
            <Icon name="history" :size="18" />
            {{ t('history') }}
          </button>
        </nav>
        <nav aria-label="项目空间">
          <div class="nav-label">{{ t('projects') }}</div>
          <button
            v-for="project in store.projects"
            :key="project.id"
            class="nav-item"
            :class="{ active: store.scope === 'project' && store.projectId === project.id }"
            @click="selectScope('project', project.id)"
            @dblclick="openProjectForm(project)"
          >
            <Icon name="folder" :size="18" :style="{ color: project.color }" />
            <span class="nav-name">{{ project.name }}</span>
          </button>
          <button class="text-btn" @click="openProjectForm()">
            <Icon name="create_new_folder" :size="18" />
            {{ t('newProject') }}
          </button>
        </nav>
      </aside>
      <div class="column">
        <div class="stage">
          <main class="list">
            <section class="page">
              <div class="page-head">
                <div>
                  <h1>{{ pageTitle() }}</h1>
                  <p class="muted">{{ pageSubtitle() }}</p>
                </div>
                <div class="list-head">
                  <label v-if="store.scope !== 'history'" class="search-field">
                    <span class="sr-only">搜索命令</span>
                    <Icon name="search" :size="16" />
                    <input v-model="store.query" placeholder="搜索标题、标签、项目或命令" />
                  </label>
                  <label v-else class="search-field narrow">
                    <span class="sr-only">搜索历史</span>
                    <Icon name="search" :size="16" />
                    <input
                      v-model="store.historyQuery"
                      placeholder="搜索历史"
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
                    导入历史
                  </button>
                  <button
                    v-if="store.scope === 'history'"
                    class="danger"
                    type="button"
                    @click="clearHistoryOpen = true"
                  >
                    <Icon name="delete_sweep" :size="16" />
                    清空历史
                  </button>
                </div>
              </div>
              <section v-if="store.scope === 'project' && store.activeProject" class="project-home">
                <div class="project-card">
                  <div class="project-facts">
                    <div class="project-fact">
                      <span>说明</span>
                      <p>{{ store.activeProject.description || '还没有填写说明' }}</p>
                    </div>
                    <div class="project-fact">
                      <span>目录</span>
                      <p class="mono">{{ store.activeProject.rootPath || '不绑定目录' }}</p>
                    </div>
                  </div>
                  <div class="actions">
                    <button
                      class="ghost"
                      type="button"
                      @click="openProjectForm(store.activeProject)"
                    >
                      <Icon name="edit" :size="16" />
                      编辑项目
                    </button>
                    <button
                      v-if="store.activeProject.kind !== 'general'"
                      class="danger"
                      type="button"
                      @click="askDeleteProject"
                    >
                      删除项目
                    </button>
                  </div>
                </div>
              </section>
              <div v-if="store.scope !== 'history'" class="rows">
                <div v-if="store.commands.length === 0" class="empty">
                  <EmptyState v-if="!store.query" title="暂无命令" />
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
                          {{ item.projectName }} · {{ item.tags.join(' / ') || '无标签' }}
                        </div>
                      </div>
                      <button type="button" class="run-btn" @click.stop="store.quickRun(item)">
                        <Icon name="play_arrow" :size="16" />
                        运行
                      </button>
                    </div>
                  </template>
                </VirtualList>
              </div>
              <div v-else class="rows">
                <div v-if="store.history.length === 0" class="empty">
                  <EmptyState
                    v-if="!store.historyQuery"
                    title="暂无命令"
                    hint="可以导入 PSReadLine 历史文件。"
                  />
                  <p v-else>没有匹配的历史记录。</p>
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
                          {{ item.source === 'psreadline' ? 'PSReadLine' : '工作台' }} ·
                          {{ item.projectName || t('unknown') }}
                        </div>
                        <div class="cmd-meta mono">{{ item.body.replaceAll('\n', ' ⏎ ') }}</div>
                        <div class="cmd-meta">
                          时间 {{ item.occurredAt || t('unknown') }} · 目录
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
          : `${store.shellLabel} · 没有终端`
      }}</span>
      <span class="spacer" />
      <span class="status-message">{{ store.message }}</span>
      <span class="mono">v{{ store.info?.version ?? '0.1.0' }}</span>
    </footer>

    <div
      v-if="contextMenu"
      class="context-menu"
      :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }"
      @pointerdown.stop
    >
      <button
        type="button"
        class="danger"
        @click="contextMenu.kind === 'command' ? deleteCommandItem() : deleteHistoryItem()"
      >
        {{ contextMenu.kind === 'command' ? '删除这条命令' : '删除这条记录' }}
      </button>
    </div>

    <div v-if="clearHistoryOpen" class="modal-back">
      <div class="modal">
        <div class="dialog-head">
          <strong>清空历史记录</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            aria-label="关闭"
            @click="clearHistoryOpen = false"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p>将删除全部导入历史和工作台执行记录。命令库里的命令不会被删除。</p>
        <div class="actions">
          <button class="danger" type="button" @click="clearAllHistory">清空</button>
          <button class="ghost" type="button" @click="clearHistoryOpen = false">取消</button>
        </div>
      </div>
    </div>

    <div v-if="store.detailOpen" class="modal-back">
      <form class="modal command-dialog" @submit.prevent="saveDraft">
        <div class="detail-head">
          <strong class="dialog-title">
            <Icon name="add_box" :size="20" />
            {{ draft.id ? '编辑命令' : '新建命令' }}
          </strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            aria-label="关闭"
            @click="store.detailOpen = false"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <div class="command-dialog-body">
          <label class="field"
            >标题<input
              v-model="draft.title"
              required
              placeholder="输入命令名称，例如：查看当前目录"
          /></label>
          <div class="field">
            <span>项目</span>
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
              >分类<input v-model="draft.categoryName" placeholder="例如：示例 / 目录"
            /></label>
            <label class="field">标签<input v-model="tagText" placeholder="用逗号分隔" /></label>
          </div>
          <label class="field"
            >说明<input
              v-model="draft.description"
              placeholder="补充该命令的使用场景或参数注意事项"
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
            >目录覆盖<input v-model="draft.cwdOverride" placeholder="留空则使用项目目录"
          /></label>
          <div class="field-row">
            <div class="field">
              <span>风险等级</span>
              <RadioGroup v-model="draft.riskLevel" name="command-risk" :options="riskOptions" />
            </div>
            <label class="check favorite-check">
              <input v-model="draft.favorite" type="checkbox" />
              <Icon name="star" :size="16" />
              收藏
            </label>
          </div>
          <label class="field code-field">
            <span>命令</span>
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
            独立进程
          </button>
          <button class="ghost" type="button" @click="copyBody">
            <Icon name="content_copy" :size="16" />
            {{ t('copy') }}
          </button>
        </div>
      </form>
    </div>

    <div v-if="store.paletteOpen" class="palette">
      <div class="palette-card" role="dialog" aria-label="全局命令快速搜索">
        <label class="palette-search">
          <Icon name="search" :size="18" />
          <input
            ref="searchInput"
            v-model="paletteQuery"
            placeholder="输入中文名称、项目、docker、路径…"
          />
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
              <span class="muted">{{ item.projectName }} · Enter 只填入，Ctrl+Enter 请求执行</span>
              <span v-if="item.preview" class="cmd-preview mono">{{ item.preview }}</span>
            </span>
          </button>
        </div>
        <div class="palette-foot">
          <span>↑↓ 选择</span>
          <span>Enter 只填入，Ctrl+Enter 请求执行</span>
          <span class="spacer" />
          <span>{{ paletteItems.length }} 条匹配</span>
        </div>
      </div>
    </div>

    <div v-if="projectOpen" class="modal-back">
      <form class="modal project-dialog" @submit.prevent="saveProject">
        <div class="dialog-head">
          <strong>{{ projectForm.id ? '编辑项目' : '新建项目' }}</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            aria-label="关闭"
            @click="projectOpen = false"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p class="muted">配置项目空间的工作目录、默认 Shell 环境与识别色。</p>
        <label class="field"
          >名称<input v-model="projectForm.name" required placeholder="例如：CBG运营系统"
        /></label>
        <label class="field"
          >说明<input
            v-model="projectForm.description"
            placeholder="描述该项目的构建、部署或常用运维命令"
        /></label>
        <label class="field"
          >工作目录
          <span class="dir-row">
            <input
              v-model="projectForm.rootPath"
              aria-label="工作目录"
              placeholder="例如 D:\work\project"
            />
            <button class="ghost" type="button" @click="pickProjectDir">
              <Icon name="folder_open" :size="16" />
              选择文件夹
            </button>
          </span>
        </label>
        <label class="field"
          >默认 Shell
          <FluentSelect v-model="projectForm.defaultShell" :options="shellOptions" />
        </label>
        <div class="field">
          <span>颜色</span>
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
            <input v-model="projectForm.color" class="color-input" type="color" aria-label="颜色" />
          </div>
        </div>
        <div class="actions">
          <button class="primary" type="submit">保存</button>
          <button v-if="projectForm.id" class="danger" type="button" @click="archiveCurrentProject">
            归档
          </button>
          <button class="ghost" type="button" @click="projectOpen = false">取消</button>
        </div>
      </form>
    </div>

    <div v-if="store.plan" class="modal-back">
      <div class="modal">
        <div class="dialog-head">
          <strong>确认操作</strong>
          <button class="icon-btn dialog-close" type="button" aria-label="关闭" @click="cancelPlan">
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p>{{ store.plan.note }}</p>
        <p>Shell：{{ store.plan.shellLabel }}</p>
        <p>目录：{{ store.plan.cwd || '未指定' }}</p>
        <p v-if="store.plan.sessionTitle">
          终端：{{ store.plan.sessionTitle }}（{{ store.plan.sessionState || '未知' }}）
        </p>
        <p v-if="store.plan.cwdMismatch" class="risk">
          终端当前目录和命令目录不一致。当前：{{ store.plan.sessionCwd || '未知' }}
        </p>
        <ul v-if="store.plan.riskReasons.length" class="risk">
          <li v-for="reason in store.plan.riskReasons" :key="reason">{{ reason }}</li>
        </ul>
        <pre class="mono">{{ store.plan.body }}</pre>
        <p v-if="planError" class="risk">{{ planError }}</p>
        <label v-if="store.plan.riskLevel === 'normal' && !store.plan.cwdMismatch" class="check">
          <input v-model="skipRunHintChecked" type="checkbox" /> 下次不再提示
        </label>
        <label v-if="store.plan.riskLevel !== 'normal'"
          ><input v-model="store.planAcks.danger" type="checkbox" /> 我已核对这条命令</label
        >
        <label v-if="store.plan.cwdMismatch"
          ><input v-model="store.planAcks.cwdMismatch" type="checkbox" /> 仍使用当前终端</label
        >
        <label v-if="store.plan.mode === 'fill' && store.plan.sessionState !== 'idle'">
          <input v-model="store.planAcks.manualIdle" type="checkbox" />
          我确认这是空闲的本地提示符，只填入不回车
        </label>
        <div class="actions">
          <button class="primary" type="button" @click="continuePlan">继续</button>
          <button class="ghost" type="button" @click="cancelPlan">取消</button>
        </div>
      </div>
    </div>

    <div v-if="store.runResult?.output" class="modal-back">
      <div class="modal">
        <div class="dialog-head">
          <strong
            >独立进程输出 · {{ store.runResult.status }} · 退出码
            {{ store.runResult.exitCode ?? '未知' }}</strong
          >
          <button
            class="icon-btn dialog-close"
            type="button"
            aria-label="关闭"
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
          <strong>导入 PowerShell 历史</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            aria-label="关闭"
            @click="historyPreview = null"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p>
          共 {{ historyPreview.count }} 条，其中
          {{ historyPreview.sensitiveCount }}
          条可能含敏感值。文件修改时间不会被当成执行时间，未知字段会显示“未知”。
        </p>
        <p v-for="warning in historyPreview.warnings" :key="warning">{{ warning }}</p>
        <pre class="mono">{{
          historyPreview.samples.map((sample) => sample.body).join('\n---\n')
        }}</pre>
        <div class="actions">
          <button class="primary" type="button" @click="confirmHistoryImport('all')">
            全部导入
          </button>
          <button class="ghost" type="button" @click="confirmHistoryImport('skip-sensitive')">
            跳过敏感项
          </button>
          <button class="ghost" type="button" @click="confirmHistoryImport('redact')">
            脱敏后导入
          </button>
          <button class="ghost" type="button" @click="historyPreview = null">取消</button>
        </div>
      </div>
    </div>

    <div v-if="pendingDelete" class="modal-back">
      <div class="modal">
        <div class="dialog-head">
          <strong>删除项目</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            aria-label="关闭"
            @click="pendingDelete = null"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p>
          删除「{{
            pendingDelete.name
          }}」后，这个项目里的命令会一起移除。历史记录会保留，但不再归到该项目。
        </p>
        <div class="actions">
          <button class="danger" type="button" @click="confirmDelete">删除</button>
          <button class="ghost" type="button" @click="pendingDelete = null">取消</button>
        </div>
      </div>
    </div>

    <div v-if="store.quitSessions.length" class="modal-back">
      <div class="modal">
        <div class="dialog-head">
          <strong>仍有终端在运行</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            aria-label="关闭"
            @click="quitApp(false)"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p>退出会关闭这些会话。已经脱离终端的子进程可能还会留在系统里。</p>
        <ul>
          <li v-for="session in store.quitSessions" :key="session.id">
            {{ session.title }} · {{ session.state }}
          </li>
        </ul>
        <div class="actions">
          <button class="danger" type="button" @click="quitApp(true)">退出</button>
          <button class="ghost" type="button" @click="quitApp(false)">留下</button>
        </div>
      </div>
    </div>

    <div v-if="settingsOpen" class="modal-back">
      <form class="modal settings-dialog" @submit.prevent="saveSettings">
        <div class="dialog-head">
          <strong class="dialog-title"><Icon name="settings" :size="20" />设置</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            aria-label="关闭"
            @click="settingsOpen = false"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <div class="field-grid">
          <label class="field"
            >主题
            <FluentSelect v-model="store.settings.theme" :options="themeOptions" />
          </label>
          <label class="field"
            >终端配色
            <FluentSelect v-model="store.settings.terminalTheme" :options="terminalThemeOptions" />
          </label>
        </div>
        <label class="field"
          >默认 PowerShell
          <FluentSelect v-model="shellChoice" :options="shellChoiceOptions" />
        </label>
        <div class="shell-list">
          <span>本机已安装</span>
          <p v-if="store.shells.installs.length === 0" class="shell-path">
            没有检测到 PowerShell。
          </p>
          <div v-for="item in store.shells.installs" :key="item.path">
            <strong>{{ item.label }}</strong>
            <p class="shell-path">{{ item.path }}</p>
          </div>
        </div>
        <label class="check"
          ><input v-model="store.settings.noProfile" type="checkbox" /> 新建终端使用
          -NoProfile（不改系统配置）</label
        >
        <label class="check"
          ><input v-model="store.settings.openAtLogin" type="checkbox" /> 开机自动启动</label
        >
        <label class="check"
          ><input v-model="store.settings.skipRunHint" type="checkbox" />
          运行普通命令前不再确认</label
        >
        <div class="settings-note">
          <p class="muted">关闭窗口会留在系统托盘，从托盘菜单可以选择退出。</p>
          <p class="muted mono">数据库：{{ store.info?.dbPath }}</p>
        </div>
        <div class="actions">
          <button class="ghost" type="button" @click="exportBackup">备份数据库</button>
          <button class="ghost" type="button" @click="restoreBackup">恢复数据库</button>
          <button class="ghost" type="button" @click="exportTransfer">导出 JSON</button>
          <button class="ghost" type="button" @click="importTransfer">导入 JSON</button>
        </div>
        <div class="actions">
          <span class="spacer" />
          <button class="primary" type="submit">保存设置</button>
        </div>
      </form>
    </div>
  </div>
</template>

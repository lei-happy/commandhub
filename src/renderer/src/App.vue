<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import VirtualList from './components/VirtualList.vue'
import CommandEditor from './components/CommandEditor.vue'
import TerminalDock from './components/TerminalDock.vue'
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
const paletteQuery = ref('')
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

onMounted(async () => {
  await store.boot()
  store.applyTheme()
  window.addEventListener('keydown', onKey)
  window.commandhub.app.onConfirmQuit((sessions) => {
    store.quitSessions = sessions
  })
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  media.addEventListener('change', () => store.applyTheme())
  window.addEventListener('resize', () => {
    store.detailOpen = window.innerWidth >= 1180
  })
})

onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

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

async function saveSettings(): Promise<void> {
  const result = await window.commandhub.settings.update(store.settings)
  if (result.ok) {
    store.settings = result.data
    store.applyTheme()
    settingsOpen.value = false
  }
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
      <strong class="brand">{{ t('appName') }}</strong>
      <button class="text-btn" @click="store.navCollapsed = !store.navCollapsed">导航</button>
      <button class="search-btn" @click="store.paletteOpen = true">
        <span>{{ t('search') }}</span>
        <span class="kbd">{{ t('searchHint') }}</span>
      </button>
      <span class="spacer" />
      <button class="text-btn" @click="settingsOpen = !settingsOpen">{{ t('settings') }}</button>
    </header>
    <div class="body">
      <aside class="nav" :class="{ collapsed: store.navCollapsed }">
        <div class="nav-label">工作台</div>
        <button
          class="nav-item"
          :class="{ active: store.scope === 'all' }"
          @click="selectScope('all')"
        >
          {{ t('allCommands') }}
        </button>
        <button
          class="nav-item"
          :class="{ active: store.scope === 'favorites' }"
          @click="selectScope('favorites')"
        >
          {{ t('favorites') }}
        </button>
        <button
          class="nav-item"
          :class="{ active: store.scope === 'recent' }"
          @click="selectScope('recent')"
        >
          {{ t('recent') }}
        </button>
        <button
          class="nav-item"
          :class="{ active: store.scope === 'history' }"
          @click="selectScope('history')"
        >
          {{ t('history') }}
        </button>
        <div class="nav-label">{{ t('projects') }}</div>
        <button
          v-for="project in store.projects"
          :key="project.id"
          class="nav-item"
          :class="{ active: store.scope === 'project' && store.projectId === project.id }"
          @click="selectScope('project', project.id)"
          @dblclick="openProjectForm(project)"
        >
          <i class="dot" :style="{ background: project.color }" />
          <span>{{ project.name }}</span>
        </button>
        <button class="text-btn" @click="openProjectForm()">{{ t('newProject') }}</button>
      </aside>
      <main class="list">
        <div class="list-head">
          <input
            v-if="store.scope !== 'history'"
            v-model="store.query"
            placeholder="搜索标题、标签、项目或命令"
          />
          <input
            v-else
            v-model="store.historyQuery"
            placeholder="搜索历史"
            @input="store.refreshHistory()"
          />
          <select v-if="store.scope !== 'history'" v-model="store.sort">
            <option value="relevance">相关度</option>
            <option value="updated">最近更新</option>
            <option value="lastUsed">最近使用</option>
            <option value="useCount">使用次数</option>
            <option value="title">标题</option>
          </select>
          <button class="text-btn" @click="newCommand">{{ t('newCommand') }}</button>
          <button v-if="store.scope === 'history'" class="text-btn" @click="importHistory">
            导入历史
          </button>
        </div>
        <div class="muted" style="padding: 4px 10px">排序：{{ store.sortLabel }}</div>
        <div v-if="store.scope !== 'history'" class="rows">
          <div v-if="store.commands.length === 0" class="empty">
            {{ store.query ? t('emptySearch') : t('emptyCommands') }}
          </div>
          <VirtualList v-else :items="store.commands" :item-height="48">
            <template #default="{ item }">
              <button
                class="cmd-row"
                :class="{ active: item.id === store.selectedId }"
                @click="store.openCommand(item.id)"
              >
                <div class="cmd-main">
                  <div class="cmd-title">{{ item.favorite ? '★ ' : '' }}{{ item.title }}</div>
                  <div class="cmd-meta">
                    {{ item.projectName }} · {{ item.tags.join(' / ') || '无标签' }}
                  </div>
                </div>
              </button>
            </template>
          </VirtualList>
        </div>
        <div v-else class="rows">
          <div v-if="store.history.length === 0" class="empty">
            没有历史记录。可以导入 PSReadLine 历史文件。
          </div>
          <VirtualList v-else :items="store.history" :item-height="64">
            <template #default="{ item }">
              <button class="cmd-row" @click="useHistory(item)">
                <div class="cmd-main">
                  <div class="cmd-title">
                    {{ item.source === 'psreadline' ? 'PSReadLine' : '工作台' }} ·
                    {{ item.projectName || t('unknown') }}
                  </div>
                  <div class="cmd-meta mono">{{ item.body.replaceAll('\n', ' ⏎ ') }}</div>
                  <div class="cmd-meta">
                    时间 {{ item.occurredAt || t('unknown') }} · 目录 {{ item.cwd || t('unknown') }}
                  </div>
                </div>
              </button>
            </template>
          </VirtualList>
        </div>
      </main>
      <aside
        class="detail"
        :class="{ collapsed: !store.detailOpen, 'force-open': store.detailOpen }"
      >
        <div class="detail-head">
          <strong>命令</strong>
          <span class="spacer" />
          <button class="text-btn" @click="store.detailOpen = false">收起</button>
        </div>
        <form @submit.prevent="saveDraft">
          <label class="field">标题<input v-model="draft.title" required /></label>
          <label class="field"
            >项目
            <select v-model="draft.projectId">
              <option v-for="project in store.projects" :key="project.id" :value="project.id">
                {{ project.name }}
              </option>
            </select>
          </label>
          <label class="field">分类<input v-model="draft.categoryName" /></label>
          <label class="field">标签<input v-model="tagText" placeholder="用逗号分隔" /></label>
          <label class="field">说明<input v-model="draft.description" /></label>
          <label class="field"
            >Shell
            <select v-model="draft.shellType">
              <option value="inherit">继承项目</option>
              <option value="pwsh">PowerShell 7</option>
              <option value="powershell">Windows PowerShell 5.1</option>
            </select>
          </label>
          <label class="field"
            >目录覆盖<input v-model="draft.cwdOverride" placeholder="留空则使用项目目录"
          /></label>
          <label class="field"
            >风险
            <select v-model="draft.riskLevel">
              <option value="normal">普通</option>
              <option value="caution">需留意</option>
              <option value="danger">高风险</option>
            </select>
          </label>
          <label><input v-model="draft.favorite" type="checkbox" /> 收藏</label>
          <CommandEditor v-model="draft.body" />
          <div class="actions">
            <button class="primary" type="submit">{{ t('save') }}</button>
            <button class="ghost" type="button" @click="store.prepare('fill')">
              {{ t('fill') }}
            </button>
            <button class="ghost" type="button" @click="store.prepare('run-session')">
              {{ t('run') }}
            </button>
            <button class="ghost" type="button" @click="store.prepare('new-session')">
              {{ t('runNew') }}
            </button>
            <button class="ghost" type="button" @click="store.prepare('run-subprocess')">
              独立进程
            </button>
            <button class="ghost" type="button" @click="copyBody">{{ t('copy') }}</button>
          </div>
        </form>
      </aside>
    </div>
    <TerminalDock />
    <footer class="status">
      <span>{{ t('local') }}</span>
      <span>{{ store.shellLabel }}</span>
      <span>{{
        store.activeSession
          ? `${store.activeSession.title} · ${store.activeSession.state}`
          : '没有终端'
      }}</span>
      <span class="spacer" />
      <span>{{ store.message }}</span>
      <span>v{{ store.info?.version ?? '0.1.0' }}</span>
    </footer>

    <div v-if="store.paletteOpen" class="palette" @click.self="store.paletteOpen = false">
      <div class="palette-card">
        <input v-model="paletteQuery" placeholder="输入中文名称、项目、docker、路径…" autofocus />
        <button
          v-for="(item, index) in paletteItems.slice(0, 30)"
          :key="item.id"
          class="palette-item"
          :class="{ active: index === paletteIndex }"
          @click="pickPalette(item.id)"
        >
          <div>{{ item.title }}</div>
          <div class="muted">{{ item.projectName }} · Enter 只填入，Ctrl+Enter 请求执行</div>
        </button>
      </div>
    </div>

    <div v-if="projectOpen" class="modal-back" @click.self="projectOpen = false">
      <form class="modal" @submit.prevent="saveProject">
        <strong>{{ projectForm.id ? '编辑项目' : '新建项目' }}</strong>
        <label class="field">名称<input v-model="projectForm.name" required /></label>
        <label class="field">说明<input v-model="projectForm.description" /></label>
        <label class="field"
          >工作目录
          <input v-model="projectForm.rootPath" aria-label="工作目录" />
          <button class="text-btn" type="button" @click="pickProjectDir">选择文件夹</button>
        </label>
        <label class="field"
          >默认 Shell
          <select v-model="projectForm.defaultShell">
            <option value="pwsh">PowerShell 7</option>
            <option value="powershell">Windows PowerShell 5.1</option>
          </select>
        </label>
        <label class="field">颜色<input v-model="projectForm.color" /></label>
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
        <strong>确认操作</strong>
        <p>{{ store.plan.note }}</p>
        <p>Shell：{{ store.plan.shell === 'pwsh' ? 'PowerShell 7' : 'Windows PowerShell 5.1' }}</p>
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
          <button class="primary" type="button" @click="store.confirmPlan()">继续</button>
          <button class="ghost" type="button" @click="store.plan = null">取消</button>
        </div>
      </div>
    </div>

    <div v-if="store.runResult?.output" class="modal-back" @click.self="store.runResult = null">
      <div class="modal">
        <strong
          >独立进程输出 · {{ store.runResult.status }} · 退出码
          {{ store.runResult.exitCode ?? '未知' }}</strong
        >
        <pre class="mono">{{ store.runResult.output }}</pre>
        <button class="ghost" type="button" @click="store.runResult = null">关闭</button>
      </div>
    </div>

    <div v-if="historyPreview" class="modal-back">
      <div class="modal">
        <strong>导入 PowerShell 历史</strong>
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

    <div v-if="store.quitSessions.length" class="modal-back">
      <div class="modal">
        <strong>仍有终端在运行</strong>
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

    <aside v-if="settingsOpen" class="detail force-open">
      <div class="detail-head">
        <strong>设置</strong><button class="text-btn" @click="settingsOpen = false">关闭</button>
      </div>
      <form class="history-pane" @submit.prevent="saveSettings">
        <label class="field"
          >主题
          <select v-model="store.settings.theme">
            <option value="system">跟随系统</option>
            <option value="light">浅色</option>
            <option value="dark">深色</option>
          </select>
        </label>
        <label class="field"
          >终端配色
          <select v-model="store.settings.terminalTheme">
            <option value="dark">深色</option>
            <option value="light">浅色</option>
          </select>
        </label>
        <label
          ><input v-model="store.settings.noProfile" type="checkbox" /> 新建终端使用
          -NoProfile（不改系统配置）</label
        >
        <p class="muted">数据库：{{ store.info?.dbPath }}</p>
        <p class="muted">
          未找到 PowerShell 7 时会提示，并可改用 5.1。当前：{{ store.shellLabel }}
        </p>
        <div class="actions">
          <button class="primary" type="submit">保存设置</button>
          <button class="ghost" type="button" @click="exportBackup">备份数据库</button>
          <button class="ghost" type="button" @click="restoreBackup">恢复数据库</button>
          <button class="ghost" type="button" @click="exportTransfer">导出 JSON</button>
          <button class="ghost" type="button" @click="importTransfer">导入 JSON</button>
        </div>
      </form>
    </aside>
  </div>
</template>
